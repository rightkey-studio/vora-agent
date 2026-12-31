/** An archive written to disk as its files come in. Nothing is compressed: pictures, videos and sound already are. */
import { crc32 } from 'node:zlib'
import { failure } from '../../host/state.mjs'

// The plain format counts in 32 bits.
const MOST = 0xffffffff
const FLAG_UTF8 = 0x0800

function stamp(date) {
  return { time: date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1, day: Math.max(0, date.getFullYear() - 1980) << 9 | date.getMonth() + 1 << 5 | date.getDate() }
}

/**
 * @param {import('node:fs/promises').FileHandle} file An empty file open for writing.
 * @param {{ date?: Date, most?: number }} [options] `most`: the largest archive, smaller in tests.
 * @returns {{ add(name: string, fill: (write: (bytes: Uint8Array) => Promise<void>) => Promise<void>): Promise<void>, end(): Promise<void> }}
 *   `add` leaves nothing of a file whose `fill` fails. Both throw `archive-too-large` past 4 GB.
 */
export function createZip(file, { date = new Date(), most = MOST } = {}) {
  const { time, day } = stamp(date)
  const entries = []
  let at = 0
  const put = async bytes => {
    if (at + bytes.length > most) throw failure('archive-too-large')
    await file.write(bytes, 0, bytes.length, at)
    at += bytes.length
  }
  /** What the header of a file and its line in the index have in common. */
  const facts = ({ name, crc, size }) => {
    const bytes = Buffer.alloc(26)
    bytes.writeUInt16LE(20, 0)
    bytes.writeUInt16LE(FLAG_UTF8, 2)
    bytes.writeUInt16LE(time, 6)
    bytes.writeUInt16LE(day, 8)
    bytes.writeUInt32LE(crc, 10)
    bytes.writeUInt32LE(size, 14)
    bytes.writeUInt32LE(size, 18)
    bytes.writeUInt16LE(name.length, 22)
    return bytes
  }
  const local = entry => Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), facts(entry), entry.name])
  return {
    async add(name, fill) {
      const entry = { name: Buffer.from(name), crc: 0, size: 0, offset: at }
      const start = at
      try {
        await put(local(entry))
        await fill(async bytes => { await put(bytes); entry.crc = crc32(bytes, entry.crc); entry.size += bytes.length })
        // Its size and checksum are known only now.
        const head = local(entry)
        await file.write(head, 0, head.length, start)
        entries.push(entry)
      } catch (error) { at = start; throw error }
    },
    async end() {
      const start = at
      for (const entry of entries) {
        const tail = Buffer.alloc(14)
        tail.writeUInt32LE(entry.offset, 10)
        await put(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), facts(entry), tail, entry.name]))
      }
      const end = Buffer.alloc(22)
      end.writeUInt32LE(0x06054b50, 0)
      end.writeUInt16LE(entries.length, 8)
      end.writeUInt16LE(entries.length, 10)
      end.writeUInt32LE(at - start, 12)
      end.writeUInt32LE(start, 16)
      await put(end)
      // A file that failed last may have left bytes behind the end.
      await file.truncate(at)
    },
  }
}
