// Client data model, RPC wrapper, media URLs, validation, and row layout helpers.

export const MEDIA_BASE = '/win-aigc/media'
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024
export const ALLOWED_IMPORT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/bmp'])

export const SIZE_PRESETS = [
  { key: '768x1344', width: 768, height: 1344, label: '9:16 竖屏', detail: '768×1344' },
  { key: '1024x1024', width: 1024, height: 1024, label: '1:1 方形', detail: '1024×1024' },
  { key: '1344x768', width: 1344, height: 768, label: '16:9 横屏', detail: '1344×768' },
  { key: '896x1152', width: 896, height: 1152, label: '3:4 竖图', detail: '896×1152' },
  { key: '1152x896', width: 1152, height: 896, label: '4:3 横图', detail: '1152×896' },
]

/**
 * @param {(endpoint: string, payload: object, signal?: AbortSignal) => Promise<{ ok: boolean }>} request
 *   Transport returning the App envelope for one page operation.
 * @returns {(endpoint: string, payload?: object, signal?: AbortSignal) => Promise<unknown>} Unwrapped call.
 */
export function createCall(request) {
  return async function call(endpoint, payload = {}, signal) {
    // Pass `{}` for empty payloads (KB-313: never pass undefined across RPC).
    const body = payload === undefined || payload === null ? {} : payload
    const result = await request(endpoint, body, signal)
    if (result?.ok === true) return result.value
    const err = new Error(result?.error?.message || '本地生成请求失败，请稍后重试')
    err.code = result?.error?.details?.domainCode || result?.error?.code || 'win_aigc_error'
    err.details = result?.error?.details || {}
    throw err
  }
}

export function isAbort(error) {
  return error?.name === 'AbortError' || error?.code === 'aborted'
}

export function generateRequestId(prefix = 'ui') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export function mediaUrl(assetId, kind = 'thumb', { includeDeleted = false } = {}) {
  return `${MEDIA_BASE}/${encodeURIComponent(assetId)}/${kind}${includeDeleted ? '/deleted' : ''}`
}

export function assetRatio(item) {
  const w = Number(item?.width ?? item?.params?.width ?? 0)
  const h = Number(item?.height ?? item?.params?.height ?? 0)
  if (w > 0 && h > 0) return Math.max(0.45, Math.min(2.25, w / h))
  return 768 / 1344
}

export function formatDuration(ms) {
  const total = Math.max(0, Math.round((Number(ms) || 0) / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s} 秒`
}

export function formatElapsed(startedAt, finishedAt) {
  if (!startedAt || !finishedAt || finishedAt < startedAt) return ''
  const secs = finishedAt - startedAt
  if (secs < 60) return `${secs.toFixed(1)} 秒`
  const m = Math.floor(secs / 60)
  const s = Math.round(secs % 60)
  return `${m} 分 ${s} 秒`
}

export function formatTime(epochSeconds) {
  if (!epochSeconds) return ''
  const d = new Date(epochSeconds * 1000)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (sameDay) return `${hh}:${mm}`
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`
}

export function formatGb(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  return `${n.toFixed(1)} GB`
}

export function mergeJobs(prev, incoming) {
  if (!Array.isArray(incoming) || incoming.length === 0) return prev
  const map = new Map(prev.map((j) => [j.id, j]))
  for (const job of incoming) {
    map.set(job.id, job)
  }
  return [...map.values()].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))
}

export function sizePresetsForWorkflow(workflow) {
  const limW = workflow?.limits?.width
  const limH = workflow?.limits?.height
  const filtered = SIZE_PRESETS.filter((p) => {
    if (limW && (p.width < limW.min || p.width > limW.max)) return false
    if (limH && (p.height < limH.min || p.height > limH.max)) return false
    return true
  })
  return filtered.length ? filtered : SIZE_PRESETS
}

export function findPresetKey(width, height, presets = SIZE_PRESETS) {
  const exact = presets.find((p) => p.width === width && p.height === height)
  return exact ? exact.key : presets[0].key
}

export function engineLabel(engineId) {
  if (engineId === 'comfyui') return 'ComfyUI'
  if (engineId === 'tela') return 'Tela'
  if (engineId === 'mock') return 'Mock 引擎'
  return engineId || '未知引擎'
}

