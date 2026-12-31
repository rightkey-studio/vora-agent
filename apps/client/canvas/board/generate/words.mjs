/** Names of what a model declares, and how prices and memberships are said. */
const PARAMS = { size: 'size', aspect_ratio: 'ratio', image_size: 'resolution', resolution: 'resolution', quality: 'quality', complexity: 'complexity', n: 'count', seconds: 'seconds', audio: 'audio', parent_model: 'parentModel',
  background: 'background', output_format: 'format', thinking_level: 'thinking', output_compression: 'compression', style: 'style', reasoning_effort: 'effort', moderation: 'moderation', input_fidelity: 'fidelity' }
const VALUES = new Set(['auto', 'low', 'none', 'xhigh', 'max', 'ultra', 'medium', 'high', 'opaque', 'transparent', 'minimal', 'adaptive', 'custom'])
const FILES = new Set(['png', 'jpeg', 'jpg'])

/** A setting without a name of ours keeps the one the model gives it. */
export const nameOfParam = (say, name) => Object.hasOwn(PARAMS, name) ? say('param.' + PARAMS[name]) : name
export const wordOfValue = (say, value) => VALUES.has(value) ? say('value.' + value) : FILES.has(value) ? value.toUpperCase() : String(value).replace(/^(\d+)x(\d+)$/u, '$1×$2')

export const credits = value => Number(value).toLocaleString('en-US')
/** `8.5 折`; empty at full price. */
export const discountOf = (say, rate) => typeof rate !== 'number' || rate < 0 || rate >= 1 ? '' : rate === 0 ? say('free') : say('discount', { rate: Math.round(rate * 100) / 10, off: Math.round((1 - rate) * 100) })
const tierOf = need => need.slice(0, 1).toUpperCase() + need.slice(1)
/** Who may use a model that asks for something. */
export const needOf = (say, need) => need === 'paid' ? say('needPaid') : say('needTier', { tier: tierOf(need) })
export const lockedOf = (say, need, model) => need === 'paid' ? say('lockedPaid', { model }) : say('lockedTier', { model, tier: tierOf(need) })
/** Where to get it. */
export const placeFor = need => need === 'paid' ? 'credits' : 'plans'

const FORMATS = { 'image/png': 'PNG', 'image/jpeg': 'JPEG', 'image/webp': 'WebP', 'image/gif': 'GIF', 'image/bmp': 'BMP', 'image/tiff': 'TIFF', 'image/heic': 'HEIC', 'image/heif': 'HEIF', 'image/avif': 'AVIF', 'video/mp4': 'MP4', 'video/quicktime': 'MOV', 'video/webm': 'WebM', 'audio/mpeg': 'MP3', 'audio/wav': 'WAV' }
export const formatOf = type => FORMATS[type] ?? ''
export const megabytes = bytes => { const size = bytes / (1 << 20); return size >= 10 ? String(Math.round(size)) : String(Math.round(size * 10) / 10) }
/** A file's size with its unit. */
export const weight = bytes => bytes < (1 << 20) / 10 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : megabytes(bytes) + ' MB'
