import { createHash, randomUUID } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { FILES_MAX } from '../conversations/link.js'
import { PartnerError } from './errors.js'
import { assertRealDirectory, isMissing } from './files.js'

export const IMAGE_MEDIA_TYPES = Object.freeze({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' })
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024

/** The image type of these bytes by their signature, or null when they are not PNG, JPEG, WebP or GIF. */
export function imageMediaType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return 'image/gif'
  return null
}

/**
 * An image file elsewhere on this computer (one the user names, or one an
 * engine generated), read only when it is a regular file of at most
 * `maxBytes`. Opened without blocking, so a FIFO is refused instead of waiting
 * for a writer; a link is refused.
 */
export function readImageFile(path, maxBytes) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw new PartnerError('invalid-attachment', '图片路径必须是绝对路径')
  let fd
  try { fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK) } catch (error) {
    if (error.code === 'ENOENT') throw new PartnerError('not-found', '这个图片文件不存在')
    if (error.code === 'ELOOP') throw new PartnerError('unsafe-path', '图片路径不能是链接')
    throw error
  }
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile()) throw new PartnerError('invalid-attachment', '图片路径必须指向普通文件')
    if (stat.size > maxBytes) throw new PartnerError('attachment-too-large', `图片不能超过 ${maxBytes / 1024 / 1024} MB`)
    return readFileSync(fd)
  } finally { closeSync(fd) }
}
export const IMAGES_PER_INPUT = 4
// Other files travel as base64 over the chat's RPC, which bounds their size.
export const FILE_MAX_BYTES = 20 * 1024 * 1024
export const FILES_PER_INPUT = FILES_MAX
const NAME_MAX_LENGTH = 120
const IMAGE_ID = /^[0-9a-f]{64}$/
const FILE_ID = IMAGE_ID

function displayName(name) {
  if (typeof name !== 'string') throw new PartnerError('invalid-attachment', '附件名称必须是文字')
  return [...name.replace(/[\u0000-\u001f\u007f]/g, '').trim()].slice(0, NAME_MAX_LENGTH).join('')
}

function decode(data, what) {
  if (typeof data !== 'string' || !data) throw new PartnerError('invalid-attachment', `${what}内容为空`)
  const bytes = Buffer.from(data, 'base64')
  if (bytes.length === 0 || bytes.toString('base64').replace(/=+$/, '') !== data.replace(/=+$/, '')) throw new PartnerError('invalid-attachment', `${what}内容不是有效的 base64`)
  return bytes
}

// What the user sends a partner belongs to the partner, not to an engine: the
// timeline and the queue reference it by content hash, and the bytes live in
// the partner home (images under attachments/, any other file verbatim under
// files/), so they go when the partner goes and an engine can be replaced
// without losing them.
export class PartnerAttachments {
  constructor(home) {
    this.home = home
    this.directory = join(home, 'attachments')
    this.files = join(home, 'files')
  }

  // Writes the bytes once under their hash; the same bytes are stored once.
  store(directory, path, bytes) {
    assertRealDirectory(this.home)
    mkdirSync(directory, { mode: 0o700, recursive: true })
    assertRealDirectory(directory)
    if (this.exists(path)) return
    const temp = `${path}.tmp-${process.pid}-${randomUUID()}`
    try {
      writeFileSync(temp, bytes, { mode: 0o600, flag: 'wx' })
      renameSync(temp, path)
    } catch (error) {
      rmSync(temp, { force: true })
      throw error
    }
  }

  filePath(id) {
    if (typeof id !== 'string' || !FILE_ID.test(id)) throw new PartnerError('invalid-attachment', '文件标识无效')
    return join(this.files, id)
  }

  // Stores one file of any type given as base64, byte for byte.
  saveFile({ data, name = '' }) {
    const bytes = decode(data, '文件')
    if (bytes.length > FILE_MAX_BYTES) throw new PartnerError('attachment-too-large', `单个文件不能超过 ${FILE_MAX_BYTES / 1024 / 1024} MB`)
    const id = createHash('sha256').update(bytes).digest('hex')
    this.store(this.files, this.filePath(id), bytes)
    return { id, bytes: bytes.length, name: displayName(name) }
  }

