// Page operations of the 本地生成 App. Strictly validates every endpoint and parameter before
// forwarding to the Python core; every failure envelope carries `details.issues: []` (KB-021 / KB-313).
import { WinAigcError, isPlainObject, sanitizeDetails, sanitizeText } from './errors.js'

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

function optionalLoras(value) {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value) || value.length > 16) bad('LoRA 列表无效，最多 16 项')
  return value.map((item) => {
    if (!isPlainObject(item)) bad('LoRA 项必须是对象')
    const extra = Object.keys(item).find((key) => key !== 'name' && key !== 'weight')
    if (extra !== undefined) bad(`LoRA 项不接受参数 ${extra}`)
    const name = requireText(item.name, 'LoRA 文件名', 260).trim()
    if (name.includes('/') || name.includes('\\') || name.includes('..')) bad('LoRA 文件名不能包含路径分隔符')
    const weight = item.weight === undefined ? 1.0 : optionalFiniteNumber(item.weight, 'LoRA 权重', -4, 4)
    return { name, weight }
  })
}

function optionalSource(value) {
  if (value === undefined || value === null) return undefined
  if (!isPlainObject(value)) bad('source 必须是对象')
  const serialized = JSON.stringify(value)
  if (serialized.length > MAX_SOURCE_JSON_BYTES) bad('source 内容过大')
  return value
}

export function validateJobSubmitPayload(raw) {
  const allowed = [
    'request_id', 'kind', 'prompt', 'count', 'workflow_id',
    'width', 'height', 'steps', 'cfg', 'sampler', 'scheduler',
    'loras', 'frames', 'shift', 'audio', 'seed', 'input_asset_id', 'source',
  ]
  const p = checkFields(raw, 'jobs/submit', allowed)
  const requestId = requireText(p.request_id, 'request_id', 128).trim()
  const kind = p.kind
  if (kind !== 'image' && kind !== 'video') bad('任务类型必须是 image 或 video')
  const prompt = requireText(p.prompt, '提示词', 10000)
  const maxCount = kind === 'image' ? 8 : 1
  const count = optionalInt(p.count, '生成数量', 1, maxCount) ?? 1

  const body = {
    request_id: requestId,
    kind,
    prompt,
    count,
  }
  const workflowId = optionalSafeId(p.workflow_id, '工作流编号')
  if (workflowId !== undefined) body.workflow_id = workflowId
  const width = optionalInt(p.width, '宽度', 64, 4096)
  if (width !== undefined) body.width = width
  const height = optionalInt(p.height, '高度', 64, 4096)
  if (height !== undefined) body.height = height
  const steps = optionalInt(p.steps, '步数', 1, 200)
  if (steps !== undefined) body.steps = steps
  const cfg = optionalFiniteNumber(p.cfg, 'CFG', 0, 50)
  if (cfg !== undefined) body.cfg = cfg
  const sampler = optionalText(p.sampler, '采样器', 64)
  if (sampler !== undefined) body.sampler = sampler
  const scheduler = optionalText(p.scheduler, '调度器', 64)
  if (scheduler !== undefined) body.scheduler = scheduler
  const loras = optionalLoras(p.loras)
  if (loras !== undefined) body.loras = loras
  const frames = optionalInt(p.frames, '帧数', 1, 512)
  if (frames !== undefined) body.frames = frames
  const shift = optionalText(p.shift, 'shift', 32)
  if (shift !== undefined) body.shift = shift
  if (p.audio !== undefined && p.audio !== null) {
    if (p.audio !== 'generate' && p.audio !== 'none') bad('audio 参数必须是 generate 或 none')
    body.audio = p.audio
  }
  const seed = optionalInt(p.seed, '随机种子', 0, Number.MAX_SAFE_INTEGER)
  if (seed !== undefined) body.seed = seed

  if (kind === 'video') {
    body.input_asset_id = requireSafeId(p.input_asset_id, '首帧成品编号')
  } else if (p.input_asset_id !== undefined && p.input_asset_id !== null) {
    body.input_asset_id = requireSafeId(p.input_asset_id, '输入成品编号')
  }
  const source = optionalSource(p.source)
  if (source !== undefined) body.source = source
  return body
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
 * @returns {(endpoint: string, raw: unknown, signal?: AbortSignal) => Promise<{ ok: boolean }>} Envelope dispatcher.
 */
export function createRpcHandler(core, settings) {
  async function dispatch(endpoint, raw, signal) {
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

      case 'jobs/submit': {
        const body = validateJobSubmitPayload(raw)
        return core.callJson('/v1/jobs', { method: 'POST', json: body, signal })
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

      case 'assets/list': {
        const p = checkFields(raw, endpoint, ['kind', 'q', 'since', 'until', 'deleted', 'cursor', 'limit'])
        if (p.kind !== undefined && p.kind !== null && p.kind !== '' && p.kind !== 'image' && p.kind !== 'video') {
          bad('成品类型必须是 image 或 video')
        }
        const q = optionalText(p.q, '搜索词', 200)
        const since = optionalFiniteNumber(p.since, 'since', 0, 1e13)
        const until = optionalFiniteNumber(p.until, 'until', 0, 1e13)
        if (p.deleted !== undefined && p.deleted !== null && !DELETED_MODES.has(p.deleted)) {
          bad('deleted 筛选参数无效')
        }
        const cursor = optionalText(p.cursor, '分页游标', 512)
        const limit = optionalInt(p.limit, 'limit', 1, 100)
        return core.callJson(
          '/v1/assets' + buildQuery({ kind: p.kind || undefined, q, since, until, deleted: p.deleted, cursor, limit }),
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
        const p = checkFields(raw, endpoint, ['data', 'media_type'])
        if (typeof p.data !== 'string' || !p.data.trim()) bad('缺少图片数据')
        const mediaType = typeof p.media_type === 'string' && p.media_type.trim() ? p.media_type.trim().toLowerCase() : 'image/png'
        if (!ALLOWED_IMPORT_TYPES.has(mediaType)) bad('仅支持 PNG、JPEG、WebP 或 BMP 图片')
        const approxBytes = Math.ceil((p.data.length * 3) / 4)
        if (approxBytes > MAX_IMPORT_BYTES) bad('图片超过 50 MB 上限')
        const bytes = Buffer.from(p.data, 'base64')
        if (!bytes.length || bytes.length > MAX_IMPORT_BYTES) bad('图片数据无效或超过上限')
        return core.callJson('/v1/assets/import', {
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
