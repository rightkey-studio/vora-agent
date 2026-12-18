// Automated jsdom verification for the built-in 本地生成 page (`packages/app-win-aigc/ui`), bundled through the
// independent client's esbuild plugin and source guard, sharing this process's React. Exercises:
// - mount and clean teardown
// - macOS introduction (requirements, features, upcoming) instead of the gallery
// - engine settings dialog: load, field-level error, save and recheck
// - first-run blocked environment checklist -> recheck -> auto-enter main gallery
// - partial readiness warning (ComfyUI ready, Tela blocked)
// - image generation with More Params (LoRA/steps/seed), live placeholder card, queue_reason, cancel & failed retry
// - video generation with first-frame file import (`assets/import`) and viewer "生成视频" shortcut
// - filter tabs, debounced search, cursor pagination
// - asset viewer (custom VideoPlayer without native controls, spec grid, rerun new seed, use same params, reveal, delete + undo, trash restore)
// - environment status capsule (pause/resume switch, release VRAM)
// - layered Escape handling & zero native <select> elements
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { winAigcClientPlugin } from '../apps/client/win-aigc/build.mjs'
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
  observe() {}
  unobserve() {}
  disconnect() {}
}
dom.window.ResizeObserver = globalThis.ResizeObserver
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
  if (!/not wrapped in act/.test(text)) consoleErrors.push(text)
}

