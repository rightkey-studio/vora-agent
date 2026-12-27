/** The board, read once and then followed by long polling, for as long as the window lives. What the user does shows at once and is sent once. */
import { ApiError } from '../../../packages/client-api/index.mjs'
import { follow } from '../follow.mjs'
import { applyEvent, guess } from './state.mjs'

/** How long a card waits where it was put for the Host to say the same. */
const SETTLE_MS = 5000
const request = (op, payload = {}) => window.vora.request(op, payload).catch(error => { throw new ApiError(error.code) })

/**
 * @param {(view: { tasks: Map<string, object>, ready: boolean, failed: boolean }) => void} render `ready` once it was read; `failed` when it could not be read again.
 */
export function boardSession(render) {
  let known = new Map()
  let view = { tasks: known, ready: false, failed: false }
  let disposed = false
  // What is asked for and not yet told back, by task.
  const guesses = new Map()
  const sending = new Set()

  function show(change = {}) {
    if (disposed) return
    let tasks = known
    for (const [id, change] of guesses) tasks = guess(tasks, id, change)
    view = { ...view, ...change, tasks }
    render(view)
  }
  function settle(id) {
    clearTimeout(guesses.get(id)?.timer)
    guesses.delete(id)
  }
  function take(event) {
    known = applyEvent(known, event)
    const id = event.task?.id ?? event.taskId, column = guesses.get(id)?.column
    // One told before the Host took up what was asked says nothing of it.
    if (!column || !event.task || event.task.column === column) settle(id)
  }
  render(view)
  const stop = follow({
    request, name: 'board',
    load({ tasks }) {
      known = new Map(tasks.map(task => [task.id, task]))
      for (const id of [...guesses.keys()]) if (!sending.has(id)) settle(id)
      show({ ready: true, failed: false })
    },
    take(events) {
      for (const event of events) take(event)
      show()
    },
    fail: () => show({ failed: true }),
  })

  return {
    /**
     * Asks for one thing about a task. Asked again before the first is answered, nothing more is sent.
     * @param {string} op
     * @param {{ taskId: string }} payload
     * @param {object} [change] What it will be then: another `column`, or a place in its own (`before`).
     * @returns {Promise<any>} Undefined when it was being asked already.
     */
    async act(op, payload, change) {
      const id = payload.taskId
      if (sending.has(id)) return
      sending.add(id)
      settle(id)
      if (change) { guesses.set(id, change); show() }
      try {
        const answer = await request(op, payload)
        // The answer is the task itself, or where to see it; then the change comes as an event.
        if (answer?.id === id && answer.column) { settle(id); take({ type: 'task', task: answer }); show() }
        else if (guesses.has(id)) guesses.set(id, { ...change, timer: setTimeout(() => { settle(id); show() }, SETTLE_MS) })
        return answer ?? {}
      } catch (error) {
        settle(id)
        show()
        throw error
      } finally { sending.delete(id) }
    },
    async add(payload) {
      const task = await request('board/add', payload)
      take({ type: 'task', task })
      show()
      return task
    },
    dispose() {
      disposed = true
      for (const id of [...guesses.keys()]) settle(id)
      stop()
    },
  }
}
