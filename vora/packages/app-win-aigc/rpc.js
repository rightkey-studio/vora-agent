// Page operations of the 本地生成 App. Strictly validates every endpoint and parameter before
// forwarding to the Python core; every failure envelope carries `details.issues: []` (KB-021 / KB-313).
import { WinAigcError, isPlainObject, sanitizeDetails, sanitizeText } from './errors.js'
import { winAigcOperations } from '../client-api/win-aigc.mjs'

const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/u
const ENGINE_ID_RE = /^[a-z0-9_-]{1,32}$/u
const JOB_STATUSES = new Set(['queued', 'running', 'succeeded', 'failed', 'canceled'])
const DELETED_MODES = new Set(['exclude', 'include', 'only'])
const ALLOWED_IMPORT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/bmp'])
const MAX_IMPORT_BYTES = 50 * 1024 * 1024
const MAX_SOURCE_JSON_BYTES = 8 * 1024

function bad(message) {
  throw new WinAigcError('bad_request', message)
}

function checkFields(raw, endpoint, allowed) {
  if (!isPlainObject(raw)) bad(`${endpoint} 的参数必须是对象`)
  const extra = Object.keys(raw).find((key) => !allowed.includes(key))
  if (extra !== undefined) bad(`${endpoint} 不接受参数 ${extra}`)
  return raw
}

function requireSafeId(value, label) {
  if (typeof value !== 'string' || !SAFE_ID_RE.test(value.trim())) bad(`${label}无效`)
  return value.trim()
}

function optionalSafeId(value, label) {
  if (value === undefined || value === null || value === '') return undefined
  return requireSafeId(value, label)
}

function requireText(value, label, maxLen) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLen) bad(`${label}无效`)
  return value
}

function optionalText(value, label, maxLen) {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string' || value.length > maxLen) bad(`${label}无效`)
  return value
}

function optionalInt(value, label, min, max) {
  if (value === undefined || value === null) return undefined
  if (!Number.isSafeInteger(value) || value < min || value > max) bad(`${label}必须是 ${min} 到 ${max} 之间的整数`)
  return value
}

function optionalFiniteNumber(value, label, min, max) {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) bad(`${label}数值无效`)
  return value
}

function checkJson(value, depth = 0) {
  if (depth > 6) bad('参数嵌套层级过多')
  if (isPlainObject(value)) {
    if (Object.keys(value).length > 64) bad('参数过多')
    for (const [key, item] of Object.entries(value)) {
      if (['constructor', 'prototype', '__proto__'].includes(key)) bad('参数名称无效')
      checkJson(item, depth + 1)
    }
  } else if (Array.isArray(value)) {
    if (value.length > 64) bad('参数列表过长')
    value.forEach(item => checkJson(item, depth + 1))
  } else if (typeof value === 'string') {
    if (value.length > 4096 || value.includes('\0')) bad('文字参数无效')
  } else if (value !== null && typeof value !== 'boolean' && !Number.isFinite(value)) bad('参数值无效')
}

function optionalSource(value) {
  if (value === undefined || value === null) return undefined
  if (!isPlainObject(value)) bad('source 必须是对象')
  checkJson(value)
  const serialized = JSON.stringify(value)
  if (serialized.length > MAX_SOURCE_JSON_BYTES) bad('source 内容过大')
  return value
}

export function validateJobSubmitPayload(raw) {
  const p = checkFields(raw, 'jobs/submit', ['request_id', 'workflow_id', 'prompt', 'params', 'inputs', 'source'])
  const { params = {}, inputs = {}, prompt = '' } = p
  if (!isPlainObject(params) || !isPlainObject(inputs)) bad('参数和输入图必须是对象')
  if (typeof prompt !== 'string' || prompt.length > 10000 || prompt.includes('\0')) bad('提示词无效')
  checkJson(params)
  checkJson(inputs)
  for (const id of Object.values(inputs)) requireSafeId(id, '输入成品编号')
  return {
    request_id: requireText(p.request_id, '请求编号', 128).trim(),
    workflow_id: requireSafeId(p.workflow_id, '工作流编号'),
    prompt, params, inputs, source: optionalSource(p.source) ?? { by: 'me' },
  }
}

