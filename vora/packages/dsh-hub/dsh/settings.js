import { createHash, randomUUID } from 'node:crypto'
import { closeSync, openSync, readFileSync, writeFileSync, renameSync, unlinkSync, lstatSync, mkdirSync, fsyncSync } from 'node:fs'
import { dirname } from 'node:path'

const digest = value => createHash('sha256').update(JSON.stringify(value ?? {})).digest('hex')
export function createSettingsStore(file) {
  const listeners = new Map()
  const document = () => {
    try {
      if (lstatSync(file).isSymbolicLink()) throw Error('配置文件不能是符号链接')
      const value = JSON.parse(readFileSync(file, 'utf8'))
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('配置格式无效')
      return value
    } catch (error) { if (error.code === 'ENOENT') return {}; throw error }
  }
  return {
    subscribe(section, listener) {
      const callbacks = listeners.get(section) || new Set()
      listeners.set(section, callbacks); callbacks.add(listener)
      return () => { callbacks.delete(listener); if (!callbacks.size) listeners.delete(section) }
    },
    read(section) { const value = document()[section] ?? {}; return { value, revision: digest(value) } },
    update(section, revision, change) {
      if (!/^[a-z][a-z0-9-]*$/.test(section)) throw Error('配置分区无效')
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      const lock = file + '.lock', temporary = file + '.' + randomUUID() + '.tmp'
      let handle
      try { handle = openSync(lock, 'wx', 0o600) }
      catch (error) {
        if (error.code !== 'EEXIST') throw error
        let owner
        try { owner = JSON.parse(readFileSync(lock, 'utf8')).pid } catch { throw Error('配置写锁需要检查，未覆盖配置') }
        if (!Number.isInteger(owner) || owner < 1) throw Error('配置写锁无效')
        try { process.kill(owner, 0); throw Error('其他进程正在保存配置，请重新查询后再试') }
        catch (probe) { if (probe.code !== 'ESRCH') throw probe }
        unlinkSync(lock)
        handle = openSync(lock, 'wx', 0o600)
      }
      try {
        writeFileSync(handle, JSON.stringify({ pid: process.pid }))
        const all = document(), current = all[section] ?? {}
        if (revision !== undefined && digest(current) !== revision) throw Error('配置已发生变化，请重新查询后合并，未覆盖新设置')
        const next = change(structuredClone(current))
        if (!next || typeof next !== 'object' || Array.isArray(next)) throw Error('配置变更无效')
        all[section] = next
        const out = openSync(temporary, 'wx', 0o600)
        try { writeFileSync(out, JSON.stringify(all, null, 2) + '\n'); fsyncSync(out) } finally { closeSync(out) }
        renameSync(temporary, file)
        const event = { previous: current, value: next, revision: digest(next) }
        queueMicrotask(() => {
          for (const listener of listeners.get(section) || []) {
            try { Promise.resolve(listener(structuredClone(event))).catch(error => console.error('[plugin-settings]', section, error.message)) }
            catch (error) { console.error('[plugin-settings]', section, error.message) }
          }
        })
        return { value: next, revision: digest(next) }
      } finally {
        closeSync(handle)
        try { unlinkSync(temporary) } catch {}
        unlinkSync(lock)
      }
    },
  }
}