export function statusBadgeInfo(status, activeJobsCount) {
  if (!status) return { tone: 'neutral', text: '连接中', vramText: '', ratio: 0 }
  const gpu = status.gpu
  const vramText = gpu ? `剩余 ${formatGb(gpu.free_gb)}` : (status.engine_mode === 'mock' ? '零显存模式' : '')
  const ratio = gpu && gpu.total_mib > 0 ? Math.max(0, Math.min(1, gpu.used_mib / gpu.total_mib)) : 0
  if (status.paused) return { tone: 'warn', text: '已暂停', vramText, ratio }
  const running = Number(status.queue?.running ?? 0)
  const queued = Number(status.queue?.queued ?? 0)
  if (running > 0) return { tone: 'accent', text: queued > 0 ? `生成中 ${running} 排队 ${queued}` : '生成中', vramText, ratio }
  if (queued > 0 || activeJobsCount > 0) return { tone: 'warn', text: `排队 ${queued || activeJobsCount}`, vramText, ratio }
  const engines = Object.values(status.engines || {})
  const anyReady = engines.some((e) => e.available)
  if (!anyReady && engines.length > 0) return { tone: 'error', text: '未就绪', vramText, ratio }
  return { tone: 'ok', text: '就绪', vramText, ratio }
}

// Validate and convert a File/Blob into `{ data: base64, media_type }` for `assets/import`.
export async function readImageFileForImport(file) {
  if (!file) throw new Error('没有选择图片文件')
  const mime = (file.type || '').toLowerCase()
  const guessed = mime || guessImageMime(file.name)
  if (!ALLOWED_IMPORT_TYPES.has(guessed)) {
    throw new Error('仅支持 PNG、JPEG、WebP 或 BMP 格式的图片')
  }
  if (file.size <= 0) throw new Error('图片文件为空')
  if (file.size > MAX_IMPORT_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1)
    throw new Error(`图片大小 ${mb} MB，超出 50 MB 上限，请压缩后再试`)
  }
  const buffer = typeof file.arrayBuffer === 'function'
    ? await file.arrayBuffer()
    : await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(new Error('读取图片失败'))
      reader.readAsArrayBuffer(file)
    })
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return { data: btoa(binary), media_type: guessed }
}

function guessImageMime(name = '') {
  const lower = String(name).toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.bmp')) return 'image/bmp'
  return ''
}

// Justified row layout (U-157): every row aligns flush to both edges with equal row height
// while preserving each item's real aspect ratio. Caps row height when few items exist.
export function computeJustifiedRows(items, containerWidth, { targetHeight = 256, maxRowHeight = 320, gap = 12 } = {}) {
  if (!items.length) return []
  const width = containerWidth > 0 ? containerWidth : 960
  const rows = []
  let row = []
  let ratioSum = 0

  for (const item of items) {
    const ratio = assetRatio(item)
    row.push({ item, ratio })
    ratioSum += ratio
    const gapsWidth = Math.max(0, row.length - 1) * gap
    const naturalWidth = ratioSum * targetHeight + gapsWidth
    if (naturalWidth >= width) {
      const height = Math.max(150, Math.min(maxRowHeight, (width - gapsWidth) / ratioSum))
      rows.push({
        height,
        cards: row.map((entry) => ({
          item: entry.item,
          ratio: entry.ratio,
          width: entry.ratio * height,
          height,
        })),
      })
      row = []
      ratioSum = 0
    }
  }

  if (row.length) {
    const gapsWidth = Math.max(0, row.length - 1) * gap
    const fillHeight = (width - gapsWidth) / ratioSum
    // When the trailing row fits cleanly within maxRowHeight, justify it flush;
    // when very few items exist (e.g. 1-2 portrait cards), cap height so cards stay crisp.
    const height = Math.min(maxRowHeight, Math.max(180, fillHeight <= maxRowHeight * 1.15 ? fillHeight : targetHeight))
    const justify = fillHeight <= maxRowHeight * 1.15
    rows.push({
      height,
      cards: row.map((entry) => ({
        item: entry.item,
        ratio: entry.ratio,
        width: justify ? entry.ratio * height : Math.min(width, entry.ratio * height),
        height,
      })),
    })
  }
  return rows
}
