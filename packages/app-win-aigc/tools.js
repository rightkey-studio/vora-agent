// Local generation tools provided to Vora partners through engine-neutral App capabilities.
// Intentionally excludes VRAM release, asset deletion, and settings mutation (reserved for the UI).
// Every return value is canonical lossless JSON (KB-020 / KB-075) and never leaks paths or tokens.
import { randomUUID } from 'node:crypto'
import { catalog } from './catalog.js'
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
      if (!isPlainObject(args)) throw new WinAigcError('bad_request', '工具参数必须是对象')
      const extra = Object.keys(args).find(key => !Object.hasOwn(properties, key))
      if (extra !== undefined) throw new WinAigcError('bad_request', `${name} 不接受参数 ${extra}`)
      const result = await execute(args, call?.signal, call)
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

// A batch can contain many copies of the same historical declaration. Partners need the
// actual values to edit a job, and consult options for the current declaration before submitting.
function generationRecord({ workflow, engine_ref, ...record }) {
  return record
}

function installation(env) {
  return {
    status: env.status, error: env.error, comfy: env.comfy, tasks: env.tasks,
    selected: env.ids, download_bytes: env.bytes, remaining_bytes: env.remaining,
    drive: env.destination[0], fixed_destination: env.fixedDestination, needs_comfy_directory: env.needsComfyDir,
    drives: env.drives.map(({ letter, free }) => ({ drive: letter, free_bytes: free })),
    items: Object.entries(env.items).map(([id, item]) => ({ id, name: item.name, installed: item.installed,
      download_bytes: item.bytes, manual: !!item.manual, engine: item.engine })),
  }
}

function installerTools(environment) {
  const choices = Object.keys(catalog).filter(id => !catalog[id].manual)
  const bad = () => new WinAigcError('bad_request', '请使用安装清单里的选项或可用盘符')
  return [
    makeTool('win_aigc_environment',
      '查看本地 AI 创作的安装清单、勾选、可用盘符、剩余空间和各项下载进度。用户问装到哪了时查这里。生成能力另查 win_aigc_status。',
      {}, [], async () => installation(await environment.request('get'))),
    makeTool('win_aigc_install',
      '在这段对话里请用户确认安装本地 AI 创作环境。默认沿用页面勾选，只有用户明确选择时才给 ids。只缺视频模型就只选 minimax_h3。已开始时返回安装进度。只用安装工具，不执行命令或自行下载。',
      { ids: { type: 'array', items: { type: 'string', enum: choices }, minItems: 1, maxItems: choices.length, uniqueItems: true } },
      [], async ({ ids }, signal, call) => {
        if (ids !== undefined && (!Array.isArray(ids) || !ids.length || ids.length > choices.length ||
          new Set(ids).size !== ids.length || ids.some(id => !choices.includes(id)))) throw bad()
        return installation(await environment.guide({ action: 'install', ids }, call))
      }),
    makeTool('win_aigc_install_control',
      '按用户要求暂停安装，或发卡确认继续、换盘。换盘前先暂停，drive 只填可用盘符（如 E），有未完成的安装时换盘后继续。',
      { action: { type: 'string', enum: ['pause', 'resume', 'move'] }, drive: { type: 'string', pattern: '^[A-Z]$' } },
      ['action'], async ({ action, drive }, signal, call) => {
        if (!['pause', 'resume', 'move'].includes(action) ||
          (action === 'move' ? typeof drive !== 'string' || !/^[A-Z]$/u.test(drive) : drive !== undefined)) throw bad()
        return installation(await (action === 'pause' ? environment.request('pause') : environment.guide({ action, drive }, call)))
      }),
  ]
}

