/** The desktop bridge returns domain errors in an envelope and transport errors as rejections. */
export const call = createCall(async (method, payload, signal) => {
  signal?.throwIfAborted()
  const id = crypto.randomUUID()
  const cancel = () => {
    window.vora.request('desktop/cancel', { id }).catch(error => { /* Window teardown already cancels outstanding requests. */ })
  }
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    const result = await window.vora.request('win-aigc/' + method, payload, id)
    signal?.throwIfAborted()
    return result
  } catch (error) {
    if (signal?.aborted || error.code === 'cancelled') throw new DOMException('已取消', 'AbortError')
    if (['timeout', 'unknown-outcome'].includes(error.code)) throw new Error('操作结果待确认，请刷新后检查')
    throw new Error('无法连接本地生成，请稍后重试')
  } finally { signal?.removeEventListener('abort', cancel) }
})

export const MEDIA_BASE = '/win-aigc/media'
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024
export const ALLOWED_IMPORT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/bmp'])

/**
 * Open a publisher page without navigating away from the current installation or draft.
 * @param {string} url Source or license page.
 * @param {(message: string) => void} notify Reports browser launch failures.
 */
export function openLicense(url, notify) {
  window.vora.request('desktop/openExternal', { url }).catch(() => notify('无法打开许可页面，请稍后重试'))
}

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

export function mediaUrl(assetId, kind = 'thumb', { includeDeleted = false } = {}) {
  return `${MEDIA_BASE}/${encodeURIComponent(assetId)}/${kind}${includeDeleted ? '/deleted' : ''}`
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
