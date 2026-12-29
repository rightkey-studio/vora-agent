/** Image tools on an open canvas: what each takes, what a run costs, and starting one. A tool makes a new file of a picture and leaves the picture as it is. */
import { failure } from '../../host/state.mjs'

const UNPRICED = 14005
const list = value => Array.isArray(value) ? value : []
const number = value => Number(value) || 0

/**
 * Why Vora turned a run or its price away, for the page to word. Its own message never travels.
 * @param {{ status: number, code?: number, message?: string }} refused
 * @returns {{ reason: string } | null} Null when nothing says whether it was taken: the same request may be sent again.
 */
export function toolRefusalOf({ status, code, message = '' }) {
  if (status === 402) return { reason: 'credits' }
  if (status === 507) return { reason: 'storage' }
  if (code === UNPRICED || message.includes('no price')) return { reason: 'toolUnpriced' }
  if (message.includes('is disabled')) return { reason: 'toolOff' }
  if (message.includes('megapixels')) return { reason: 'toolTooLarge' }
  if (/PNG, JPEG and WebP|image material/u.test(message)) return { reason: 'toolKind' }
  if (status === 404 || code === 23009) return { reason: 'toolSource' }
  if (status === 400) return { reason: 'settings' }
  return status > 400 && status < 500 && ![401, 408, 429].includes(status) ? { reason: 'refused' } : null
}

const parameter = dto => ({
  name: String(dto.name), kind: String(dto.kind), values: list(dto.values).map(String), min: number(dto.min), max: number(dto.max), step: number(dto.step) || 1,
  default: String(dto.default_value ?? ''), when: dto.when && typeof dto.when === 'object' ? dto.when : {},
})

/**
 * @param {{ vora: ReturnType<typeof import('./vora.mjs').createVora>, task: (dto: object) => object }} options
 * @returns {object} Operations of `canvas/board/…`.
 */
export function createTools({ vora, task }) {
  async function ask(path, body, signal, read) {
    try { return read(await vora.request(path, { method: 'POST', body, signal })) }
    catch (error) {
      const refusal = error.refused && toolRefusalOf(error.refused)
      if (!refusal) throw error
      return { refusal }
    }
  }
  return {
    async 'board/tools'(_, signal) {
      return { tools: list((await vora.request('/image-tools', { signal })).tools).map(dto => ({ tool: String(dto.tool), available: dto.available === true, charged: dto.charged !== false, parameters: list(dto.parameters).map(parameter) })) }
    },
    'board/tool-quote': ({ tool, source, parameters }, signal) => ask('/image-tools/quote', { tool, source, parameters }, signal, answer => {
      const amount = Number(answer.amount ?? 0)
      if (!Number.isFinite(amount) || amount < 0) throw failure('vora-unavailable')
      return { amount, list: Math.max(amount, number(answer.list_amount)), breakdown: null, width: number(answer.output_width), height: number(answer.output_height) }
    }),
    // One token makes one run, however often it has to be sent.
    'board/tool-run': ({ canvasId, projectId, nodeId, clientToken, tool, source, parameters }, signal) => ask('/image-tools/tasks', {
      tool, source, parameters, client_token: clientToken, origin: { project_id: projectId, canvas_id: canvasId, node_id: nodeId },
    }, signal, answer => ({ task: task(answer.task) })),
    // No limit is 0.
    async 'board/room'(_, signal) {
      const usage = await vora.request('/storage-usage', { signal })
      const limit = usage.unlimited ? 0 : number(usage.limit_bytes)
      return { free: limit > 0 ? Math.max(0, limit - number(usage.used_bytes)) : null }
    },
  }
}
