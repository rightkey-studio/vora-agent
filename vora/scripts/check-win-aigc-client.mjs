/** Exercise the actual renderer and its operations with a deterministic desktop bridge. */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { compileFunction } from 'node:vm'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { catalog } from '../packages/app-win-aigc/catalog.js'
import { licenses, runtimeNotices } from '../packages/app-win-aigc/licenses.js'
import { emptyDraft, restore, savedOf, submission, withLora } from '../apps/client/win-aigc/flows.mjs'
import { ago, matches, sized, sorted } from '../apps/client/win-aigc/loras.mjs'
import { checkSource } from '../independent/client.mjs'

const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
  url: 'http://127.0.0.1:3092/',
  pretendToBeVisual: true,
})
const browserGlobals = [
  'window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement',
  'HTMLButtonElement', 'HTMLVideoElement', 'Element', 'Node', 'NodeFilter', 'DocumentFragment',
  'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'PointerEvent', 'CustomEvent',
  'MutationObserver', 'getComputedStyle', 'localStorage', 'DOMRect', 'Storage', 'File', 'FileReader',
  ...Object.getOwnPropertyNames(dom.window).filter((key) => /^(HTML.*Element|SVG.*Element)$/.test(key)),
]
for (const key of browserGlobals) {
  Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true })
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
globalThis.ResizeObserver = class {
  constructor(report) { this.report = report }
  observe(target) { this.report([{ target, contentRect: target.getBoundingClientRect() }]) }
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = globalThis.ResizeObserver
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 820, CSS: { escape: String, supports: () => false }, matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) })
window.matchMedia = matchMedia
window.CSS = CSS
window.PointerEvent ??= window.MouseEvent
globalThis.PointerEvent = window.PointerEvent
HTMLElement.prototype.scrollTo = function () {}
HTMLElement.prototype.animate = () => ({ finished: Promise.resolve(), cancel() {} })
HTMLMediaElement.prototype.play = async () => {}
HTMLMediaElement.prototype.pause = function () {}
HTMLMediaElement.prototype.load = function () {}
localStorage.winAigcTour = '1'
HTMLElement.prototype.scrollIntoView = function () {}
HTMLElement.prototype.hasPointerCapture = () => false
HTMLElement.prototype.setPointerCapture = function () {}
HTMLElement.prototype.releasePointerCapture = function () {}
HTMLElement.prototype.getBoundingClientRect = function () {
  return { x: 0, y: 0, top: 0, left: 0, right: 1120, bottom: 760, width: 1120, height: 760, toJSON() {} }
}

const require = createRequire(import.meta.url)
const React = require('react')
const { createRoot } = require('react-dom/client')
const { act } = React
const h = React.createElement

const consoleErrors = []
const originalError = console.error
console.error = (...args) => {
  const text = args.map(String).join(' ')
  if (!/not wrapped in act/.test(text)) { consoleErrors.push(text); originalError(...args) }
}

const bundled = await build({
  absWorkingDir: resolve(import.meta.dirname, '..'),
  stdin: {
    contents: `
      export { WinAigc } from '../apps/client/win-aigc/index.jsx'
      export { guideChat } from '../apps/client/win-aigc/install-guide.mjs'
      export { Approval } from '../apps/client/conversation/Approval.jsx'
      export { Decision } from '../apps/client/conversation/Decision.jsx'
      export { UIProvider } from '../packages/ui/index.jsx'`,
    resolveDir: import.meta.dirname,
  },
  bundle: true, format: 'cjs', platform: 'browser', write: false, outdir: 'out',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  jsx: 'automatic', metafile: true, loader: { '.woff2': 'empty', '.ttf': 'empty', '.webp': 'dataurl', '.svg': 'empty', '.png': 'empty', '.mp4': 'empty' },
})
for (const file of Object.keys(bundled.metafile.inputs)) if (file.startsWith('apps/client/win-aigc/') && /\.(mjs|jsx|css)$/.test(file)) {
  checkSource(file, readFileSync(new URL('../' + file, import.meta.url), 'utf8'))
}
const pageCss = ['page', 'environment', 'lora'].map(name => readFileSync(new URL('../apps/client/win-aigc/' + name + '.css', import.meta.url), 'utf8')).join('\n')
const pageCode = bundled.outputFiles.find((file) => file.path.endsWith('.js')).text
assert.match(pageCss, /\.wn-box \{/)
assert.doesNotMatch(pageCss, /--(?:dsw|dsh|sdsh)-/, 'the page reads only Vora tokens')
{
  // A Vora variable read without a fallback must exist in the independent client, or the rule silently drops.
  const defined = new Set(['packages/design-tokens/index.css', 'apps/client/shell.css']
    .flatMap((file) => [...readFileSync(new URL('../' + file, import.meta.url), 'utf8').matchAll(/(--vora-[\w-]+)\s*:/g)].map((m) => m[1])))
  const bare = [...new Set([...pageCss.matchAll(/var\((--vora-[\w-]+)\)/g)].map((m) => m[1]))].filter((name) => !defined.has(name))
  assert.deepEqual(bare, [], 'Vora variables without a fallback must be defined by the client')
}
assert.doesNotMatch(pageCode, /__ModuleLoader__|assistantApps\b|dsh-win-aigc/)
assert.deepEqual(Object.keys(bundled.metafile.inputs).filter(path => path.startsWith('packages/app-win-aigc/')),
  ['packages/app-win-aigc/licenses.js'], 'only public notices enter the renderer')
for (const { files } of Object.values(catalog)) {
  for (const file of files) if (file.url) assert.equal(pageCode.includes(file.url), false)
}
const pageModule = { exports: {} }
compileFunction(pageCode, ['module', 'exports', 'require'])(pageModule, pageModule.exports, require)
const { WinAigc, UIProvider, Approval, Decision, guideChat } = pageModule.exports

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
async function settle(rounds = 5, ms = 0) {
  for (let i = 0; i < rounds; i++) {
    await act(async () => { await tick(ms); await tick(0) })
  }
}

const all = (sel, scope = document) => [...scope.querySelectorAll(sel)]
const textOf = (node) => (node?.textContent || '').replace(/\s+/g, ' ').trim()
const find = (sel, match, scope = document) => {
  const node = all(sel, scope).find((el) => (
    match === undefined
      ? true
      : match instanceof RegExp
        ? match.test(textOf(el))
        : textOf(el) === match
  ))
  assert.ok(node, `missing ${sel} ${match ?? ''}`)
  return node
}
const byLabel = (label, scope = document) => {
  const node = scope.querySelector(`[aria-label="${label}"]`)
  assert.ok(node, `missing aria-label="${label}"`)
  return node
}
async function click(node) {
  await act(async () => { node.click() })
  await settle()
}
async function pointerClick(node) {
  await act(async () => {
    node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }))
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
  })
  await settle()
}
async function typeInto(input, value) {
  const proto = input.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : dom.window.HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value)
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  })
  await settle(2)
}

const workflows = ['krea2_turbo', 'z_image_turbo', 'tela_h3_i2v', 'krea2_i2i', 'upscale'].map(name => {
  const file = new URL('../packages/app-win-aigc/core/win_aigc/workflows/' + name + '.spec.json', import.meta.url)
  return JSON.parse(readFileSync(file))
})
const flow = id => workflows.find(row => row.id === id)
const loras = ['anime_line.safetensors', 'styles\\ink.safetensors', 'other\\watercolor.safetensors']

