import { randomUUID } from 'node:crypto'
import { mkdir, readFile, open, rename, unlink, lstat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { normalizeView } from '../visual/preferences.js'

const object = value => value && typeof value === 'object' && !Array.isArray(value)
const number = (value, min, max, fallback) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
export function normalizePresentation(value = {}) {
  const app = value.appPosition || {}, system = value.systemPosition
  return {
    version: 1, initialized: value.initialized === true, revision: Number.isSafeInteger(value.revision) && value.revision >= 0 ? value.revision : 0,
    view: normalizeView(value.view), appScale: number(value.appScale, .5, 2, 1),
    appPosition: { x: number(app.x, 0, 1, 1), y: number(app.y, 0, 1, .83) },
    systemPosition: object(system) && Number.isFinite(system.x) && Number.isFinite(system.y) ? {
      x: number(system.x, -100000, 100000, 0), y: number(system.y, -100000, 100000, 0),
      display: typeof system.display === 'string' ? system.display.slice(0, 80) : '',
    } : null,
  }
}
export class PresentationStore {
  constructor(file) { this.file = file; this.value = normalizePresentation(); this.tail = Promise.resolve() }
  async load() {
    const info = await lstat(this.file).catch(error => { if (error.code !== 'ENOENT') throw error })
    if (info) {
      if (!info.isFile() || info.isSymbolicLink()) throw Error('角色设置必须是普通文件')
      const document = JSON.parse(await readFile(this.file, 'utf8'))
      if (document.version !== 1) throw Error('角色设置版本不受支持')
      this.value = normalizePresentation(document)
      if (this.value.initialized && JSON.stringify(document.view) !== JSON.stringify(this.value.view)) await this.update({ patch: { view: this.value.view } })
    }
    return this
  }
  snapshot() { return structuredClone(this.value) }
  update(payload) {
    if (this.loadError) return Promise.reject(Error(this.loadError))
    if (!object(payload) || Object.keys(payload).some(key => !['patch', 'expectedRevision', 'migrate'].includes(key)) || !object(payload.patch)) return Promise.reject(Error('角色设置请求格式错误'))
    if (Object.keys(payload.patch).some(key => !['view', 'appScale', 'appPosition', 'systemPosition'].includes(key))) return Promise.reject(Error('未知角色设置字段'))
    const execute = async () => {
      // A second tab cannot overwrite an already initialized migration target.
      if (payload.migrate === true && this.value.initialized) return this.snapshot()
      if (payload.expectedRevision !== undefined && payload.expectedRevision !== this.value.revision) throw Error('角色设置已更新，请读取后重试')
      const patch = payload.patch
      const next = normalizePresentation({ ...this.value, ...patch, view: { ...this.value.view, ...patch.view }, initialized: true, revision: this.value.revision + 1 })
      const directory = dirname(this.file), temporary = this.file + '.' + randomUUID() + '.tmp'
      await mkdir(directory, { recursive: true, mode: 0o700 })
      let handle
      try {
        handle = await open(temporary, 'wx', 0o600)
        await handle.writeFile(JSON.stringify(next) + '\n'); await handle.sync(); await handle.close(); handle = null
        await rename(temporary, this.file)
        if (process.platform !== 'win32') {
          const dir = await open(directory, 'r')
          try { await dir.sync() } finally { await dir.close() }
        }
        const persisted = JSON.parse(await readFile(this.file, 'utf8'))
        if (JSON.stringify(persisted) !== JSON.stringify(next)) throw Error('角色设置回读校验失败')
        this.value = next
        return this.snapshot()
      } finally { await handle?.close(); await unlink(temporary).catch(() => {}) }
    }
    const result = this.tail.then(execute)
    this.tail = result.catch(() => {})
    return result
  }
}
