import { PLUGINS_ROOT } from './paths.js'
import { mkdir, readdir, open, unlink, lstat, realpath } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join, resolve } from 'node:path'

const DAY = /^\d{4}-\d{2}-\d{2}\.jsonl$/
const RETENTION_MS = 30 * 86400000

// How much audio each conversation sent and received. The voice service reports no
// usage of its own, so duration is the only measure there is.
export class VoiceUsage {
  constructor(directory = join(PLUGINS_ROOT, 'dsh-call', 'usage'), now = Date.now) {
    this.directory = directory; this.now = now; this.tail = Promise.resolve(); this.error = ''; this.live = new Map()
  }
  async prepare() {
    await mkdir(this.directory, { recursive: true, mode: 0o700 })
    const info = await lstat(this.directory)
    if (!info.isDirectory() || info.isSymbolicLink() || await realpath(this.directory) !== resolve(this.directory) || (process.getuid && info.uid !== process.getuid())) throw new Error('用量目录不安全')
    for (const file of await readdir(this.directory)) {
      if (DAY.test(file) && Date.parse(file.slice(0, 10)) < this.now() - RETENTION_MS) await unlink(join(this.directory, file))
    }
  }
  audio(callId, model, direction, seconds) {
    const key = callId + ':' + direction
    const row = this.live.get(key) ?? { at: this.now(), kind: 'audio', callId, model, direction, seconds: 0 }
    row.seconds += seconds
    this.live.set(key, row)
  }
  // Called when a conversation ends; its totals become one durable record per direction.
  flush(callId) {
    const rows = [...this.live].filter(([, row]) => row.callId === callId)
    for (const [key] of rows) this.live.delete(key)
    if (!rows.length) return this.tail
    this.tail = this.tail.then(async () => {
      await this.prepare()
      for (const [, row] of rows) {
        const handle = await open(join(this.directory, new Date(row.at).toISOString().slice(0, 10) + '.jsonl'), constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW, 0o600)
        try {
          if (!(await handle.stat()).isFile()) throw new Error('用量文件不安全')
          await handle.writeFile(JSON.stringify(row) + '\n')
        } finally { await handle.close() }
      }
    }).catch(() => { this.error = '用量记录写入失败，当前统计可能不完整' })
    return this.tail
  }
  async query(filters = {}) {
    if (!filters || typeof filters !== 'object' || Array.isArray(filters) || Object.keys(filters).some(key => !['date', 'callId', 'model'].includes(key)) || (filters.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(filters.date)) || ['callId', 'model'].some(key => filters[key] !== undefined && (typeof filters[key] !== 'string' || filters[key].length > 200))) throw new Error('用量筛选条件无效')
    await this.tail; await this.prepare()
    const matches = row => row.kind === 'audio' && (!filters.callId || filters.callId === row.callId) && (!filters.model || filters.model === row.model)
    const records = []
    for (const file of (await readdir(this.directory)).filter(name => DAY.test(name) && (!filters.date || name.startsWith(filters.date))).sort()) {
      const handle = await open(join(this.directory, file), constants.O_RDONLY | constants.O_NOFOLLOW)
      let content
      try {
        if (!(await handle.stat()).isFile()) throw new Error('用量文件不安全')
        content = await handle.readFile('utf8')
      } finally { await handle.close() }
      for (const line of content.split('\n').filter(Boolean)) {
        try { const row = JSON.parse(line); if (matches(row)) records.push(row) } catch { this.error = '部分用量记录不完整' }
      }
    }
    for (const row of this.live.values()) if (matches(row) && (!filters.date || filters.date === new Date(row.at).toISOString().slice(0, 10))) records.push({ ...row, live: true })
    records.sort((a, b) => a.at - b.at)
    const audio = {}
    for (const row of records) { audio[row.direction] ??= { seconds: 0 }; audio[row.direction].seconds += row.seconds }
    return { source: '按音频时长统计', timezone: 'UTC', error: this.error, responses: 0, availableResponses: 0, transmissions: {}, audio, records: records.slice(-500), truncated: records.length > 500, note: '语音服务不返回用量数据，这里只统计上行与下行的音频时长。' }
  }
}
