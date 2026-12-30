/** Offline installer regressions. The release catalog is never fetched during these tests. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { catalog } from '../packages/app-win-aigc/catalog.js'
import { createEnvironment } from '../packages/app-win-aigc/environment.js'
import { createWinAigcApp } from '../packages/app-win-aigc/index.mjs'
import { directory, download, finishPublish, removeFiles, unpack } from '../packages/app-win-aigc/install-files.js'
import { discover, stopIdle } from '../packages/app-win-aigc/engine-runtime.js'
import { createRpcHandler } from '../packages/app-win-aigc/rpc.js'
import { createAssistantTools } from '../packages/app-win-aigc/tools.js'
import { PartnerConductor } from '../packages/partners/core/engine/conductor.js'
import { PartnerRegistry } from '../packages/partners/core/partners/registry.js'
import { buildTimeline } from '../packages/partners/ui/timeline.js'
import { scriptedEngine } from './partner-scripted-engine.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const scratch = fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(), 'vora-install-')))
const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'
test.after(() => fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 5 }))

test('官方清单锁定下载源、版本和校验值，逐份匹配工作流中的模型路径', () => {
  const source = join(import.meta.dirname, '../packages/app-win-aigc/core/win_aigc/workflows')
  const matched = new Set()
  for (const file of fs.readdirSync(source).filter(f => f.endsWith('.spec.json'))) {
    const spec = JSON.parse(fs.readFileSync(join(source, file), 'utf8'))
    const id = spec.model?.id ?? spec.id
    const required = spec.required_models.map(model => model.target_dir + '/' + model.filename)
    assert.deepEqual(catalog[id].files.map(f => f.target).sort(), required.sort(), spec.id)
    matched.add(id)
  }
  for (const [id, item] of Object.entries(catalog)) {
    if (item.engine) assert.ok(matched.has(id))
    assert.ok(item.version && item.source && item.license && item.terms)
    for (const file of item.files) {
      assert.ok(Number.isSafeInteger(file.bytes) && file.bytes > 0)
      if (item.manual) {
        assert.equal(id, 'upscale')
        assert.equal(file.url, undefined)
      } else {
        assert.match(file.url, /^https:\/\/(?:github\.com\/(?:Comfy-Org|sfumato-ai|GyanD)\/.+\/releases\/download\/|huggingface\.co\/(?:Comfy-Org|sfumato-ai)\/.+\/resolve\/[a-f0-9]{40}\/)/u)
        assert.match(file.sha256, /^[a-f0-9]{64}$/u)
        if (!item.engine) assert.ok(file.expanded > file.bytes)
      }
    }
  }
})

async function listen(t, handle) {
  const server = createServer(handle)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  return 'http://127.0.0.1:' + server.address().port
}

async function wait(service, matches) {
  let state
  for (let i = 0; i < 400; i++) {
    state = await service.request('get')
    if (matches(state)) return state
    await delay(10)
  }
  assert.fail(JSON.stringify({ tasks: state.tasks, status: state.status, error: state.error }))
}

async function start(service) {
  return service.request('start', { revision: (await service.request('get')).revision })
}

function fixture(t, name, options = {}) {
  const dataDir = join(scratch, name)
  const values = { comfyuiDir: '', comfyuiUrl: 'http://127.0.0.1:8000', telaBin: '', telaModelsDir: '', assetsDir: 'preserved' }
  const settings = { get: () => ({ values }), update: patch => Object.assign(values, patch) }
  const open = () => {
    const service = createEnvironment({ dataDir, core: {}, env: {}, settings, platform: 'win32', arch: 'x64', scan: async () => [], ...options })
    t.after(() => service.close())
    return service
  }
  return { service: open(), open, values, dataDir }
}

test('只接受固定步骤，拒绝 URL、命令、未知模型和手动权重，外部安装不能更新或删除', async t => {
  const path = join(scratch, 'existing')
  fs.mkdirSync(path)
  const { service } = fixture(t, 'rpc', { scan: async () => [{ id: 'comfy', path }, { id: 'comfy', path: scratch }] })
  const rpc = createRpcHandler({}, {}, service)
  for (const body of [{ url: 'http://example.com' }, { command: 'echo' }, { ids: ['__proto__'] }, { ids: ['upscale'] }]) {
    assert.equal((await rpc('environment/plan', body)).ok, false)
  }
  assert.equal((await service.request('refresh')).candidates.length, 2)
  await assert.rejects(service.request('use', { id: 'comfy', path: 'another' }))
  assert.equal((await service.request('use', { id: 'comfy', path })).items.comfy.owned, false)
  for (const action of ['remove', 'update', 'launch']) await assert.rejects(service.request(action, { id: 'comfy' }))
  assert.equal(fs.existsSync(path), true)
})

test('仅发现 ComfyUI 地址时，安装模型前必须明确目录', async t => {
  const url = 'http://127.0.0.1:8000'
  const { service, values } = fixture(t, 'url-only', { scan: async () => [{ id: 'comfy', path: url, url }] })
  const initial = await service.request('refresh')
  assert.equal(initial.needsComfyDir, true)
  await assert.rejects(start(service), /安装目录/u)
  values.comfyuiDir = scratch
  const current = await service.request('get')
  assert.equal(current.needsComfyDir, false)
  assert.equal(current.fixedDestination, true)
  assert.equal(current.destination, scratch)
})

test('只认当前 ComfyUI 列出的完整模型，切换地址或清单改变时重新核对下载', async t => {
  const url = 'http://127.0.0.1:8000'
  const names = {}
  for (const item of Object.values(catalog).filter(item => item.engine === 'comfy')) {
    for (const { target } of item.files) {
      const [, category, filename] = target.split('/')
      names[category] ??= []
      names[category].push(filename.toUpperCase())
    }
  }
  const requests = []
  t.mock.method(globalThis, 'fetch', async address => {
    requests.push(address)
    const { pathname } = new URL(address)
    if (pathname === '/system_stats') return Response.json({ system: { comfyui_version: '0.48.0' } })
    return Response.json(names[pathname.split('/').at(-1)])
  })
  const { service, values } = fixture(t, 'server-models', { scan: discover, env: { USERPROFILE: scratch } })
  const initial = await service.request('get')
  assert.equal(requests.filter(r => r.includes('/models/')).length, 4)
  assert.ok(requests.filter(r => r.includes('/models/')).every(r => r.startsWith(url + '/')))
  for (const id of ['krea2_turbo', 'z_image_turbo', 'upscale']) {
    assert.equal(initial.items[id].installed, true)
    assert.equal(initial.items[id].owned, false)
    assert.equal(initial.items[id].path, '')
    await assert.rejects(service.request('remove', { id }), { code: 'external' })
    await assert.rejects(service.request('folder', { id }), { code: 'missing_directory' })
  }
  assert.equal(initial.bytes, 0)
  assert.equal(initial.needsComfyDir, false)
  values.comfyuiUrl = 'http://127.0.0.1:8188'
  assert.equal((await service.request('get')).items.krea2_turbo.installed, false)
  values.comfyuiUrl = url
  const vae = names.vae.shift()
  names.vae.push('other/' + vae)
  const partial = await service.request('refresh')
  assert.equal(partial.items.krea2_turbo.installed, false)
  assert.equal(partial.items.z_image_turbo.installed, true)
  assert.equal(partial.needsComfyDir, true)
  const plan = await service.request('plan', { ids: ['krea2_turbo', 'z_image_turbo'] })
  assert.deepEqual(plan.ids, ['krea2_turbo'])
  names.vae.push(vae)
  await assert.rejects(service.request('start', { revision: plan.revision }), { code: 'stale_plan' })
  assert.deepEqual((await service.request('get')).ids, [])
  names.vae = { error: 'unavailable' }
  assert.equal((await service.request('refresh')).items.z_image_turbo.installed, false)
})

test('ComfyUI 未启动时按配置的共享根目录识别完整文件，同名但大小不符不能算作已下载', async t => {
  const krea = catalog.krea2_turbo
  const products = { ...catalog, krea2_turbo: { ...krea, files: krea.files.map(file => ({ ...file, bytes: 1 })) } }
  const { service, values } = fixture(t, 'shared-root', { products })
  const root = values.comfyuiDir = join(scratch, 'shared')
  for (const file of krea.files) {
    const [, group, name] = file.target.split('/')
    fs.mkdirSync(join(root, group), { recursive: true })
    fs.writeFileSync(join(root, group, name), 'x')
  }
  const found = await service.request('get')
  assert.equal(found.comfy, 'stopped')
  assert.equal(found.items.krea2_turbo.path, root)
  assert.equal(found.items.krea2_turbo.installed, true)
  assert.equal(found.items.krea2_turbo.owned, false)
  assert.equal(found.bytes, 0)
  fs.writeFileSync(join(root, 'vae', 'qwen_image_vae.safetensors'), 'xx')
  assert.equal((await service.request('get')).items.krea2_turbo.installed, false)
  assert.equal(fs.existsSync(join(root, 'models')), false)
})

test('Tela 自动识别按显式配置、PATH、标准目录选择，外部程序不进入安装队列', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }))
  const env = { USERPROFILE: scratch, LOCALAPPDATA: join(scratch, 'local'), PATH: join(scratch, 'path') }
  const standard = join(env.LOCALAPPDATA, 'tela', 'bin')
  fs.mkdirSync(standard, { recursive: true })
  fs.mkdirSync(env.PATH)
  const { service, values } = fixture(t, 'external-tela', { scan: discover, env })
  await service.request('plan', { ids: ['tela'] })
  const bin = join(standard, 'tela.exe')
  fs.writeFileSync(bin, 'existing')
  const found = await service.request('refresh')
  assert.equal(found.items.tela.path, bin)
  assert.equal(found.items.tela.installed, true)
  assert.equal(found.items.tela.owned, false)
  assert.equal(found.bytes, 0)
  assert.deepEqual(found.ids, [])
  assert.equal(values.telaBin, '')
  for (const action of ['update', 'remove']) await assert.rejects(service.request(action, { id: 'tela' }))
  const other = join(env.PATH, 'tela.exe')
  fs.writeFileSync(other, 'other')
  assert.equal((await service.request('refresh')).items.tela.path, other)
  values.telaBin = bin
  assert.equal((await service.request('refresh')).items.tela.path, bin)
  values.telaBin = ''
  fs.unlinkSync(bin)
  fs.unlinkSync(other)
  fs.mkdirSync(bin)
  assert.equal((await service.request('refresh')).items.tela.installed, false)
})

test('macOS 启动忽略 Windows 安装记录，不加写锁或登记安装工具', async t => {
  const dataHome = join(scratch, 'mac')
  const dir = join(dataHome, 'win-aigc')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(join(dir, 'environment.json'), 'invalid')
  const app = createWinAigcApp({ dataHome, platform: 'darwin', env: { WIN_AIGC_ENGINE: 'real' } })
  t.after(() => app.close())
  assert.deepEqual(app.capabilities.tools, [])
  assert.equal((await app.dispatch('environment/get', {})).error.code, 'unsupported_platform')
  assert.equal(fs.existsSync(join(dir, 'environment-lock.sqlite')), false)
})

test('多个宿主先后打开时只允许一个写入，接管后保留原有选择和目录', async t => {
  const { service, open, dataDir } = fixture(t, 'writers')
  const early = open()
  const directory = join(dataDir, 'selected')
  const first = await service.request('plan', { ids: ['tela'], directory })
  const late = open()
  for (const reader of [early, late]) {
    assert.equal((await reader.request('get')).revision, first.revision)
    await assert.rejects(reader.request('plan', { ids: [] }), { code: 'busy' })
  }
  await service.request('plan', { ids: ['comfy'] })
  await service.close()
  const next = await early.request('plan', { autoStart: false })
  assert.deepEqual(next.ids, ['comfy'])
  assert.equal(next.directory, directory)
  assert.equal((await late.request('get')).revision, next.revision)
})

test('暂停时用户补齐的模型优先于残留分片，续传、移除均保留用户文件', async t => {
  const bytes = Buffer.alloc(1024, 42)
  let requests = 0
  const url = await listen(t, (req, res) => {
    requests++
    res.write(bytes.subarray(0, 256))
  })
  const file = { url, target: 'test.safetensors', bytes: bytes.length, sha256: hash(bytes) }
  const products = { ...catalog, minimax_h3: { ...catalog.minimax_h3, files: [file] } }
  const { service, values, dataDir, open } = fixture(t, 'concurrent-file', { products })
  fs.mkdirSync(dataDir, { recursive: true })
  values.telaBin = join(dataDir, 'existing.exe')
  fs.writeFileSync(values.telaBin, 'existing')
  const { destination } = await start(service)
  await wait(service, s => s.tasks[0].done === 256)
  const observer = open()
  await wait(observer, s => s.tasks[0].done === 256)
  await assert.rejects(service.updateSettings({ telaModelsDir: scratch }), { code: 'busy' })
  assert.equal(values.telaModelsDir, '')
  await service.request('pause')
  const path = join(destination, file.target)
  fs.writeFileSync(path, bytes)
  await service.request('resume')
  const done = await wait(service, s => s.status !== 'running')
  assert.equal(done.status, 'completed')
  assert.equal(done.items.minimax_h3.owned, false)
  await assert.rejects(service.request('remove', { id: 'minimax_h3' }), /只能删除/u)
  assert.equal(requests, 1)
  assert.deepEqual(fs.readdirSync(destination), [file.target])
  assert.deepEqual(fs.readFileSync(path), bytes)
})

test('本机兼容权重核对文件大小和头部，只补齐缺少的模型，移除后保留原文件', async t => {
  const header = Buffer.from('known header')
  const local = Buffer.concat([header, Buffer.alloc(16)])
  const bytes = Buffer.from('release')
  const requests = []
  const base = await listen(t, (req, res) => {
    requests.push(req.url)
    res.end(bytes)
  })
  const file = {
    url: base + '/checkpoint', target: 'checkpoint.safetensors', bytes: bytes.length, sha256: hash(bytes),
    localVariant: { bytes: local.length, headerBytes: header.length, headerSha256: hash(header) },
  }
  const other = { url: base + '/vae', target: 'vae.safetensors', bytes: bytes.length, sha256: hash(bytes) }
  const products = { ...catalog, minimax_h3: { ...catalog.minimax_h3, files: [file, other] } }
  const env = { TELA_MODELS: join(scratch, 'existing-variant', 'existing') }
  const { service, values, dataDir } = fixture(t, 'existing-variant', { products, env })
  values.telaBin = join(dataDir, 'tela.exe')
  fs.mkdirSync(env.TELA_MODELS, { recursive: true })
  fs.writeFileSync(values.telaBin, 'existing')
  const path = join(env.TELA_MODELS, file.target)
  fs.writeFileSync(path, local)
  fs.writeFileSync(join(env.TELA_MODELS, other.target), bytes)
  const current = (await service.request('get')).items.minimax_h3
  assert.equal(current.installed, true)
  assert.equal(current.owned, false)
  assert.equal(current.path, env.TELA_MODELS)
  await assert.rejects(service.request('remove', { id: 'minimax_h3' }), /只能删除/u)
  values.telaModelsDir = join(dataDir, 'another')
  assert.equal((await service.request('get')).items.minimax_h3.installed, false)
  values.telaModelsDir = ''
  fs.unlinkSync(join(env.TELA_MODELS, other.target))
  assert.notEqual((await service.request('get')).destination, env.TELA_MODELS)
  values.telaModelsDir = env.TELA_MODELS
  fs.writeFileSync(path, local.subarray(0, -1))
  assert.equal((await service.request('get')).bytes, 2 * bytes.length)
  fs.writeFileSync(path, Buffer.alloc(local.length))
  await start(service)
  assert.match((await wait(service, s => s.status === 'failed')).error, /同名模型/u)
  fs.writeFileSync(path, local)
  assert.equal((await service.request('get')).bytes, bytes.length)
  await service.request('resume')
  const installed = await wait(service, s => s.status === 'completed')
  assert.equal(installed.items.minimax_h3.installed, true)
  assert.deepEqual(requests, ['/vae'])
  await service.request('remove', { id: 'minimax_h3' })
  assert.deepEqual(fs.readFileSync(path), local)
  assert.equal(fs.existsSync(join(values.telaModelsDir, other.target)), false)
})

test('断网、暂停、重开、空间不足和换盘从已写入位置继续，校验失败重试，删除保留已有模型', async t => {
  const bytes = Buffer.alloc(1024 * 32, 0x5a)
  const offsets = []
  let block = true, corrupt = true, room = 1e9
  const base = await listen(t, (req, res) => {
    const offset = +(req.headers.range?.slice(6, -1) || 0)
    offsets.push(offset)
    if (offset) res.writeHead(206, { 'Content-Range': 'bytes ' + offset + '-' + (bytes.length - 1) + '/' + bytes.length })
    if (block) {
      res.write(bytes.subarray(offset, offset + 4096))
      if (offset === 0) setTimeout(() => res.destroy(), 60)
    } else res.end(corrupt ? Buffer.alloc(bytes.length - offset) : bytes.subarray(offset))
  })
  const file = { url: base, target: 'diffusion_models/test.safetensors', bytes: bytes.length, sha256: hash(bytes) }
  const other = { ...file, target: 'vae/existing.safetensors' }
  const products = { ...catalog, minimax_h3: { ...catalog.minimax_h3, files: [file, other] } }
  const { service, open, values, dataDir } = fixture(t, 'resume', { products, space: () => room })
  values.telaBin = join(dataDir, 'tela.exe')
  fs.mkdirSync(dataDir, { recursive: true })
  fs.writeFileSync(values.telaBin, 'existing')
  assert.deepEqual((await service.request('get')).ids, ['minimax_h3'])
  const before = await service.request('get')
  await service.request('plan', { ids: before.ids })
  await assert.rejects(service.request('start', { revision: before.revision }), /重新确认/u)
  await start(service)
  await assert.rejects(start(service))
  await wait(service, s => s.status === 'failed')
  await service.request('resume')
  await wait(service, s => s.tasks[0].done === 8192)
  await service.request('pause')
  await service.close()
  const second = open()
  assert.equal((await second.request('get')).status, 'paused')
  room = 0
  await second.request('resume')
  assert.match((await wait(second, s => s.status === 'failed')).error, /放不下/u)
  const to = join(scratch, 'other-volume')
  const existing = join(to, 'H3', other.target)
  fs.mkdirSync(join(to, 'H3', 'vae'), { recursive: true })
  fs.writeFileSync(existing, bytes)
  room = 1e9
  block = false
  await second.request('plan', { directory: to })
  await second.request('resume')
  assert.match((await wait(second, s => s.status === 'failed')).error, /校验/u)
  assert.equal(fs.existsSync(join(to, 'H3', file.target)), false)
  corrupt = false
  await second.request('resume')
  const done = await wait(second, s => s.status === 'completed')
  assert.equal(done.items.minimax_h3.owned, true)
  assert.deepEqual(offsets, [0, 4096, 8192, 0])
  await second.request('remove', { id: 'minimax_h3' })
  assert.equal(fs.existsSync(join(to, 'H3', file.target)), false)
  assert.equal(fs.existsSync(existing), true)
  assert.equal(values.assetsDir, 'preserved')
})

test('伙伴只能在原会话发卡，拒绝、过期和普通批准都不能安装，页面先装时同卡跟进', async t => {
  const bytes = Buffer.alloc(2048, 42)
  const base = await listen(t, (req, res) => res.write(bytes.subarray(0, 512)))
  const file = { url: base, target: 'test.safetensors', bytes: bytes.length, sha256: hash(bytes) }
  const products = { ...catalog, minimax_h3: { ...catalog.minimax_h3, files: [file] } }
  const directory = join(scratch, 'drive-e')
  let attached = false
  const { service, values, dataDir } = fixture(t, 'guide', { products, listDrives: () => attached ? [{ letter: 'E', directory, free: 1e9 }] : [] })
  fs.mkdirSync(dataDir, { recursive: true })
  values.telaBin = join(dataDir, 'existing.exe')
  fs.writeFileSync(values.telaBin, 'existing')
  const registry = new PartnerRegistry(join(scratch, 'chats'))
  const engine = scriptedEngine()
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ mainRules: 'R' }) })
  t.after(async () => { await conductor.close(); registry.close() })
  conductor.products.provide('本地 AI 创作', { id: 'win-aigc', tools: createAssistantTools({}, service) })
  const { id } = registry.create({ name: 'Vora' }), other = registry.create({ name: '伙伴' })
  const messages = []
  conductor.subscribe(id, event => { if (event.type === 'message') messages.push(event.message) })
  await conductor.send(id, { clientId: 'guide', text: '带我安装' })
  const handle = engine.handles.at(-1)
  const use = (name, args, signal) => handle.spec.tools().find(row => row.name === 'win_aigc_' + name)
    .execute(args, { signal, callId: 'call', turn: () => ({ id: 'turn', inputs: [] }) })
  const getCard = async () => {
    const env = await wait(service, snapshot => snapshot.approval)
    const [ask] = conductor.pendingInteractions(id)
    assert.equal(ask.confirm.id, env.approval)
    assert.equal(ask.confirm.app, 'win-aigc')
    assert.deepEqual(conductor.pendingInteractions(other.id), [])
    return { ask, payload: { id: ask.confirm.id, revision: env.revision } }
  }
  for (const args of [{ ids: ['upscale'] }, { ids: ['other'] }, { ids: [] }, { directory: dataDir }, { url: base }, { command: 'run' }]) {
    await assert.rejects(use('install', args), { code: 'bad_request' })
  }
  await assert.rejects(use('install_control', { action: 'move', drive: 'E:/tmp' }), { code: 'bad_request' })
  await assert.rejects(use('install_control', { action: 'move', drive: 'E' }), { code: 'invalid_drive' })
  attached = true
  await service.request('refresh')
  const move = use('install_control', { action: 'move', drive: 'E' })
  const driveCard = await getCard()
  assert.notEqual((await service.request('get')).directory, directory)
  await service.request('confirm', driveCard.payload)
  await move
  assert.equal((await service.request('get')).directory, directory)
  const first = use('install', {})
  const { ask, payload } = await getCard()
  assert.throws(() => conductor.respond(other.id, ask.id, { decision: 'allow' }), { code: 'not-found' })
  assert.throws(() => conductor.respond(id, ask.id, { decision: 'allow' }), { code: 'invalid-answer' })
  assert.deepEqual((await use('environment', {})).selected, ['minimax_h3'])
  await assert.rejects(use('install', { ids: ['comfy'] }), { code: 'busy' })
  conductor.respond(id, ask.id, { decision: 'reject' })
  await assert.rejects(first, { code: 'rejected' })
  await assert.rejects(service.request('confirm', payload), { code: 'stale_plan' })
  const controller = new AbortController()
  const stopped = use('install', {}, controller.signal)
  const expired = await getCard()
  controller.abort()
  await assert.rejects(stopped, { code: 'interaction-cancelled' })
  await assert.rejects(service.request('confirm', expired.payload), { code: 'stale_plan' })
  const second = use('install', { ids: ['minimax_h3'] })
  const current = await getCard()
  const plan = await service.request('plan', { ids: ['minimax_h3'] })
  await assert.rejects(service.request('confirm', current.payload), { code: 'stale_plan' })
  assert.equal(plan.status, 'idle')
  const approved = { ...current.payload, revision: plan.revision }
  await service.request('confirm', approved)
  await assert.rejects(service.request('confirm', approved), { code: 'stale_plan' })
  assert.equal((await second).status, 'running')
  await wait(service, snapshot => snapshot.tasks[0].done === 512)
  assert.equal((await use('install_control', { action: 'pause' })).status, 'paused')
  const summary = await use('environment', {})
  assert.equal(summary.tasks[0].done, 512)
  assert.ok(!JSON.stringify(summary).includes(dataDir) && !JSON.stringify(summary).includes(base))
  const resume = use('install_control', { action: 'resume' })
  await getCard()
  await service.request('resume')
  assert.equal((await resume).status, 'running')
  await service.request('cancel')
  handle.emit({ type: 'message', role: 'tool_use', clientId: 'use', toolUseId: 'call', content: { name: 'win_aigc_install' } })
  const third = use('install', {})
  const old = await getCard()
  const batch = await start(service)
  assert.equal((await third).status, 'running')
  assert.deepEqual(conductor.pendingInteractions(id), [])
  await assert.rejects(service.request('confirm', old.payload), { code: 'stale_plan' })
  assert.equal(buildTimeline(messages).at(-1).decisions[0].message.content.receipt.batch, batch.batch)
  await service.request('cancel')
})

test('应用退出保留下载，重新打开自动续传，取消只清理本次临时文件', async t => {
  const bytes = Buffer.alloc(2048, 0x61)
  const base = await listen(t, (req, res) => {
    if (req.headers.range) res.writeHead(206, { 'Content-Range': 'bytes 512-2047/2048' })
    res.write(bytes.subarray(0, 512))
  })
  const products = { ...catalog, comfy: { ...catalog.comfy, files: [{ url: base, bytes: bytes.length, sha256: hash(bytes) }] } }
  const { service, open, dataDir } = fixture(t, 'closing', { products })
  await start(service)
  await wait(service, s => s.tasks[0].done === 512)
  await service.close()
  const next = open()
  await wait(next, s => s.tasks[0].done === 1024)
  assert.equal((await next.request('cancel')).status, 'idle')
  assert.deepEqual(fs.readdirSync(join(dataDir, 'engines')), [])
})

test('拒绝不匹配的续传响应、越界压缩包、链接路径和越界删除，恢复发布中断', async t => {
  const base = await listen(t, (req, res) => {
    res.writeHead(206, { 'Content-Range': 'bytes 3-3/4' })
    res.end('a')
  })
  const part = join(scratch, 'transfer.part')
  fs.writeFileSync(part, 'ab')
  const signal = new AbortController().signal
  await assert.rejects(download({ url: base, bytes: 4 }, part, { signal, progress() {} }), /续传位置/u)
  const target = join(scratch, 'verified')
  fs.linkSync(part, target)
  assert.equal(await finishPublish(part, target), true)
  assert.equal(fs.readFileSync(target, 'utf8'), 'ab')
  const root = fs.mkdtempSync(join(scratch, 'vora-'))
  const link = join(root, 'junction')
  const outside = fs.mkdtempSync(join(scratch, 'outside-'))
  fs.symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir')
  try {
    assert.throws(() => directory(join(link, 'outside'), true))
  } finally {
    fs.unlinkSync(link)
  }
  await assert.rejects(removeFiles(root + '/', [['../verified', 2]]))
  const archive = join(scratch, 'bad.tar')
  execFileSync(tar, ['-cf', archive, '-C', root, '../verified'], { windowsHide: true, stdio: 'ignore' })
  await assert.rejects(unpack([archive], scratch, signal), /越界/u)
})

test('Tela 更新启动失败保留旧版，成功后保留用户新增的文件', async t => {
  const bin = join(scratch, 'bin')
  fs.mkdirSync(bin)
  fs.writeFileSync(join(bin, 'tela.exe'), 'fake executable')
  const archive = join(scratch, 'tela.tar')
  execFileSync(tar, ['-cf', archive, '-C', scratch, 'bin'], { windowsHide: true })
  const bytes = fs.readFileSync(archive)
  const url = await listen(t, (req, res) => res.end(bytes))
  const products = { ...catalog, tela: { ...catalog.tela, files: [{ url, bytes: bytes.length, sha256: hash(bytes) }] } }
  let broken = false
  const { service, values, open } = fixture(t, 'updates', { products, verifyTela: () => { if (broken) throw new Error('bad') } })
  await service.request('plan', { ids: ['tela'] })
  await start(service)
  const first = await wait(service, s => s.status === 'completed')
  const original = values.telaBin
  assert.deepEqual(first.ids, ['minimax_h3'])
  const userFile = join(first.items.tela.path, 'mine.txt')
  fs.writeFileSync(userFile, 'mine')
  broken = true
  await service.request('update', { id: 'tela' })
  await wait(service, s => s.status === 'failed')
  assert.equal(values.telaBin, original)
  assert.ok(fs.existsSync(original))
  broken = false
  const shared = join(scratch, 'old-tela-link')
  fs.linkSync(original, shared)
  await service.request('resume')
  assert.match((await wait(service, s => s.status === 'failed')).error, /清理/u)
  assert.notEqual(values.telaBin, original)
  const switched = values.telaBin
  assert.ok(fs.existsSync(original))
  await service.close()
  fs.unlinkSync(shared)
  const next = open()
  await next.request('resume')
  await wait(next, s => s.status === 'completed')
  assert.equal(values.telaBin, switched)
  assert.equal(fs.existsSync(original), false)
  assert.equal(fs.readFileSync(userFile, 'utf8'), 'mine')
})

test('受管 ComfyUI 重开时先通知核心等待，失败明确结束等待，重试切换端口后恢复，关闭自动打开后不启动', async t => {
  const folder = join(scratch, 'comfy-bin')
  fs.mkdirSync(folder)
  fs.writeFileSync(join(folder, 'python.exe'), 'portable')
  const archive = join(scratch, 'portable.tar')
  execFileSync(tar, ['-cf', archive, '-C', folder, 'python.exe'], { windowsHide: true })
  const bytes = fs.readFileSync(archive)
  const url = await listen(t, (req, res) => res.end(bytes))
  const products = { ...catalog, comfy: { ...catalog.comfy, executable: 'python.exe', files: [{ url, bytes: bytes.length, sha256: hash(bytes) }] } }
  let launches = 0
  const launch = async () => {
    if (++launches === 2) throw new Error('driver')
    return { url: 'http://127.0.0.1:' + (8187 + launches), child: new EventEmitter() }
  }
  const { service, open, dataDir, values } = fixture(t, 'comfy-start', { products, launch, core: { hostId: 'desktop' } })
  const signal = () => JSON.parse(fs.readFileSync(join(dataDir, 'comfy-start.json'), 'utf8'))
  await service.request('plan', { ids: ['comfy'] })
  await start(service)
  const first = await wait(service, s => s.status === 'completed')
  assert.deepEqual(first.ids, ['krea2_turbo'])
  await service.close()
  const second = open()
  assert.equal(signal().host, 'desktop')
  assert.ok(signal().until > Date.now())
  await wait(second, s => s.comfy === 'failed')
  assert.match(signal().error, /启动/u)
  await second.request('launch')
  await wait(second, s => s.comfy === 'running')
  assert.equal(values.comfyuiUrl, 'http://127.0.0.1:8190')
  assert.equal(signal().error, '')
  await second.request('plan', { autoStart: false })
  await second.close()
  const third = open()
  assert.equal((await third.request('refresh')).comfy, 'stopped')
  assert.equal(launches, 3)
})

test('只停止自己持有且队列已确认为空的子进程', async t => {
  let queue = { queue_running: [[]], queue_pending: [] }
  const url = await listen(t, (req, res) => res.end(JSON.stringify(queue)))
  const child = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null, kill() { this.emit('exit'); return true } })
  assert.equal(await stopIdle({ child, url }), false)
  queue = {}
  assert.equal(await stopIdle({ child, url }), false)
  queue = { queue_running: [], queue_pending: [] }
  assert.equal(await stopIdle({ child, url }), true)
})
