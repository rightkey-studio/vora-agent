/** Transfers, archive checks and ownership records shared by the local creation installers. */
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, createReadStream, createWriteStream, lstatSync, mkdirSync, openSync, readFileSync, readSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { link, lstat, mkdtemp, readdir, rm, rmdir, unlink } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, parse, resolve } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { WinAigcError } from './errors.js'
import { samePath, withWindowsRetry } from './paths.js'
import { extractArchive, httpGet } from './uv.js'

const invalid = () => new WinAigcError('unsafe_path', '请使用本机的普通文件夹，不能使用链接或特殊路径')
const reserved = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu
const safePart = part => part && !/[<>:"|?*\x00-\x1f]|[. ]$/u.test(part) && !reserved.test(part)

/** Validate every existing ancestor before creating descendants, including junctions. */
export function directory(path, create = false) {
  if (typeof path !== 'string' || !isAbsolute(path) || path.length > 4096 || path.includes('\0')) throw invalid()
  let at = parse(path).root
  if (process.platform === 'win32' && !/^[a-z]:[\\/]+$/iu.test(at)) throw invalid()
  for (const part of path.slice(at.length).split(/[\\/]/u).filter(Boolean)) {
    if (!safePart(part)) throw invalid()
    at = join(at, part)
    const info = lstatSync(at, { throwIfNoEntry: false })
    if (info && (!info.isDirectory() || info.isSymbolicLink())) throw invalid()
    if (!info && create) mkdirSync(at, { mode: 0o700 })
  }
  if (create && !samePath(realpathSync.native(at), at)) throw invalid()
  return resolve(at)
}

/** Persist a local JSON record without exposing a partial write to a second window or restart. */
export function saveJson(file, value) {
  directory(dirname(file), true)
  const temp = file + '.' + randomUUID()
  writeFileSync(temp, JSON.stringify(value) + '\n', { flag: 'wx', mode: 0o600, flush: true })
  try {
    withWindowsRetry(() => renameSync(temp, file))
  } finally {
    rmSync(temp, { force: true })
  }
}

export function regular(path) {
  directory(dirname(path))
  const info = lstatSync(path, { throwIfNoEntry: false })
  if (info && (!info.isFile() || info.nlink !== 1)) throw invalid()
  return info
}

export function readJson(file) {
  return regular(file) && JSON.parse(readFileSync(file, 'utf8'))
}

/**
 * Identify existing weights only. Downloads always require the release's full SHA-256.
 * @param {string} path Candidate model file.
 * @param {object} file Catalog entry with the expected size and optional local variant.
 * @param {import('node:fs').Stats} [info] Existing file metadata from the installer's path check.
 * @returns {boolean} Whether the candidate matches a recognized local release.
 */
export function existingModel(path, file, info = lstatSync(path, { throwIfNoEntry: false })) {
  if (!info?.isFile()) return false
  if (info.size === file.bytes) return true
  const variant = file.localVariant
  if (info.size !== variant?.bytes) return false
  const header = Buffer.alloc(variant.headerBytes)
  let fd
  try {
    if (!regular(path)) return false
    fd = openSync(path, 'r')
    return readSync(fd, header) === header.length && createHash('sha256').update(header).digest('hex') === variant.headerSha256
  } catch {
    // An unreadable or replaced file cannot identify this variant.
    return false
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

function validateArchive(names, details) {
  if (!names.length || names.length !== details.length || names.some((name, index) =>
    !/^[-d]/u.test(details[index]) || !name.replace(/[\\/]$/u, '').split(/[\\/]/u).every(safePart))) {
    throw new WinAigcError('unsafe_archive', '压缩包中有越界路径、特殊文件或链接，已停止解压')
  }
}

export async function sha256(path, signal) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path, { signal, highWaterMark: 1024 * 1024 })) hash.update(chunk)
  return hash.digest('hex')
}

