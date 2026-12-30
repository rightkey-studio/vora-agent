// Offline automated checks for the built-in Vora App @vora/app-win-aigc:
// uv 4-tier discovery + SHA-256 verified download + Windows proxy rules,
// settings with one-time legacy plugin import and safe assetsDir migration,
// real mock Python core lifecycle + lock, request validation, desktop media paths,
// partner tools, and App open/close/reopen lifecycle.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const SCRATCH = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'win-aigc-check-')))
process.env.HOME = SCRATCH
process.env.USERPROFILE = SCRATCH
process.env.DSH_HOME = path.join(SCRATCH, '.dsh')
process.env.VORA_DATA_HOME = path.join(SCRATCH, 'data')
process.env.WIN_AIGC_ENGINE = 'mock'

await import('./check-win-aigc-environment.mjs')

const { CoreProcess } = await import('../packages/app-win-aigc/core-process.js')
const {
  adoptPluginSettings,
  migrateAssetsDir,
  readSettings,
  readStoredSettings,
  validateSettings,
  writeSettings,
} = await import('../packages/app-win-aigc/paths.js')
const { createRpcHandler } = await import('../packages/app-win-aigc/rpc.js')
const { createAssistantTools } = await import('../packages/app-win-aigc/tools.js')
const { createWinAigcApp } = await import('../packages/app-win-aigc/index.mjs')
const { createWinAigc } = await import('../apps/host/win-aigc/index.mjs')
const { appMedia } = await import('../apps/desktop/app-media.mjs')
const {
  downloadUv,
  parseWindowsProxyServer,
  probeUv,
  proxyBypassed,
  resolveProxyFor,
  resolveUv,
} = await import('../packages/app-win-aigc/uv.js')

const WIN_DRIVE_RE = /(?<![A-Za-z0-9_])[A-Za-z]:\\/u
const TINY_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'