function makeFakeBackend() {
  const now = Math.floor(Date.now() / 1000)
  const state = {
    unsupportedPlatform: false,
    library: loras.map((name, index) => ({
      name, alias: '', words: '', note: '', tags: [], uses: 0, star: false, incompatible: [],
      ...(index === 0 && { uses: 1, used_at: now - 120, strength: 0.8 }),
      ...(index === 1 && { words: 'ink brush', tags: ['画风'], strength: -0.35 }),
      ...(index === 2 && { family: 'Z-Image', incompatible: ['krea2_turbo'] }),
    })),
    settings: { comfyuiUrl: 'http://127.0.0.1:8000', comfyuiDir: '', telaBin: '', telaModelsDir: '', assetsDir: '' },
    doctorOk: true,
    env: {
      runtime: { state: 'ready' }, directory: 'D:\\Vora', destination: 'D:\\Vora', revision: 'v1', comfy: 'running',
      bytes: 20.6e9, peak: 24e9, remaining: 20e9, free: 44e9, candidates: [], drives: [{ directory: 'E:\\Vora', free: 200e9 }],
      items: Object.fromEntries(Object.entries(catalog).map(([id, { files, ...meta }]) => [id, {
        ...meta, installed: false, owned: false, bytes: files.reduce((sum, file) => sum + file.bytes, 0),
      }])),
      ids: ['comfy', 'krea2_turbo'], status: 'idle', tasks: [],
    },
    videoAvailable: true,
    paused: false,
    calls: [],
    nextJobSeq: 10,
    nextAssetSeq: 10,
    jobs: [
      {
        id: 'job_failed_1',
        request_id: 'req_fail_1',
        batch_id: 'batch_fail_1',
        kind: 'image',
        engine: 'comfyui',
        workflow_id: 'krea2_turbo',
        prompt: '失败重试测试图', params: { ratio: '9:16', steps: 8, cfg: 1.0, seed: 42 },
        inputs: {},
        source: null,
        status: 'failed',
        progress: 0,
        engine_ref: null,
        asset_id: null,
        queue_reason: null,
        error_code: 'job_interrupted',
        error_detail: '生成中断，请点击重试',
        created_at: now - 30,
        started_at: now - 28,
        finished_at: now - 20,
        updated_at: now - 20,
      },
    ],
    assets: [
      {
        id: 'ast_img_1',
        job_id: 'job_done_1',
        kind: 'image',
        origin: 'generated',
        sha256: 'abc1',
        width: 768,
        height: 1344,
        duration_ms: null,
        has_thumb: true,
        prompt: '雨夜街头的赛博女孩',
        workflow_id: 'krea2_turbo',
        engine: 'comfyui',
        inputs: {},
        created_at: now - 120,
        deleted_at: null,
      },
      {
        id: 'ast_vid_1',
        job_id: 'job_done_2',
        kind: 'video',
        origin: 'generated',
        sha256: 'abc2',
        width: 768,
        height: 1344,
        duration_ms: 4042,
        has_thumb: true,
        prompt: '雨滴缓慢落下，镜头推进',
        workflow_id: 'minimax_h3_i2v',
        engine: 'tela',
        inputs: { frame: 'ast_img_1' },
        created_at: now - 60,
        deleted_at: null,
      },
      {
        id: 'ast_trash_1',
        job_id: 'job_done_3',
        kind: 'image',
        origin: 'generated',
        sha256: 'abc3',
        width: 1024,
        height: 1024,
        duration_ms: null,
        has_thumb: true,
        prompt: '已删除的旧作品',
        workflow_id: 'krea2_turbo',
        engine: 'comfyui',
        inputs: {},
        created_at: now - 300,
        deleted_at: now - 10,
      },
    ],
    jobDetails: {
      job_done_1: {
        id: 'job_done_1',
        kind: 'image',
        workflow_id: 'krea2_turbo',
        prompt: '雨夜街头的赛博女孩',
        params: {
          ratio: '9:16',
          steps: 8,
          cfg: 1.0,
          seed: 987654,
          loras: [{ name: 'anime_line.safetensors', weight: 0.8 }],
        },
        started_at: now - 150,
        finished_at: now - 120,
      },
      job_done_2: {
        id: 'job_done_2',
        kind: 'video',
        workflow_id: 'minimax_h3_i2v',
        inputs: { frame: 'ast_img_1' },
        prompt: '雨滴缓慢落下，镜头推进',
        params: {
          ratio: '9:16',
          frames: '97',
          shift: '7/3',
          audio: true,
          seed: 555666,
        },
        started_at: now - 260,
        finished_at: now - 60,
      },
    },
    extraPageAsset: {
      id: 'ast_img_page2',
      job_id: null,
      kind: 'image',
      origin: 'imported',
      sha256: 'abc4',
      width: 1024,
      height: 1024,
      duration_ms: null,
      has_thumb: true,
      prompt: '第二页翻页作品',
      workflow_id: null,
      engine: null,
      inputs: {},
      created_at: now - 500,
      deleted_at: null,
    },
  }

  state.extraPageAsset = { ...state.assets[0], ...state.extraPageAsset, origin: 'generated', workflow_id: workflows[0].id, workflow: workflows[0], params: {} }
  for (const item of state.assets) {
    item.workflow = flow(item.workflow_id)
    item.params = state.jobDetails[item.job_id]?.params ?? {}
    state.jobs.push({ ...item, id: item.job_id, batch_id: item.job_id, status: 'succeeded', asset_id: item.id })
  }
  const rpc = {
    async call(endpoint, payload, signal) {
      assert.ok(payload !== undefined && typeof payload === 'object', `${endpoint} payload must be plain object (KB-313)`)
      state.calls.push({ endpoint, payload: structuredClone(payload), aborted: Boolean(signal?.aborted) })
      if (signal?.aborted) return { ok: false, error: { code: 'aborted', message: 'aborted', details: { domainCode: 'aborted', issues: [] } } }

      if (state.unsupportedPlatform && endpoint !== 'settings/get') {
        return {
          ok: false,
          error: {
            code: 'unsupported_platform',
            message: '本地生成需要 Windows 系统与 NVIDIA 显卡',
            details: { domainCode: 'unsupported_platform', issues: [] },
          },
        }
      }

      switch (endpoint) {
        case 'environment/get':
        case 'environment/refresh':
          if (state.offline) throw new Error('offline')
          return { ok: true, value: state.env }
        case 'environment/plan':
          Object.assign(state.env, payload, { revision: 'v2' })
          if (payload.ids) {
            const selected = new Set(payload.ids)
            for (const id of payload.ids) {
              const engine = state.env.items[id].engine
              if (engine && !state.env.items[engine].installed) selected.add(engine)
            }
            state.env.ids = Object.keys(state.env.items).filter(id => selected.has(id) && !state.env.items[id].installed)
            state.env.bytes = state.env.ids.reduce((sum, id) => sum + state.env.items[id].bytes, 0)
          }
          if (payload.directory) Object.assign(state.env, { destination: payload.directory, remaining: 176e9, free: 200e9 })
          return { ok: true, value: state.env }
        case 'environment/start':
        case 'environment/confirm':
        case 'environment/resume':
        case 'environment/pause':
          state.env.status = endpoint === 'environment/pause' ? 'paused' : 'running'
          state.env.tasks = state.env.ids.map((id, i) => ({ id, state: i ? 'waiting' : state.env.status === 'paused' ? 'paused' : 'downloading', bytes: 100, done: 45 }))
          return { ok: true, value: state.env }
        case 'workflows/inspect':
          return { ok: true, value: { id: 'trial_1', flow: {
            id: 'imported_1', name: payload.name, engine: 'comfyui', kind: 'image', own: true, prompt: null,
            inputs: [{ key: 'source', label: '风景', type: 'image', required: true }],
            params: [{ key: 'radius', label: '半径', type: 'number', min: 1, max: 30, default: 2, step: 1 }],
          }, origin: { source: '加载图像 #1', radius: 'ImageBlur #2' }, models: [] } }
        case 'workflows/trial':
          return { ok: true, value: { status: 'running', progress: null } }
        case 'workflows/status':
          return { ok: true, value: { status: 'succeeded', started_at: now, finished_at: now + 1, asset_id: 'ast_trial' } }
        case 'workflows/close':
          return { ok: true, value: {} }
        case 'status/get': {
          const running = state.jobs.filter((j) => j.status === 'running').length
          const queued = state.jobs.filter((j) => j.status === 'queued').length
          return {
            ok: true,
            value: {
              api_version: 'v1',
              engine_mode: 'real',
              paused: state.paused,
              gpu: state.noGpu ? null : {
                name: 'NVIDIA GeForce RTX 4060 Ti',
                driver_version: '581.80',
                total_mib: 16380,
                used_mib: 2800,
                free_mib: 13580,
                total_gb: 16.0,
                used_gb: 2.73,
                free_gb: 13.26,
              },
              engines: {
                comfyui: {
                  engine_id: 'comfyui',
                  available: state.doctorOk,
                  version: '0.48.0',
                  address: 'http://127.0.0.1:8000',
                  reason_code: state.doctorOk ? 'ok' : 'comfyui_unreachable',
                  message: state.doctorOk ? 'ComfyUI 0.48.0 已连接' : '无法连接 ComfyUI',
                  details: {},
                },
                tela: {
                  engine_id: 'tela',
                  available: state.doctorOk && state.videoAvailable,
                  version: '0.5.21',
                  address: 'local',
                  reason_code: state.videoAvailable ? 'ok' : 'ffmpeg_missing',
                  message: state.videoAvailable ? 'Tela 0.5.21 已就绪' : '缺少 FFmpeg',
                  details: {},
                },
              },
              queue: { paused: state.paused, running, queued },
            },
          }
        }
        case 'doctor/run': {
          if (!state.doctorOk) {
            return {
              ok: true,
              value: {
                ok: false,
                engine_mode: 'real',
                gpu: state.noGpu ? null : { name: 'NVIDIA GeForce RTX 4060 Ti', total_gb: 16.0, free_gb: 13.26 },
                capabilities: {
                  image: { available: false, engine: 'comfyui', reason_code: 'model_missing' },
                  video: { available: false, engine: 'tela', reason_code: 'ffmpeg_missing' },
                },
                checks: [
                  state.noGpu
                    ? { id: 'platform_gpu', status: 'warning', message: '未检测到可用的 NVIDIA 显卡', hint: '建议使用 NVIDIA 显卡和官方驱动，否则可能无法生成' }
                    : { id: 'platform_gpu', name: '系统与显卡', status: 'ok', reason_code: 'ok', message: 'RTX 4060 Ti 16 GB', hint: '', details: {} },
                  {
                    id: 'comfyui_workflows',
                    name: 'ComfyUI 工作流与模型',
                    status: 'blocked',
                    reason_code: 'model_missing',
                    message: '缺少生图模型文件',
                    hint: '请将模型放到对应目录后重新检测',
                    details: {
                      missing: [
                        { filename: 'krea2_turbo_fp8_scaled.safetensors', target_dir: 'models/diffusion_models', message: '缺少 krea2_turbo_fp8_scaled.safetensors' },
                      ],
                    },
                  },
                ],
              },
            }
          }
          return {
            ok: true,
            value: {
              ok: true,
              engine_mode: 'real',
              gpu: { name: 'NVIDIA GeForce RTX 4060 Ti', total_gb: 16.0, free_gb: 13.26 },
              capabilities: {
                image: { available: true, engine: 'comfyui', reason_code: 'ok' },
                video: { available: state.videoAvailable, engine: 'tela', reason_code: state.videoAvailable ? 'ok' : 'ffmpeg_missing' },
              },
              checks: [
                { id: 'platform_gpu', name: '系统与显卡', status: 'ok', reason_code: 'ok', message: 'RTX 4060 Ti', hint: '', details: {} },
                { id: 'comfyui', name: 'ComfyUI 服务', status: 'ok', reason_code: 'ok', message: '已连接', hint: '', details: {} },
                {
                  id: 'tela',
                  name: 'Tela 与 MiniMax-H3 视频环境',
                  status: state.videoAvailable ? 'ok' : 'blocked',
                  reason_code: state.videoAvailable ? 'ok' : 'ffmpeg_missing',
                  message: state.videoAvailable ? '齐全' : '缺少 FFmpeg',
                  hint: state.videoAvailable ? '' : '请安装 FFmpeg',
                  details: {},
                },
              ],
            },
          }
        }
        case 'options/get':
        case 'loras/list':
          return { ok: true, value: {
            ...(endpoint === 'options/get' && { workflows: state.workflows ?? workflows }),
            loras: state.library.map(row => row.name), lora_info: state.library, lora_pending: Boolean(state.pending),
          } }
        case 'loras/update': {
          const { names, patch } = payload
          if (state.editError) return { ok: false, error: { message: state.editError } }
          const { add = [], drop = [], ...values } = patch
          for (const row of state.library) if (names.includes(row.name)) {
            Object.assign(row, values)
            row.tags = [...new Set([...row.tags, ...add])].filter(tag => !drop.includes(tag))
          }
          return { ok: true, value: state.library }
        }
        case 'loras/reveal':
        case 'models/folder':
          return { ok: true, value: { ok: true } }
        case 'batches/list': {
          const batches = new Map()
          for (const job of state.jobs) {
            const id = job.batch_id
            if (!batches.has(id)) batches.set(id, { batch_id: id, jobs: [] })
            batches.get(id).jobs.push({ ...job, workflow: flow(job.workflow_id), asset: state.assets.find(item => item.id === job.asset_id) })
          }
          return { ok: true, value: { batches: [...batches.values()], next_cursor: null, video_timings: {
            local: true, seconds: { 4: { duration: 3.75, sound: 200, silent: 190 }, 8: { duration: 8, sound: 368, silent: 330 } },
          } } }
        }
        case 'jobs/submit': {
          const batchId = 'batch_' + state.nextJobSeq
          const count = payload.params.count || 1
          const created = []
          for (let i = 0; i < count; i++) {
            const id = `job_new_${state.nextJobSeq++}`
            const job = {
              id,
              request_id: `${payload.request_id}:${i}`,
              batch_id: batchId,
              kind: payload.workflow_id === 'minimax_h3_i2v' ? 'video' : 'image',
              engine: payload.workflow_id === 'minimax_h3_i2v' ? 'tela' : 'comfyui',
              workflow_id: payload.workflow_id,
              prompt: payload.prompt,
              params: { ...payload.params, seed: payload.params.seed ?? (1000 + i) },
              inputs: payload.inputs,
              source: payload.source,
              status: i === 0 ? 'running' : 'queued',
              progress: i === 0 ? 42 : 0,
              engine_ref: null,
              asset_id: null,
              queue_reason: i === 0 ? null : '显存不足，需要约 10.0 GB，当前剩余 7.4 GB',
              error_code: null,
              error_detail: null,
              created_at: Math.floor(Date.now() / 1000),
              started_at: i === 0 ? Math.floor(Date.now() / 1000) : null,
              finished_at: null,
              updated_at: Math.floor(Date.now() / 1000),
            }
            created.push(job)
          }
          state.jobs = [...created, ...state.jobs]
          return { ok: true, value: { batch_id: created[0].batch_id, deduplicated: false, jobs: created } }
        }
        case 'jobs/cancel': {
          const target = state.jobs.find((j) => j.id === payload.id)
          assert.ok(target)
          target.status = 'canceled'
          return { ok: true, value: { job: target } }
        }
        case 'jobs/retry': {
          const prev = state.jobs.find((j) => j.id === payload.id)
          assert.ok(prev)
          const retried = {
            ...prev,
            id: `job_retry_${state.nextJobSeq++}`,
            batch_id: 'retry_' + state.nextJobSeq, status: 'queued',
            progress: 0,
            error_code: null,
            error_detail: null,
            queue_reason: null,
            created_at: Math.floor(Date.now() / 1000),
            updated_at: Math.floor(Date.now() / 1000),
          }
          state.jobs = [retried, ...state.jobs]
          return { ok: true, value: { batch_id: retried.batch_id, deduplicated: false, job: retried, jobs: [retried] } }
        }
        case 'queue/pause':
          state.paused = true
          return { ok: true, value: { paused: true } }
        case 'queue/resume':
          state.paused = false
          return { ok: true, value: { paused: false } }
        case 'engines/release':
          return { ok: true, value: { released: true, message: 'ComfyUI 显存已释放，当前剩余 14.1 GB' } }
        case 'assets/list': {
          await tick(10)
          if (signal?.aborted) return { ok: false, error: { code: 'aborted', message: 'aborted', details: { domainCode: 'aborted', issues: [] } } }
          const trash = payload.deleted === 'only'
          if (payload.cursor === 'page_2') {
            return { ok: true, value: { items: [state.extraPageAsset], next_cursor: null } }
          }
          let items = state.assets.filter(item => !payload.origin || payload.origin === item.origin).filter((a) => (trash ? a.deleted_at !== null : a.deleted_at === null))
          if (payload.lora) items = items.filter(item => state.jobDetails[item.job_id]?.params.loras?.some(one => one.name === payload.lora))
          if (payload.kind) items = items.filter((a) => a.kind === payload.kind)
          if (payload.q) items = items.filter((a) => (a.prompt || '').includes(payload.q))
          const nextCursor = (!trash && !payload.kind && !payload.q) ? 'page_2' : null
          return { ok: true, value: { items, next_cursor: nextCursor } }
        }
        case 'assets/get': {
          const asset = state.assets.find((a) => a.id === payload.id) || (state.extraPageAsset.id === payload.id ? state.extraPageAsset : null)
          assert.ok(asset, `asset ${payload.id} not found`)
          return { ok: true, value: { asset, job: asset.job_id ? (state.jobDetails[asset.job_id] ?? null) : null } }
        }
        case 'assets/import': {
          const imported = {
            id: `ast_imp_${state.nextAssetSeq++}`,
            job_id: null,
            kind: 'image',
            origin: 'imported',
            sha256: 'imp1',
            width: 768,
            height: 1344,
            duration_ms: null,
            has_thumb: true,
            prompt: null,
            created_at: Math.floor(Date.now() / 1000),
            deleted_at: null,
          }
          state.assets = [imported, ...state.assets]
          return { ok: true, value: { asset: imported } }
        }
        case 'assets/delete': {
          const asset = state.assets.find((a) => a.id === payload.id)
          assert.ok(asset)
          asset.deleted_at = Math.floor(Date.now() / 1000)
          return { ok: true, value: { asset } }
        }
        case 'assets/restore': {
          const asset = state.assets.find((a) => a.id === payload.id)
          assert.ok(asset)
          asset.deleted_at = null
          return { ok: true, value: { asset } }
        }
        case 'settings/get':
          return { ok: true, value: { supported: !state.unsupportedPlatform, values: { ...state.settings }, defaultAssetsDir: 'C:\\Vora\\win-aigc\\assets' } }
        case 'settings/update':
          if (payload.values.comfyuiUrl && !/^https?:\/\//.test(payload.values.comfyuiUrl)) {
            return { ok: false, error: { code: 'invalid_params', message: '请填写以 http:// 开头的 ComfyUI 地址', details: { domainCode: 'invalid_params', issues: [], field: 'comfyuiUrl' } } }
          }
          Object.assign(state.settings, payload.values)
          return { ok: true, value: { values: { ...state.settings }, defaultAssetsDir: 'C:\\Vora\\win-aigc\\assets' } }
        case 'assets/reveal':
          return { ok: true, value: { ok: true, asset_id: payload.id } }
        default:
          throw new Error(`unexpected endpoint ${endpoint}`)
      }
    },
  }
  return { state, rpc }
}