/** Resume a single file. A full 200 response restarts the transfer instead of appending it. */
export async function download(file, part, { signal, progress, env }) {
  directory(dirname(part), true)
  let offset = regular(part)?.size ?? 0
  if (offset > file.bytes) throw invalid()
  progress('downloading', offset)
  if (offset < file.bytes) {
    const response = await httpGet(file.url, { signal, offset, env })
    if (response.statusCode === 200) offset = 0
    else if (response.headers['content-range'] !== 'bytes ' + offset + '-' + (file.bytes - 1) + '/' + file.bytes) {
      response.destroy()
      throw new WinAigcError('range_error', '下载来源返回的续传位置不正确，请重试')
    }
    const counter = new Transform({
      transform(chunk, encoding, callback) {
        offset += chunk.length
        if (offset > file.bytes) return callback(new WinAigcError('size_error', '下载内容超出文件大小，请重试'))
        progress('downloading', offset)
        callback(null, chunk)
      },
    })
    const flags = offset ? 'a' : regular(part) ? 'w' : 'wx'
    await pipeline(response, counter, createWriteStream(part, { flags, flush: true }), { signal })
    if (offset !== file.bytes) throw new WinAigcError('incomplete', '下载中断，请继续下载')
  }
  progress('verifying', offset)
  if (await sha256(part, signal) !== file.sha256) {
    await unlink(part)
    throw new WinAigcError('digest_error', '文件校验失败，请重新下载这一项')
  }
}

/** Relocation never removes the only complete copy before recording its replacement. */
export async function relocate(from, to, signal, commit) {
  directory(dirname(to), true)
  if (regular(to)) throw invalid()
  if (regular(from)) {
    try {
      await pipeline(createReadStream(from), createWriteStream(to, { flags: 'wx', flush: true }), { signal })
    } catch (error) {
      if (error.code !== 'EEXIST') await rm(to, { force: true })
      throw error
    }
    commit()
    await unlink(from)
  } else commit()
}

/** Publish only a complete verified file. A concurrently placed user file wins. */
export async function publish(part, target) {
  directory(dirname(target), true)
  if (await finishPublish(part, target)) return
  if (regular(target)) throw new WinAigcError('conflict', '目标位置已有同名文件，请确认后重试')
  await link(part, target)
  await unlink(part)
}

/** A crash between link and unlink leaves exactly these two names for one verified inode. */
export async function finishPublish(part, target) {
  directory(dirname(part))
  directory(dirname(target))
  const [a, b] = [part, target].map(path => lstatSync(path, { bigint: true, throwIfNoEntry: false }))
  if (!a?.isFile() || !b?.isFile() || a.nlink !== 2n || a.dev !== b.dev || a.ino !== b.ino) return false
  await unlink(part)
  return true
}

async function inventory(root, entries, signal, path = '') {
  for (const child of await readdir(join(root, path), { withFileTypes: true })) {
    signal.throwIfAborted()
    const name = join(path, child.name)
    if (child.isDirectory()) await inventory(root, entries, signal, name)
    else if (child.isFile()) {
      const info = await lstat(join(root, name))
      entries.push([name, info.size, info.mtimeMs, info.birthtimeMs])
    } else throw invalid()
  }
}

/** Extract only verified, fixed release archives into a newly allocated private directory. */
export async function unpack(parts, parent, signal) {
  const root = await mkdtemp(join(directory(parent, true), 'vora-'))
  try {
    for (const part of parts) {
      await extractArchive(part, root, { timeout: 15 * 60 * 1000, signal, validate: validateArchive })
    }
    const files = []
    await inventory(root, files, signal)
    return { root, files }
  } catch (error) {
    await rm(root, { recursive: true, force: true, maxRetries: 5 })
    throw error
  }
}

/** Remove only unchanged files from the pre-launch inventory. Keep added files and their parents. */
export async function removeFiles(root, files) {
  root = directory(root)
  if (!/^vora-[a-zA-Z0-9]{6}$/u.test(basename(root))) throw invalid()
  const dirs = new Set([root])
  for (const [relative, size, modified, created] of files) {
    if (!relative.split(/[\\/]/u).every(safePart)) throw invalid()
    const path = join(root, relative)
    const info = regular(path)
    if (!info) continue
    if (info.size !== size || info.mtimeMs !== modified || info.birthtimeMs !== created) continue
    await rm(path, { force: true, maxRetries: 5 })
    const parts = relative.split(/[\\/]/u)
    for (let count = 1; count < parts.length; count++) dirs.add(join(root, ...parts.slice(0, count)))
  }
  for (const path of [...dirs].sort((a, b) => b.length - a.length)) {
    try { await rmdir(path) } catch (error) {
      if (!['ENOTEMPTY', 'ENOENT', 'EEXIST'].includes(error.code)) throw error
    }
  }
}