function buildQuery(params) {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') qs.set(key, String(value))
  }
  const text = qs.toString()
  return text ? `?${text}` : ''
}

/**
 * @param {object} core The running `CoreProcess`.
 * @param {{ get(): object, update(values: object): Promise<object> }} settings App-owned engine settings.
 * @param {object} environment App-owned installation queue.
 * @returns {(endpoint: string, raw: unknown, signal?: AbortSignal) => Promise<{ ok: boolean }>} Envelope dispatcher.
 */
export function createRpcHandler(core, settings, environment) {
  async function dispatch(endpoint, raw, signal) {
    if (endpoint.startsWith('environment/')) {
      const action = endpoint.slice('environment/'.length)
      const fields = { confirm: ['id', 'revision'], start: ['revision'], plan: ['ids', 'directory', 'autoStart'], use: ['id', 'path'], remove: ['id'], update: ['id'], folder: ['id'] }
      const allowed = Object.hasOwn(fields, action) ? fields[action] : []
      return environment.request(action, checkFields(raw, endpoint, allowed))
    }
    switch (endpoint) {
      case 'settings/get':
        checkFields(raw, endpoint, [])
        return settings.get()

      case 'settings/update': {
        const p = checkFields(raw, endpoint, ['values'])
        return settings.update(p.values)
      }

      case 'status/get':
        checkFields(raw, endpoint, [])
        return core.callJson('/v1/status', { signal })

      case 'doctor/run':
        checkFields(raw, endpoint, [])
        return core.callJson('/v1/doctor', { method: 'POST', json: {}, signal })

      case 'options/get':
        checkFields(raw, endpoint, [])
        return core.callJson('/v1/options', { signal })

      case 'workflows/inspect': {
        const p = checkFields(raw, endpoint, ['name', 'json'])
        const body = { name: requireText(p.name, '工作流名称', 64), json: requireText(p.json, '工作流文件', 1024 * 1024) }
        return core.callJson('/v1/workflows/inspect', { method: 'POST', json: body, signal })
      }
      case 'workflows/edit':
      case 'workflows/trial':
      case 'workflows/status':
      case 'workflows/save':
      case 'workflows/delete':
      case 'workflows/undo':
      case 'workflows/close': {
        const trial = endpoint === 'workflows/trial', save = endpoint === 'workflows/save', edit = endpoint === 'workflows/edit'
        const p = checkFields(raw, endpoint, trial ? ['id', 'fields', 'prompt', 'params', 'inputs']
          : save ? ['id', 'fields'] : edit ? ['id', 'hash'] : ['id'])
        const body = { id: requireSafeId(p.id, '工作流编号') }
        if (edit) body.hash = requireSafeId(p.hash, '工作流版本')
        if (trial || save) {
          checkFields(p.fields, '工作流设置', ['name', 'params', 'inputs'])
          checkJson(p.fields)
          body.fields = p.fields
        }
        if (trial) {
          const { prompt, params, inputs } = validateJobSubmitPayload({
            request_id: body.id, workflow_id: body.id, prompt: p.prompt, params: p.params, inputs: p.inputs,
          })
          Object.assign(body, { prompt, params, inputs })
        }
        return core.callJson('/v1/' + endpoint, { method: 'POST', json: body, signal })
      }

      case 'models/folder': {
        const { engine, category } = checkFields(raw, endpoint, ['engine', 'category'])
        if (!['comfyui', 'tela'].includes(engine)) bad('引擎无效')
        return core.callJson('/v1/models/folder', { method: 'POST', json: { engine, category: requireSafeId(category, '目录类别') }, signal })
      }

      case 'loras/list':
      case 'loras/reveal':
      case 'loras/update':
      case 'loras/sample': {
        if (!winAigcOperations['win-aigc/' + endpoint](raw)) bad('LoRA 名称或修改内容无效')
        return core.callJson('/v1/' + endpoint, { method: 'POST', json: raw, signal })
      }

      case 'jobs/submit': {
        const body = validateJobSubmitPayload(raw)
        return core.callJson('/v1/jobs', { method: 'POST', json: body, signal })
      }

      case 'batches/list': {
        const p = checkFields(raw, endpoint, ['cursor', 'limit'])
        const cursor = optionalText(p.cursor, '分页游标', 512)
        const limit = optionalInt(p.limit, '每页批次', 1, 100)
        return core.callJson('/v1/batches' + buildQuery({ cursor, limit }), { signal })
      }

      case 'jobs/list': {
        const p = checkFields(raw, endpoint, ['since', 'status', 'batch_id', 'limit'])
        const since = optionalFiniteNumber(p.since, 'since', 0, 1e13)
        let status
        if (p.status !== undefined && p.status !== null && p.status !== '') {
          const items = Array.isArray(p.status)
            ? p.status
            : typeof p.status === 'string'
              ? p.status.split(',').map((s) => s.trim()).filter(Boolean)
              : bad('status 参数无效')
          if (!items.length || !items.every((item) => JOB_STATUSES.has(item))) bad('status 参数无效')
          status = items.join(',')
        }
        const batchId = optionalSafeId(p.batch_id, 'batch_id')
        const limit = optionalInt(p.limit, 'limit', 1, 200)
        return core.callJson('/v1/jobs' + buildQuery({ since, status, batch_id: batchId, limit }), { signal })
      }

      case 'jobs/get': {
        const p = checkFields(raw, endpoint, ['id'])
        const id = requireSafeId(p.id, '任务编号')
        return core.callJson(`/v1/jobs/${encodeURIComponent(id)}`, { signal })
      }

      case 'jobs/cancel': {
        const p = checkFields(raw, endpoint, ['id'])
        const id = requireSafeId(p.id, '任务编号')
        return core.callJson(`/v1/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST', json: {}, signal })
      }

      case 'jobs/retry': {
        const p = checkFields(raw, endpoint, ['id', 'request_id', 'new_seed'])
        const id = requireSafeId(p.id, '任务编号')
        const body = {}
        if (p.request_id !== undefined && p.request_id !== null) {
          body.request_id = requireText(p.request_id, 'request_id', 128).trim()
        }
        if (p.new_seed !== undefined) {
          if (typeof p.new_seed !== 'boolean') bad('new_seed 必须是布尔值')
          body.new_seed = p.new_seed
        }
        return core.callJson(`/v1/jobs/${encodeURIComponent(id)}/retry`, { method: 'POST', json: body, signal })
      }

      case 'queue/pause':
        checkFields(raw, endpoint, [])
        return core.callJson('/v1/queue/pause', { method: 'POST', json: {}, signal })

      case 'queue/resume':
        checkFields(raw, endpoint, [])
        return core.callJson('/v1/queue/resume', { method: 'POST', json: {}, signal })

      case 'engines/release': {
        const p = checkFields(raw, endpoint, ['id'])
        if (typeof p.id !== 'string' || !ENGINE_ID_RE.test(p.id)) bad('引擎编号无效')
        return core.callJson(`/v1/engines/${encodeURIComponent(p.id)}/release`, { method: 'POST', json: {}, signal })
      }

      case 'assets/folder':
        checkFields(raw, endpoint, [])
        return core.callJson('/v1/assets/folder', { method: 'POST', json: {}, signal })

      case 'assets/list': {
        const p = checkFields(raw, endpoint, ['kind', 'q', 'since', 'until', 'deleted', 'cursor', 'limit', 'workflow_id', 'lora', 'ratio', 'source', 'origin'])
        if (p.kind !== undefined && p.kind !== null && p.kind !== '' && p.kind !== 'image' && p.kind !== 'video') {
          bad('成品类型必须是 image 或 video')
        }
        const workflow_id = optionalSafeId(p.workflow_id, '工作流编号')
        const lora = optionalText(p.lora, 'LoRA 名称', 512)
        const ratio = optionalText(p.ratio, '比例', 64)
        const source = optionalText(p.source, '提交来源', 16)
        const origin = optionalText(p.origin, '成品来源', 16)
        const q = optionalText(p.q, '搜索词', 200)
        const since = optionalFiniteNumber(p.since, 'since', 0, 1e13)
        const until = optionalFiniteNumber(p.until, 'until', 0, 1e13)
        if (p.deleted !== undefined && p.deleted !== null && !DELETED_MODES.has(p.deleted)) {
          bad('deleted 筛选参数无效')
        }
        const cursor = optionalText(p.cursor, '分页游标', 512)
        const limit = optionalInt(p.limit, 'limit', 1, 100)
        return core.callJson(
          '/v1/assets' + buildQuery({ kind: p.kind || undefined, q, since, until, deleted: p.deleted, cursor, limit, workflow_id, lora, ratio, source, origin }),
          { signal },
        )
      }

      case 'assets/get': {
        const p = checkFields(raw, endpoint, ['id', 'include_deleted'])
        const id = requireSafeId(p.id, '成品编号')
        if (p.include_deleted !== undefined && typeof p.include_deleted !== 'boolean') bad('include_deleted 必须是布尔值')
        const qs = p.include_deleted ? '?include_deleted=1' : ''
        return core.callJson(`/v1/assets/${encodeURIComponent(id)}${qs}`, { signal })
      }

      case 'assets/import': {
        const p = checkFields(raw, endpoint, ['data', 'media_type', 'trial'])
        if (typeof p.data !== 'string' || !p.data.trim()) bad('缺少图片数据')
        const mediaType = typeof p.media_type === 'string' && p.media_type.trim() ? p.media_type.trim().toLowerCase() : 'image/png'
        if (!ALLOWED_IMPORT_TYPES.has(mediaType)) bad('仅支持 PNG、JPEG、WebP 或 BMP 图片')
        const approxBytes = Math.ceil((p.data.length * 3) / 4)
        if (approxBytes > MAX_IMPORT_BYTES) bad('图片超过 50 MB 上限')
        const bytes = Buffer.from(p.data, 'base64')
        if (!bytes.length || bytes.length > MAX_IMPORT_BYTES) bad('图片数据无效或超过上限')
        const query = p.trial === undefined ? '' : buildQuery({ trial: requireSafeId(p.trial, '试跑编号') })
        return core.callJson('/v1/assets/import' + query, {
          method: 'POST',
          rawBody: bytes,
          headers: { 'Content-Type': mediaType },
          signal,
        })
      }

      case 'assets/delete': {
        const p = checkFields(raw, endpoint, ['id'])
        const id = requireSafeId(p.id, '成品编号')
        return core.callJson(`/v1/assets/${encodeURIComponent(id)}/delete`, { method: 'POST', json: {}, signal })
      }

      case 'assets/restore': {
        const p = checkFields(raw, endpoint, ['id'])
        const id = requireSafeId(p.id, '成品编号')
        return core.callJson(`/v1/assets/${encodeURIComponent(id)}/restore`, { method: 'POST', json: {}, signal })
      }

      case 'assets/reveal': {
        const p = checkFields(raw, endpoint, ['id'])
        const id = requireSafeId(p.id, '成品编号')
        return core.callJson(`/v1/assets/${encodeURIComponent(id)}/reveal`, { method: 'POST', json: {}, signal })
      }

      default:
        bad(`没有 ${String(endpoint)} 这个操作`)
    }
  }

  return async (endpoint, raw, signal) => {
    try {
      signal?.throwIfAborted()
      const value = await dispatch(endpoint, raw, signal)
      signal?.throwIfAborted()
      return { ok: true, value }
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') {
        return {
          ok: false,
          error: {
            code: 'aborted',
            message: '本地生成请求已取消',
            details: { domainCode: 'aborted', issues: [] },
          },
        }
      }
      if (error instanceof WinAigcError) {
        return {
          ok: false,
          error: {
            code: error.code,
            message: sanitizeText(error.message),
            details: { domainCode: error.code, issues: [], ...sanitizeDetails(error.details) },
          },
        }
      }
      return {
        ok: false,
        error: {
          code: 'win_aigc_error',
          message: '本地生成操作失败，请稍后重试',
          details: { domainCode: 'win_aigc_error', issues: [] },
        },
      }
    }
  }
}