const bundled = await build({
  absWorkingDir: resolve(import.meta.dirname, '..'),
  stdin: {
    contents: "export { createWinAigcApp } from 'vora-win-aigc:app'\nexport { createCall } from 'vora-win-aigc:model'\nimport 'vora-win-aigc:style'\n",
    resolveDir: import.meta.dirname,
  },
  bundle: true, format: 'cjs', platform: 'browser', write: false, outdir: 'out',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  plugins: [winAigcClientPlugin(checkSource)],
})
const pageCss = bundled.outputFiles.find((file) => file.path.endsWith('.css')).text
const pageCode = bundled.outputFiles.find((file) => file.path.endsWith('.js')).text
assert.match(pageCss, /\.vora-win-aigc \{/)
assert.doesNotMatch(pageCss, /--(?:dsw|dsh|sdsh)-/, 'the page reads only Vora tokens')
{
  // A Vora variable read without a fallback must exist in the independent client, or the rule silently drops.
  const defined = new Set(['packages/design-tokens/index.css', 'apps/client/shell.css']
    .flatMap((file) => [...readFileSync(new URL('../' + file, import.meta.url), 'utf8').matchAll(/(--vora-[\w-]+)\s*:/g)].map((m) => m[1])))
  const bare = [...new Set([...pageCss.matchAll(/var\((--vora-[\w-]+)\)/g)].map((m) => m[1]))].filter((name) => !defined.has(name))
  assert.deepEqual(bare, [], 'Vora variables without a fallback must be defined by the client')
}
assert.doesNotMatch(pageCode, /__ModuleLoader__|assistantApps\b|dsh-win-aigc/)
const pageModule = { exports: {} }
const context = {
  console, document, window, AbortController, AbortSignal, crypto, Intl, URL, Blob, btoa, atob,
  setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask,
  ResizeObserver, requestAnimationFrame, cancelAnimationFrame, performance, TextEncoder, TextDecoder,
  require, module: pageModule, exports: pageModule.exports,
}
for (const key of browserGlobals) context[key] = globalThis[key]
runInNewContext(pageCode, context)
const { createWinAigcApp, createCall } = pageModule.exports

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

function makeFakeBackend() {
  const now = Math.floor(Date.now() / 1000)
  const state = {
    unsupportedPlatform: false,
    settings: { comfyuiUrl: 'http://127.0.0.1:8000', comfyuiDir: '', telaBin: '', telaModelsDir: '', assetsDir: '' },
    doctorOk: true,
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
        params: { prompt: '失败重试测试图', width: 768, height: 1344, steps: 8, cfg: 1.0, seed: 42 },
        input_asset_id: null,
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
        input_asset_id: null,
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
        input_asset_id: 'ast_img_1',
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
        input_asset_id: null,
        created_at: now - 300,
        deleted_at: now - 10,
      },
    ],
    jobDetails: {
      job_done_1: {
        id: 'job_done_1',
        kind: 'image',
        workflow_id: 'krea2_turbo',
        params: {
          prompt: '雨夜街头的赛博女孩',
          width: 768,
          height: 1344,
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
        input_asset_id: 'ast_img_1',
        params: {
          prompt: '雨滴缓慢落下，镜头推进',
          width: 768,
          height: 1344,
          frames: 97,
          shift: '7/3',
          audio: 'generate',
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
      input_asset_id: null,
      created_at: now - 500,
      deleted_at: null,
    },
  }

  const rpc = {
    async call(endpoint, payload, signal) {
      assert.ok(payload !== undefined && typeof payload === 'object', `${endpoint} payload must be plain object (KB-313)`)
      state.calls.push({ endpoint, payload: structuredClone(payload), aborted: Boolean(signal?.aborted) })
      if (signal?.aborted) return { ok: false, error: { code: 'aborted', message: 'aborted', details: { domainCode: 'aborted', issues: [] } } }

      if (state.unsupportedPlatform) {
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
        case 'status/get': {
          const running = state.jobs.filter((j) => j.status === 'running').length
          const queued = state.jobs.filter((j) => j.status === 'queued').length
          return {
            ok: true,
            value: {
              api_version: 'v1',
              engine_mode: 'real',
              paused: state.paused,
              gpu: {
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
                gpu: { name: 'NVIDIA GeForce RTX 4060 Ti', total_gb: 16.0, free_gb: 13.26 },
                capabilities: {
                  image: { available: false, engine: 'comfyui', reason_code: 'model_missing' },
                  video: { available: false, engine: 'tela', reason_code: 'ffmpeg_missing' },
                },
                checks: [
                  { id: 'platform_gpu', name: '系统与显卡', status: 'ok', reason_code: 'ok', message: 'RTX 4060 Ti 16 GB', hint: '', details: {} },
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
          return {
            ok: true,
            value: {
              api_version: 'v1',
              workflows: [
                {
                  id: 'krea2_turbo',
                  name: 'Krea-2 Turbo 文生图',
                  engine: 'comfyui',
                  kind: 'image',
                  default: true,
                  defaults: { width: 768, height: 1344, steps: 8, cfg: 1.0 },
                  limits: { width: { min: 512, max: 1536 }, height: { min: 512, max: 1536 }, steps: { min: 4, max: 30 }, cfg: { min: 1, max: 10 }, max_loras: 4 },
                },
                {
                  id: 'z_image_turbo',
                  name: 'Z-Image Turbo 文生图',
                  engine: 'comfyui',
                  kind: 'image',
                  default: false,
                  defaults: { width: 768, height: 1344, steps: 8, cfg: 1.0 },
                  limits: { width: { min: 512, max: 1536 }, height: { min: 512, max: 1536 }, steps: { min: 4, max: 30 }, cfg: { min: 1, max: 10 }, max_loras: 4 },
                },
                {
                  id: 'minimax_h3_i2v',
                  name: 'MiniMax-H3 INT4 图生视频',
                  engine: 'tela',
                  kind: 'video',
                  default: true,
                  defaults: { width: 768, height: 1344, frames: 97, shift: '7/3', audio: 'generate' },
                  limits: { width: { min: 512, max: 1344 }, height: { min: 512, max: 1344 }, frames_choices: [97, 121], audio_choices: ['generate', 'none'] },
                },
              ],
              models: {},
              loras: ['anime_line.safetensors', 'cinematic_lighting.safetensors'],
            },
          }
        case 'jobs/list':
          return { ok: true, value: { jobs: state.jobs, server_time: Math.floor(Date.now() / 1000) } }
        case 'jobs/submit': {
          const count = payload.count || 1
          const created = []
          for (let i = 0; i < count; i++) {
            const id = `job_new_${state.nextJobSeq++}`
            const job = {
              id,
              request_id: `${payload.request_id}:${i}`,
              batch_id: `batch_${state.nextJobSeq}`,
              kind: payload.kind,
              engine: payload.kind === 'video' ? 'tela' : 'comfyui',
              workflow_id: payload.workflow_id || (payload.kind === 'video' ? 'minimax_h3_i2v' : 'krea2_turbo'),
              params: {
                prompt: payload.prompt,
                width: payload.width || 768,
                height: payload.height || 1344,
                steps: payload.steps ?? 8,
                cfg: payload.cfg ?? 1.0,
                seed: payload.seed ?? (1000 + i),
                loras: payload.loras ?? [],
                frames: payload.frames,
                shift: payload.shift,
                audio: payload.audio,
              },
              input_asset_id: payload.input_asset_id ?? null,
              source: null,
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
            status: 'queued',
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
          let items = state.assets.filter((a) => (trash ? a.deleted_at !== null : a.deleted_at === null))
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
          return { ok: true, value: { values: { ...state.settings }, defaultAssetsDir: 'C:\\Vora\\win-aigc\\assets' } }
        case 'settings/update':
          if (!/^https?:\/\//.test(payload.values.comfyuiUrl)) {
            return { ok: false, error: { code: 'invalid_params', message: '请填写以 http:// 开头的 ComfyUI 地址', details: { domainCode: 'invalid_params', issues: [], field: 'comfyuiUrl' } } }
          }
          state.settings = { ...payload.values }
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

async function mountWithBackend(backend) {
  const style = document.createElement('style')
  style.textContent = pageCss
  document.head.appendChild(style)
  const Page = createWinAigcApp({ call: createCall((endpoint, payload, signal) => backend.rpc.call(endpoint, payload, signal)) })
  await act(async () => {
    root.render(h('section', { key: Math.random() }, h(Page, { active: true })))
  })
  await settle(6)

  return async () => {
    await act(async () => { root.render(null) })
    await settle(2)
    style.remove()
  }
}

// 1. macOS introduction
{
  const backend = makeFakeBackend()
  backend.state.unsupportedPlatform = true
  const unmount = await mountWithBackend(backend)
  const intro = find('.wa-intro')
  assert.equal(textOf(find('h2', '本地生成', intro)), '本地生成')
  assert.match(textOf(intro), /macOS 暂不支持本地运行/)
  assert.match(textOf(intro), /远程控制/)
  assert.deepEqual(all('.wa-intro-req dt', intro).map(textOf), ['系统', '显卡', '图片引擎', '视频引擎'])
  assert.deepEqual(all('.wa-intro-grid', intro)[0].querySelectorAll('.wa-intro-card-title').length, 6)
  assert.deepEqual(all('.wa-intro-grid', intro)[1].querySelectorAll('.wa-intro-card-title').length, 3)
  assert.doesNotMatch(textOf(intro), /·|——/, 'introduction copy uses no dot or dash separators')
  assert.equal(document.querySelector('.wa-tabs'), null, 'gallery filters must not render on unsupported platform')
  assert.equal(document.querySelector('.wa-composer'), null, 'composer must not render on unsupported platform')
  assert.equal(document.querySelector('.wa-checklist'), null, 'checklist must not render on unsupported platform')
  await unmount()
}

// 2. First-run blocked checklist -> fix -> Recheck auto-enters gallery
{
  const backend = makeFakeBackend()
  backend.state.doctorOk = false
  const unmount = await mountWithBackend(backend)
  assert.match(textOf(document.body), /环境检查清单/)
  assert.match(textOf(document.body), /krea2_turbo_fp8_scaled\.safetensors/)
  assert.match(textOf(document.body), /models\/diffusion_models/)
  assert.equal(document.querySelector('.wa-composer'), null, 'composer hidden while blocked')

  backend.state.doctorOk = true
  await click(find('button', /重新检测/))
  assert.ok(document.querySelector('.wa-composer'), 'recheck transitions automatically into main gallery')
  assert.ok(document.querySelector('[data-asset-id="ast_img_1"]'), 'gallery renders assets after readiness')
  await unmount()
}

// 3. Partial readiness: ComfyUI ready, Tela blocked
{
  const backend = makeFakeBackend()
  backend.state.videoAvailable = false
  const unmount = await mountWithBackend(backend)
  assert.ok(document.querySelector('.wa-composer'), 'gallery opens when image engine is ready')
  await click(find('[role="radio"]', /视频/))
  assert.match(textOf(document.body), /视频引擎 Tela 或模型未就绪/)
  assert.equal(find('button', '生成').disabled, true, 'generate disabled in blocked video mode')
  await unmount()
}

// 4. Full main-view interaction test
{
  const backend = makeFakeBackend()
  const unmount = await mountWithBackend(backend)

  // Verify zero native <select> elements
  assert.equal(document.querySelector('select'), null, 'zero native <select>')
  // Verify top band attributes
  const bar = document.querySelector('header[data-vora-band][data-window-drag]')
  assert.ok(bar, 'top bar must have data-vora-band and data-window-drag')

  // Verify empty prompt validation bubble (U-108)
  await click(find('button', '生成'))
  assert.match(textOf(document.querySelector('.wa-field-bubble')), /请先输入提示词/)
  assert.equal(backend.state.calls.filter((c) => c.endpoint === 'jobs/submit').length, 0)

  // Open More Params popover, set steps & seed, add a LoRA, submit image batch
  await click(byLabel('更多参数'))
  await typeInto(byLabel('步数'), '12')
  await typeInto(byLabel('随机种子'), '202612')
  await click(find('button', /添加/))
  assert.ok(document.querySelector('.wa-lora-row'), 'LoRA row added')
  // Close popover
  await click(byLabel('更多参数'))

  await typeInto(byLabel('提示词'), '霓虹夜景中的古风屋檐')
  await click(find('button', '生成'))
  const submitCall = backend.state.calls.findLast((c) => c.endpoint === 'jobs/submit')
  assert.ok(submitCall)
  assert.equal(submitCall.payload.kind, 'image')
  assert.equal(submitCall.payload.prompt, '霓虹夜景中的古风屋檐')
  assert.equal(submitCall.payload.steps, 12)
  assert.equal(submitCall.payload.seed, 202612)
  assert.deepEqual(submitCall.payload.loras, [{ name: 'anime_line.safetensors', weight: 1 }])
  assert.ok(submitCall.payload.request_id.startsWith('ui_'))

  // Live running placeholder card appears with progress & cancel works
  const liveCard = document.querySelector('.wa-card-job[data-status="running"]')
  assert.ok(liveCard, 'live running placeholder card rendered immediately')
  assert.match(textOf(liveCard), /42%/)
  await click(find('button', '取消', liveCard))
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'jobs/cancel'))

  // Failed job card shows Chinese error & retry calls jobs/retry
  const failedCard = document.querySelector('.wa-card-job[data-status="failed"]')
  assert.ok(failedCard)
  assert.match(textOf(failedCard), /生成中断/)
  await click(find('button', /重试/, failedCard))
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'jobs/retry' && c.payload.id === 'job_failed_1'))

  // Pagination: load more
  await click(find('button', '加载更多'))
  assert.ok(document.querySelector('[data-asset-id="ast_img_page2"]'), 'cursor pagination appends page 2')

  // Debounced search
  await typeInto(byLabel('搜索提示词'), '赛博女孩')
  await settle(3, 120)
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'assets/list' && c.payload.q === '赛博女孩'))
  await click(byLabel('清除搜索'))
  await settle(3, 120)

  // Asset viewer on image: check specs, collapsible prompt, reveal, use same params, rerun new seed, delete + undo
  await click(document.querySelector('[data-asset-id="ast_img_1"] .wa-card-hit'))
  const viewer = document.querySelector('.wa-viewer')
  assert.ok(viewer, 'viewer opens on asset click')
  assert.match(textOf(viewer), /987654/)
  assert.match(textOf(viewer), /anime_line\.safetensors/)

  // Reveal in file manager
  await click(find('button', /打开文件位置/, viewer))
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'assets/reveal' && c.payload.id === 'ast_img_1'))

  // Re-run with new seed (must NOT pass old seed)
  await click(find('button', /再来一次/, viewer))
  const rerunCall = backend.state.calls.findLast((c) => c.endpoint === 'jobs/submit')
  assert.equal(rerunCall.payload.seed, undefined, '再来一次 must omit old seed so core picks a new one')
  assert.equal(document.querySelector('.wa-viewer'), null, 'viewer closes after rerun')

  // Open image again -> 用同样参数 populates composer with exact seed
  await click(document.querySelector('[data-asset-id="ast_img_1"] .wa-card-hit'))
  await click(find('button', /用同样参数/, document.querySelector('.wa-viewer')))
  assert.equal(byLabel('提示词').value, '雨夜街头的赛博女孩')

  // Open video asset -> verify custom VideoPlayer (no native controls attribute!)
  await click(document.querySelector('[data-asset-id="ast_vid_1"] .wa-card-hit'))
  const videoEl = document.querySelector('.wa-viewer video')
  assert.ok(videoEl, 'video viewer mounts <video>')
  assert.equal(videoEl.hasAttribute('controls'), false, 'must NOT expose native browser video controls (DESIGN.md §6)')
  assert.match(videoEl.getAttribute('src'), /\/win-aigc\/media\/ast_vid_1\/file/)

  // Layered Escape: closes viewer and calls preventDefault()
  const escViewer = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  await act(async () => { document.querySelector('main.vora-win-aigc').dispatchEvent(escViewer) })
  await settle()
  assert.equal(escViewer.defaultPrevented, true, 'Escape closing viewer prevents host close')
  assert.equal(document.querySelector('.wa-viewer'), null)

  // Second Escape when nothing is open must NOT claim event
  const escIdle = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  await act(async () => { document.querySelector('main.vora-win-aigc').dispatchEvent(escIdle) })
  assert.equal(escIdle.defaultPrevented, false, 'Escape with no open layer passes through to Host')

  // Delete image -> Undo Toast restores it
  await click(document.querySelector('[data-asset-id="ast_img_1"] .wa-card-hit'))
  await click(find('button', /删除/, document.querySelector('.wa-viewer')))
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'assets/delete' && c.payload.id === 'ast_img_1'))
  assert.equal(document.querySelector('[data-asset-id="ast_img_1"]'), null)
  const undoBtn = find('button', '撤销', document.querySelector('.wa-toast'))
  await click(undoBtn)
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'assets/restore' && c.payload.id === 'ast_img_1'))

  // Trash view -> restore deleted asset
  await click(byLabel('回收站'))
  assert.ok(document.querySelector('[data-asset-id="ast_trash_1"]'), 'trash lists deleted items')
  await click(find('button', '恢复', document.querySelector('[data-asset-id="ast_trash_1"]')))
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'assets/restore' && c.payload.id === 'ast_trash_1'))
  await click(find('button', '返回全部'))

  // Video mode + file import -> submit video
  await click(find('[role="radio"]', /视频/))
  const fileInput = byLabel('导入首帧图片文件')
  const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])
  const fakeFile = new File([pngBytes], 'first.png', { type: 'image/png' })
  fakeFile.arrayBuffer = async () => pngBytes.buffer
  Object.defineProperty(fileInput, 'files', { value: [fakeFile], configurable: true })
  await act(async () => { fileInput.dispatchEvent(new dom.window.Event('change', { bubbles: true })) })
  await settle(6)
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'assets/import' && c.payload.media_type === 'image/png'))
  await typeInto(byLabel('提示词'), '镜头缓缓推近，发丝微动')
  await click(find('button', '生成'))
  const videoSubmit = backend.state.calls.findLast((c) => c.endpoint === 'jobs/submit')
  assert.equal(videoSubmit.payload.kind, 'video')
  assert.match(videoSubmit.payload.input_asset_id, /^ast_imp_/)

  // Environment capsule: pause, resume, release VRAM
  const capsule = document.querySelector('.wa-env-capsule')
  assert.ok(capsule)
  await pointerClick(capsule)
  const pauseSwitch = byLabel('暂停生成')
  await click(pauseSwitch)
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'queue/pause'))
  await click(byLabel('暂停生成'))
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'queue/resume'))
  // Cancel any running jobs so Release VRAM is enabled
  for (const j of backend.state.jobs) if (j.status === 'running') j.status = 'canceled'
  await click(byLabel('暂停生成'))
  await click(byLabel('暂停生成'))
  await click(find('button', '释放显存'))
  assert.ok(backend.state.calls.some((c) => c.endpoint === 'engines/release' && c.payload.id === 'comfyui'))

  await unmount()
}

