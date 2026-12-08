import { mkdir, readFile, readdir, stat, writeFile, rename, rm } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolve, join } from 'node:path'
import { LOCAL_SPEECH_ROOT } from '../packages/dsh-call/dsh/local-runtime.js'

const execute = promisify(execFile)
const source = resolve(process.argv[2] || '')
if (!process.argv[2]) throw Error('需要已验证资源目录路径')
const state = JSON.parse(await readFile(join(process.env.HOME, '.dsh-plugins/dsh-call/state.json'), 'utf8').catch(error => { if (error.code === 'ENOENT') return '{"calls":[]}'; throw error }))
if (state.calls.some(call => !['ended', 'failed', 'error'].includes(call.status))) throw Error('请先结束当前通话再准备本地资源')
const destination = LOCAL_SPEECH_ROOT.replace(/\/$/, ''), staging = destination + '.preparing'
if (await stat(destination).catch(() => null)) throw Error('本地资源目录已存在，请核验现有资源')
await mkdir(staging, { recursive: true })
try {
  for (const [from, to] of [['source/VoxWeft-097fb20faee43cec01d300832f21abf3014f84a6/LICENSE', 'licenses/VoxWeft-LICENSE'], ['source/VoxWeft-097fb20faee43cec01d300832f21abf3014f84a6/NOTICE', 'licenses/VoxWeft-NOTICE'], ['runtime/python', 'python'], ['models/asr', 'models/asr'], ['models/sensevoice', 'models/sensevoice'], ['models/qwen', 'models/qwen'], ['models/vox', 'models/vox'], ['models/reference-eva-vivi.wav', 'models/reference-eva-vivi.wav'], ['source/VoxWeft-097fb20faee43cec01d300832f21abf3014f84a6/voxweft', 'source/voxweft']]) {
    await mkdir(join(staging, to, '..'), { recursive: true })
    await execute('/bin/cp', ['-cR', join(source, from), join(staging, to)], { timeout: 120000 })
  }
  const hashes = {}
  async function scan(directory, relative = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name, path = join(directory, entry.name)
      if (entry.isDirectory()) await scan(path, name)
      else if (entry.isFile()) {
        const h = createHash('sha256'); for await (const chunk of createReadStream(path)) h.update(chunk)
        hashes[name] = h.digest('hex')
      }
    }
  }
  await scan(staging)
  await mkdir(join(staging, 'cache'), { recursive: true })
  await writeFile(join(staging, 'ready.json'), JSON.stringify({ version: 1, platform: 'darwin-arm64', source: 'verified-local-components-20261013', hashes }, null, 2) + '\n')
  await rename(staging, destination)
  console.log(JSON.stringify({ prepared: destination, files: Object.keys(hashes).length }))
} catch (error) { await rm(staging, { recursive: true, force: true }); throw error }
