import { readFile, access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

export const LOCAL_SPEECH_ROOT = fileURLToPath(new URL('../local-voice/runtime/', import.meta.url))
export async function localSpeechResources(root = LOCAL_SPEECH_ROOT) {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') throw Error('本地语音当前需要 Apple Silicon Mac')
  let manifest
  try {
    manifest = JSON.parse(await readFile(join(root, 'ready.json'), 'utf8'))
    if (manifest.version !== 1 || manifest.platform !== 'darwin-arm64') throw Error('version')
    for (const name of ['python/bin/python3', 'models/asr/tokens.txt', 'models/sensevoice/model.int8.onnx', 'models/sensevoice/tokens.txt', 'models/qwen/config.json', 'models/vox/config.json', 'models/reference-eva-vivi.wav']) await access(join(root, name))
  } catch { throw Error('本地语音资源尚未准备完成，请先完成本机资源安装') }
  return { root, manifest, python: join(root, 'python/bin/python3') }
}

export class SpeechWorker {
  constructor(mode, resources, onEvent, onFailure) { Object.assign(this, { mode, resources, onEvent, onFailure }); this.closed = false }
  async start() {
    const { root, python } = this.resources
    const env = { ...process.env, PYTHONNOUSERSITE: '1', PYTHONDONTWRITEBYTECODE: '1', HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', HF_HOME: join(root, 'cache/hf'), XDG_CACHE_HOME: join(root, 'cache'), TOKENIZERS_PARALLELISM: 'false', OMP_NUM_THREADS: '1', VECLIB_MAXIMUM_THREADS: '1' }
    delete env.PYTHONPATH; delete env.PYTHONHOME
    this.process = spawn(python, ['-s', '-u', fileURLToPath(new URL('../local-voice/service/worker.py', import.meta.url)), this.mode, root], { env, stdio: ['pipe', 'pipe', 'pipe'] })
    this.stderr = ''; this.process.stderr.on('data', chunk => { this.stderr = (this.stderr + chunk).slice(-6000) })
    this.lines = createInterface({ input: this.process.stdout })
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { reject(Error('本地语音模型准备超时')); this.stop() }, 120000)
      this.cancelStart = () => { clearTimeout(timer); reject(Error('本地语音准备已取消')) }
      this.process.stdin.on('error', error => { if (!this.closed) this.onFailure(error) })
      const fail = error => { clearTimeout(timer); reject(error); if (!this.closed) this.onFailure(error) }
      this.process.once('error', fail)
      this.process.once('exit', code => { if (!this.closed) fail(Error(`本地语音 ${this.mode} 进程退出：${code} ${this.stderr.slice(-1200)}`)) })
      this.lines.on('line', line => {
        if (this.closed) return
        try {
          if (line.length > 1048576) throw Error('本地语音消息过长')
          const event = JSON.parse(line)
          if (event.type === 'ready') { clearTimeout(timer); this.cancelStart = null; resolve(); return }
          if (event.type === 'error') throw Error(event.message)
          this.onEvent(event)
        } catch (error) { fail(error) }
      })
    })
  }
  send(value) {
    if (this.closed || !this.process?.stdin.writable) throw Error('本地语音进程已关闭')
    if (this.process.stdin.writableLength > 512000) throw Error('本地语音输入积压')
    this.process.stdin.write(JSON.stringify(value) + '\n')
  }
  async stop() {
    if (this.closed) return this.stopping
    this.closed = true; this.cancelStart?.(); this.cancelStart = null; this.lines?.close()
    const child = this.process
    this.stopping = child && child.exitCode === null ? new Promise(resolve => {
      const timer = setTimeout(() => child.kill('SIGKILL'), 2000)
      child.once('exit', () => { clearTimeout(timer); resolve() })
      child.stdin.destroy(); child.kill('SIGTERM')
    }) : Promise.resolve()
    return this.stopping
  }
}
