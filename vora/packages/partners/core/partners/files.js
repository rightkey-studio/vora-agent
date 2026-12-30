import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PartnerError } from './errors.js'

export const TEXT_MAX_BYTES = 64 * 1024

export function isMissing(error) {
  return error?.code === 'ENOENT'
}

// A partner's content must be its own regular files: a link planted inside one
// home must not let reads or writes reach another partner's directory. Files
// written here are never hard-linked (writes rename a fresh file into place),
// so a second name means the file is shared with some other path.
export function assertRealDirectory(path) {
  let stat
  try { stat = lstatSync(path) } catch (error) {
    if (isMissing(error)) throw new PartnerError('home-missing', '伙伴目录不存在')
    throw error
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new PartnerError('unsafe-path', '伙伴目录必须是普通目录')
}

/**
 * Open a file without following a final link. Windows has no O_NOFOLLOW.
 * @param {string} path File to open.
 * @param {number} flags Additional open flags.
 * @returns {number} Descriptor owned by the caller.
 */
export function openWithoutLink(path, flags = 0) {
  if (constants.O_NOFOLLOW) return openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | flags)
  const before = lstatSync(path, { bigint: true })
  if (before.isSymbolicLink()) throw new PartnerError('unsafe-path', '文件不能是链接')
  const fd = openSync(path, constants.O_RDONLY | flags)
  try {
    const opened = fstatSync(fd, { bigint: true })
    if (opened.dev !== before.dev || opened.ino !== before.ino) throw new PartnerError('unsafe-path', '打开时文件已被替换')
    return fd
  } catch (error) {
    closeSync(fd)
    throw error
  }
}

export function readOwnedText(path) {
  let fd
  try { fd = openWithoutLink(path) } catch (error) {
    if (isMissing(error)) return null
    if (error.code === 'ELOOP') throw new PartnerError('unsafe-path', '伙伴目录里的文件不能是链接')
    throw error
  }
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile()) throw new PartnerError('unsafe-path', '伙伴目录里的条目必须是普通文件')
    if (stat.nlink > 1) throw new PartnerError('unsafe-path', '伙伴目录里的文件不能与其他路径共用（硬链接）')
    return readFileSync(fd, 'utf8')
  } finally { closeSync(fd) }
}

export function assertTextSize(text, limit = TEXT_MAX_BYTES) {
  if (typeof text !== 'string') throw new PartnerError('invalid-text', '内容必须是文字')
  if (Buffer.byteLength(text, 'utf8') > limit) throw new PartnerError('text-too-large', `内容超过 ${limit} 字节`)
}

// Write a sibling temp file and rename it over the target, so a crash leaves the
// old or the new content and never half a file. Rename replaces a planted link
// itself instead of writing through it.
export function writeTextAtomic(path, text, limit = TEXT_MAX_BYTES) {
  assertTextSize(text, limit)
  const temp = `${path}.tmp-${process.pid}-${randomUUID()}`
  try {
    writeFileSync(temp, text, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    renameSync(temp, path)
  } catch (error) {
    rmSync(temp, { force: true })
    throw error
  }
}
