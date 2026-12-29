import { execFile } from 'node:child_process'
import { lstatSync, readdirSync } from 'node:fs'
import { lstat, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { INSTALL_TIMEOUT_MS, parseVersion } from './program-cli.js'
import { downloadRelease, windowsRelease } from './windows-release.js'

const run = promisify(execFile)
const MAX_UNPACKED = 1024 * 1024 * 1024

/** Reject links, alternate streams, device names, escapes and ambiguous Windows names before extraction. */
export function checkArchive(files, listing, binary) {
  let total = 0
  const names = new Set()
  const invalid = () => { throw new Error('安装包目录或文件类型不安全') }
  if (files.length !== listing.length || !files.includes(binary)) invalid()
  for (const [index, file] of files.entries()) {
    const entry = /^([-d])\S+\s+\S+\s+\S+\s+\S+\s+(\d+)\s/.exec(listing[index])
    if (!entry || (entry[1] === 'd') !== file.endsWith('/')) invalid()
    total += Number(entry[2])
    if (total > MAX_UNPACKED) invalid()
    const name = file.replace(/\/$/, '').toLowerCase()
    if (names.has(name)) invalid()
    names.add(name)
    if (name.split('/').some(part => !/^[a-z0-9_.-]+$/.test(part) || part.endsWith('.')
      || /^(con|nul|aux|prn|com\d|lpt\d)(\.|$)/.test(part))) invalid()
  }
}

async function unpack(archive, target, binary, options) {
  const tar = join(options.env.SystemRoot, 'System32', 'tar.exe')
  const list = async flag => (await run(tar, [flag, archive], options)).stdout.trimEnd().split(/\r?\n/)
  checkArchive(await list('-tf'), await list('-tvf'), binary)
  await run(tar, ['-xf', archive, '-C', target, '--no-same-owner', '--no-same-permissions'], options)
  if (binary === 'pi.exe') {
    const pkg = JSON.parse(await readFile(join(target, 'package.json'), 'utf8'))
    if (pkg.name !== '@earendil-works/pi-coding-agent') throw new Error('Pi 安装包名称不匹配')
  }
}

// A release appears in discovery only after the directory rename. The old
// version may still be running, so no executable or directory is replaced.
async function publish(staged, target, signal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted()
    try {
      return await rename(staged, target)
    } catch (error) {
      if (attempt >= 4 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error
      await delay(100 * (attempt + 1), undefined, { signal })
    }
  }
}

async function install({ id, directory, minimum, arch, env, signal, onStep, download }) {
  onStep('检查版本')
  const release = windowsRelease(id, arch, minimum)
  for (const folder of [dirname(directory), directory]) {
    await mkdir(folder, { recursive: true })
    if (!(await lstat(folder)).isDirectory()) throw new Error('安装目录不可用')
  }
  const temp = await mkdtemp(join(directory, '.install-'))
  try {
    const staged = join(temp, 'program')
    await mkdir(staged)
    const executable = join(staged, release.binary)
    const file = id === 'antigravity' ? executable : join(temp, 'release.zip')
    const version = await download({ release, file, env, signal, onStep })
    signal.throwIfAborted()
    onStep('安装中')
    const system = env.SystemRoot ?? env.SYSTEMROOT ?? 'C:\\Windows'
    const options = {
      signal, windowsHide: true, cwd: temp, timeout: 60_000,
      env: { SystemRoot: system, PATH: join(system, 'System32'), TEMP: temp, TMP: temp, HOME: temp, USERPROFILE: temp,
        LOCALAPPDATA: temp, APPDATA: temp, PI_OFFLINE: '1', OPENCODE_DISABLE_AUTOUPDATE: '1' },
    }
    if (file !== executable) await unpack(file, staged, release.binary, options)
    if (!(await lstat(executable)).isFile()) throw new Error('安装包中缺少程序')
    const { stdout } = await run(executable, ['--version'], options)
    if (parseVersion(stdout)?.join('.') !== version) throw new Error('程序与官方版本不匹配')
    await publish(staged, join(directory, `${version}-${basename(temp).slice(-6)}`), signal)
  } finally {
    try {
      await rm(temp, { recursive: true, force: true, maxRetries: 4 })
    } catch (error) {
      // Cleanup can be blocked by antivirus after publication. Never report a committed install as failed.
      console.warn('Windows installer could not remove its staging directory', error.code)
    }
  }
}

function installed(directory, binary) {
  try {
    if (!lstatSync(dirname(directory)).isDirectory() || !lstatSync(directory).isDirectory()) return null
    const versions = readdirSync(directory, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && /^\d+\.\d+\.\d+-[a-zA-Z0-9]{6}$/.test(entry.name))
      .map(entry => entry.name).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    for (const version of versions) {
      const path = join(directory, version, binary)
      if (lstatSync(path, { throwIfNoEntry: false })?.isFile()) return { found: true, path, args: [], managed: true }
    }
  } catch (error) {
    if (!['ENOENT', 'EACCES', 'EPERM', 'ENOTDIR'].includes(error.code)) throw error
  }
  return null
}

/** The local installation belongs to this partner root. Keep an existing external CLI until the user chooses to upgrade. */
export function windowsProgram(kind, { root, env = process.env, arch = process.arch, download = downloadRelease }) {
  const { id, minimum } = kind
  const directory = join(root, 'programs', id)
  const binary = id === 'antigravity' ? 'agy.exe' : `${id}.exe`
  const find = () => installed(directory, binary) ?? kind.find()
  return {
    ...kind,
    find,
    async probe(link) {
      const located = find()
      const missing = { state: 'missing', installable: true, managed: true }
      if (!located.found) return missing
      const state = await kind.probe(link, located)
      if (state.state === 'missing') return missing
      if (state.state === 'outdated') return { state: 'outdated', version: state.version, path: state.path, minimum, installable: true, managed: true }
      return located.managed ? { ...state, managed: true } : state
    },
    run(task, options) {
      if (task === 'login') return kind.run(task, options)
      const abort = new AbortController()
      const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(INSTALL_TIMEOUT_MS)])
      const done = install({ id, directory, minimum, arch, env, download, signal, onStep: options.onStep })
        .then(() => ({ ok: true, message: null, replaced: true }), error => ({
          ok: false, message: abort.signal.aborted ? null : signal.aborted ? '下载或安装超时，请重试'
            : error.code ? `安装失败（${error.code}），请检查网络、磁盘空间和目录权限`
              : error instanceof SyntaxError ? '官方版本信息无法读取，请稍后重试' : error.message,
        }))
      return { done, cancel: () => abort.abort() }
    },
  }
}