// On macOS/Linux CI runners without uv installed, install a lightweight Node-based uv shim in scratch PATH
// speaking the exact /v1/* protocol, ready handshake, exclusive lock, and stdin-EOF shutdown so every Host
// contract still executes end-to-end. On Windows and any machine with uv installed, the real Python core runs.
function installNodeShimUvIfMissing(scratchRoot) {
  if (probeUv({ dataDir: path.join(scratchRoot, 'live-core-data') })) return null
  const binDir = path.join(scratchRoot, 'shim-uv-bin')
  fs.mkdirSync(binDir, { recursive: true })
  const shimPath = path.join(binDir, process.platform === 'win32' ? 'uv.cmd' : 'uv')
  const serverScript = path.join(binDir, 'mock-core-shim.mjs')
  fs.writeFileSync(serverScript, `
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const token = process.env.WIN_AIGC_TOKEN || ''
const dataDir = process.env.WIN_AIGC_DATA_DIR
const assetsDir = process.env.WIN_AIGC_ASSETS_DIR || path.join(dataDir, 'assets')
const venvDir = process.env.UV_PROJECT_ENVIRONMENT || path.join(dataDir, 'runtime', 'venv')
fs.mkdirSync(venvDir, { recursive: true })
fs.mkdirSync(assetsDir, { recursive: true })
const lockPath = path.join(dataDir, '.win-aigc.lock')
try {
  fs.openSync(lockPath, 'wx')
} catch {
  process.stdout.write(JSON.stringify({ type: 'busy', code: 'already_running', message: '本地生成已在另一个窗口运行' }) + '\\n')
  process.exit(2)
}
const stateFile = path.join(dataDir, 'shim-state.json')
const state = fs.existsSync(stateFile)
  ? JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  : { paused: false, jobs: {}, assets: {}, batches: {}, requests: {}, seq: 0 }
const save = () => fs.writeFileSync(stateFile, JSON.stringify(state))
const loras = ['demo.safetensors', 'styles\\\\portrait.safetensors']
state.library ??= loras.map(name => ({ name, tags: [], uses: 0, sample: null, family: null, incompatible: [] }))
const MP4 = Buffer.from('00000018667479706d703432000000006d70343269736f6d000000086d6461740102030405060708090a0b0c0d0e0f10', 'hex')
const WEBP = Buffer.from('524946461800000057454250565038200c0000003001009d012a010001000000', 'hex')
const PNG = Buffer.from('${TINY_PNG_BASE64}', 'base64')

function writeAssetFile(id, kind, bytes) {
  const rel = id + (kind === 'video' ? '.mp4' : '.png')
  const thumbRel = id + '.webp'
  fs.mkdirSync(assetsDir, { recursive: true })
  fs.writeFileSync(path.join(assetsDir, rel), bytes)
  fs.writeFileSync(path.join(assetsDir, thumbRel), WEBP)
  return { rel, thumbRel }
}

const server = http.createServer(async (req, res) => {
  if (req.headers.authorization !== 'Bearer ' + token) {
    res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 'unauthorized', message: '未授权', details: {} }))
    return
  }
  const url = new URL(req.url, 'http://127.0.0.1')
  const chunks = []
  for await (const c of req) chunks.push(c)
  const rawBody = Buffer.concat(chunks)
  const json = (code, obj) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(obj))

  if (url.pathname === '/v1/status') {
    const all = Object.values(state.jobs)
    const count = (s) => all.filter((j) => j.status === s).length
    return json(200, {
      api_version: 'v1', engine_mode: 'mock', paused: state.paused, gpu: null,
      engines: { mock: { engine_id: 'mock', available: true, version: 'mock-1', address: 'in-process', reason_code: 'ok', message: '就绪', details: {} } },
      queue: { paused: state.paused, active_job_id: null, queued: count('queued'), running: count('running'), succeeded: count('succeeded'), failed: count('failed'), canceled: count('canceled') },
    })
  }
  if (url.pathname === '/v1/doctor' && req.method === 'POST') {
    return json(200, { ok: true, checks: [], capabilities: { image: { available: true, reason_code: 'ok' }, video: { available: true, reason_code: 'ok' } } })
  }
  if (url.pathname === '/v1/options') {
    const workflows = [
      { id: 'krea2_turbo', kind: 'image', inputs: [], prompt: { required: true }, params: [] },
      { id: 'krea2_i2i', kind: 'image', inputs: [{ key: 'source', type: 'image', required: true }], prompt: { required: true }, params: [{ key: 'denoise', type: 'number', step: 0.05 }] },
      { id: 'upscale', kind: 'image', inputs: [{ key: 'source', type: 'image', required: true }], prompt: null, params: [{ key: 'scale', type: 'choice', options: [[2, '2 倍'], [4, '4 倍']] }] },
      { id: 'minimax_h3_i2v', kind: 'video', inputs: [{ key: 'frame', type: 'image', required: true }], prompt: { required: true }, params: [] },
    ]
    return json(200, { api_version: 'v1', engines: { mock: { workflows, models: {}, loras } }, workflows, models: {}, loras, lora_info: state.library })
  }
  if (url.pathname === '/v1/loras/update') {
    const { names, patch: { add = [], ...fields } } = JSON.parse(rawBody)
    for (const row of state.library) if (names.includes(row.name)) Object.assign(row, fields, { tags: [...row.tags, ...add] })
    save()
    return json(200, state.library)
  }
  if (url.pathname === '/v1/loras/list') {
    return json(200, { loras, lora_info: state.library, lora_pending: false })
  }
  if (url.pathname === '/v1/queue/pause' && req.method === 'POST') { state.paused = true; save(); return json(200, { paused: true }) }
  if (url.pathname === '/v1/queue/resume' && req.method === 'POST') { state.paused = false; save(); return json(200, { paused: false }) }
  if (url.pathname === '/v1/jobs' && req.method === 'POST') {
    const body = JSON.parse(rawBody.toString('utf8'))
    const kind = body.workflow_id === 'minimax_h3_i2v' ? 'video' : 'image'
    if (body.params.count > (kind === 'image' ? 8 : 1) || (kind === 'video' && !body.inputs.frame)
        || body.params.loras?.some(item => item.name.includes('..'))) {
      return json(400, { code: 'invalid_params', message: '工作流参数无效', details: {} })
    }
    if (state.requests[body.request_id]) {
      const batchId = state.requests[body.request_id]
      return json(200, { batch_id: batchId, deduplicated: true, jobs: state.batches[batchId].map((id) => state.jobs[id]) })
    }
    const batchId = 'bat_' + (++state.seq)
    state.requests[body.request_id] = batchId
    const jobs = []
    for (let i = 0; i < (body.params.count || 1); i++) {
      const id = 'job_' + (++state.seq)
      let assetId = null
      let status = state.paused ? 'queued' : 'succeeded'
      if (!state.paused) {
        assetId = 'ast_' + (++state.seq)
        const files = writeAssetFile(assetId, kind, kind === 'video' ? MP4 : PNG)
        for (const { name, weight } of body.params.loras ?? []) {
          const row = state.library.find(item => item.name === name)
          if (row) Object.assign(row, { strength: weight, uses: row.uses + 1, sample: row.sample ?? assetId })
        }
        state.assets[assetId] = { id: assetId, job_id: id, kind: kind, origin: 'generated', sha256: assetId, width: 768, height: 1344, duration_ms: kind === 'video' ? 4000 : null, has_thumb: true, created_at: Date.now() / 1000, deleted_at: null, prompt: body.prompt, workflow_id: body.workflow_id, inputs: body.inputs, params: body.params, source: body.source, rel: files.rel, thumbRel: files.thumbRel }
      }
      state.jobs[id] = { id, request_id: body.request_id + ':' + i, batch_id: batchId, kind: kind, engine: 'mock', workflow_id: body.workflow_id, prompt: body.prompt, params: body.params, inputs: body.inputs, source: body.source || null, status, progress: status === 'succeeded' ? 100 : 0, engine_ref: null, asset_id: assetId, queue_reason: null, error_code: null, error_detail: null, created_at: Date.now() / 1000, started_at: null, finished_at: null, updated_at: Date.now() / 1000 }
      jobs.push(state.jobs[id])
    }
    state.batches[batchId] = jobs.map((j) => j.id)
    save()
    return json(201, { batch_id: batchId, deduplicated: false, jobs })
  }
  if (url.pathname === '/v1/jobs' && req.method === 'GET') {
    const batchId = url.searchParams.get('batch_id')
    const jobs = Object.values(state.jobs).filter((j) => !batchId || j.batch_id === batchId)
    return json(200, { jobs, server_time: Date.now() / 1000 })
  }
  const mJobCancel = /^\\/v1\\/jobs\\/([^/]+)\\/cancel$/.exec(url.pathname)
  if (mJobCancel && req.method === 'POST') {
    const j = state.jobs[mJobCancel[1]]
    if (!j) return json(404, { code: 'job_not_found', message: '找不到任务', details: {} })
    j.status = 'canceled'; save(); return json(200, { job: j })
  }
  const mJob = /^\\/v1\\/jobs\\/([^/]+)$/.exec(url.pathname)
  if (mJob) {
    const j = state.jobs[mJob[1]]
    if (!j) return json(404, { code: 'job_not_found', message: '找不到任务', details: {} })
    return json(200, { job: j })
  }
  if (url.pathname === '/v1/assets/import' && req.method === 'POST') {
    if (url.searchParams.has('trial')) return json(400, { code: 'invalid_params', message: '试跑已结束，请重新导入', details: {} })
    const id = 'ast_' + (++state.seq)
    const files = writeAssetFile(id, 'image', rawBody)
    const asset = { id, job_id: null, kind: 'image', origin: 'imported', sha256: id, width: 1, height: 1, duration_ms: null, has_thumb: true, created_at: Date.now() / 1000, deleted_at: null, rel: files.rel, thumbRel: files.thumbRel }
    state.assets[id] = asset; save()
    const { rel: _r, thumbRel: _t, ...pub } = asset
    return json(201, { asset: pub })
  }
  if (url.pathname === '/v1/assets' && req.method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim()
    const match = (key, value) => !url.searchParams.has(key) || url.searchParams.get(key) === value
    const items = Object.values(state.assets).reverse()
      .filter(a => match('kind', a.kind) && match('source', a.source?.by) && match('workflow_id', a.workflow_id)
        && (!url.searchParams.has('lora') || a.params?.loras?.some(item => match('lora', item.name)))
        && match('origin', a.origin) && (!q || String(a.prompt || '').includes(q)))
      .slice(0, Number(url.searchParams.get('limit') || 20))
      .map(({ rel: _r, thumbRel: _t, ...pub }) => pub)
    return json(200, { items, next_cursor: null })
  }
  const mMedia = /^\\/v1\\/assets\\/([^/]+)\\/(file|thumb)$/.exec(url.pathname)
  if (mMedia) {
    const a = state.assets[mMedia[1]]
    if (!a) return json(404, { code: 'asset_not_found', message: '找不到成品', details: {} })
    const fp = path.join(assetsDir, mMedia[2] === 'thumb' ? a.thumbRel : a.rel)
    if (!fs.existsSync(fp)) return json(404, { code: 'asset_file_missing', message: '成品文件不存在', details: {} })
    const buf = fs.readFileSync(fp)
    const ct = mMedia[2] === 'thumb' ? 'image/webp' : a.kind === 'video' ? 'video/mp4' : 'image/png'
    const range = req.headers.range
    if (range) {
      const m = /^bytes=(\\d+)-(\\d*)$/.exec(range)
      const start = Number(m[1]), end = m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1
      if (start >= buf.length || end < start) {
        res.writeHead(416, { 'content-range': 'bytes */' + buf.length }).end()
        return
      }
      const slice = buf.subarray(start, end + 1)
      res.writeHead(206, { 'content-type': ct, 'content-length': slice.length, 'accept-ranges': 'bytes', 'content-range': 'bytes ' + start + '-' + end + '/' + buf.length, etag: '"' + a.sha256 + '"' })
      return res.end(req.method === 'HEAD' ? undefined : slice)
    }
    res.writeHead(200, { 'content-type': ct, 'content-length': buf.length, 'accept-ranges': 'bytes', etag: '"' + a.sha256 + '"' })
    return res.end(req.method === 'HEAD' ? undefined : buf)
  }
  return json(404, { code: 'not_found', message: '未找到接口', details: {} })
})

const cleanup = () => { try { fs.unlinkSync(lockPath) } catch {}; server.close(() => process.exit(0)) }
process.stdin.resume()
process.stdin.on('end', cleanup)
process.on('SIGTERM', cleanup)
server.listen(0, '127.0.0.1', () => {
  const port = server.address().port
  process.stdout.write(JSON.stringify({ type: 'ready', url: 'http://127.0.0.1:' + port, port, api_version: 'v1' }) + '\\n')
})
`)
  if (process.platform === 'win32') {
    fs.writeFileSync(shimPath, `@echo off\r\n"${process.execPath}" "${serverScript}"\r\n`)
  } else {
    fs.writeFileSync(shimPath, `#!/bin/sh\nexec "${process.execPath}" "${serverScript}"\n`, { mode: 0o755 })
  }
  process.env.PATH = `${binDir}${path.delimiter}${process.env.PATH ?? ''}`
  return shimPath
}

