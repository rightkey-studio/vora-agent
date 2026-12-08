import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { UPLOAD_ID, UPLOAD_MAX_BYTES, UPLOAD_MAX_COUNT, UPLOAD_TYPES } from './appearance.js'

// The format is decided by the file's signature, never by the declared type or name; anything else (SVG included,
// which could carry script on this origin) is refused.
export function sniffImage(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'png'
  if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'jpg'
  if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  return null
}

export class UploadError extends Error {}

// Uploads are content-addressed files in one directory owned by this plugin: the id is a digest of the bytes, so the
// same image uploaded twice is one entry and a URL never points at different content.
export function createWallpaperStore(directory) {
  const files = () => {
    try {
      if (lstatSync(directory).isSymbolicLink()) throw Error('壁纸目录不能是符号链接')
      return readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isFile())
    } catch (error) { if (error.code === 'ENOENT') return []; throw error }
  }
  const list = () => files()
    .map(entry => { const [id, ext, extra] = entry.name.split('.'); return { id, ext, extra, name: entry.name } })
    .filter(row => UPLOAD_ID.test(row.id) && Object.hasOwn(UPLOAD_TYPES, row.ext) && row.extra === undefined)
    .map(row => ({ id: row.id, ext: row.ext, modified: lstatSync(join(directory, row.name)).mtimeMs }))
    .sort((a, b) => a.modified - b.modified)
    .map(({ id, ext }) => ({ id, ext }))
  return {
    directory,
    list,
    find(id, ext) { return UPLOAD_ID.test(id) ? list().find(row => row.id === id && row.ext === ext) ?? null : null },
    path(upload) { return join(directory, `${upload.id}.${upload.ext}`) },
    save(bytes) {
      if (bytes.length === 0) throw new UploadError('图片为空')
      if (bytes.length > UPLOAD_MAX_BYTES) throw new UploadError('图片超过 20 MB')
      const ext = sniffImage(bytes)
      if (!ext) throw new UploadError('只支持 PNG、JPEG 或 WebP 图片')
      const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32)
      const existing = list()
      const known = existing.find(row => row.id === id)
      if (known) return known
      if (existing.length >= UPLOAD_MAX_COUNT) throw new UploadError(`最多保存 ${UPLOAD_MAX_COUNT} 张自定义壁纸，请先删除不用的壁纸`)
      mkdirSync(directory, { recursive: true, mode: 0o700 })
      const target = join(directory, `${id}.${ext}`), temporary = join(directory, `.${randomUUID()}.tmp`)
      try { writeFileSync(temporary, bytes, { mode: 0o600, flag: 'wx' }); renameSync(temporary, target) }
      finally { try { unlinkSync(temporary) } catch {} }
      return { id, ext }
    },
    remove(id) {
      const upload = UPLOAD_ID.test(id) ? list().find(row => row.id === id) : null
      if (!upload) return false
      unlinkSync(join(directory, `${upload.id}.${upload.ext}`))
      return true
    },
  }
}
