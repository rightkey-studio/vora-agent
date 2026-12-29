/** What the generations and image tools of an open canvas have come to. The canvas stores only their ids. */
import { isToolType } from './model/nodes.mjs'
import { activeStatuses, pendingTasks, recordTask } from './model/tasks.mjs'

const POLL = 3000
const SLOWEST = 30_000
const idsOf = node => (isToolType(node.type) ? node.data?.task_ids : node.type === 'generate' || node.type === 'text' ? node.data?.generation_ids : null) ?? []

/**
 * @param {object} options
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {() => object[]} options.nodes Nodes of the board now.
 * @param {(dress: (node: object) => object) => void} options.show Puts what was read on the nodes. It is never saved.
 * @param {(nodeIds: string[]) => void} options.finished Nodes with a run that ended well while it was watched.
 * @param {() => void} [options.ended] A watched run came to its end, well or not.
 * @param {(run: () => void, delay: number) => any} options.later
 * @param {() => boolean} options.live
 */
export function createResults({ request, nodes, show, finished, ended = () => {}, later, live }) {
  const made = new Map()
  const worked = new Map()
  // Asked for and not answered: these no longer exist.
  const missing = new Set()
  let busy = false
  let timer = null
  let wait = POLL
  const bookOf = node => isToolType(node.type) ? worked : made

  /** The node with the runs it names; the same node when nothing about them changed. */
  function dress(node) {
    const ids = idsOf(node)
    if (!ids.length && !node.data?.tasks) return node
    const book = bookOf(node)
    const tasks = ids.map(id => book.get(id)).filter(Boolean)
    const reading = ids.some(id => !book.has(id) && !missing.has(id))
    const old = node.data.tasks
    if (old && Boolean(node.data.reading) === reading && old.length === tasks.length && old.every((task, index) => task === tasks[index])) return node
    const { reading: _reading, ...data } = node.data
    return { ...node, data: { ...data, tasks, ...(reading && { reading }) } }
  }

  function wanted() {
    const ask = { generations: new Set(), tasks: new Set() }
    for (const node of nodes()) {
      const into = isToolType(node.type) ? ask.tasks : ask.generations
      for (const id of pendingTasks(idsOf(node), bookOf(node))) if (!missing.has(id)) into.add(id)
    }
    return ask
  }
  const unread = ({ generations, tasks }) => [...generations].some(id => !made.has(id)) || [...tasks].some(id => !worked.has(id))

  async function poll() {
    timer = null
    if (busy || !live()) return
    const ask = wanted()
    if (!ask.generations.size && !ask.tasks.size) return
    busy = true
    try {
      const answer = await request('canvas/board/results', { generations: [...ask.generations], tasks: [...ask.tasks] })
      if (!live()) return
      const done = new Set()
      const ends = (was, task) => activeStatuses.has(was?.status) && !activeStatuses.has(task.status)
      const over = answer.generations.some(task => ends(made.get(task.generation_id), task)) || answer.tasks.some(task => ends(worked.get(task.id), task))
      for (const task of answer.generations) if (recordTask(made, task)) done.add(task.generation_id)
      for (const task of answer.tasks) worked.set(task.id, task)
      for (const id of ask.generations) if (!made.has(id)) missing.add(id)
      for (const id of ask.tasks) if (!worked.has(id)) missing.add(id)
      wait = POLL
      show(dress)
      const fresh = nodes().filter(node => idsOf(node).some(id => done.has(id))).map(node => node.id)
      if (fresh.length) finished(fresh)
      if (over) ended()
    } catch { wait = Math.min(SLOWEST, wait * 2) }
    finally { busy = false }
    if (!live()) return
    const rest = wanted()
    if (rest.generations.size || rest.tasks.size) timer = later(poll, wait)
  }

  return {
    dress,
    /** A run just made: its node shows it before it is first asked for. */
    take(run) {
      const [book, id] = run.generation_id ? [made, run.generation_id] : [worked, run.id]
      if (!book.has(id)) book.set(id, run)
    },
    /** Reads what is not known yet at once, and keeps asking while something runs. */
    follow() {
      if (busy || !live()) return
      const ask = wanted()
      if (unread(ask) || !timer) { clearTimeout(timer); void poll() }
    },
    close() { clearTimeout(timer) },
  }
}

/** @returns {boolean} Whether any run of the node is still going. */
export const running = node => Boolean(node.data?.tasks?.some(task => activeStatuses.has(task.status)))