installNodeShimUvIfMissing(SCRATCH)

function assertLosslessJson(value, label) {
  assert.deepEqual(value, JSON.parse(JSON.stringify(value)), `${label} must be lossless JSON (KB-020)`)
}

function assertNoLeak(value, { forbiddenPaths = [], token = '' } = {}) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value)
  for (const p of forbiddenPaths) {
    assert.ok(!serialized.includes(p), `leaked local path ${p}`)
    assert.ok(!serialized.includes(p.replaceAll('\\', '/')), `leaked normalized path ${p}`)
  }
  assert.equal(WIN_DRIVE_RE.test(serialized), false, `leaked Windows drive path in: ${serialized.slice(0, 300)}`)
  if (token) assert.ok(!serialized.includes(token), 'leaked core bearer token')
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

test.after(() => {
  try { fs.rmSync(SCRATCH, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) } catch {}
})

test('uv 四级探测顺序与 Windows 代理规则', async () => {
  const fakeRoot = path.join(SCRATCH, 'uv-probe')
  const pathDir = path.join(fakeRoot, 'path-bin')
  const localAppData = path.join(fakeRoot, 'localappdata')
  const userHome = path.join(fakeRoot, 'userhome')
  const dataDir = path.join(fakeRoot, 'data')

  const t1 = path.join(pathDir, 'uv.exe')
  const t2 = path.join(localAppData, 'Programs', 'ComfyUI', 'resources', 'uv', 'win', 'uv.exe')
  const t3a = path.join(userHome, '.local', 'bin', 'uv.exe')
  const t3b = path.join(dataDir, 'runtime', 'bin', 'uv.exe')

  const present = new Set([t1, t2, t3a, t3b].map((p) => path.resolve(p).toLowerCase()))
  const exists = (p) => present.has(path.resolve(p).toLowerCase())
  const env = { PATH: pathDir, LOCALAPPDATA: localAppData, USERPROFILE: userHome }

  assert.equal(probeUv({ dataDir, env, platform: 'win32', exists }).source, 'path')
  present.delete(path.resolve(t1).toLowerCase())
  assert.equal(probeUv({ dataDir, env, platform: 'win32', exists }).source, 'comfyui')
  present.delete(path.resolve(t2).toLowerCase())
  assert.equal(probeUv({ dataDir, env, platform: 'win32', exists }).source, 'user-local')
  present.delete(path.resolve(t3a).toLowerCase())
  assert.equal(probeUv({ dataDir, env, platform: 'win32', exists }).source, 'runtime-cache')
  present.delete(path.resolve(t3b).toLowerCase())
  assert.equal(probeUv({ dataDir, env, platform: 'win32', exists }), null)

  // Non-Windows without uv fails loud without downloading
  await assert.rejects(
    resolveUv({ dataDir, env: { PATH: '' }, platform: 'darwin', exists: () => false }),
    (err) => err.code === 'uv_not_found',
  )

  // Proxy parsing & loopback bypass rules (KB-314)
  assert.equal(parseWindowsProxyServer('127.0.0.1:10808', 'https'), 'http://127.0.0.1:10808')
  assert.equal(parseWindowsProxyServer('http=127.0.0.1:8080;https=127.0.0.1:8443', 'https'), 'http://127.0.0.1:8443')
  assert.equal(proxyBypassed('127.0.0.1', []), true)
  assert.equal(proxyBypassed('localhost', []), true)
  assert.equal(proxyBypassed('github.com', ['*.github.com']), true)
  assert.equal(proxyBypassed('intranet', ['<local>']), true)
  assert.equal(proxyBypassed('objects.githubusercontent.com', ['localhost', '<local>']), false)

  const loopbackProxy = await resolveProxyFor(new URL('http://127.0.0.1:8000/status'), {
    env: { HTTP_PROXY: 'http://127.0.0.1:10808', HTTPS_PROXY: 'http://127.0.0.1:10808' },
    platform: 'win32',
    readSystemProxy: async () => ({ url: 'http://127.0.0.1:10808', bypass: [] }),
  })
  assert.equal(loopbackProxy, null, 'loopback must never go through proxy')

  const sysProxy = await resolveProxyFor(new URL('https://github.com/astral-sh/uv'), {
    env: {},
    platform: 'win32',
    readSystemProxy: async () => ({ url: 'http://127.0.0.1:10808', bypass: ['<local>'] }),
  })
  assert.equal(sysProxy?.href, 'http://127.0.0.1:10808/')
})

