import { constants, openSync, closeSync, fstatSync, lstatSync, readFileSync, writeFileSync, fsyncSync, renameSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { ensureOwnedDirectory } from './config.mjs'
import { SocialError } from './social-platforms.mjs'

const FILE = 'dsh-auth-state.json'
const windows = process.platform === 'win32'
const ownedDirectory = stat => stat.isDirectory() && !stat.isSymbolicLink() && (windows || stat.uid === process.getuid())
const privateFile = stat => stat.isFile() && (windows || (stat.uid === process.getuid() && (stat.mode & 0o7777) === 0o600))
const empty = () => ({ version: 1, account: null, confirmedAt: null, pause: null })

function validate(value) {
  const account = value?.account
  const pause = value?.pause
  if (value?.version !== 1 || (account !== null && (!account || typeof account.id !== 'string' || !account.id || account.id.length > 2000 || typeof account.name !== 'string' || account.name.length > 200))
    || (value.confirmedAt !== null && (!Number.isSafeInteger(value.confirmedAt) || value.confirmedAt < 0))
    || (pause !== null && (!pause || !['verification-required', 'restricted', 'rate-limited'].includes(pause.reason) || typeof pause.message !== 'string' || pause.message.length > 500 || (pause.retryAt !== null && (!Number.isSafeInteger(pause.retryAt) || pause.retryAt < 0))))) {
    throw new Error('Invalid authentication state')
  }
  return { version: 1, account: account && { id: account.id, name: account.name }, confirmedAt: value.confirmedAt, pause: pause && { reason: pause.reason, message: pause.message, retryAt: pause.retryAt } }
}

export function loadSessionState(root, platform) {
  let descriptor
  try {
    try {
      const directory = lstatSync(root)
      if (!ownedDirectory(directory)) throw new Error('Unsafe root')
    } catch (error) {
      if (error.code === 'ENOENT') return { hasSavedSession: false, value: empty() }
      throw error
    }
    try {
      const directory = lstatSync(join(root, platform))
      if (!ownedDirectory(directory)) throw new Error('Unsafe profile')
    } catch (error) {
      if (error.code === 'ENOENT') return { hasSavedSession: false, value: empty() }
      throw error
    }
    const path = join(root, platform, FILE)
    try {
      if (windows && !privateFile(lstatSync(path))) throw new Error('Unsafe state file')
      descriptor = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW)
    }
    catch (error) { if (error.code === 'ENOENT') return { hasSavedSession: true, value: empty() }; throw error }
    const stat = fstatSync(descriptor)
    if (!privateFile(stat) || stat.size > 16384) throw new Error('Unsafe state file')
    return { hasSavedSession: true, value: validate(JSON.parse(readFileSync(descriptor, 'utf8'))) }
  } catch {
    throw new SocialError('state-unavailable', '无法安全读取本机登录状态，请检查专用资料目录或清除该平台登录资料')
  } finally { if (descriptor !== undefined) closeSync(descriptor) }
}

export function saveSessionState(root, platform, value) {
  let descriptor, temporary
  try {
    ensureOwnedDirectory(root)
    const directory = ensureOwnedDirectory(join(root, platform))
    const target = join(directory, FILE)
    try { if (!privateFile(lstatSync(target))) throw new Error('Unsafe state file') }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    temporary = join(directory, '.' + FILE + '.' + randomBytes(16).toString('hex'))
    descriptor = openSync(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600)
    writeFileSync(descriptor, JSON.stringify(validate(value)) + '\n')
    fsyncSync(descriptor)
    closeSync(descriptor); descriptor = undefined
    renameSync(temporary, target); temporary = undefined
    if (!windows) {
      descriptor = openSync(directory, constants.O_RDONLY)
      fsyncSync(descriptor)
    }
  } catch {
    throw new SocialError('state-unavailable', '无法保存本机登录状态，读取已暂停，请检查专用资料目录')
  } finally {
    if (descriptor !== undefined) closeSync(descriptor)
    if (temporary) { try { unlinkSync(temporary) } catch {} }
  }
}
