/** Operations of an open canvas: read it, write what the user changed and follow what others change. */
import { createGenerations } from './generate.mjs'
import { followCanvas } from './stream.mjs'
import { createTools } from './tools.mjs'

const LOOKUP = 100
// How long leaving the app waits for what was done on a canvas to be written.
const SETTLE = 3000
const list = value => Array.isArray(value) ? value : []
const path = value => encodeURIComponent(value)
const pick = (dto, ...names) => Object.fromEntries(names.filter(name => dto?.[name] !== undefined && dto[name] !== null).map(name => [name, dto[name]]))

const generation = dto => ({
  ...pick(dto, 'generation_id', 'status', 'stage', 'error_code', 'model', 'retry_of', 'retry_slot', 'text', 'created_at', 'started_at', 'completed_at', 'duration_ms', 'attempts'),
  input: pick(dto.input, 'n', 'mode', 'parameters', 'prompt'),
  images: list(dto.images).map(image => pick(image, 'file_id', 'content_type', 'width', 'height', 'slot', 'duration_ms', 'size_bytes')),
  failures: list(dto.failures).map(failure => pick(failure, 'slot', 'error_code')),
  ...(Array.isArray(dto.progress) && { progress: dto.progress.map(part => pick(part, 'slot', 'progress')) }),
})
const task = dto => ({
  ...pick(dto, 'id', 'tool', 'status', 'stage', 'error_code', 'output_width', 'output_height', 'created_at', 'completed_at', 'parameters'),
  source: dto.source?.id ? pick(dto.source, 'kind', 'id') : null,
  result: dto.result?.id ? pick(dto.result, 'kind', 'id') : null,
})

/**
 * @param {object} options
 * @param {ReturnType<typeof import('./vora.mjs').createVora>} options.vora Authorized requests.
 * @param {(dto: object) => object} options.canvas How a canvas is named to a page.
 * @param {(event: object) => void} options.emit Sends `canvas.board` events to the page.
 * @param {object} [options.follow] Waits of the event stream, shortened in tests.
 * @param {number} [options.settle] Longest wait of `settle`, in milliseconds.
 * @returns {{ actions: object, settle(): Promise<void>, close(): void }} `settle` has the page write what is still due and
 *   waits for its word, a few seconds at most. `close` stops following.
 */
export function createBoard({ vora, canvas, emit, follow, settle: patience = SETTLE }) {
  // One window shows one canvas.
  let stop = () => {}
  let followed = null
  let opened = false
  let settled = null

  async function lookup(route, name, ids, answer, signal) {
    const batches = Array.from({ length: Math.ceil(ids.length / LOOKUP) }, (_, index) => ids.slice(index * LOOKUP, (index + 1) * LOOKUP))
    return (await Promise.all(batches.map(batch => vora.request(route, { method: 'POST', body: { [name]: batch }, signal })))).flatMap(found => list(found[answer]))
  }

  const actions = {
    ...createGenerations({ vora, generation }),
    ...createTools({ vora, task }),
    // Nodes and links go to the page as they are stored: it has to write back what it does not know. They name files, never addresses.
    async 'board/read'({ canvasId }, signal) {
      opened = true
      const { canvas: dto } = await vora.request('/canvases/' + path(canvasId), { signal })
      return { canvas: canvas(dto), revision: dto.revision, nodes: list(dto.nodes), edges: list(dto.edges), viewport: dto.viewport ?? null,
        history: typeof dto.history === 'string' ? dto.history : '' }
    },
    async 'board/commit'({ canvasId, ops, viewport }, signal) {
      const { event } = await vora.request('/canvases/' + path(canvasId) + '/ops', { method: 'POST', body: { ops, ...(viewport && { viewport }) }, signal })
      return { event: event ? { revision: event.revision, kind: event.kind, changes: list(event.changes) } : null }
    },
    async 'board/history'({ canvasId, history }, signal) {
      await vora.request('/canvases/' + path(canvasId) + '/history', { method: 'PUT', body: { history }, signal })
      return {}
    },
    // An id left out of the answer no longer exists.
    async 'board/results'({ generations = [], tasks = [] }, signal) {
      const [made, worked] = await Promise.all([
        lookup('/generations/lookup', 'ids', generations, 'generations', signal), lookup('/image-tools/tasks/lookup', 'task_ids', tasks, 'tasks', signal),
      ])
      return { generations: made.map(generation), tasks: worked.map(task) }
    },
    async 'board/models'(_, signal) {
      return { settings: pick((await vora.request('/generation-settings', { signal })).settings, 'capabilities', 'retired_models', 'enabled', 'paused', 'model', 'max_references') }
    },
    // The words of a text node live in the library. Its token follows from the node, so asking again makes no second one.
    async 'board/text'({ canvasId, nodeId, title, body }, signal) {
      const { text } = await vora.request('/texts', { method: 'POST', body: { client_token: 'canvas:' + canvasId + ':' + nodeId, title, body }, signal })
      return { text: { id: text.text_id, title: text.title ?? title, body: text.body ?? '' } }
    },
    async 'board/follow'({ canvasId, after }) {
      stop()
      followed = canvasId
      stop = followCanvas({ vora, canvasId, after, ...follow, emit: message => emit({ type: 'canvas.board', canvasId, ...message }) })
      return {}
    },
    // The page may already follow the next canvas by the time it is done with this one.
    async 'board/unfollow'({ canvasId }) {
      if (canvasId === followed) stop()
      return {}
    },
    async 'board/settled'() {
      settled?.()
      return {}
    },
  }
  return {
    actions,
    async settle() {
      if (!opened) return
      await new Promise(resolve => {
        const timer = setTimeout(resolve, patience)
        settled = () => { clearTimeout(timer); resolve() }
        emit({ type: 'canvas.board', kind: 'leaving' })
      })
      settled = null
    },
    close: () => stop(),
  }
}