test('uv 缺失时按 SHA-256 校验下载并拒绝篡改包', async () => {
  const dlRoot = path.join(SCRATCH, 'uv-download')
  const srcDir = path.join(dlRoot, 'src')
  fs.mkdirSync(srcDir, { recursive: true })
  fs.writeFileSync(path.join(srcDir, 'uv.exe'), 'FAKE-UV-BINARY-PAYLOAD')
  const archiveFile = path.join(dlRoot, 'uv-test.tar.gz')
  const tarBin = process.platform === 'win32'
    ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar'
  execFileSync(tarBin, ['-czf', archiveFile, '-C', srcDir, 'uv.exe'], { windowsHide: true })
  const archiveBytes = fs.readFileSync(archiveFile)
  const goodSha = createHash('sha256').update(archiveBytes).digest('hex')

  let corrupt = false
  const server = createServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: '/uv.zip' }).end()
      return
    }
    const body = Buffer.from(archiveBytes)
    if (corrupt) body[body.length - 1] ^= 0xff
    res.writeHead(200, { 'Content-Length': body.length }).end(body)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`

  try {
    // Corrupt archive must be rejected before extraction and leave no uv.exe
    corrupt = true
    const badDataDir = path.join(dlRoot, 'data-bad')
    await assert.rejects(
      downloadUv({
        dataDir: badDataDir,
        platform: 'win32',
        arch: 'x64',
        url: `${origin}/redirect`,
        sha256: goodSha,
      }),
      (err) => err.code === 'uv_checksum_mismatch',
    )
    assert.equal(fs.existsSync(path.join(badDataDir, 'runtime', 'bin', 'uv.exe')), false)

    // Good archive succeeds, caches runtime/bin/uv.exe, and leaves no staging temp files
    corrupt = false
    const goodDataDir = path.join(dlRoot, 'data-good')
    const result = await downloadUv({
      dataDir: goodDataDir,
      platform: 'win32',
      arch: 'x64',
      url: `${origin}/redirect`,
      sha256: goodSha,
    })
    assert.equal(result.source, 'downloaded')
    assert.equal(fs.readFileSync(result.path, 'utf8'), 'FAKE-UV-BINARY-PAYLOAD')
    const binEntries = fs.readdirSync(path.join(goodDataDir, 'runtime', 'bin'))
    assert.deepEqual(binEntries, ['uv.exe'], 'no leftover temp archives or staging folders')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('设置读写、校验、沿用旧插件设置与成品目录安全迁移（拒绝非空/嵌套/软链）', () => {
  const cfgRoot = path.join(SCRATCH, 'cfg-test')
  const cfgData = path.join(cfgRoot, 'win-aigc')
  fs.mkdirSync(cfgRoot, { recursive: true })
  const defaults = readSettings({ dataDir: cfgData })
  assert.equal(defaults.comfyuiUrl, 'http://127.0.0.1:8000')
  assert.equal(defaults.assetsDir, '')
  assert.equal(defaults.effectiveAssetsDir, path.join(cfgData, 'assets'))

  // The earlier plugin's settings are adopted once; later plugin changes no longer apply.
  const legacyTela = path.join(cfgRoot, 'Tela', 'tela.exe')
  fs.writeFileSync(path.join(cfgRoot, 'config.json'), JSON.stringify({ 'win-aigc': { comfyuiUrl: 'http://127.0.0.1:8188', telaBin: legacyTela, other: 'x' } }))
  adoptPluginSettings({ dataHome: cfgRoot, dataDir: cfgData })
  assert.deepEqual(readStoredSettings(cfgData), { comfyuiUrl: 'http://127.0.0.1:8188', comfyuiDir: '', telaBin: legacyTela, telaModelsDir: '', assetsDir: '' })
  fs.writeFileSync(path.join(cfgRoot, 'config.json'), JSON.stringify({ 'win-aigc': { comfyuiUrl: 'http://127.0.0.1:9999' } }))
  adoptPluginSettings({ dataHome: cfgRoot, dataDir: cfgData })
  assert.equal(readSettings({ dataDir: cfgData }).comfyuiUrl, 'http://127.0.0.1:8188')

  // Validation names the field; the default URL is stored as empty so a future default change applies.
  const valid = { comfyuiUrl: 'http://127.0.0.1:8000', comfyuiDir: '~/ComfyUI', telaBin: '', telaModelsDir: '', assetsDir: '' }
  assert.equal(validateSettings(valid).comfyuiUrl, '')
  for (const [values, field] of [
    [{ ...valid, comfyuiUrl: '127.0.0.1:8000' }, 'comfyuiUrl'],
    [{ ...valid, comfyuiUrl: 'file:///etc/passwd' }, 'comfyuiUrl'],
    [{ ...valid, comfyuiUrl: 'http://user:pass@127.0.0.1:8000' }, 'comfyuiUrl'],
    [{ ...valid, telaBin: 'relative\\tela.exe' }, 'telaBin'],
    [{ ...valid, assetsDir: 'x\u0000y' }, 'assetsDir'],
    [{ ...valid, unknown: '' }, 'unknown'],
    [{ ...valid, comfyuiDir: 42 }, 'comfyuiDir'],
  ]) {
    assert.throws(() => validateSettings(values), (err) => err.code === 'invalid_params' && err.details.field === field, field)
  }
  writeSettings(cfgData, validateSettings(valid))
  assert.equal(readSettings({ dataDir: cfgData }).comfyuiDir, path.join(os.homedir(), 'ComfyUI'))
  assert.deepEqual(fs.readdirSync(cfgData).filter((name) => name.endsWith('.tmp')), [], 'atomic write leaves no staging file')

  const src = path.join(cfgRoot, 'assets-a')
  const dst = path.join(cfgRoot, 'assets-b')
  fs.mkdirSync(path.join(src, '2026', '12'), { recursive: true })
  fs.writeFileSync(path.join(src, '2026', '12', 'sample.png'), 'png-bytes')

  // Reject overlapping subdirectory
  assert.throws(() => migrateAssetsDir(src, path.join(src, 'sub')), (err) => err.code === 'invalid_assets_dir')

  // Reject non-empty target
  const nonEmpty = path.join(cfgRoot, 'non-empty')
  fs.mkdirSync(nonEmpty, { recursive: true })
  fs.writeFileSync(path.join(nonEmpty, 'keep.txt'), 'keep')
  assert.throws(() => migrateAssetsDir(src, nonEmpty), (err) => err.code === 'assets_dir_not_empty')
  assert.ok(fs.existsSync(path.join(src, '2026', '12', 'sample.png')), 'source intact after refused migration')

  // Valid migration moves files cleanly
  const moved = migrateAssetsDir(src, dst)
  assert.ok(moved.moved > 0)
  assert.equal(fs.readFileSync(path.join(dst, '2026', '12', 'sample.png'), 'utf8'), 'png-bytes')
})

test('非 Windows 真实模式拒绝启动核心，不抛未捕获异常', async () => {
  const macCore = new CoreProcess({
    dataDir: path.join(SCRATCH, 'mac-core'),
    platform: 'darwin',
    env: { ...process.env, WIN_AIGC_ENGINE: 'real' },
  })
  assert.equal(macCore.isSupportedPlatform(), false)
  macCore.startBackground()
  assert.equal(macCore.child, null)
  await assert.rejects(macCore.ensure(), (err) => err.code === 'unsupported_platform')
  await macCore.dispose()
})

test('读取途中拖动进度或关闭窗口：释放核心连接，不抛未捕获异常', async () => {
  const bytes = Buffer.alloc(1024 * 1024, 42)
  const sockets = new Set()
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': bytes.length })
    res.end(bytes)
  })
  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.on('error', () => {}).once('close', () => sockets.delete(socket))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const core = new CoreProcess({ dataDir: path.join(SCRATCH, 'seek-core') })
  core.ensure = async () => ({ url: `http://127.0.0.1:${server.address().port}`, token: 'test' })
  const host = createWinAigc({ app: { openMedia: (mediaPath, options) => core.openMedia(mediaPath, options) } })
  const open = () => host('win-aigc/media/open', { path: '/win-aigc/media/ast_1234/file' })
  const read = (streamId, signal) => host('win-aigc/media/read', { streamId }, signal)
  try {
    // The test runner fails this test on any exception thrown from a stream event.
    for (const leave of ['abort', 'close', 'closeAll']) {
      for (let round = 0; round < 10; round++) {
        const { streamId } = await open()
        assert.equal((await read(streamId)).done, false)
        // Let the response refill its buffer, so the next read has data queued when the page leaves.
        await delay(3)
        const seeking = new AbortController()
        const pending = read(streamId, seeking.signal).catch((error) => error)
        if (leave === 'abort') seeking.abort()
        else if (leave === 'close') await host('win-aigc/media/close', { streamId })
        else await host.close()
        await pending
        await delay(1)
      }
    }
    for (let wait = 0; sockets.size && wait < 200; wait++) await delay(10)
    assert.equal(sockets.size, 0, 'every abandoned response closes its core connection')

    const { streamId } = await open()
    const chunks = []
    for (let chunk; !(chunk = await read(streamId)).done;) chunks.push(Buffer.from(chunk.data, 'base64'))
    assert.ok(Buffer.concat(chunks).equals(bytes), 'an uninterrupted read is complete')
  } finally {
    await host.close()
    server.closeAllConnections()
    server.close()
  }
})

