/** 本地生成 page operations. Field names are fixed here; the App validates every value range again. */
const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const shape = (required = {}, optional = {}) => {
  const fields = { ...required, ...optional }
  return value => record(value) && Object.keys(required).every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(fields, key) && fields[key](value[key]))
}
const text = limit => value => typeof value === 'string' && value.length <= limit && !value.includes('\0')
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/u.test(value)
const number = value => typeof value === 'number' && Number.isFinite(value)
const bool = value => typeof value === 'boolean'
const optional = check => value => value === null || value === undefined || check(value)
const choice = (...values) => value => values.includes(value)
function json(value, depth = 0) {
  if (depth > 6) return false
  if (record(value)) return Object.keys(value).length <= 64 && Object.entries(value).every(([key, child]) =>
    !['__proto__', 'prototype', 'constructor'].includes(key) && json(child, depth + 1))
  if (Array.isArray(value)) return value.length <= 64 && value.every(child => json(child, depth + 1))
  return value === null || text(4096)(value) || bool(value) || number(value)
}
const none = shape()
const asset = shape({ id })
const loraName = value => text(512)(value) && !/[\x00-\x1f<>:"|?*]/u.test(value) &&
  value.split(/[\\/]/u).every(part => part && part === part.trim() && !part.endsWith('.') &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part))
const loraNames = value => Array.isArray(value) && value.length > 0 && value.length <= 4096 &&
  value.every(loraName) && new Set(value).size === value.length
const line = limit => value => text(limit)(value) && !/[\x00-\x1f\x7f]/u.test(value)
const tags = value => Array.isArray(value) && value.length > 0 && value.length <= 64 &&
  value.every(tag => line(12)(tag) && tag && tag.trim() === tag)
const loraFields = shape({}, {
  alias: line(200), words: line(200), note: text(500), star: bool, add: tags, drop: tags,
  sample: value => value === null || id(value),
  strength: value => number(value) && value >= -4 && value <= 4,
})
const loraPatch = value => loraFields(value) && Object.keys(value).length > 0 &&
  !value.add?.some(tag => value.drop?.includes(tag))
const fields = shape({ name: text(64), params: value => record(value) && json(value), inputs: value => record(value) && json(value) })
const stream = shape({ streamId: value => typeof value === 'string' && /^[a-f0-9]{32}$/u.test(value) })
const settings = shape({}, Object.fromEntries(['comfyuiUrl', 'comfyuiDir', 'telaBin', 'telaModelsDir', 'assetsDir'].map(key => [key, text(4096)])))
const submit = shape({ request_id: text(128), workflow_id: id }, {
  prompt: text(10000), params: value => record(value) && json(value),
  inputs: value => record(value) && json(value) && Object.values(value).every(id),
  source: optional(value => record(value) && json(value) && JSON.stringify(value).length <= 4096),
})

export const winAigcOperations = {
  'win-aigc/environment/get': none,
  'win-aigc/environment/refresh': none,
  'win-aigc/environment/plan': shape({}, { ids: value => Array.isArray(value) && value.length <= 6 && value.every(id), directory: text(4096), autoStart: bool }),
  'win-aigc/environment/start': shape({ revision: id }),
  'win-aigc/environment/confirm': shape({ id, revision: id }),
  'win-aigc/environment/pause': none,
  'win-aigc/environment/resume': none,
  'win-aigc/environment/cancel': none,
  'win-aigc/environment/launch': none,
  'win-aigc/environment/update': asset,
  'win-aigc/environment/remove': asset,
  'win-aigc/environment/use': shape({ id, path: text(4096) }),
  'win-aigc/environment/folder': shape({}, { id }),
  'win-aigc/status/get': none,
  'win-aigc/doctor/run': none,
  'win-aigc/options/get': none,
  'win-aigc/workflows/inspect': shape({ name: text(64), json: text(1024 * 1024) }),
  'win-aigc/workflows/edit': shape({ id, hash: id }),
  'win-aigc/workflows/trial': shape({ id, fields, prompt: text(10000), params: value => record(value) && json(value),
    inputs: value => record(value) && json(value) && Object.values(value).every(id) }),
  'win-aigc/workflows/status': asset,
  'win-aigc/workflows/save': shape({ id, fields }),
  'win-aigc/workflows/delete': asset,
  'win-aigc/workflows/undo': asset,
  'win-aigc/workflows/close': asset,
  'win-aigc/models/folder': shape({ engine: choice('comfyui', 'tela'), category: id }),
  'win-aigc/loras/list': shape({}, { refresh: bool }),
  'win-aigc/loras/reveal': shape({ name: loraName }),
  'win-aigc/loras/update': shape({ names: loraNames, patch: loraPatch }),
  'win-aigc/loras/sample': shape({ name: loraName, asset_id: id }),
  'win-aigc/settings/get': none,
  'win-aigc/settings/update': shape({ values: settings }),
  'win-aigc/jobs/submit': submit,
  'win-aigc/batches/list': shape({}, { cursor: optional(text(512)), limit: optional(number) }),
  'win-aigc/jobs/list': shape({}, {
    since: optional(number), status: optional(value => text(128)(value) || (Array.isArray(value) && value.length <= 5 && value.every(text(16)))),
    batch_id: optional(id), limit: optional(number),
  }),
  'win-aigc/jobs/get': asset,
  'win-aigc/jobs/cancel': asset,
  'win-aigc/jobs/retry': shape({ id }, { request_id: optional(text(128)), new_seed: bool }),
  'win-aigc/queue/pause': none,
  'win-aigc/queue/resume': none,
  'win-aigc/engines/release': shape({ id: value => typeof value === 'string' && /^[a-z0-9_-]{1,32}$/u.test(value) }),
  'win-aigc/assets/folder': none,
  'win-aigc/assets/list': shape({}, {
    kind: optional(choice('', 'image', 'video')), q: optional(text(200)), since: optional(number), until: optional(number),
    workflow_id: optional(id), lora: optional(text(512)), ratio: optional(text(64)),
    source: optional(choice('me', 'vora')), origin: optional(choice('generated', 'imported')),
    deleted: optional(choice('exclude', 'include', 'only')), cursor: optional(text(512)), limit: optional(number),
  }),
  'win-aigc/assets/get': shape({ id }, { include_deleted: bool }),
  'win-aigc/assets/import': shape({ data: value => typeof value === 'string' && value.length <= 70 * 1024 * 1024 && /^[A-Za-z0-9+/]*={0,2}$/u.test(value) },
    { media_type: choice('image/png', 'image/jpeg', 'image/webp', 'image/bmp'), trial: id }),
  'win-aigc/assets/delete': asset,
  'win-aigc/assets/restore': asset,
  'win-aigc/assets/reveal': asset,
  'win-aigc/media/open': shape({
    path: value => typeof value === 'string' && /^\/win-aigc\/media\/[A-Za-z0-9_-]{4,64}\/(?:file|thumb)(?:\/deleted)?$/u.test(value),
  }, { range: value => typeof value === 'string' && /^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/u.test(value) }),
  'win-aigc/media/read': stream,
  'win-aigc/media/close': stream,
}