const root = createRoot(document.getElementById('app'))
let key = 0
const button = (label, scope = document) => find('button[aria-label="' + label + '"]', undefined, scope)
const chip = name => find('button[aria-label^="' + name + '"]')
const tap = (name, scope) => pointerClick(button(name, scope))
const press = (name, scope) => pointerClick(find('button', name, scope))
async function mount(config = {}) {
  const backend = makeFakeBackend()
  Object.assign(backend.state, config)
  config.prepare?.(backend.state.env)
  const pending = new Map()
  window.vora = { async request(method, payload, id) {
    if (method === 'desktop/cancel') return pending.get(payload.id)?.abort()
    if (method === 'desktop/openExternal') {
      backend.state.calls.push({ endpoint: method, payload })
      if (backend.state.offline) throw new Error('browser unavailable')
      return true
    }
    const abort = new AbortController()
    pending.set(id, abort)
    try { return structuredClone(await backend.rpc.call(method.split('/').slice(1).join('/'), structuredClone(payload), abort.signal)) }
    finally { pending.delete(id) }
  } }
  await act(async () => root.render(h(UIProvider, { key: ++key }, h('section', { className: 'board-frame' }, h(WinAigc)))))
  await settle(4, 6)
  return backend.state
}
const last = (state, endpoint) => state.calls.findLast(row => row.endpoint === endpoint)?.payload
async function esc(node) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
  await act(async () => { node.dispatchEvent(event) })
  await settle()
  return event.defaultPrevented
}