test('核心启停、双开锁、RPC 校验、媒体同源分段代理与 6 个 Agent 工具', async () => {
  const dataDir = path.join(SCRATCH, 'live-core-data')
  const core = new CoreProcess({ dataDir })
  const rpc = createRpcHandler(core, { get: () => ({}), update: async () => ({}) })
  const tools = createAssistantTools(core)
  // Media crosses the same path as the packaged client: desktop route -> Host streams -> App core.
  const host = createWinAigc({ app: { dispatch: rpc, openMedia: (mediaPath, options) => core.openMedia(mediaPath, options) } })
  const supervisor = { request: (operation, payload, signal) => host(operation, payload, signal ?? new AbortController().signal) }
  const media = (mediaPath, headers = {}) => appMedia(new Request('vora-ui://app' + mediaPath, { headers }), supervisor)
  const byName = new Map(tools.map((t) => [t.name, t]))

  // Management tools are reserved for the UI.
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    [
      'win_aigc_assets',
      'win_aigc_cancel',
      'win_aigc_generate',
      'win_aigc_jobs',
      'win_aigc_options',
      'win_aigc_status',
    ],
  )

  let childPid = null
  let coreToken = ''
  try {
    const child = await core.ensure()
    childPid = child.process.pid
    coreToken = child.token
    assert.ok(child.ready)
    assert.ok(fs.existsSync(path.join(dataDir, 'runtime', 'venv')), 'venv must live under dataDir/runtime/venv')

    const forbiddenPaths = [SCRATCH, dataDir]

    // Second core against same dataDir fails fast with already_running
    const secondCore = new CoreProcess({ dataDir })
    await assert.rejects(secondCore.ensure(), (err) => err.code === 'already_running' && /另一个窗口/.test(err.message))
    await secondCore.dispose()

    // RPC: invalid inputs return structured Chinese errors with details.issues: [] (KB-021)
    for (const [endpoint, payload] of [
      ['status/get', { extra: 1 }],
      ['unknown/op', {}],
      ['workflows/inspect', { name: '输入', path: 'not-a-graph.json' }],
      ['workflows/inspect', { name: '输入', json: '{"nodes":[]}' }],
      ['workflows/inspect', { name: '输入', json: '{"1":{"class_type":"SaveVideo","inputs":{}}}' }],
      ['workflows/edit', { id: 'upscale', hash: 'x' }],
      ['workflows/save', { id: 'abc', fields: { name: '替换', graph_file: '../bad' } }],
      ['workflows/delete', { id: '../private' }],
      ['workflows/undo', { id: 'not_deleted' }],
      ['assets/import', { data: TINY_PNG_BASE64, trial: 'missing_trial' }],
      ['jobs/submit', { request_id: 'r0', kind: 'image', prompt: 'x', count: 1 }],
      ['jobs/submit', { request_id: 'r1', workflow_id: 'krea2_turbo', prompt: 'x', params: { count: 9 } }],
      ['jobs/submit', { request_id: 'r2', workflow_id: 'minimax_h3_i2v', prompt: 'x', params: { count: 2 }, inputs: { frame: 'ast_1234' } }],
      ['jobs/submit', { request_id: 'r3', workflow_id: 'minimax_h3_i2v', prompt: 'x' }],
      ['jobs/submit', { request_id: 'r4', workflow_id: 'krea2_turbo', prompt: 'x', params: { loras: [{ name: '../evil.safetensors', weight: 1 }] } }],
      ['jobs/submit', { request_id: 'r5', workflow_id: 'krea2_turbo', params: { power: NaN } }],
      ['assets/import', { data: TINY_PNG_BASE64, media_type: 'application/octet-stream' }],
      ['assets/get', { id: '../secret' }],
      ['engines/release', { id: 'BAD/ENGINE' }],
      ['models/folder', { engine: 'comfyui', category: '../loras' }],
      ['models/folder', { engine: 'tela', category: 'vae', path: 'D:\\' }],
      ['loras/sample', { name: 'style.safetensors', asset_id: '../secret' }],
      ['loras/update', { names: [], patch: { star: true } }],
      ['loras/update', { names: ['demo.safetensors'], patch: { uses: 10 } }],
      ['loras/update', { names: ['demo.safetensors'], patch: { strength: NaN } }],
      ['loras/update', { names: ['demo.safetensors'], patch: { add: ['x'], drop: ['x'] } }],
      ['loras/reveal', { name: 'bad/../demo.safetensors' }],
      ['loras/list', { refresh: 'yes' }],
    ]) {
      const res = await rpc(endpoint, payload)
      assert.equal(res.ok, false, `${endpoint} should reject invalid payload`)
      assert.deepEqual(res.error.details.issues, [], `${endpoint} must carry details.issues: []`)
      assert.match(res.error.message, /[一-鿿]/u, `${endpoint} error message must be Chinese`)
      assertNoLeak(res, { forbiddenPaths, token: coreToken })
    }

    const lora = { name: 'styles\\portrait.safetensors', weight: 0.8 }
    const batchEdit = { names: ['demo.safetensors', lora.name], patch: { star: true, add: ['人像'] } }
    const updated = await host('win-aigc/loras/update', batchEdit)
    assert.ok(updated.value.length === 2 && updated.value.every(row => row.star && row.tags[0] === '人像'))
    await host('win-aigc/loras/update', { names: [lora.name], patch: { alias: '胶片', note: '私有备注', strength: -2 } })
    const library = (await host('win-aigc/loras/list', { refresh: true })).value
    assert.equal(library.lora_info[1].alias, '胶片')
    assert.equal(library.lora_info[1].strength, -2)
    assert.equal(library.lora_pending, false)
    const submitted = await rpc('jobs/submit', { request_id: 'local_style', workflow_id: 'krea2_turbo', prompt: '山谷', params: { loras: [lora] } })
    assert.deepEqual(submitted.value.jobs[0].params.loras, [lora])

    // Aborted RPC returns aborted envelope with details.issues: []
    const aborted = await rpc('status/get', {}, AbortSignal.abort())
    assert.equal(aborted.ok, false)
    assert.equal(aborted.error.code, 'aborted')
    assert.deepEqual(aborted.error.details.issues, [])

    // Tools E2E: status -> options -> image (2) -> jobs(wait) -> video (1) -> jobs(wait) -> assets -> cancel
    const call = { signal: new AbortController().signal }
    const status = await byName.get('win_aigc_status').execute({ full_check: true }, call)
    assertLosslessJson(status, 'win_aigc_status')
    assertNoLeak(status, { forbiddenPaths, token: coreToken })
    assert.equal(status.ready_for_image, true)
    assert.equal(status.ready_for_video, true)

    const options = await byName.get('win_aigc_options').execute({}, call)
    assertLosslessJson(options, 'win_aigc_options')
    assert.ok(options.lora_info.every(row => !('note' in row) && !('words' in row)))
    assertNoLeak(options, { forbiddenPaths, token: coreToken })
    assert.doesNotMatch(JSON.stringify(options), /"(?:engines|bind|graph|graph_file|required_nodes|required_models|lora_chain|class_type|path)":/u)
    const flow = id => options.workflows.find(w => w.id === id)
    assert.equal(flow('krea2_turbo').prompt.required, true)
    assert.equal(flow('krea2_i2i').params.find(p => p.key === 'denoise').step, 0.05)
    assert.equal(flow('minimax_h3_i2v').inputs[0].key, 'frame')
    assert.equal(flow('upscale').prompt, null)
    assert.equal(flow('upscale').inputs[0].required, true)
    assert.deepEqual(flow('upscale').params[0].options.map(([v]) => v), [2, 4])

    const generate = byName.get('win_aigc_generate')
    assert.deepEqual(Object.keys(generate.parameters.properties).sort(), ['inputs', 'params', 'prompt', 'request_id', 'workflow_id'])
    assert.deepEqual(generate.parameters.required, ['workflow_id'])
    const generateImage = { workflow_id: 'krea2_turbo', prompt: '风景' }
    for (const invalid of [
      { source: { by: 'me' } }, { steps: 8 }, { inputs: { source: '../file' } },
      { params: { count: 9 } }, { params: JSON.parse('{"__proto__": 1}') },
    ]) {
      await assert.rejects(generate.execute({ ...generateImage, ...invalid }, call), err => ['invalid_params', 'bad_request'].includes(err.code))
    }
    await assert.rejects(byName.get('win_aigc_assets').execute({ deleted: 'only' }, call), { code: 'bad_request' })

    const imgSub = await generate.execute({
      prompt: '雨夜街头的女孩',
      workflow_id: 'krea2_turbo', params: { count: 2 },
      request_id: 'req-tool-img-1',
    }, call)
    assertLosslessJson(imgSub, 'win_aigc_generate(image)')
    assertNoLeak(imgSub, { forbiddenPaths, token: coreToken })
    assert.equal(imgSub.jobs.length, 2)
    assert.equal(imgSub.jobs[0].source.by, 'vora')

    // Duplicate request_id is idempotent
    const imgSubDup = await generate.execute({
      prompt: '雨夜街头的女孩',
      workflow_id: 'krea2_turbo', params: { count: 2 },
      request_id: 'req-tool-img-1',
    }, call)
    assert.equal(imgSubDup.deduplicated, true)
    assert.equal(imgSubDup.batch_id, imgSub.batch_id)

    const imgWaited = await byName.get('win_aigc_jobs').execute({
      batch_id: imgSub.batch_id,
      wait_seconds: 10,
    }, call)
    assertLosslessJson(imgWaited, 'win_aigc_jobs(image)')
    assertNoLeak(imgWaited, { forbiddenPaths, token: coreToken })
    assert.equal(imgWaited.all_terminal, true)
    assert.ok(imgWaited.jobs.every((j) => j.status === 'succeeded' && j.asset_id))
    const firstImgAssetId = imgWaited.jobs[0].asset_id
    const used = (await host('win-aigc/loras/list', {})).value.lora_info[1]
    assert.equal(used.uses, 1)
    assert.equal(used.strength, lora.weight)
    assert.equal(used.alias, '胶片')
    assert.equal((await rpc('assets/list', { lora: lora.name })).value.items[0].id, used.sample)

    const vidSub = await generate.execute({
      workflow_id: 'minimax_h3_i2v', inputs: { frame: firstImgAssetId },
      prompt: '镜头缓慢推进，雨滴滑落',
      params: { frames: '97' },
    }, call)
    assertLosslessJson(vidSub, 'win_aigc_generate(video)')
    assertNoLeak(vidSub, { forbiddenPaths, token: coreToken })
    assert.equal(vidSub.jobs.length, 1)
    assert.equal(vidSub.jobs[0].kind, 'video')
    assert.equal(vidSub.jobs[0].source.by, 'vora')

    const vidWaited = await byName.get('win_aigc_jobs').execute({
      job_ids: [vidSub.jobs[0].id],
      wait_seconds: 10,
    }, call)
    assertLosslessJson(vidWaited, 'win_aigc_jobs(video)')
    assert.equal(vidWaited.all_terminal, true)
    assert.equal(vidWaited.jobs[0].status, 'succeeded')
    const vidAssetId = vidWaited.jobs[0].asset_id

    const assets = await byName.get('win_aigc_assets').execute({ query: '雨夜街头' }, call)
    assertLosslessJson(assets, 'win_aigc_assets')
    assertNoLeak(assets, { forbiddenPaths, token: coreToken })
    assert.equal(assets.items.length, 2)

    const latest = await byName.get('win_aigc_assets').execute({ kind: 'image', origin: 'generated', limit: 1 }, call)
    assert.equal(latest.items.length, 1)
    assert.equal(latest.items[0].kind, 'image')
    const inputs = { source: latest.items[0].id }
    const edit = await generate.execute({
      workflow_id: 'krea2_i2i', inputs, prompt: '山谷改成雪景',
      params: { denoise: 0.7, seed: 777, steps: 12, loras: [lora] },
    }, call)
    const jobs = byName.get('win_aigc_jobs')
    const [previous] = (await jobs.execute({ job_ids: [edit.jobs[0].id], wait_seconds: 10 }, call)).jobs
    assert.equal(previous.status, 'succeeded')
    assert.deepEqual(previous.inputs, inputs)
    assert.equal(previous.params.seed, 777)
    assert.deepEqual(previous.params.loras, [lora])
    const changed = await generate.execute({
      workflow_id: previous.workflow_id, inputs: previous.inputs, prompt: previous.prompt,
      params: { ...previous.params, denoise: 0.5 },
    }, call)
    const [next] = (await jobs.execute({ job_ids: [changed.jobs[0].id], wait_seconds: 10 }, call)).jobs
    assert.equal(next.status, 'succeeded')
    assert.notEqual(previous.id, next.id)
    const filtered = await byName.get('win_aigc_assets').execute({ workflow_id: previous.workflow_id, source: 'vora' }, call)
    assert.deepEqual(filtered.items.map(row => row.id), [next.asset_id, previous.asset_id])
    for (const record of [next, filtered.items[0]]) {
      assert.deepEqual(record.params, { ...previous.params, denoise: 0.5 })
      assert.deepEqual(record.inputs, inputs)
      assert.equal(record.prompt, previous.prompt)
      assert.equal(record.workflow_id, previous.workflow_id)
      assert.deepEqual(record.source, { by: 'vora' })
      assertNoLeak(record, { forbiddenPaths, token: coreToken })
    }

    // Pause queue -> submit -> cancel via win_aigc_cancel -> resume
    assert.equal((await rpc('queue/pause', {})).ok, true)
    const queuedSub = await generate.execute({ prompt: '待取消任务', workflow_id: 'krea2_turbo', params: { count: 1 } }, call)
    const canceled = await byName.get('win_aigc_cancel').execute({ job_id: queuedSub.jobs[0].id }, call)
    assertLosslessJson(canceled, 'win_aigc_cancel')
    assert.equal(canceled.job.status, 'canceled')
    assert.equal((await rpc('queue/resume', {})).ok, true)

    // RPC: import binary image, delete, restore, and media proxy Range/same-origin checks
    const imported = await rpc('assets/import', { data: TINY_PNG_BASE64, media_type: 'image/png' })
    assert.equal(imported.ok, true)
    assertNoLeak(imported, { forbiddenPaths, token: coreToken })

    // Unknown paths and malformed ranges never reach the core
    assert.equal((await media(`/win-aigc/media/../etc/passwd`)).status, 403)
    assert.equal((await media(`/win-aigc/media/${vidAssetId}/original`)).status, 403)
    assert.equal((await media(`/win-aigc/media/${vidAssetId}/file`, { Range: 'bytes=abc' })).status, 403)
    assert.equal((await media(`/win-aigc/media/ast_missing_1/file`)).status, 404)

    // Full GET, Range 206, Range 416, thumb, and trashed-asset path
    const fullRes = await media(`/win-aigc/media/${vidAssetId}/file`)
    assert.equal(fullRes.status, 200)
    assert.equal(fullRes.headers.get('content-type'), 'video/mp4')
    assert.equal(fullRes.headers.get('accept-ranges'), 'bytes')
    assert.equal(fullRes.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(fullRes.headers.get('cross-origin-resource-policy'), 'same-origin')
    const fullBytes = Buffer.from(await fullRes.arrayBuffer())
    assert.ok(fullBytes.length > 32)
    assert.equal(Number(fullRes.headers.get('content-length')), fullBytes.length)

    const rangeRes = await media(`/win-aigc/media/${vidAssetId}/file`, { Range: 'bytes=0-15' })
    assert.equal(rangeRes.status, 206)
    assert.equal(rangeRes.headers.get('content-range'), `bytes 0-15/${fullBytes.length}`)
    assert.deepEqual(Buffer.from(await rangeRes.arrayBuffer()), fullBytes.subarray(0, 16))

    const range416 = await media(`/win-aigc/media/${vidAssetId}/file`, { Range: `bytes=${fullBytes.length + 100}-` })
    assert.equal(range416.status, 416)

    const thumbRes = await media(`/win-aigc/media/${vidAssetId}/thumb`)
    assert.equal(thumbRes.status, 200)
    assert.equal(thumbRes.headers.get('content-type'), 'image/webp')

    // An aborted response releases its Host stream instead of holding the core connection.
    const leaving = new AbortController()
    const abortedRes = await appMedia(new Request(`vora-ui://app/win-aigc/media/${vidAssetId}/file`, { signal: leaving.signal }), supervisor)
    leaving.abort()
    await abortedRes.body.cancel().catch(() => {})

    // Changing assetsDir while queue has queued items must refuse and revert
    assert.equal((await rpc('queue/pause', {})).ok, true)
    const blockingJob = await generate.execute({ prompt: '阻塞迁移', workflow_id: 'krea2_turbo', params: { count: 1 } }, call)
    let revertedTo = null
    await assert.rejects(
      core.applySettingsChange(
        { previous: { assetsDir: '' }, value: { assetsDir: path.join(SCRATCH, 'moved-assets') } },
        { revertAssetsDir: (v) => { revertedTo = v } },
      ),
      (err) => err.code === 'queue_not_empty',
    )
    assert.equal(revertedTo, '')
    await byName.get('win_aigc_cancel').execute({ job_id: blockingJob.jobs[0].id }, call)
    assert.equal((await rpc('queue/resume', {})).ok, true)

    // Changing assetsDir when queue is empty migrates files and keeps assets readable after core restart
    const newAssetsDir = path.join(SCRATCH, 'migrated-assets')
    const dynamicCore = new CoreProcess({
      dataDir,
      readConfig: () => ({
        comfyuiUrl: 'http://127.0.0.1:8000',
        comfyuiDir: '',
        telaBin: '',
        telaModelsDir: '',
        assetsDir: newAssetsDir,
        effectiveAssetsDir: newAssetsDir,
      }),
    })
    // Point the running core's readConfig to return newAssetsDir after migration
    core.readConfig = dynamicCore.readConfig
    await core.applySettingsChange({ previous: { assetsDir: '' }, value: { assetsDir: newAssetsDir } })
    const afterMigrate = await media(`/win-aigc/media/${vidAssetId}/file`)
    assert.equal(afterMigrate.status, 200)
    assert.deepEqual(Buffer.from(await afterMigrate.arrayBuffer()), fullBytes)
  } finally {
    await host.close()
    await core.dispose()
  }

  // Verify no orphan Python core process remains after dispose()
  if (childPid) {
    assert.equal(isProcessAlive(childPid), false, `core process ${childPid} must exit cleanly on dispose()`)
  }
})

