import { constants } from 'node:fs'
import { mkdir, open, lstat, realpath, rename, unlink, chmod } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname, resolve } from 'node:path'

export class CallStore {
  constructor(file, { sessionFormatVersion = 3 } = {}) { this.file = file; this.state = { version: 2, sessionFormatVersion, calls: [], tasks: [], notices: [] }; this.tail = Promise.resolve() }
  async load() {
    const dir = dirname(this.file)
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const info = await lstat(dir)
    if (!info.isDirectory() || info.isSymbolicLink() || await realpath(dir) !== resolve(dir) || (process.getuid && info.uid !== process.getuid())) throw new Error('通话存储目录不安全')
    await chmod(dir, 0o700)
    let handle
    try {
      handle = await open(this.file, constants.O_RDONLY | constants.O_NOFOLLOW)
      const stat = await handle.stat()
      if (!stat.isFile() || (process.getuid && stat.uid !== process.getuid())) throw new Error('通话存储文件不安全')
      const state = JSON.parse(await handle.readFile('utf8'))
      if (state.version !== 2 || ![3, 4].includes(state.sessionFormatVersion) || !['calls', 'tasks', 'notices'].every((key) => Array.isArray(state[key]))) throw new Error('通话状态格式错误：要求完成 V2 账本及对应会话格式迁移')
      this.state = state
    } catch (error) { if (error.code !== 'ENOENT') throw error } finally { await handle?.close() }
    return this
  }
  update(fn) {
    const job = this.tail.then(async () => {
      const state = structuredClone(this.state)
      const result = fn(state)
      const tmp = this.file + '.' + randomUUID() + '.tmp'
      let handle
      try {
        const existing = await lstat(this.file).catch((e) => { if (e.code !== 'ENOENT') throw e })
        if (existing && (!existing.isFile() || existing.isSymbolicLink())) throw new Error('通话存储文件不安全')
        handle = await open(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o600)
        await handle.writeFile(JSON.stringify(state) + '\n')
        await handle.sync()
        await handle.close(); handle = undefined
        await rename(tmp, this.file)
        this.state = structuredClone(state)
        return result
      } finally { await handle?.close(); await unlink(tmp).catch((e) => { if (e.code !== 'ENOENT') throw e }) }
    })
    this.tail = job.catch(() => {})
    return job
  }
}