{
  const response = {
    'partners/list': { partners: [{ id: 'vora', kind: 'default' }] },
    'partners/apps': { apps: [{ id: 'win-aigc', enabled: true }] },
    'partners/model': { route: {}, catalog: {} },
  }
  const read = operation => response[operation]
  assert.equal(await guideChat(read), null)
  response['partners/model'].catalog.fallback = { model: 'offline' }
  assert.equal(await guideChat(read), 'vora')
  response['partners/apps'].apps[0].enabled = false
  assert.equal(await guideChat(read), null)
  const state = await mount({ prepare(env) { env.approval = 'live' } })
  const render = async child => {
    await act(async () => root.render(h(UIProvider, { key: ++key }, child)))
    await settle()
  }
  const ask = id => render(h(Approval, { own: name => name,
    interaction: { kind: 'approval', id: 'host:one', confirm: { app: 'win-aigc', id, action: 'install' } } }))
  await ask('obsolete')
  assert.equal(document.getElementById('allow'), null)
  await ask('live')
  assert.match(textOf(find('#approval')), /Krea 2 社区许可/)
  await click(byLabel('ComfyUI'))
  assert.equal(find('#allow').disabled, true)
  await click(byLabel('Tela'))
  assert.deepEqual(state.env.ids, ['tela', 'minimax_h3'])
  assert.match(textOf(find('#approval')), /GitHub.*Hugging Face/)
  await press(/^同意并安装/)
  assert.deepEqual(last(state, 'environment/confirm'), { revision: 'v2', id: 'live' })
  assert.equal(last(state, 'environment/start'), undefined)
  state.env.batch = 'batch'
  const receipt = batch => render(h(Decision, { item: { kind: 'approval', message: {
    content: { outcome: 'allowed', receipt: { app: 'win-aigc', batch } },
  } } }))
  await receipt('batch')
  assert.match(textOf(find('.we-steps')), /正在下载/)
  assert.equal(all('button').length, 0)
  state.env.tasks[0].state = 'done'
  await receipt('batch')
  assert.match(textOf(find('.we-card')), /还差视频模型/)
  await receipt('older')
  assert.equal(all('.we-steps,button').length, 0)
  state.jobs = []
  state.doctorOk = false
  Object.assign(state.env, { comfy: 'missing', tasks: [], status: 'idle' })
  const guide = () => assert.fail('opening the page cannot send a message')
  await render(h(WinAigc, { guide, talk() {} }))
  assert.ok(find('button', '让 Vora 带我装'))
  await render(h(WinAigc, { guide, talk: null }))
  assert.doesNotMatch(textOf(find('.we-ways')), /让 Vora/)
  assert.match(textOf(find('.we-ways')), /^安装，/)
}
{
  const state = await mount({ unsupportedPlatform: true })
  assert.match(textOf(document.body), /只能在 Windows 上用/)
  assert.match(textOf(document.body), /Mac 上可以用画布/)
  assert.ok(!document.querySelector('.wn-box, .wn-views, .wn-state'))
  assert.deepEqual(state.calls.map(row => row.endpoint), ['settings/get'])
}
{
  const state = await mount({ offline: true, doctorOk: false, jobs: [] })
  assert.match(textOf(find('.wn-problem')), /无法连接本地生成/)
  const trigger = button('重要提示')
  assert.ok(trigger.nextElementSibling.contains(chip('环境')))
  await act(async () => trigger.focus())
  await pointerClick(trigger)
  const dialog = find('[role=dialog]', /重要提示/)
  assert.equal(trigger.getAttribute('aria-expanded'), 'true')
  assert.equal(textOf(document.activeElement), '风险与免责声明')
  assert.match(textOf(dialog), /风险与免责声明.*防护.*失效.*色情.*暴力.*未成年人.*未经同意.*标明 AI 生成.*法定责任/)
  assert.match(textOf(dialog), /版权说明.*权利人.*LoRA.*商用/)
  assert.equal(all('[role=checkbox], input', dialog).length, 0)
  assert.deepEqual(Object.keys(licenses).sort(), Object.keys(catalog).sort())
  const links = all('a', dialog).map(link => link.href)
  for (const [id, item] of Object.entries(catalog)) {
    const row = all('li', dialog).find(node => textOf(node.querySelector('b')) === item.name)
    assert.ok(textOf(row).includes(item.license), id)
    assert.equal(byLabel(item.name + ' 查看许可', row).href, item.terms)
    for (const source of Object.values(licenses[id].sources)) assert.ok(links.includes(source))
  }
  for (const url of Object.values(runtimeNotices)) assert.ok(links.includes(url))
  for (const url of links) {
    assert.equal(new URL(url).protocol, 'https:')
    assert.doesNotMatch(url, /\/(?:resolve|download)\//)
  }
  assert.equal(last(state, 'desktop/openExternal'), undefined)
  await click(byLabel('Krea-2 Turbo 查看许可', dialog))
  assert.deepEqual(last(state, 'desktop/openExternal'), { url: catalog.krea2_turbo.terms })
  assert.match(textOf(find('[role=alert]', undefined, dialog)), /无法打开许可页面/)
  await esc(document.activeElement)
  assert.equal(dialog.isConnected, false)
  assert.equal(document.activeElement === trigger, true)
  assert.equal(trigger.getAttribute('aria-expanded'), 'false')
  assert.equal(state.calls.some(({ endpoint }) => /^environment\/(?!get|refresh)/.test(endpoint)), false)
}
{
  const state = await mount({ doctorOk: false, jobs: [], noGpu: true, prepare(env) {
    Object.assign(env, { comfy: 'missing', free: 8e9, remaining: -16e9 })
  } })
  assert.match(textOf(document.body), /选好要装的/)
  assert.match(textOf(find('.we-prepare')), /建议使用 NVIDIA/)
  assert.equal(byLabel('图片模型').getAttribute('aria-checked'), 'mixed')
  await click(byLabel('展开图片模型'))
  assert.ok(!document.querySelector('[role=checkbox][aria-label="Real-ESRGAN"]'))
  await click(byLabel('Z-Image Turbo'))
  assert.deepEqual(state.env.ids, ['comfy', 'krea2_turbo', 'z_image_turbo'])
  await click(byLabel('ComfyUI'))
  assert.deepEqual(state.env.ids, [])
  await click(byLabel('Tela'))
  assert.deepEqual(state.env.ids, ['tela', 'minimax_h3'])
  await click(byLabel('视频模型'))
  assert.deepEqual(state.env.ids, ['tela'])
  await click(byLabel('Krea-2 Turbo'))
  assert.ok(state.env.ids.includes('comfy'))
  await press('换到 E 盘')
  assert.equal(state.env.directory, 'E:\\Vora')
  await press(/^安装，/)
  assert.match(textOf(find('.we-card')), /Krea 2 社区许可/)
  assert.equal(last(state, 'environment/start'), undefined)
  await press(/^同意并安装/)
  assert.deepEqual(last(state, 'environment/start'), { revision: 'v2' })
  assert.match(textOf(find('.wn-state')), /正在下载 45%/)
  await tap('重要提示')
  const dialog = find('[role=dialog]')
  const links = all('a', dialog)
  await act(async () => { for (const link of links) link.click() })
  assert.deepEqual(state.calls.filter(({ endpoint }) => endpoint === 'desktop/openExternal').map(row => row.payload.url),
    links.map(link => link.href))
  await tap('关闭', dialog)
  assert.equal(state.env.status, 'running')
  assert.equal(last(state, 'environment/pause'), undefined)
  await press('暂停')
  assert.equal(state.env.status, 'paused')
  await press('继续')
  assert.equal(state.env.status, 'running')
  state.noGpu = false
  state.doctorOk = true
  Object.assign(state.env.items.comfy, { installed: true, owned: true })
  Object.assign(state.env.items.krea2_turbo, { installed: true })
  // The page reads the plan again within 2.5 seconds, and the computer after that.
  for (let i = 0; i < 40 && !all('button').some(node => textOf(node) === '开始生成'); i++) await settle(1, 100)
  await press('开始生成')
  assert.equal(all('.wn-examples button').length, 4)
}
{
  const state = await mount({ doctorOk: false, jobs: [], prepare(env) {
    env.items.tela.installed = true
    env.ids = ['minimax_h3']
  } })
  assert.match(textOf(document.body), /还差视频模型/)
  assert.equal(byLabel('视频模型').getAttribute('aria-checked'), 'true')
  await press('用已有的')
  assert.match(textOf(document.body), /krea2_turbo_fp8_scaled\.safetensors/)
  assert.match(textOf(document.body), /models\/diffusion_models/)
  await press('打开文件夹', find('.wn-files'))
  assert.deepEqual(last(state, 'models/folder'), { engine: 'comfyui', category: 'diffusion_models' })
  const input = byLabel('ComfyUI 地址')
  assert.equal(input.value, 'http://127.0.0.1:8000')
  await typeInto(input, 'bad')
  await press('保存')
  assert.equal(input.getAttribute('aria-invalid'), 'true')
  assert.match(textOf(document.body), /请填写/)
  await typeInto(input, 'http://127.0.0.1:8188')
  await press('保存')
  await click(find('.setting-item-toggle', undefined, all('.we-item')[1]))
  await typeInto(byLabel('Tela 程序'), 'D:\\Tela\\tela.exe')
  await press('保存')
  assert.deepEqual(state.settings, { comfyuiUrl: 'http://127.0.0.1:8188', comfyuiDir: '', telaBin: 'D:\\Tela\\tela.exe', telaModelsDir: '', assetsDir: '' })
  await press('更改', all('.we-place .setting-group').at(-1).querySelector('.setting-row:last-child'))
  assert.match(byLabel('成品目录').placeholder, /^默认：C:/)
  assert.match(textOf(document.body), /设置已保存/)
  state.doctorOk = true
  await press('重新检查')
  await click(find('[data-value=make]'))
  await press('开始生成')
  await click(find('.wn-examples button'))
  assert.equal(last(state, 'jobs/submit').params.ratio, '9:16')
}
{
  const state = await mount({ prepare(env) {
    env.items.comfy.installed = true
    env.items.minimax_h3.installed = true
    env.ids = ['krea2_turbo', 'z_image_turbo']
  } })
  await pointerClick(chip('环境'))
  await press('管理环境')
  await press('安装', all('.we-item')[1])
  assert.deepEqual(state.env.ids, ['tela'])
  assert.deepEqual(all('.we-choices b').map(textOf), ['Tela'])
  assert.doesNotMatch(textOf(find('.we-card')), /ComfyUI|Krea|Z-Image/)
  assert.match(textOf(find('.we-card')), /732 MB/)
  await press('取消', find('.we-card'))
  await press('下载', all('.we-item')[3])
  assert.deepEqual(all('.we-choices b').map(textOf), ['Z-Image Turbo'])
  await press('取消', find('.we-card'))
  assert.equal(last(state, 'environment/start'), undefined)
}
{
  const state = await mount({ prepare(env) {
    env.items.comfy.installed = false
    Object.assign(env.items.tela, { installed: true, path: 'D:\\Tela\\tela.exe' })
    Object.assign(env.items.krea2_turbo, { installed: true, path: '' })
  } })
  await pointerClick(chip('环境'))
  await press('管理环境')
  assert.match(textOf(all('.we-item')[1]), /外部安装，有新版本 0\.6\.3/)
  assert.doesNotMatch(textOf(all('.we-item')[1]), /还没安装|更新/)
  assert.match(textOf(all('.we-item')[2]), /ComfyUI 已识别/)
  assert.equal(document.querySelector('[aria-label="Krea-2 Turbo更多"]'), null)
  await press('一起安装', all('.we-item')[3])
  assert.deepEqual(all('.we-choices b').map(textOf), ['ComfyUI', 'Z-Image Turbo'])
  await click(byLabel('ComfyUI', find('.we-choices')))
  assert.deepEqual(state.env.ids, [])
  await click(byLabel('ComfyUI', find('.we-choices')))
  assert.deepEqual(state.env.ids, ['comfy', 'z_image_turbo'])
  await press('取消', find('.we-card'))
}
{
  const state = await mount({ doctorOk: false, prepare(env) {
    env.comfy = 'starting'
    Object.assign(env.items.comfy, { installed: true, owned: true })
  } })
  await typeInto(byLabel('提示词'), '打开时排队')
  await click(find('.wn-go'))
  assert.equal(last(state, 'jobs/submit').prompt, '打开时排队')
}
{
  const state = await mount({ videoAvailable: false })
  await pointerClick(chip('类型'))
  await click(find('[role=radio]', '视频生成'))
  assert.match(textOf(document.body), /缺少 FFmpeg/)
  assert.equal(find('.wn-go').getAttribute('aria-disabled'), 'true')
  assert.equal(last(state, 'jobs/submit'), undefined)
}
{
  const state = await mount()
  assert.ok(!document.querySelector('select'))
  find('.wn-band[data-vora-band][data-window-drag]')
  await click(find('.wn-go'))
  assert.equal(last(state, 'jobs/submit'), undefined)
  assert.match(textOf(document.body), /先写提示词/)
  await typeInto(byLabel('提示词'), '霓虹夜景中的古风屋檐')
  await tap('更多参数')
  await typeInto(byLabel('步数'), '12')
  await typeInto(byLabel('随机种子'), '202612')
  await tap('LoRA')
  await tap('anime_line')
  await typeInto(byLabel('anime_line强度'), '1')
  await click(find('.wn-go'))
  const job = last(state, 'jobs/submit')
  assert.equal(job.prompt, '霓虹夜景中的古风屋檐')
  assert.equal(job.workflow_id, 'krea2_turbo')
  assert.equal(job.params.steps, 12)
  assert.equal(job.params.seed, 202612)
  assert.deepEqual(job.params.loras, [{ name: 'anime_line.safetensors', weight: 1 }])
  assert.ok(job.request_id.startsWith('ui_'))
  assert.match(textOf(find('.wn-batch[data-busy]')), /42%/)
  await press('停止')
  assert.ok(last(state, 'jobs/cancel'))
  const failed = find('.wn-bad').closest('article')
  assert.match(textOf(failed), /生成中断/)
  await press('重新生成', failed)
  assert.equal(last(state, 'jobs/retry').id, 'job_failed_1')
  await pointerClick(chip('环境'))
  await press('暂停队列')
  assert.ok(last(state, 'queue/pause'))
  await press('继续')
  assert.ok(last(state, 'queue/resume'))
  state.jobs.forEach(job => { if (job.status === 'queued') job.status = 'canceled' })
  await press('管理环境')
  await press('重新检查')
  await press('释放显存')
  assert.equal(last(state, 'engines/release').id, 'comfyui')
}

{
  const state = await mount()
  await typeInto(byLabel('提示词'), '晴天的山谷')
  await tap('LoRA')
  assert.equal(document.querySelector('button[aria-label="watercolor"]'), null)
  await click(find('.wl-others'))
  const mismatch = button('watercolor')
  assert.equal(mismatch.getAttribute('aria-disabled'), 'true')
  assert.match(mismatch.getAttribute('aria-description'), /只能配 Z-Image/)
  await click(mismatch)
  assert.equal(mismatch.getAttribute('aria-checked'), 'false')
  const order = () => all('.wl-item [role=checkbox]').map(node => node.getAttribute('aria-label'))
  assert.match(textOf(find('.wl-list')), /最近用过.*还没用过/)
  await tap('收藏 ink')
  await tap('ink')
  assert.deepEqual(order(), ['anime_line', 'ink', 'watercolor'])
  assert.equal(byLabel('提示词').value, '晴天的山谷')
  assert.equal(byLabel('ink强度数值').value, '-0.35')
  await press('加触发词')
  assert.equal(byLabel('提示词').value, '晴天的山谷，ink brush')
  assert.doesNotMatch(textOf(find('.wl-chosen')), /加触发词/)
  await typeInto(byLabel('搜索 LoRA'), 'BRUSH styles 画风')
  assert.deepEqual(order(), ['ink'])
  await press('管理 LoRA')
  await tap('更多', find('.wl-library'))
  await click(find('[role=menuitem]', '打开文件夹'))
  assert.deepEqual(last(state, 'models/folder'), { engine: 'comfyui', category: 'loras' })
  await tap('ink')
  await tap('打开文件位置')
  assert.deepEqual(last(state, 'loras/reveal'), { name: loras[1] })
  await press('选示例图')
  await click(find('[role=menuitem]', '从作品选择'))
  await settle(3, 8)
  assert.equal(last(state, 'assets/list').lora, loras[1])
  await press('看全部作品')
  await settle(3, 8)
  assert.equal(last(state, 'assets/list').origin, 'generated')
  assert.equal(last(state, 'assets/list').kind, 'image')
  await tap('用这张')
  assert.deepEqual(last(state, 'loras/update'), { names: [loras[1]], patch: { sample: 'ast_img_1' } })
  assert.match(find('img', undefined, button('ink')).src, /ast_img_1\/thumb$/)
  const enter = async (label, value) => {
    const node = byLabel(label)
    await act(async () => node.focus())
    await typeInto(node, value)
    await act(async () => node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    await settle()
  }
  await enter('名称', '水墨')
  await enter('常用强度数值', '-3.75')
  await enter('备注', '河流')
  assert.equal(state.library[1].alias, '水墨')
  assert.equal(state.library[1].note, '河流')
  await press('用它生成')
  await pointerClick(chip('LoRA: 水墨'))
  assert.equal(byLabel('水墨强度数值').value, '-3.75')
  await typeInto(byLabel('水墨强度数值'), '6')
  await pointerClick(find('.wn-go'))
  assert.deepEqual(last(state, 'jobs/submit').params.loras, [{ name: loras[1], weight: 4 }])
  assert.match(textOf(find('.wn-batch[data-busy]')), /水墨/)
}
const openWorks = async () => {
  await press('作品', find('.wn-views'))
  await settle(3, 10)
}
const openWork = async id => {
  await pointerClick(find('[data-work="' + id + '"]'))
  return find('.vora-viewer')
}
{
  const state = await mount({ pending: true })
  await press('LoRA', find('.wn-views'))
  state.library[0].alias = '线稿'
  state.pending = false
  await settle(6, 190)
  await tap('线稿')
  assert.doesNotMatch(textOf(find('.wl-about')), /NaN|1970/)
  const file = find('.wl-about input[type=file]')
  Object.defineProperty(file, 'files', { value: [new File(['png'], 'sample.png', { type: 'image/png' })] })
  await act(async () => file.dispatchEvent(new Event('change', { bubbles: true })))
  await settle(4, 8)
  assert.equal(last(state, 'assets/import').media_type, 'image/png')
  assert.deepEqual(last(state, 'loras/update'), { names: [loras[0]], patch: { sample: state.assets[0].id } })
  await press('查看全部')
  await settle(4, 8)
  assert.equal(last(state, 'assets/list').lora, loras[0])
  await pointerClick(byLabel('全部 LoRA'))
  assert.deepEqual(all('[role=option]').map(textOf), ['全部 LoRA', '线稿', '没用 LoRA'])
  await click(find('[role=option]', '线稿'))
  assert.match(textOf(await openWork('ast_img_1')), /线稿/)
}
{
  const state = await mount()
  await press('LoRA', find('.wn-views'))
  await pointerClick(byLabel('排序'))
  await click(find('[role=option]', '按名称'))
  await click(find('.wl-layout [data-value=grid]'))
  await tap('批量整理')
  await press('全选')
  await press('打标签')
  const tag = byLabel('添加标签')
  await typeInto(tag, '画风')
  await act(async () => tag.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
  await settle()
  assert.deepEqual(last(state, 'loras/update'), { names: [loras[0], loras[1], loras[2]], patch: { add: ['画风'] } })
  await tap('去掉 画风')
  assert.ok(state.library.every(row => !row.tags.length))
  state.editError = '无法保存'
  await press('收藏')
  assert.match(textOf(document.body), /无法保存/)
  assert.doesNotMatch(textOf(document.body), /已收藏 3 个/)
  state.editError = ''
  await press('收藏')
  assert.ok(state.library.every(row => row.star))
  await tap('退出选择')
  await press('生成', find('.wn-views'))
  await press('LoRA', find('.wn-views'))
  find('.wl-entries[data-view=grid]')
  assert.equal(textOf(byLabel('排序')), '按名称')
  await click(find('.wl-layout [data-value=list]'))
  await tap('watercolor')
  await press('用它生成')
  assert.match(textOf(find('.wn-flow-chip')), /Z-Image/)
  assert.match(textOf(find('.wn-lora-chip')), /watercolor/)
  localStorage.removeItem('wl-sort')
}
{
  const state = await mount({ library: [] })
  await press('LoRA', find('.wn-views'))
  await press('重新检查')
  assert.deepEqual(last(state, 'loras/list'), { refresh: true })
  const rows = Array.from({ length: 125 }, (_, i) => ({
    name: 'folder' + i + '/ink.safetensors', alias: '水墨 ' + i, uses: i, tags: ['画风'], incompatible: [],
  }))
  assert.equal(sorted(rows, 'often')[0].name, rows[124].name)
  assert.equal(sorted(rows, 'name')[9].name, rows[9].name)
  assert.deepEqual(rows.filter(row => matches(row, '画风 水墨 FOLDER17/ink')), [rows[17]])
  assert.equal(sized(null), '')
  assert.equal(ago(null), '')
  const custom = { ...workflows[0], params: [{ key: 'adapter', type: 'loras', max: 1, group: 'more' }] }
  const draft = withLora(emptyDraft, [custom], { ...rows[17], strength: 0 })
  assert.deepEqual(savedOf(draft, custom).params.adapter, [{ name: rows[17].name, weight: 0 }])
  assert.equal(withLora(emptyDraft, [], rows[3]), undefined)
}
{
  const state = await mount()
  await openWorks()
  const first = state.calls.filter(call => call.endpoint === 'assets/list').length
  await press('加载更多')
  assert.equal(state.calls.filter(call => call.endpoint === 'assets/list').length, first + 1)
  await settle(4, 10)
  find('[data-work="ast_img_page2"]')
  await typeInto(byLabel('搜索作品'), '赛博女孩')
  await settle(2, 150)
  assert.equal(last(state, 'assets/list').q, '赛博女孩')
  await press('清除')
  await settle(4, 10)
  await pointerClick(byLabel('全部类型'))
  await click(find('[role=option]', '图片'))
  await settle(3, 10)
  assert.equal(last(state, 'assets/list').kind, 'image')
  await press('清除')
  await settle(4, 10)
  let viewer = await openWork('ast_img_1')
  assert.match(textOf(viewer), /987654/)
  assert.match(textOf(viewer), /anime_line/)
  await pointerClick(byLabel('收起提示词', viewer))
  assert.equal(viewer.querySelector('.wn-about-prompt > p'), null)
  await pointerClick(byLabel('显示提示词', viewer))
  await tap('打开文件位置', viewer)
  assert.equal(last(state, 'assets/reveal').id, 'ast_img_1')
  await tap('再来一次', viewer)
  assert.equal(last(state, 'jobs/submit').params.seed, undefined)
  assert.ok(!document.querySelector('.vora-viewer'))
  await openWorks()
  viewer = await openWork('ast_img_1')
  await press('再次编辑', viewer)
  assert.equal(byLabel('提示词').value, '雨夜街头的赛博女孩')
  await openWorks()
  viewer = await openWork('ast_vid_1')
  const video = find('video', undefined, viewer)
  assert.equal(video.hasAttribute('controls'), false)
  assert.match(video.getAttribute('src'), /\/win-aigc\/media\/ast_vid_1\/file$/)
  await pointerClick(find('.wn-frame', undefined, viewer))
  assert.match(find('.vora-viewer-image', undefined, viewer).getAttribute('src'), /ast_img_1\/file$/)
  assert.equal(await esc(viewer), true)
  assert.ok(!document.querySelector('.vora-viewer'))
  assert.equal(await esc(document.body), false)
  viewer = await openWork('ast_img_1')
  await tap('删除', viewer)
  await settle(3, 10)
  assert.equal(last(state, 'assets/delete').id, 'ast_img_1')
  assert.ok(!document.querySelector('[data-work="ast_img_1"]'))
  await press('撤销')
  await settle(3, 10)
  assert.equal(last(state, 'assets/restore').id, 'ast_img_1')
  await tap('更多')
  await click(find('[role=menuitem]', '回收站'))
  await settle(3, 10)
  assert.match(find('[data-work="ast_trash_1"] img').getAttribute('src'), /\/thumb\/deleted$/)
  viewer = await openWork('ast_trash_1')
  assert.match(find('.vora-viewer-image', undefined, viewer).getAttribute('src'), /\/file\/deleted$/)
  assert.equal(viewer.querySelector('[aria-label="删除"]'), null)
  await press('恢复成品', viewer)
  assert.equal(last(state, 'assets/restore').id, 'ast_trash_1')
  await tap('返回作品')
  await settle(3, 10)
  viewer = await openWork('ast_img_1')
  await tap('接着做', viewer)
  assert.deepEqual(all('[role=menuitem]').map(textOf), ['图生图', '图生视频', '高清放大'])
  await click(find('[role=menuitem]', '图生视频'))
  const videoFlow = flow('minimax_h3_i2v')
  const legacy = restore(emptyDraft, { workflow_id: videoFlow.id, prompt: '', inputs: {}, params: { frames: '121' },
    workflow: { ...videoFlow, params: [{ key: 'frames', type: 'choice', label: '时长' }] } }, workflows, [])
  assert.equal(savedOf(legacy.draft, videoFlow).params.seconds, 5)
  assert.equal(legacy.note, '')
  await pointerClick(chip('时长: 4 秒'))
  const length = find('input[type=range][aria-label="时长"]')
  assert.deepEqual([length.min, length.max, length.step], ['1', '27', '1'])
  assert.match(textOf(find('.board-duration-estimate')), /3 分 20 秒.*本机记录.*3.75 秒/)
  await typeInto(length, '8')
  assert.match(textOf(find('.board-duration-estimate')), /6 分 8 秒.*8 秒/)
  await pointerClick(chip('时长: 8 秒'))
  await pointerClick(chip('参数: 有声'))
  await tap('声音')
  await pointerClick(chip('参数: 无声'))
  await pointerClick(chip('时长: 8 秒'))
  assert.match(textOf(find('.board-duration-estimate')), /5 分 30 秒/)
  await pointerClick(chip('时长: 8 秒'))
  find('.board-reference')
  await click(find('.board-reference-off'))
  const upload = find('input[type=file]')
  Object.defineProperty(upload, 'files', { value: [new File(['png'], 'demo.png', { type: 'image/png' })] })
  await act(async () => upload.dispatchEvent(new Event('change', { bubbles: true })))
  await settle(4, 8)
  assert.equal(last(state, 'assets/import').media_type, 'image/png')
  await typeInto(byLabel('提示词'), '缓慢推进')
  await click(find('.wn-go'))
  const job = last(state, 'jobs/submit')
  assert.equal(job.workflow_id, 'minimax_h3_i2v')
  assert.equal(job.params.seconds, 8)
  assert.equal(job.params.audio, false)
  assert.equal(job.params.frames, undefined)
  assert.match(job.inputs.frame, /^ast_imp_/)
}
{
  const state = await mount()
  await typeInto(byLabel('提示词'), '完成后刷新作品')
  await click(find('.wn-go'))
  const active = state.jobs[0]
  await openWorks()
  const reads = () => state.calls.filter(call => call.endpoint === 'loras/list').length
  const before = reads()
  active.status = 'succeeded'
  active.asset_id = 'ast_auto_done_1'
  state.assets.unshift({ ...state.assets[0], id: active.asset_id, prompt: active.prompt, job_id: active.id })
  await settle(6, 230)
  find('[data-work="ast_auto_done_1"]')
  assert.ok(reads() > before)
}
{
  const flow = workflows[0], before = { ...flow, params: [...flow.params, { type: 'number', key: 'lost', label: '锐化' }] }
  const item = { workflow: before, workflow_id: flow.id, inputs: {}, prompt: '原有提示词', params: { lost: 1, ratio: '723×891', sampler: 'retired', seed: 0 } }
  const result = restore(emptyDraft, item, workflows, loras)
  for (const word of ['锐化', '723×891', '采样器']) assert.ok(result.note.includes(word))
  assert.deepEqual(savedOf(result.draft, flow).params, { seed: 0 })
  const deleted = restore(emptyDraft, item, workflows.slice(1), loras)
  assert.match(deleted.note, /只带回提示词/)
  assert.equal(deleted.draft.prompt, item.prompt)
  const conditional = { id: 'optional', prompt: null, inputs: [], params: [
    { key: 'use', type: 'switch', default: false },
    { key: 'x', type: 'choice', default: 4, when: { use: [true] } },
    { key: 'y', type: 'text', default: 'no', when: { x: [4] } },
    { key: 'z', type: 'text', default: 'fixed', group: 'hidden' },
  ] }
  assert.deepEqual(submission(conditional, { params: { z: 'wrong' } }).params, { use: false })
  const fixed = { ...conditional, params: [{ type: 'seed', key: 'noise', default: 0 }] }
  assert.deepEqual(submission(fixed, { params: {} }).params, { noise: 0 })
  assert.deepEqual(submission(fixed, { params: { noise: '' } }).params, { noise: '' })
}
{
  // The directory order puts general and imported entries between models and the default after its sibling.
  const [image, other, video, redraw, scale] = workflows
  const own = { ...redraw, id: 'mine', name: '自定义工作流'.repeat(12), own: true }
  await mount({ workflows: [own, redraw, scale, image, other, video] })
  const chipWords = () => all('.wn-flow-chip .board-summary > span').map(textOf)
  assert.deepEqual(chipWords(), [image.model.name, image.name])
  await pointerClick(chip('工作流'))
  assert.deepEqual(all('.wn-flows section').map(group => [
    textOf(find('.vora-menu-label', undefined, group)), all('.board-model b', group).map(textOf),
  ]), [
    [image.model.name, [image.name, redraw.name]], [other.model.name, [other.name]], ['通用', [scale.name]], ['我的', [own.name]],
  ])
  await click(find('.wn-flow [role=radio]', /图生图/))
  assert.deepEqual(chipWords(), [redraw.model.name, redraw.name])
  assert.equal(chip('工作流').ariaLabel, '工作流: ' + redraw.model.name + ' ' + redraw.name)
  await pointerClick(chip('工作流'))
  await click(find('.wn-flow [role=radio]', /自定义工作流/))
  assert.deepEqual(chipWords(), [own.name])
  await tap('接着做')
  assert.deepEqual(all('[role=menuitem]').map(textOf), [redraw.name, video.name, scale.name, own.name])
  await click(find('[role=menuitem]', scale.name))
  assert.deepEqual(chipWords(), [scale.name])
}
{
  const pair = { id: 'pair', name: '两张图', engine: 'comfyui', kind: 'image', own: true, prompt: null,
    inputs: ['base', 'style'].map(key => ({ key, label: key, type: 'image', required: true })), params: [
      { key: 'enabled', label: '启用', type: 'switch', default: false },
      { key: 'amount', label: '比例值', type: 'number', min: 0, max: 1, step: 0.1, default: 0.5, when: { enabled: [true] } },
      { key: 'mode', label: '模式', type: 'choice', default: '2', options: [['2', '默认'], [2, '增强']] },
      { key: 'caption', label: '描述', type: 'text', group: 'more', default: '' },
      { key: 'adapter', label: '适配器', type: 'loras', max: 1, group: 'more' },
    ] }
  workflows.push(pair, { ...pair, id: 'new', name: '新控件', params: [{ key: 'p', type: 'future' }] })
  const state = await mount()
  const choose = async match => {
    await pointerClick(chip('工作流'))
    await click(find('.wn-flow [role=radio]', match))
  }
  await typeInto(byLabel('提示词'), '切换后保留')
  await pointerClick(chip('工作流'))
  const off = find('.wn-flow [role=radio]', /新控件/)
  assert.equal(off.getAttribute('aria-disabled'), 'true')
  assert.match(textOf(off), /更新 Vora 后可用/)
  await click(off)
  await click(find('.wn-flow [role=radio]', /两张图/))
  assert.equal(document.querySelector('.wn-words'), null)
  assert.equal(find('.wn-go').ariaLabel, '先加base')
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(drop, 'dataTransfer', { value: { types: ['Files'], files: ['a', 'b'].map(name => new File([name], name + '.png', { type: 'image/png' })) } })
  await act(async () => find('.wn-box').dispatchEvent(drop))
  await settle(3, 8)
  assert.equal(all('.board-reference').length, 2)
  const pictures = () => all('.board-reference > img').map(img => img.src.split('/').at(-2))
  const before = pictures()
  await tap('交换两张图')
  assert.deepEqual(pictures(), before.toReversed())
  await pointerClick(chip('参数'))
  assert.ok(!document.querySelector('[aria-label="比例值"]'))
  await pointerClick(byLabel('启用'))
  await typeInto(byLabel('比例值'), '0.6')
  await click(find('[role=radio]', '增强'))
  await tap('更多参数')
  await typeInto(byLabel('描述'), '带上参数')
  await tap('anime_line')
  await choose(/图生图/)
  assert.equal(byLabel('提示词').value, '切换后保留')
  assert.deepEqual(pictures(), [before[1]])
  await choose(/两张图/)
  await pointerClick(find('.wn-go'))
  const sent = last(state, 'jobs/submit')
  assert.deepEqual(sent.inputs, { base: before[1], style: before[0] })
  assert.equal(sent.prompt, '')
  assert.deepEqual(sent.params, { enabled: true, mode: 2, amount: 0.6, caption: '带上参数', adapter: [{ name: loras[0], weight: 0.8 }] })
}
{
  const state = await mount()
  await pointerClick(chip('工作流'))
  await press('导入工作流')
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(drop, 'dataTransfer', { value: { files: [{ name: '柔光.json', size: 2, text: async () => '{}' }] } })
  await act(async () => find('.wn-drop').dispatchEvent(drop))
  await settle()
  assert.deepEqual(last(state, 'workflows/inspect'), { name: '柔光', json: '{}' })
  assert.equal(all('.wn-import button').some(node => textOf(node) === '保存'), false)
  await press('试跑一次')
  assert.equal(last(state, 'workflows/trial'), undefined)
  find('.wn-import [role=alert]', /先加风景/)
  const picture = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(picture, 'dataTransfer', { value: { files: [new File(['a'], 'a.png', { type: 'image/png' })] } })
  await act(async () => find('.wn-preview .wn-inputs').dispatchEvent(picture))
  await settle(3, 8)
  assert.equal(last(state, 'assets/import').trial, 'trial_1')
  await typeInto(byLabel('名称，ImageBlur #2'), '柔光半径')
  await press('试跑一次')
  const trial = last(state, 'workflows/trial')
  assert.deepEqual(trial.inputs, { source: 'ast_imp_10' })
  assert.deepEqual(trial.fields.params.radius, { label: '柔光半径', group: 'main' })
  assert.equal(last(state, 'jobs/submit'), undefined)
  await settle(1, 800)
  find('.wn-preview figcaption', /试跑成功/)
  find('.wn-import button', '保存')
  await press('取消', find('.wn-import'))
  assert.deepEqual(last(state, 'workflows/close'), { id: 'trial_1' })
}
await act(async () => root.unmount())
console.error = originalError
assert.deepEqual(consoleErrors, [])
assert.equal(document.querySelector('.wn-box'), null)
dom.window.close()
console.log('win-aigc client checks passed: shell, unsupported platform, setup, settings, LoRA, generation, queue, viewer, works, filters, pagination, trash, imports, polling and declaration changes')