/** @param {object} core Generation service. @param {object} [environment] Windows x64 installer. @returns {object[]} Partner tools. */
export function createAssistantTools(core, environment) {
  return [
    ...environment ? installerTools(environment) : [],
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
      '先查本地工作流、模型和 LoRA。按 kind 选择未停用的工作流，读取 inputs 图片位、prompt 提示词要求和 params 参数声明。disabled 为真时查看 reason，不要提交。',
      {},
      [],
      async (_args, signal) => {
        const { api_version, workflows, models, loras, lora_info } = await core.callJson('/v1/options', { signal })
        return { api_version, workflows, models, loras, lora_info: lora_info?.map(
          ({ name, family, incompatible, sample }) => ({ name, family, incompatible, sample }),
        ) }
      },
    ),

    makeTool(
      'win_aigc_generate',
      '先用 win_aigc_options 查工作流，再按声明提交本地图片或视频。用户说「重绘幅度低一点」等调整要求时，用 win_aigc_jobs 读取上次任务，沿用 workflow_id、原 inputs、prompt 和实际 params（含种子），只改指定项。提交后用返回的 jobs 中的 id 查进度。',
      {
        workflow_id: { type: 'string', description: '所选工作流的 id' },
        prompt: { type: 'string', description: 'prompt 为 null 时省略，required 为真时必填' },
        params: { type: 'object', additionalProperties: true, description: '按参数 key 填值，未填用默认值。choice 和 ratio 取 options 中每项的首值并保留类型，switch 填布尔值，loras 填 [{name,weight}]。省略 hidden 和不满足 when 的项。' },
        inputs: { type: 'object', additionalProperties: { type: 'string' }, description: '按图片位 key 填成品编号，required 为真时必填。用 win_aigc_assets 查找原图。' },
        request_id: { type: 'string', description: '同一次请求重试时复用编号，改参数后换新编号或省略' },
      },
      ['workflow_id'],
      async ({ request_id = randomUUID(), ...args }, signal) => {
        const body = validateJobSubmitPayload({ ...args, request_id, source: { by: 'vora' } })
        const { batch_id, deduplicated, jobs } = await core.callJson('/v1/jobs', { method: 'POST', json: body, signal })
        return { batch_id, deduplicated, jobs: jobs.map(generationRecord) }
      },
    ),

    makeTool(
      'win_aigc_jobs',
      '查询本地生成任务的原图 inputs、提示词、实际参数、进度、排队原因、失败信息和成品编号（asset_id）。可传入 wait_seconds（最多 30 秒）短时等待任务完成。',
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
          jobs: jobs.map(generationRecord),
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
        const { job } = await core.callJson(`/v1/jobs/${encodeURIComponent(job_id.trim())}/cancel`, {
          method: 'POST',
          json: {},
          signal,
        })
        return { job: generationRecord(job) }
      },
    ),

    makeTool(
      'win_aigc_assets',
      '从新到旧查找本地作品，返回成品编号（id）、尺寸、时长和生成参数等。用户说「最近那张」时用 kind=image、limit=1，取 items[0].id 作为输入图。',
      {
        kind: { type: 'string', enum: ['image', 'video'], description: '可选，按类型筛选：image 或 video' },
        workflow_id: { type: 'string', description: '按工作流编号筛选' },
        source: { type: 'string', enum: ['me', 'vora'], description: '按用户提交或 Vora 提交筛选' },
        origin: { type: 'string', enum: ['generated', 'imported'], description: '按生成或导入筛选' },
        lora: { type: 'string', description: '按 LoRA 清单中的名称筛选，none 表示未用 LoRA' },
        ratio: { type: 'string', description: '按画面比例筛选' },
        query: { type: 'string', description: '可选，按提示词关键词筛选' },
        since: { type: 'number', description: '可选，Unix 时间戳（秒），仅返回此时间之后的成品' },
        until: { type: 'number', description: '可选，Unix 时间戳（秒），仅返回此时间之前的成品' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: '可选，每页返回数量（默认 20，最大 50）' },
        cursor: { type: 'string', description: '可选，下一页游标（来自上一次返回的 next_cursor）' },
      },
      [],
      async ({ kind, query, limit = 20, ...filters }, signal) => {
        if (kind !== undefined && kind !== 'image' && kind !== 'video') {
          throw new WinAigcError('bad_request', 'kind 必须是 image 或 video')
        }
        const safeLimit = Number.isSafeInteger(limit) ? Math.max(1, Math.min(50, limit)) : 20
        const { items, next_cursor } = await core.callJson(
          '/v1/assets' + buildQuery({ ...filters, kind, q: query, limit: safeLimit }),
          { signal },
        )
        return { items: items.map(generationRecord), next_cursor }
      },
    ),
  ]
}
