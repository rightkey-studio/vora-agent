import { createWriteStream, mkdirSync, openSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

// The JSON frames exchanged with MOSS-Live, one file per conversation, kept on this
// machine to tell afterwards what the service sent and what was sent to it (who asked
// for a reply to be said again, which delegation a result answered). Audio, and the
// transcript deltas the done/revised frames repeat, are left out; the key travels in
// a header, never in a frame. The persona and the instructions are in the file, as
// sent, so it stays private to this user.
const KEEP_FILES = 30
const FILE_LIMIT_BYTES = 5 * 1024 * 1024
const SKIPPED = new Set(['input.transcript.updated', 'output.transcript.updated'])

export class MossTrace {
  constructor(directory, { keep = KEEP_FILES, limit = FILE_LIMIT_BYTES, now = () => new Date() } = {}) {
    Object.assign(this, { directory, keep, limit, now })
  }

  // A sink for one conversation. Its file is created with the first frame, so a route
  // that never connected leaves none; when the file cannot be written the sink drops
  // what it is given, so a broken trace never stops a call.
  open() {
    const file = `${this.now().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}.jsonl`
    let stream = null, written = 0
    const create = () => {
      mkdirSync(this.directory, { recursive: true, mode: 0o700 })
      this.prune(this.keep - 1)
      stream = createWriteStream(null, { fd: openSync(join(this.directory, file), 'wx', 0o600) })
      stream.on('error', () => { stream.destroy(); written = Infinity })
    }
    return {
      file,
      write: (direction, frame) => {
        if (written >= this.limit || SKIPPED.has(frame?.action)) return
        if (!stream) try { create() } catch { written = Infinity; return }
        const line = JSON.stringify({ at: this.now().toISOString(), direction, ...frame }) + '\n'
        written += Buffer.byteLength(line)
        stream.write(written >= this.limit ? JSON.stringify({ at: this.now().toISOString(), direction: 'note', action: 'trace.truncated' }) + '\n' : line)
      },
      close: () => stream?.end(),
    }
  }

  // Keeps the newest `count` files; the names sort by time.
  prune(count) {
    const files = readdirSync(this.directory).filter(name => name.endsWith('.jsonl')).sort()
    for (const name of files.slice(0, Math.max(0, files.length - count))) rmSync(join(this.directory, name), { force: true })
  }
}
