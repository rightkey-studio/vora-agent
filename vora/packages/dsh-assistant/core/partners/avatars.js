import { createHash, randomUUID } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { IMAGE_MAX_BYTES, imageMediaType } from './attachments.js'
import { EVA_PORTRAIT, avatarTone, galleryFace } from './avatar-gallery.js'
import { PartnerError } from './errors.js'
import { assertRealDirectory, isMissing } from './files.js'

export const AVATAR_MEDIA_TYPES = Object.freeze({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' })
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
// The largest picture offered as an avatar, the same as a chat image, so any
// image in the conversation can become one; over AVATAR_MAX_BYTES it is
// shrunk first where the host can (PartnerSettings `fitImage`).
export const AVATAR_SOURCE_MAX_BYTES = IMAGE_MAX_BYTES
const UPLOAD = /^upload:([0-9a-f]{64})\.(png|jpg|webp)$/
const GALLERY = /^gallery:[a-z0-9-]{1,32}$/
const MEDIA_TYPE_OF = Object.fromEntries(Object.entries(AVATAR_MEDIA_TYPES).map(([type, extension]) => [extension, type]))

// The avatar type of these bytes by their signature, or null when they are not PNG, JPEG or WebP.
export function avatarMediaType(bytes) {
  const mediaType = imageMediaType(bytes)
  return AVATAR_MEDIA_TYPES[mediaType] ? mediaType : null
}

// What a profile's `avatar` may hold: nothing (the default look), a picture
// from the client's gallery, or an upload kept in the partner home.
export function assertAvatarValue(value) {
  if (value === '' || GALLERY.test(value) || UPLOAD.test(value)) return value
  throw new PartnerError('invalid-avatar', '头像无效')
}

// The picture a partner uploaded as its avatar lives in its own home under
// avatars/, named by content hash, so it goes when the partner goes. Only the
// current one is kept.
export class PartnerAvatars {
  constructor(home) {
    this.home = home
    this.directory = join(home, 'avatars')
  }

  save({ mediaType, data }) {
    const extension = AVATAR_MEDIA_TYPES[mediaType]
    if (!extension) throw new PartnerError('invalid-avatar', '头像只支持 PNG、JPEG 与 WebP 图片')
    if (typeof data !== 'string' || !data) throw new PartnerError('invalid-avatar', '头像图片为空')
    const bytes = Buffer.from(data, 'base64')
    if (bytes.length === 0 || bytes.toString('base64').replace(/=+$/, '') !== data.replace(/=+$/, '')) throw new PartnerError('invalid-avatar', '头像图片不是有效的 base64')
    if (bytes.length > AVATAR_MAX_BYTES) throw new PartnerError('avatar-too-large', `头像图片不能超过 ${AVATAR_MAX_BYTES / 1024 / 1024} MB`)
    const name = `${createHash('sha256').update(bytes).digest('hex')}.${extension}`
    const path = this.pathFor(name)
    if (!exists(path)) writeAtomic(path, bytes)
    return `upload:${name}`
  }

  // The current avatar as a real picture in avatars/, so a model can look at
  // it with its own image tool: an upload is already there; Vora's portrait and
  // a gallery face are written beside it when asked for (prune clears them
  // with any other non-current file). Null for the placeholder.
  picture(partner) {
    const tone = avatarTone(partner)
    if (tone === 'placeholder') return null
    if (tone === 'upload') {
      const { mediaType } = this.read(partner.avatar)
      return { tone, name: '上传的图片', mediaType, path: join(this.directory, partner.avatar.slice('upload:'.length)) }
    }
    const face = tone === 'gallery' ? galleryFace(partner.avatar.slice('gallery:'.length)) : null
    const { name, mediaType, data } = face ?? { name: 'Vora 的头像', ...EVA_PORTRAIT }
    const bytes = Buffer.from(data, 'base64')
    const path = this.pathFor(`${face?.id ?? 'eva'}.${AVATAR_MEDIA_TYPES[mediaType]}`)
    if (!sameFile(path, bytes)) writeAtomic(path, bytes)
    return { tone, name, mediaType, path }
  }

  pathFor(name) {
    assertRealDirectory(this.home)
    mkdirSync(this.directory, { mode: 0o700, recursive: true })
    assertRealDirectory(this.directory)
    return join(this.directory, name)
  }

  // Base64 bytes of an uploaded avatar; links and hard links are refused like any partner file.
  read(value) {
    const match = UPLOAD.exec(value)
    if (!match) throw new PartnerError('invalid-avatar', '这个头像不是上传的图片')
    assertRealDirectory(this.home)
    let fd
    try { fd = openSync(join(this.directory, `${match[1]}.${match[2]}`), constants.O_RDONLY | constants.O_NOFOLLOW) } catch (error) {
      if (isMissing(error)) throw new PartnerError('not-found', '头像图片已不存在')
      if (error.code === 'ELOOP') throw new PartnerError('unsafe-path', '伙伴目录里的文件不能是链接')
      throw error
    }
    try {
      const stat = fstatSync(fd)
      if (!stat.isFile() || stat.nlink > 1) throw new PartnerError('unsafe-path', '伙伴目录里的图片必须是普通文件')
      return { mediaType: MEDIA_TYPE_OF[match[2]], data: readFileSync(fd).toString('base64') }
    } finally { closeSync(fd) }
  }

  // Removes every upload except the one `current` names.
  prune(current) {
    const keep = UPLOAD.exec(current)?.slice(1).join('.') ?? null
    let names
    try { names = readdirSync(this.directory) } catch (error) {
      if (isMissing(error)) return
      throw error
    }
    for (const name of names) {
      if (name === keep) continue
      const path = join(this.directory, name)
      if (lstatSync(path).isFile()) unlinkSync(path)
    }
  }
}

function writeAtomic(path, bytes) {
  const temp = `${path}.tmp-${process.pid}-${randomUUID()}`
  try {
    writeFileSync(temp, bytes, { mode: 0o600, flag: 'wx' })
    renameSync(temp, path)
  } catch (error) {
    rmSync(temp, { force: true })
    throw error
  }
}

// A regular, unlinked file holding exactly these bytes; anything else is rewritten.
function sameFile(path, bytes) {
  let stat
  try { stat = lstatSync(path) } catch (error) {
    if (isMissing(error)) return false
    throw error
  }
  return stat.isFile() && stat.nlink === 1 && stat.size === bytes.length && readFileSync(path).equals(bytes)
}

function exists(path) {
  try { return lstatSync(path).isFile() } catch (error) {
    if (isMissing(error)) return false
    throw error
  }
}