  /** The record of a conversation as a file, which says what it is the record of. */
  saveConversation({ id, title }, file) {
    return { ...this.saveFile(file), conversation: { id, title } }
  }

  // A reference to a file already stored here, as sent back by a client; the size comes from the file.
  fileRef({ id, name = '', conversation }) {
    const of = typeof conversation?.id === 'string' && typeof conversation.title === 'string' ? { conversation: { id: conversation.id, title: displayName(conversation.title) } } : {}
    return { id, bytes: this.statFile(this.filePath(id), '文件').size, name: displayName(name), ...of }
  }

  readFile({ id }) {
    return this.readBytes(this.filePath(id), '文件')
  }

  statFile(path, what) {
    assertRealDirectory(this.home)
    let stat
    try { stat = lstatSync(path) } catch (error) {
      if (isMissing(error)) throw new PartnerError('not-found', `${what}已不存在`)
      throw error
    }
    if (!stat.isFile()) throw new PartnerError('unsafe-path', `伙伴目录里的${what}必须是普通文件`)
    return stat
  }

  // Bytes of a stored attachment; links and hard links are refused like any partner file.
  readBytes(path, what) {
    assertRealDirectory(this.home)
    let fd
    try { fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW) } catch (error) {
      if (isMissing(error)) throw new PartnerError('not-found', `${what}已不存在`)
      if (error.code === 'ELOOP') throw new PartnerError('unsafe-path', '伙伴目录里的文件不能是链接')
      throw error
    }
    try {
      const stat = fstatSync(fd)
      if (!stat.isFile() || stat.nlink > 1) throw new PartnerError('unsafe-path', `伙伴目录里的${what}必须是普通文件`)
      return readFileSync(fd)
    } finally { closeSync(fd) }
  }

  path(id, mediaType) {
    if (typeof id !== 'string' || !IMAGE_ID.test(id)) throw new PartnerError('invalid-attachment', '图片标识无效')
    const extension = IMAGE_MEDIA_TYPES[mediaType]
    if (!extension) throw new PartnerError('invalid-attachment', '只支持 PNG、JPEG、WebP 与 GIF 图片')
    return join(this.directory, `${id}.${extension}`)
  }

  // Stores one image given as base64 and returns its reference. The same bytes
  // always yield the same reference, so a resent image is stored once.
  save({ mediaType, data, name = '' }) {
    const bytes = decode(data, '图片')
    if (bytes.length > IMAGE_MAX_BYTES) throw new PartnerError('attachment-too-large', `单张图片不能超过 ${IMAGE_MAX_BYTES / 1024 / 1024} MB`)
    const id = createHash('sha256').update(bytes).digest('hex')
    const path = this.path(id, mediaType)
    this.store(this.directory, path, bytes)
    return { id, mediaType, bytes: bytes.length, name: displayName(name) }
  }

  // A reference to an image already stored here, as sent back by a client;
  // only the hash and type are trusted, the size comes from the file.
  ref({ id, mediaType, name = '' }) {
    return { id, mediaType, bytes: this.statFile(this.path(id, mediaType), '图片').size, name: displayName(name) }
  }

  /** @param {(id: string) => boolean} wanted - which of the stored images and files stay. */
  removeUnless(wanted) {
    for (const directory of [this.directory, this.files]) {
      let names
      try { names = readdirSync(directory) } catch (error) {
        if (isMissing(error)) continue
        throw error
      }
      assertRealDirectory(directory)
      for (const name of names) {
        const id = name.split('.')[0]
        if (IMAGE_ID.test(id) && !wanted(id)) rmSync(join(directory, name), { force: true })
      }
    }
  }

  exists(path) {
    try { return lstatSync(path).isFile() } catch (error) {
      if (isMissing(error)) return false
      throw error
    }
  }

  // Base64 bytes of a stored image.
  read({ id, mediaType }) {
    return this.readBytes(this.path(id, mediaType), '图片').toString('base64')
  }
}
