import { mkdtemp, mkdir, readFile, copyFile, rm, rename, lstat, open } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { pathToFileURL } from 'node:url'
import { LOCAL_RUNTIME, WAKE_ASR_DIRECTORY, WAKE_ASR_ARCHIVE, WAKE_ASR_ARCHIVE_SHA256, WAKE_ASR_HASHES } from '../packages/dsh-call/dsh/local-assets.js'

const execute = promisify(execFile)
const hash = async file => createHash('sha256').update(await readFile(file)).digest('hex')
export async function setupCallDiagnostics({ directory = LOCAL_RUNTIME, archive, vad, run = execute } = {}) {
  const root = resolve(directory)
  await mkdir(root, { recursive: true, mode: 0o700 })
  if ((await lstat(root)).isSymbolicLink()) throw Error('运行时目录不能是符号链接')
  const destination = join(root, WAKE_ASR_DIRECTORY), lockFile = destination + '.lock'
  const lock = await open(lockFile, 'wx', 0o600)
  let temporary, staging, retainRecovery = false
  try {
    temporary = await mkdtemp(join(tmpdir(), 'dsh-transcription-'))
    const packed = archive ? resolve(archive) : join(temporary, 'model.tar.bz2')
    const voiceActivity = vad ? resolve(vad) : join(temporary, 'silero_vad.onnx')
    const download = (name, file) => run('curl', ['--fail', '--location', '--silent', '--show-error', '--max-time', '300', `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${name}`, '--output', file], { timeout: 310000 })
    if (!archive) await download(WAKE_ASR_ARCHIVE + '.tar.bz2', packed)
    if (!vad) await download('silero_vad.onnx', voiceActivity)
    if (await hash(packed) !== WAKE_ASR_ARCHIVE_SHA256 || await hash(voiceActivity) !== WAKE_ASR_HASHES['silero_vad.onnx']) throw Error('转写模型校验失败，未安装')
    await run('tar', ['-xjf', packed, '-C', temporary, ...['model.int8.onnx', 'tokens.txt', 'LICENSE'].map(name => `${WAKE_ASR_ARCHIVE}/${name}`)])
    staging = await mkdtemp(join(root, '.transcription-install-'))
    const next = join(staging, 'next'), previous = join(staging, 'previous')
    await mkdir(next, { mode: 0o700 })
    for (const name of ['model.int8.onnx', 'tokens.txt', 'LICENSE']) await copyFile(join(temporary, WAKE_ASR_ARCHIVE, name), join(next, name))
    await copyFile(voiceActivity, join(next, 'silero_vad.onnx'))
    for (const [name, expected] of Object.entries(WAKE_ASR_HASHES)) if (await hash(join(next, name)) !== expected) throw Error('转写模型文件校验失败，未安装')
    let existed = false
    try {
      const stat = await lstat(destination)
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error('转写模型路径必须为普通目录')
      await rename(destination, previous); existed = true
    } catch (error) { if (error.code !== 'ENOENT') throw error }
    try { await rename(next, destination) }
    catch (error) {
      if (existed) {
        try { await rename(previous, destination) }
        catch (recovery) { retainRecovery = true; throw new AggregateError([error, recovery], '转写模型回滚失败，原模型保留在：' + previous) }
      }
      throw error
    }
    return { directory: destination, files: Object.keys(WAKE_ASR_HASHES) }
  } finally {
    if (staging && !retainRecovery) await rm(staging, { recursive: true, force: true })
    if (temporary) await rm(temporary, { recursive: true, force: true })
    await lock.close(); await rm(lockFile)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const options = {}, args = process.argv.slice(2)
  for (let i = 0; i < args.length; i += 2) {
    if (!['--directory', '--archive', '--vad'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw Error('参数应为 --directory/--archive/--vad 路径')
    options[args[i].slice(2)] = args[i + 1]
  }
  console.log(JSON.stringify(await setupCallDiagnostics(options)))
}