// 5. Regression: polling completion (running -> succeeded) must refresh assets with an independent, unaborted signal
{
  const backend = makeFakeBackend()
  backend.state.jobs = []
  const unmount = await mountWithBackend(backend)
  await typeInto(byLabel('提示词'), '回归测试自动刷新成品')
  await click(find('button', '生成'))
  assert.ok(document.querySelector('.wa-card-job[data-status="running"]'))
  // Transition the running job to succeeded and add its finished asset before the 1s poll fires.
  const activeJob = backend.state.jobs[0]
  activeJob.status = 'succeeded'
  activeJob.progress = 100
  activeJob.asset_id = 'ast_auto_done_1'
  activeJob.updated_at = Math.floor(Date.now() / 1000) + 1
  backend.state.assets.unshift({
    id: 'ast_auto_done_1',
    job_id: activeJob.id,
    kind: 'image',
    origin: 'generated',
    sha256: 'auto1',
    width: 768,
    height: 1344,
    duration_ms: null,
    has_thumb: true,
    prompt: '回归测试自动刷新成品',
    workflow_id: 'krea2_turbo',
    engine: 'comfyui',
    input_asset_id: null,
    created_at: Math.floor(Date.now() / 1000) + 1,
    deleted_at: null,
  })
  await settle(6, 250)
  assert.ok(document.querySelector('[data-asset-id="ast_auto_done_1"]'), 'completed job must refresh gallery without aborting assets/list')
  await unmount()
}

