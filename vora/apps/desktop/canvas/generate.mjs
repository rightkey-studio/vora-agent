/** What spends credits on an open canvas: a price, a generation and one failed result made again. */
import { failure } from '../../host/state.mjs'

// The prompt is reviewed before Vora answers, which takes longer than a read.
const PATIENCE = 60_000
const PLAN = 23017
const INPUT = 23012
const list = value => Array.isArray(value) ? value : []
const number = value => Number(value) || 0
const details = text => { try { return JSON.parse(text) ?? {} } catch { return {} } }

/**
 * Why Vora turned a generation away, for the page to word. Its own message never travels.
 * @param {{ status: number, code?: number, message?: string }} refused
 * @returns {object | null} `{ reason, … }`. Null when nothing says whether it was taken: the same request may be sent again.
 */
export function refusalOf({ status, code, message = '' }) {
  if (status === 402) return { reason: 'credits' }
  if (status === 507) return { reason: 'storage' }
  if (code === PLAN) {
    const { model, need } = details(message)
    return { reason: 'plan', model: String(model ?? ''), need: String(need ?? '') }
  }
  if (code === INPUT) {
    const { index, reason, limit, limit_ms: longest, content_type: type } = details(message)
    if (reason === 'too_long') return { reason: 'videosTooLong', limit: Math.floor(number(longest) / 1000) }
    return { reason: 'input', index: number(index), issue: { too_large: 'too_large', duration_unreadable: 'unreadable' }[reason] ?? 'type', limit: number(limit), type: String(type ?? '') }
  }
  for (const [word, reason] of [['prompt_blocked', 'promptBlocked'], ['prompt_review', 'promptReview'], ['content_check_unavailable', 'contentCheck'], ['model_unavailable', 'model']]) if (message.includes(word)) return { reason }
  if (status === 404 || code === 23009) return { reason: 'reference' }
  if (status === 400) return { reason: 'settings' }
  // 408 and 429 were not taken either, but trying again is the answer to both.
  return status > 400 && status < 500 && status !== 408 && status !== 429 && status !== 401 ? { reason: 'refused' } : null
}

const price = dto => ({
  conditions: dto?.conditions && typeof dto.conditions === 'object' ? dto.conditions : {}, amount: number(dto?.amount), rate: typeof dto?.discount_rate === 'number' ? dto.discount_rate : null, referenceAmount: number(dto?.reference_amount),
})

const inputOf = ({ kind, id, generationId, role }) => ({ kind, id, ...(generationId && { generation_id: generationId }), ...(role && { role }) })

/**
 * @param {{ vora: ReturnType<typeof import('./vora.mjs').createVora>, generation: (dto: object) => object }} options
 * @returns {object} Operations of `canvas/board/…`.
 */
export function createGenerations({ vora, generation }) {
  async function submit(path, body, signal) {
    try { return { generation: generation((await vora.request(path, { method: 'POST', body, signal, timeout: PATIENCE })).generation) } }
    catch (error) {
      const refusal = error.refused && refusalOf(error.refused)
      if (!refusal) throw error
      return { refusal }
    }
  }
  return {
    // The token is the page's: one press keeps it however often it has to be sent, and Vora then makes and charges one generation.
    'board/generate': ({ canvasId, projectId, nodeId, clientToken, model, mode, prompt, parameters, inputs }, signal) => submit('/generations', {
      model, ...(mode && { mode }), prompt, parameters, client_token: clientToken, origin: { project_id: projectId, canvas_id: canvasId, node_id: nodeId },
      image_inputs: inputs.map(inputOf),
    }, signal),
    'board/retry': ({ generationId, slot, clientToken }, signal) => submit('/generations/' + encodeURIComponent(generationId) + '/retry', { client_token: clientToken, slot }, signal),
    async 'board/quote'({ model, parameters, references = 0, mode, inputs = [] }, signal) {
      const about = mode ? { mode, ...(inputs.length && { reference_inputs: inputs.map(inputOf) }) } : { edit: references > 0, ...(references > 0 && { reference_images: references }) }
      let answer
      try { answer = await vora.request('/generations/quote', { method: 'POST', body: { model, parameters, ...about }, signal }) }
      catch (error) {
        // What the videos given are is the one thing here the user can put right.
        if (error.refused?.code !== INPUT) throw error
        return { refusal: refusalOf(error.refused) }
      }
      const amount = Number(answer.amount)
      if (!Number.isFinite(amount) || amount < 0) throw failure('vora-unavailable')
      const parts = answer.breakdown
      return {
        amount, list: Math.max(amount, number(answer.list_amount)),
        breakdown: parts && typeof parts === 'object' ? {
          unit: String(parts.unit ?? ''), unitAmount: number(parts.unit_amount), unitList: number(parts.unit_list), rate: typeof parts.discount_rate === 'number' ? parts.discount_rate : null, count: number(parts.count),
          conditions: parts.conditions && typeof parts.conditions === 'object' ? parts.conditions : {},
          references: number(parts.reference_images), referenceAmount: number(parts.reference_amount), seconds: number(parts.seconds), referenceSeconds: number(parts.reference_seconds), prices: list(parts.prices).map(price),
        } : null,
      }
    },
    // A file that cannot be read is left out.
    async 'board/facts'({ files }, signal) {
      const answer = await vora.request('/materials/access-urls', { method: 'POST', body: { items: files }, signal })
      return { files: list(answer.files).filter(file => file.size_bytes > 0).map(file => ({ kind: file.kind, id: file.id, size: file.size_bytes, type: String(file.content_type ?? '') })) }
    },
  }
}