const job = { id: 'job_1' }
const draft = { id: 'trial_1', fields: { name: '缩放', inputs: {}, params: {} } }
export const winAigcExamples = {
  'win-aigc/environment/get': {},
  'win-aigc/environment/refresh': {},
  'win-aigc/environment/plan': { ids: ['comfy', 'krea2_turbo'], autoStart: true },
  'win-aigc/environment/start': { revision: 'abc' },
  'win-aigc/environment/confirm': { id: 'card', revision: 'abc' },
  'win-aigc/environment/pause': {},
  'win-aigc/environment/resume': {},
  'win-aigc/environment/cancel': {},
  'win-aigc/environment/launch': {},
  'win-aigc/environment/update': { id: 'comfy' },
  'win-aigc/environment/remove': { id: 'tela' },
  'win-aigc/environment/use': { id: 'comfy', path: 'C:/ComfyUI' },
  'win-aigc/environment/folder': { id: 'upscale' },
  'win-aigc/workflows/inspect': { name: '缩放', json: '{}' },
  'win-aigc/workflows/edit': { id: 'imported_1', hash: 'abc' },
  'win-aigc/workflows/trial': { ...draft, prompt: '', params: {}, inputs: {} },
  'win-aigc/workflows/status': { id: draft.id }, 'win-aigc/workflows/save': draft,
  'win-aigc/workflows/delete': { id: draft.id }, 'win-aigc/workflows/undo': { id: draft.id },
  'win-aigc/workflows/close': { id: draft.id },
  'win-aigc/status/get': {}, 'win-aigc/doctor/run': {}, 'win-aigc/options/get': {}, 'win-aigc/settings/get': {},
  'win-aigc/settings/update': { values: { comfyuiUrl: 'http://127.0.0.1:8000', comfyuiDir: '', telaBin: '', telaModelsDir: '', assetsDir: '' } },
  'win-aigc/jobs/submit': { request_id: 'ui_1', workflow_id: 'krea2_turbo', prompt: '雨夜街头', params: { count: 4, loras: [{ name: 'a.safetensors', weight: 0.8 }] }, inputs: {}, source: { by: 'me' } },
  'win-aigc/batches/list': { limit: 20 },
  'win-aigc/models/folder': { engine: 'comfyui', category: 'loras' },
  'win-aigc/loras/sample': { name: 'styles\\portrait.safetensors', asset_id: 'ast_1' },
  'win-aigc/loras/list': { refresh: true },
  'win-aigc/loras/reveal': { name: 'styles\\portrait.safetensors' },
  'win-aigc/loras/update': { names: ['styles\\portrait.safetensors'], patch: { alias: '人像', star: true, add: ['肖像'] } },
  'win-aigc/jobs/list': { limit: 60 }, 'win-aigc/jobs/get': job, 'win-aigc/jobs/cancel': job,
  'win-aigc/jobs/retry': { ...job, new_seed: true }, 'win-aigc/queue/pause': {}, 'win-aigc/queue/resume': {},
  'win-aigc/engines/release': { id: 'comfyui' }, 'win-aigc/assets/list': { kind: 'image', limit: 40 },
  'win-aigc/assets/folder': {}, 'win-aigc/assets/get': { id: 'ast_1' }, 'win-aigc/assets/import': { data: 'AAAA', media_type: 'image/png' },
  'win-aigc/assets/delete': { id: 'ast_1' }, 'win-aigc/assets/restore': { id: 'ast_1' }, 'win-aigc/assets/reveal': { id: 'ast_1' },
  'win-aigc/media/open': { path: '/win-aigc/media/ast_1/thumb' },
  'win-aigc/media/read': { streamId: 'a'.repeat(32) }, 'win-aigc/media/close': { streamId: 'a'.repeat(32) },
}