// Engine settings: opened from the checklist, field error stays on its field, saving reruns the environment check.
{
  const backend = makeFakeBackend()
  backend.state.doctorOk = false
  const unmount = await mountWithBackend(backend)
  await click(find('.wa-checklist button', /引擎设置/))
  const dialog = find('.wa-dialog')
  assert.equal(textOf(find('.wa-dialog-title', undefined, dialog)), '引擎设置')
  const url = dialog.querySelector('#wa-setting-comfyuiUrl')
  assert.equal(url.value, 'http://127.0.0.1:8000')
  assert.match(dialog.querySelector('#wa-setting-assetsDir').placeholder, /^默认：C:\\Vora/)
  await typeInto(url, '127.0.0.1:8188')
  await click(find('button', '保存', dialog))
  assert.equal(url.getAttribute('aria-invalid'), 'true')
  assert.match(textOf(find('#wa-setting-comfyuiUrl-error')), /ComfyUI 地址/)
  assert.ok(document.querySelector('.wa-dialog'), 'dialog stays open on a field error')
  await typeInto(url, 'http://127.0.0.1:8188')
  await typeInto(dialog.querySelector('#wa-setting-telaBin'), 'D:\\Tela\\tela.exe')
  const doctorRuns = backend.state.calls.filter((call) => call.endpoint === 'doctor/run').length
  await click(find('button', '保存', dialog))
  assert.equal(document.querySelector('.wa-dialog'), null, 'dialog closes after saving')
  assert.deepEqual(backend.state.settings, { comfyuiUrl: 'http://127.0.0.1:8188', comfyuiDir: '', telaBin: 'D:\\Tela\\tela.exe', telaModelsDir: '', assetsDir: '' })
  assert.ok(backend.state.calls.filter((call) => call.endpoint === 'doctor/run').length > doctorRuns, 'saving reruns the environment check')
  assert.match(textOf(document.body), /设置已保存/)
  await unmount()
}

console.error = originalError
assert.deepEqual(consoleErrors, [], `unexpected console errors: ${consoleErrors.join('; ')}`)
await act(async () => { root.unmount() })
dom.window.close()
console.log('win-aigc client checks passed: mount/teardown, macOS introduction, engine settings, checklist->gallery, partial readiness, image+LoRA submit/cancel/retry, video import+submit, filters/search/pagination, custom VideoPlayer viewer/rerun/delete-undo/trash, env capsule pause/release, layered Esc')