test('App 打开、保存设置、关闭再打开：工具登记与撤回、设置持久、无双开冲突', async () => {
  const dataHome = path.join(SCRATCH, 'app-lifecycle')
  fs.mkdirSync(dataHome, { recursive: true })

  function open() {
    const provided = { owner: null, tools: null, withdrawn: false }
    const app = createWinAigcApp({
      dataHome,
      capabilities: {
        provideCapabilities(owner, caps) {
          provided.owner = owner
          provided.tools = caps.tools
          return () => { provided.withdrawn = true }
        },
      },
    })
    return { app, provided }
  }

  // macOS without mock: no Agent tools, no core start, the page reports the platform.
  const mac = createWinAigcApp({
    dataHome: path.join(SCRATCH, 'app-mac'),
    platform: 'darwin',
    env: { ...process.env, WIN_AIGC_ENGINE: 'real' },
    capabilities: { provideCapabilities() { throw new Error('macOS must not offer 本地生成 tools') } },
  })
  assert.equal(mac.capabilities.tools.length, 0)
  assert.equal((await mac.dispatch('settings/get', {})).value.supported, false)
  const macStatus = await mac.dispatch('status/get', {})
  assert.equal(macStatus.error.code, 'unsupported_platform')
  await mac.close()

  // Open #1 -> first launch does not start the core until a page operation asks for it
  const first = open()
  assert.equal(first.app.core.child, null, 'a first launch leaves the core stopped')
  assert.equal(first.provided.owner, '本地 AI 创作')
  assert.equal(first.provided.tools.length, process.platform === 'win32' && process.arch === 'x64' ? 9 : 6)
  assert.equal(first.app.dataDir, path.join(dataHome, 'win-aigc'))
  const status1 = await first.app.dispatch('status/get', {})
  assert.equal(status1.ok, true)
  const settings1 = await first.app.dispatch('settings/get', {})
  assert.equal(settings1.value.values.comfyuiUrl, 'http://127.0.0.1:8000')
  assert.equal(settings1.value.defaultAssetsDir, path.join(dataHome, 'win-aigc', 'assets'))
  const rejected = await first.app.dispatch('settings/update', { values: { comfyuiUrl: 'localhost:8000' } })
  assert.equal(rejected.ok, false)
  assert.equal(rejected.error.details.field, 'comfyuiUrl')
  const telaModels = path.join(dataHome, 'models')
  const saved = await first.app.dispatch('settings/update', { values: { comfyuiUrl: 'http://127.0.0.1:8188', telaModelsDir: telaModels } })
  assert.equal(saved.ok, true)
  assert.equal(saved.value.values.comfyuiUrl, 'http://127.0.0.1:8188')
  const partial = await first.app.dispatch('settings/update', { values: { telaModelsDir: telaModels } })
  assert.equal(partial.value.values.comfyuiUrl, 'http://127.0.0.1:8188')
  assert.equal(first.app.core.child?.settings.telaModelsDir, telaModels, 'an engine change restarts the running core with the new value')
  await first.app.close()
  assert.equal(first.provided.withdrawn, true)

  // Open #2 -> the core has run here before, so it resumes at launch; settings persist, no lock conflict
  const second = open()
  assert.ok(second.app.core.starting || second.app.core.child, 'a later launch resumes the core in the background')
  assert.equal((await second.app.dispatch('settings/get', {})).value.values.telaModelsDir, telaModels)
  const status2 = await second.app.dispatch('status/get', {})
  assert.equal(status2.ok, true)
  const toolStatus = await second.provided.tools.find((t) => t.name === 'win_aigc_status').execute({}, { signal: new AbortController().signal })
  assert.equal(toolStatus.ready_for_image, true)
  await second.app.close()
})
