// Seven Agent tools the App provides to Vora's main task through the engine-neutral App capabilities.
// Intentionally excludes VRAM release, asset deletion, and settings mutation (reserved for the UI).
// Every return value is canonical lossless JSON (KB-020 / KB-075) and never leaks paths or tokens.
import { randomUUID } from 'node:crypto'
import { WinAigcError, isPlainObject, sanitizeDetails, toLosslessJson } from './errors.js'
import { validateJobSubmitPayload } from './rpc.js'

const TERMINAL_STATUSES = new Set(['succeeded', 'failed', 'canceled'])
const MAX_WAIT_SECONDS = 30
const WAIT_POLL_INTERVAL_MS = 500
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/u

function sleepAbortable(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function makeTool(name, description, properties, required, execute) {
  return {
    name,
    description,
    parameters: {
      type: 'object',
      properties,
      required,
      additionalProperties: false,
    },
    async execute(args, call) {
      call?.signal?.throwIfAborted()
      const input = isPlainObject(args) ? args : {}
      const result = await execute(input, call?.signal)
      call?.signal?.throwIfAborted()
      return toLosslessJson(sanitizeDetails(result))
    },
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

function extractMissingChecks(doctor) {
  const checks = Array.isArray(doctor?.checks) ? doctor.checks : []
  return checks
    .filter((item) => item?.status !== 'ok')
    .map((item) => ({
      id: item.id ?? null,
      name: item.name ?? '',
      status: item.status ?? 'blocked',
      reason_code: item.reason_code ?? 'unknown',
      message: item.message ?? '',
      hint: item.hint ?? null,
    }))
}

export function createAssistantTools(core) {
  return [
    makeTool(
      'win_aigc_status',
      '查看本机「本地 AI 创作」环境是否就绪：显卡显存、队列状态、生图（ComfyUI）和图生视频（Tela）是否可用；不可用时说明缺什么。在提交生成任务前可先查这里。',
      {
        full_check: {
          type: 'boolean',
          description: '是否强制执行完整环境检测（包含工作流节点、模型与 FFmpeg 检查）；引擎不可用时会自动附带缺失项',
        },
      },
      [],
      async ({ full_check = false }, signal) => {
        const status = await core.callJson('/v1/status', { signal })
        const engines = isPlainObject(status?.engines) ? status.engines : {}
        const anyUnavailable = Object.values(engines).some((eng) => eng?.available !== true)
        let doctor = null
        if (full_check === true || anyUnavailable) {
          doctor = await core.callJson('/v1/doctor', { method: 'POST', json: {}, signal })
        }
        const caps = doctor?.capabilities
        const readyForImage = caps
          ? caps.image?.available === true
          : Boolean(engines.comfyui?.available || engines.mock?.available)
        const readyForVideo = caps
          ? caps.video?.available === true
          : Boolean(engines.tela?.available || engines.mock?.available)
        return {
          api_version: status?.api_version ?? 'v1',
          engine_mode: status?.engine_mode ?? 'real',
          paused: status?.paused === true,
          ready_for_image: readyForImage,
          ready_for_video: readyForVideo,
          gpu: status?.gpu ?? null,
          queue: status?.queue ?? null,
          engines,
          missing: doctor ? extractMissingChecks(doctor) : [],
          capabilities: caps ?? null,
        }
      },
    ),

    makeTool(
      'win_aigc_options',
      '查看「本地 AI 创作」当前可用的工作流模板、默认参数、参数范围、已安装的模型和 LoRA 清单。',
      {},
      [],
      async (_args, signal) => {
        return core.callJson('/v1/options', { signal })
      },
    ),

    makeTool(
      'win_aigc_generate_image',
      '提交本地文字生图任务（一次 1–8 张）。提交后立即返回 batch_id 和各任务的 job_id，不阻塞等待生成完成；之后可用 win_aigc_jobs 查询或短时等待进度。',
      {
        prompt: { type: 'string', description: '生图提示词' },
        count: { type: 'integer', minimum: 1, maximum: 8, description: '生成张数（1–8，默认 1）' },
        workflow_id: { type: 'string', description: '可选工作流编号（可先用 win_aigc_options 查询）' },
        width: { type: 'integer', minimum: 64, maximum: 4096, description: '可选图片宽度' },
        height: { type: 'integer', minimum: 64, maximum: 4096, description: '可选图片高度' },
        steps: { type: 'integer', minimum: 1, maximum: 200, description: '可选采样步数' },
        cfg: { type: 'number', minimum: 0, maximum: 50, description: '可选 CFG 强度' },
        seed: { type: 'integer', minimum: 0, description: '可选起始随机种子（多张时依次 +1）' },
        loras: {
          type: 'array',
          maxItems: 16,
          description: '可选 LoRA 列表，每项为 { name, weight }',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'LoRA 文件名' },
              weight: { type: 'number', minimum: -4, maximum: 4, description: '权重，默认 1.0' },
            },
            required: ['name'],
            additionalProperties: false,
          },
        },
        request_id: { type: 'string', description: '可选幂等请求编号；相同 request_id 重复提交会返回原任务而不重复生成' },
        source: { type: 'object', description: '可选来源标记对象，原样保存' },
      },
      ['prompt'],
      async (args, signal) => {
        const requestId = typeof args.request_id === 'string' && args.request_id.trim()
          ? args.request_id.trim()
          : `req_${randomUUID().replaceAll('-', '').slice(0, 16)}`
        const payload = validateJobSubmitPayload({
          ...args,
          request_id: requestId,
          kind: 'image',
          count: args.count ?? 1,
        })
        return core.callJson('/v1/jobs', { method: 'POST', json: payload, signal })
      },
    ),

    makeTool(
      'win_aigc_generate_video',
      '基于成品库里的一张图片提交本地图生视频任务（每次 1 段）。提交后立即返回 batch_id 和 job_id，不阻塞等待渲染完成；之后用 win_aigc_jobs 查询进度。',
      {
        input_asset_id: { type: 'string', description: '首帧图片成品编号（来自生图任务或 win_aigc_assets）' },
        prompt: { type: 'string', description: '视频画面动作与音频提示词' },
        workflow_id: { type: 'string', description: '可选视频工作流编号（默认 minimax_h3_i2v）' },
        width: { type: 'integer', minimum: 64, maximum: 4096, description: '可选视频宽度（默认 768）' },
        height: { type: 'integer', minimum: 64, maximum: 4096, description: '可选视频高度（默认 1344）' },
        frames: { type: 'integer', minimum: 1, maximum: 512, description: '可选总帧数（推荐 97 或 121）' },
        shift: { type: 'string', description: '可选时间偏移参数（默认 7/3）' },
        audio: { type: 'string', enum: ['generate', 'none'], description: '音频模式：generate（默认带音频）或 none' },
        seed: { type: 'integer', minimum: 0, description: '可选随机种子' },
        request_id: { type: 'string', description: '可选幂等请求编号' },
        source: { type: 'object', description: '可选来源标记对象，原样保存' },
      },
      ['input_asset_id', 'prompt'],
      async (args, signal) => {
        const requestId = typeof args.request_id === 'string' && args.request_id.trim()
          ? args.request_id.trim()
          : `req_${randomUUID().replaceAll('-', '').slice(0, 16)}`
        const payload = validateJobSubmitPayload({
          ...args,
          request_id: requestId,
          kind: 'video',
          count: 1,
        })
        const res = await core.callJson('/v1/jobs', { method: 'POST', json: payload, signal })
        return {
          batch_id: res.batch_id,
          deduplicated: res.deduplicated,
          job: res.jobs?.[0] ?? null,
          jobs: res.jobs ?? [],
        }
      },
    ),

    makeTool(
      'win_aigc_jobs',
      '查询本地生成任务的进度、排队原因、失败信息和产出的成品编号（asset_id）。可传入 wait_seconds（最多 30 秒）短时等待目标任务完成。',
      {
        job_ids: {
          type: 'array',
          maxItems: 50,
          items: { type: 'string' },
          description: '可选，按指定任务编号列表查询',
        },
        batch_id: { type: 'string', description: '可选，按批次编号查询同批任务' },
        status: {
          type: 'string',
          enum: ['queued', 'running', 'succeeded', 'failed', 'canceled'],
          description: '可选，按状态筛选（仅未传 job_ids 时生效）',
        },
        limit: { type: 'integer', minimum: 1, maximum: 100, description: '可选，最多返回条数（默认 20）' },
        wait_seconds: { type: 'number', minimum: 0, maximum: MAX_WAIT_SECONDS, description: '可选，等待目标任务完成的最长秒数（0–30，默认 0 不等待）' },
      },
      [],
      async ({ job_ids, batch_id, status, limit = 20, wait_seconds = 0 }, signal) => {
        if (job_ids !== undefined) {
          if (!Array.isArray(job_ids) || job_ids.length === 0 || job_ids.length > 50 || !job_ids.every((id) => typeof id === 'string' && SAFE_ID_RE.test(id))) {
            throw new WinAigcError('bad_request', 'job_ids 必须包含 1–50 个有效任务编号')
          }
        }
        if (batch_id !== undefined && (typeof batch_id !== 'string' || !SAFE_ID_RE.test(batch_id))) {
          throw new WinAigcError('bad_request', 'batch_id 无效')
        }
        const waitSec = typeof wait_seconds === 'number' && Number.isFinite(wait_seconds)
          ? Math.max(0, Math.min(MAX_WAIT_SECONDS, wait_seconds))
          : 0

        const fetchJobs = async () => {
          if (Array.isArray(job_ids) && job_ids.length > 0) {
            const rows = []
            for (const id of job_ids) {
              const res = await core.callJson(`/v1/jobs/${encodeURIComponent(id)}`, { signal })
              if (res?.job) rows.push(res.job)
            }
            return rows
          }
          const res = await core.callJson('/v1/jobs' + buildQuery({ batch_id, status, limit }), { signal })
          return Array.isArray(res?.jobs) ? res.jobs : []
        }

        const startedAt = Date.now()
        const deadline = startedAt + waitSec * 1000
        let jobs = await fetchJobs()
        let allTerminal = jobs.length > 0 && jobs.every((job) => TERMINAL_STATUSES.has(job.status))

        while (waitSec > 0 && jobs.length > 0 && !allTerminal && Date.now() < deadline) {
          const remaining = deadline - Date.now()
          await sleepAbortable(Math.min(WAIT_POLL_INTERVAL_MS, Math.max(20, remaining)), signal)
          jobs = await fetchJobs()
          allTerminal = jobs.every((job) => TERMINAL_STATUSES.has(job.status))
        }

        const statusSnapshot = await core.callJson('/v1/status', { signal }).catch(() => null)
        return {
          jobs,
          all_terminal: allTerminal,
          waited_seconds: Number(((Date.now() - startedAt) / 1000).toFixed(2)),
          queue: statusSnapshot?.queue ?? null,
        }
      },
    ),

    makeTool(
      'win_aigc_cancel',
      '取消一个排队中或正在生成的本地生成任务。',
      {
        job_id: { type: 'string', description: '要取消的任务编号' },
      },
      ['job_id'],
      async ({ job_id }, signal) => {
        if (typeof job_id !== 'string' || !SAFE_ID_RE.test(job_id.trim())) {
          throw new WinAigcError('bad_request', '任务编号无效')
        }
        return core.callJson(`/v1/jobs/${encodeURIComponent(job_id.trim())}/cancel`, {
          method: 'POST',
          json: {},
          signal,
        })
      },
    ),

    makeTool(
      'win_aigc_assets',
      '按时间、类型（图片/视频）或提示词关键词查找本地生成成品库里的成品，返回成品编号（id）、尺寸、时长和提示词等信息。',
      {
        kind: { type: 'string', enum: ['image', 'video'], description: '可选，按类型筛选：image 或 video' },
        query: { type: 'string', description: '可选，按提示词关键词筛选' },
        since: { type: 'number', description: '可选，Unix 时间戳（秒），仅返回此时间之后的成品' },
        until: { type: 'number', description: '可选，Unix 时间戳（秒），仅返回此时间之前的成品' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: '可选，每页返回数量（默认 20，最大 50）' },
        cursor: { type: 'string', description: '可选，下一页游标（来自上一次返回的 next_cursor）' },
      },
      [],
      async ({ kind, query, since, until, limit = 20, cursor }, signal) => {
        if (kind !== undefined && kind !== 'image' && kind !== 'video') {
          throw new WinAigcError('bad_request', 'kind 必须是 image 或 video')
        }
        const safeLimit = Number.isSafeInteger(limit) ? Math.max(1, Math.min(50, limit)) : 20
        return core.callJson(
          '/v1/assets' + buildQuery({ kind, q: query, since, until, limit: safeLimit, cursor }),
          { signal },
        )
      },
    ),
  ]
}
