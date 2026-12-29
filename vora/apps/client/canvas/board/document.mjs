/**
 * One open canvas: its nodes and links, what has been written to Vora, what others write meanwhile, and the undo steps.
 * It knows nothing of React; the page subscribes to it, so a drag never redraws the shell around the canvas.
 */
import { putEdge, edgeOut, reorderEdges } from './model/edges.mjs'
import { createCanvasFollower } from './model/follow.mjs'
import { applyChanges, createCanvasSync, layEvent } from './model/ops.mjs'
import { boardOf, canRedo, canUndo, diffBoard, parseHistory, record, serializeHistory, step } from './model/history.mjs'
import { ENTERING, EXITING, present } from './model/marks.mjs'
import { nodeIn, nodeOut } from './model/nodes.mjs'
import { isUploading, retryDelay, saveFailureAction, oversizedNodeIds, withoutUploads } from './model/state.mjs'
import { createResults } from './results.mjs'
import { createTexts } from './texts.mjs'

const SAVE_DELAY = 600
const PRESENCE = 230
const GLIDE = 360

/** The board as Vora stores it. A link whose end is gone, or still uploading, is no part of it. */
export function storedBoard(all, links) {
  const kept = withoutUploads(all.filter(present), links)
  const ids = new Set(kept.nodes.map(node => node.id))
  return { nodes: kept.nodes.map(nodeOut), edges: kept.edges.filter(edge => ids.has(edge.source) && ids.has(edge.target)).map(edgeOut) }
}

/** What turns `was` into `now`, in the form the event stream tells it. */
export function changesBetween(was, now) {
  const nodes = new Set(now.nodes.map(node => node.id))
  const edges = new Set(now.edges.map(edge => edge.id))
  const targets = [...new Set(now.edges.map(edge => edge.target))]
  return [
    ...now.nodes.map(node => ({ op: 'put_node', node })),
    ...was.edges.filter(edge => !edges.has(edge.id)).map(edge => ({ op: 'remove_edge', edge_id: edge.id })),
    ...was.nodes.filter(node => !nodes.has(node.id)).map(node => ({ op: 'remove_node', node_id: node.id })),
    ...now.edges.map(edge => ({ op: 'put_edge', edge })),
    ...targets.map(target => ({ op: 'reorder_edges', node_id: target, edge_ids: now.edges.filter(edge => edge.target === target).map(edge => edge.id) })),
  ]
}

const pageChange = change => change.node ? { ...change, node: nodeIn(change.node) } : change

/**
 * @typedef {object} BoardState
 * @property {'loading' | 'ready' | 'failed' | 'ended'} phase `failed`: nothing was read. `ended`: the canvas is gone or no longer the account's.
 * @property {string | null} code Why, for `failed` and `ended`.
 * @property {object[]} nodes
 * @property {object[]} edges
 * @property {'saved' | 'waiting' | 'retrying' | 'failed'} save
 * @property {boolean} undo
 * @property {boolean} redo
 */

/**
 * @param {object} options
 * @param {string} options.canvasId
 * @param {string} options.untitled Name of a text node that has none.
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {(kind: string, values?: object) => void} options.notify Says something to the user by its name in the texts.
 * @param {() => { x: number, y: number, zoom: number } | null} options.view Where the board is looked at, saved along with a change.
 * @param {() => boolean} [options.still] Whether motion is off.
 * @param {() => void} [options.ended] A generation the page watched came to its end, well or not.
 */
export function createDocument({ canvasId, untitled, request, notify, view, still = () => false, ended }) {
  let state = { phase: 'loading', code: null, canvas: null, viewport: null, nodes: [], edges: [], save: 'saved', undo: false, redo: false, settings: null }
  const listeners = new Set()
  const timers = new Set()
  const sync = createCanvasSync()
  let history = { stack: { cursor: 0, entries: [] }, base: null }
  let saving = null
  let queue = Promise.resolve()
  let gliding = null
  let live = true
  let leaving = false
  let reading = false

  const set = patch => {
    state = { ...state, ...patch }
    for (const listener of listeners) listener()
  }
  const later = (run, delay) => {
    const timer = setTimeout(() => { timers.delete(timer); run() }, delay)
    timers.add(timer)
    return timer
  }
  const enqueue = work => {
    const done = queue.then(work)
    queue = done.catch(() => { /* Whoever asked has been told; the next write still goes. */ })
    return done
  }
  const current = () => storedBoard(state.nodes, state.edges)

  // --- What the page changes ---

  function change({ nodes = state.nodes, edges = state.edges }) {
    if (nodes === state.nodes && edges === state.edges) return
    set({ nodes, edges })
    if (state.phase === 'ready') schedule()
  }
  /** What opening the canvas sets right is written, and is no step to take back: the user did nothing yet. */
  function adjust(nodes) {
    change({ nodes })
    if (history.base) history.base = boardOf(current())
  }
  const setNodes = next => change({ nodes: typeof next === 'function' ? next(state.nodes) : next })
  const setEdges = next => change({ edges: typeof next === 'function' ? next(state.edges) : next })

  // --- Undo steps ---

  function keep(stack) {
    history.stack = stack
    set({ undo: canUndo(stack), redo: canRedo(stack) })
    // Losing the stack costs undo after a restart, never the canvas.
    request('canvas/board/history', { canvasId, history: serializeHistory(stack) }).catch(() => {})
  }
  /** What changed since the last step becomes one step. */
  function commit() {
    if (!history.base || gliding) return
    const now = boardOf(current())
    const entry = diffBoard(history.base, now)
    history.base = now
    if (entry) keep(record(history.stack, entry))
  }

  // --- Saving ---

  // Waits for a pause: a moving node changes every frame, and the whole board is read out here.
  function schedule(delay = SAVE_DELAY) {
    clearTimeout(saving)
    saving = setTimeout(() => { saving = null; save() }, delay)
  }
  function save() {
    clearTimeout(saving)
    saving = null
    commit()
    return enqueue(() => send(0))
  }
  // Writes to one canvas go one at a time, each made of what has changed when its turn comes.
  async function write(ops, extra = {}) {
    follower.sending()
    try {
      const { event } = await request('canvas/board/commit', { canvasId, ops, ...extra })
      return event?.revision ?? null
    } catch (error) {
      follower.answered(null)
      throw error
    }
  }
  const saved = () => { if (state.save !== 'saved' && !texts.troubled) set({ save: 'saved' }) }
  async function send(attempt) {
    if (!sync.ready()) return
    const ops = sync.pending(boardOf(current()))
    if (!ops.length) {
      saved()
      return
    }
    const entry = sync.send(ops)
    const looked = view()
    try {
      const revision = await write(ops, looked ? { viewport: looked } : {})
      sync.answered(entry, revision)
      follower.answered(revision)
      saved()
    } catch (error) {
      sync.failed(entry)
      const next = saveFailureAction(error, attempt)
      if (next === 'locked') {
        // The group is running: what was changed in it goes back to what Vora has.
        notify('locked')
        await load({ fresh: true })
        return
      }
      if (next === 'retry') {
        set({ save: 'retrying' })
        if (live) later(() => { void enqueue(() => send(attempt + 1)) }, retryDelay(attempt))
        return
      }
      const first = state.save !== 'failed'
      set({ save: 'failed' })
      if (next !== 'failed' && first) notify(next)
      if (next === 'too_large') select(oversizedNodeIds(state.nodes))
    }
  }

  // --- What others change ---

  function put(old, node) {
    const written = texts.keep(node)
    const shown = results.dress(written)
    if (!old) return { ...shown, className: ENTERING }
    // What only the page knows stays; what Vora stores is the event's.
    const { width, height, parentId, data, position, ...rest } = old
    return { ...rest, ...shown }
  }
  function lay(changes) {
    const before = { nodes: state.nodes, edges: state.edges }
    const mine = sync.touched(boardOf(current()))
    sync.take(changes, { toStored: nodeOut })
    if (history.base) history.base = applyChanges(history.base, changes, nodeOut)
    const known = new Set(before.nodes.map(node => node.id))
    const next = layEvent(before, changes, mine, put)
    set(next)
    settle(next.nodes.filter(node => !known.has(node.id)).map(node => node.id))
    results.follow()
  }
  const follower = createCanvasFollower({
    onOps(event) { lay(event.changes.map(pageChange)) },
    onOwn(event) {
      const changes = event.changes.map(pageChange)
      sync.take(changes, { toStored: nodeOut, revision: event.revision })
      texts.answered(changes)
    },
    onReload() { void enqueue(() => load({})) },
  })

  /**
   * Reads the canvas. Reading again keeps what is not written yet, except when `fresh`: then the board is Vora's.
   * It runs in the queue of writes, so none of them is half known.
   */
  async function load({ fresh = false }) {
    if (!live) return
    reading = true
    let answer
    try { answer = await request('canvas/board/read', { canvasId }) }
    catch (error) {
      if (!live) return
      if (state.phase === 'ready' && error?.code !== 'not-found' && error?.code !== 'access-denied') {
        // The board still shows what it had. The next event asks again, and so does this.
        later(() => { void enqueue(() => load({ fresh })) }, 3000)
        return
      }
      set({ phase: ['not-found', 'access-denied'].includes(error?.code) ? 'ended' : 'failed', code: error?.code ?? null })
      return
    } finally { reading = false }
    if (!live) return
    const nodes = answer.nodes.map(nodeIn)
    const board = { nodes: nodes.map(nodeOut), edges: answer.edges.map(edgeOut) }
    if (state.phase === 'ready' && sync.ready() && !fresh) {
      const mine = current()
      const was = sync.confirmed()
      const changes = changesBetween(was, { nodes, edges: board.edges })
      const touched = sync.touched(boardOf(mine))
      if (history.base) history.base = applyChanges(history.base, changes, nodeOut)
      sync.reset(board)
      set(layEvent({ nodes: state.nodes, edges: state.edges }, changes, touched, put))
      schedule()
    } else {
      sync.reset(board)
      const kept = new Map(state.nodes.map(node => [node.id, node]))
      // Vora knows nothing of a file that is still on its way.
      const coming = state.nodes.filter(node => isUploading(node) && present(node))
      const ends = new Set([...nodes, ...coming].map(node => node.id))
      const links = state.edges.filter(edge => coming.some(node => node.id === edge.source || node.id === edge.target) && ends.has(edge.source) && ends.has(edge.target))
      history = { stack: fresh && history.base ? history.stack : parseHistory(answer.history), base: board }
      set({
        phase: 'ready', code: null, canvas: answer.canvas, viewport: answer.viewport, edges: [...board.edges, ...links], save: 'saved',
        nodes: [...nodes.map(node => ({ ...results.dress(node), ...(kept.get(node.id)?.measured && { measured: kept.get(node.id).measured }) })), ...coming],
        undo: canUndo(history.stack), redo: canRedo(history.stack),
      })
    }
    follower.loaded(answer.revision)
    if (!leaving) request('canvas/board/follow', { canvasId, after: answer.revision }).catch(() => { /* Reading and writing still work; the next save finds what others wrote. */ })
    texts.link()
    results.follow()
  }

  const results = createResults({
    request, nodes: () => state.nodes,
    show(dress) { set({ nodes: state.nodes.map(dress) }) },
    // A finished generation has written the words of its text node on the server.
    finished(ids) { texts.reread(ids) },
    ended,
    later, live: () => live,
  })
  const texts = createTexts({
    canvasId, untitled, request, notify, nodes: () => state.nodes,
    show(update) { set({ nodes: state.nodes.map(update) }) },
    change(update) { setNodes(old => old.map(update)) },
    // The words are written as an operation on their node, so the canvas's own history can take them back.
    write: ops => enqueue(async () => follower.answered(await write(ops))),
    trouble(on) { if (on) set({ save: 'failed' }); else if (!sync.pending(boardOf(current())).length) set({ save: 'saved' }) },
  })

  // --- Coming, going and moving ---

  function settle(ids) {
    if (!ids.length) return
    const fresh = new Set(ids)
    later(() => set({ nodes: state.nodes.map(node => fresh.has(node.id) && node.className === ENTERING ? { ...node, className: undefined } : node) }), PRESENCE)
  }
  function select(ids) {
    const chosen = new Set(ids)
    set({ nodes: state.nodes.map(node => Boolean(node.selected) === chosen.has(node.id) ? node : { ...node, selected: chosen.has(node.id) }) })
  }
  /** Adds nodes and links in one go; new nodes scale in and are the selection. */
  function add({ nodes = [], edges = [], keepSelection = false }) {
    const placed = nodes.map(node => results.dress({ ...node, className: ENTERING }))
    change({
      nodes: placed.length ? [...keepSelection ? state.nodes : state.nodes.map(node => node.selected ? { ...node, selected: false } : node), ...placed] : state.nodes,
      edges: edges.reduce(putEdge, state.edges),
    })
    settle(placed.map(node => node.id))
    texts.link()
    results.follow()
  }
  function remove(ids, edgeIds = []) {
    const gone = new Set(ids)
    const cut = new Set(edgeIds)
    if (!gone.size && !cut.size) return
    texts.flush()
    change({
      edges: state.edges.filter(edge => !gone.has(edge.source) && !gone.has(edge.target) && !cut.has(edge.id)),
      nodes: gone.size ? state.nodes.map(node => gone.has(node.id) ? { ...node, className: EXITING, selected: false, draggable: false, selectable: false, connectable: false } : node) : state.nodes,
    })
    if (gone.size) later(() => set({ nodes: state.nodes.filter(node => !(gone.has(node.id) && node.className === EXITING)) }), still() ? 0 : PRESENCE)
  }
  /**
   * Moves nodes to new places, links following.
   * @param {Map<string, { position: { x: number, y: number }, width?: number, height?: number }>} spots
   * @param {{ sized?: boolean, done?: () => void }} [options] `sized`: a node also takes the spot's size, or loses its own when the spot has none.
   */
  function glide(spots, { sized = false, done } = {}) {
    const from = new Map(state.nodes.filter(node => spots.has(node.id)).map(node => [node.id, { ...node.position, width: node.width, height: node.height }]))
    const duration = still() ? 0 : GLIDE
    const between = (a, b, at) => a + (b - a) * at
    const draw = progress => {
      const eased = 1 - (1 - progress) ** 3
      return state.nodes.map(node => {
        const spot = spots.get(node.id)
        const origin = from.get(node.id)
        if (!spot || !origin) return node
        const resize = sized || spot.width > 0
        if (progress === 1) return { ...node, position: { x: spot.position.x, y: spot.position.y }, ...(resize ? { width: spot.width, height: spot.height } : {}) }
        const grows = resize && spot.width > 0 && spot.height > 0 && origin.width > 0 && origin.height > 0
        return { ...node, position: { x: between(origin.x, spot.position.x, eased), y: between(origin.y, spot.position.y, eased) },
          ...(grows ? { width: between(origin.width, spot.width, eased), height: between(origin.height, spot.height, eased) } : {}) }
      })
    }
    const finish = () => { gliding = null; setNodes(draw(1)); done?.() }
    if (!duration) { finish(); return }
    const started = performance.now()
    const frame = now => {
      const progress = Math.min(1, (now - started) / duration)
      if (progress === 1) { finish(); return }
      set({ nodes: draw(progress) })
      gliding.frame = requestAnimationFrame(frame)
    }
    gliding = { frame: requestAnimationFrame(frame), finish }
  }
  /**
   * One step back or forward. It is taken on the recorded board and then shown.
   * @param {-1 | 1} direction
   */
  function travel(direction) {
    if (state.phase !== 'ready' || gliding) return
    commit()
    const taken = history.base && step(history.stack, history.base, direction)
    if (!taken) { notify(direction < 0 ? 'noUndo' : 'noRedo'); return }
    history.base = taken.board
    keep(taken.history)
    remove(taken.removed.map(node => node.id), taken.removedEdges)
    if (taken.added.length || taken.addedEdges.length) {
      const back = new Set(taken.added.map(node => node.id))
      if (back.size) set({ nodes: state.nodes.filter(node => !back.has(node.id)) })
      add({ nodes: taken.added.map(node => ({ ...texts.recall(nodeIn(node)), selected: true })), edges: taken.addedEdges })
    }
    if (taken.changedEdges.length || taken.orders.length) {
      const roles = new Map(taken.changedEdges.map(edge => [edge.id, edge]))
      setEdges(old => taken.orders.reduce((edges, order) => reorderEdges(edges, order.ids),
        old.map(edge => roles.has(edge.id) ? { ...edge, mode: roles.get(edge.id).mode, slot: roles.get(edge.id).slot } : edge)))
    }
    if (taken.inputs.length) {
      const given = new Map(taken.inputs.map(entry => [entry.id, entry]))
      setNodes(old => old.map(node => {
        if (!given.has(node.id)) return node
        const { id: _id, ...fields } = given.get(node.id)
        const data = { ...node.data }
        const back = nodeIn({ type: node.type, position: node.position, data: Object.fromEntries(Object.entries(fields).filter(([, value]) => value)) }).data
        for (const field of Object.keys(fields)) if (back[field]) data[field] = back[field]; else delete data[field]
        return { ...node, data }
      }))
    }
    if (taken.moved.length) {
      // The group a node sits in is part of where it is.
      const parents = new Map(taken.moved.map(spot => [spot.id, spot.parent_id || undefined]))
      setNodes(old => old.map(node => parents.has(node.id) && (node.parentId || undefined) !== parents.get(node.id) ? { ...node, parentId: parents.get(node.id) } : node))
      glide(new Map(taken.moved.map(spot => [spot.id, spot])), { sized: true })
    }
    notify(direction < 0 ? 'undone' : 'redone', { kind: taken.entry.kind, count: taken.entry.count })
  }

  let modelsAt = 0
  /** The models and what this account may use change while a canvas is open: a copy older than `age` is read again. What was read stays in use while it cannot be. */
  async function readModels(age = 60_000) {
    if (state.settings && Date.now() - modelsAt < age) return
    modelsAt = Date.now()
    try {
      const { settings } = await request('canvas/board/models', {})
      if (live) set({ settings, settingsFailed: false })
    } catch { if (live && !state.settings) set({ settingsFailed: true }) }
  }
  /** Puts a run just made, a generation or one of an image tool, on its node. The newest one is what the node shows. */
  function adopt(id, run) {
    results.take(run)
    const [field, runId] = run.generation_id ? ['generation_ids', run.generation_id] : ['task_ids', run.id]
    setNodes(old => old.map(node => node.id !== id ? node : results.dress({ ...node, data: { ...node.data,
      [field]: [...(node.data[field] ?? []).filter(item => item !== runId), runId], ...(run.generation_id && { selected: undefined }) } })))
    results.follow()
  }
  const updateData = (id, patch) => setNodes(old => old.map(node => node.id === id ? { ...node, data: { ...node.data, ...patch } } : node))

  return {
    canvasId,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    getSnapshot: () => state,
    get nodes() { return state.nodes },
    get edges() { return state.edges },
    node: id => state.nodes.find(node => node.id === id),
    get moving() { return Boolean(gliding) },
    open: () => {
      leaving = false
      void readModels()
      return enqueue(() => load({}))
    },
    reload: () => { set({ phase: 'loading' }); return enqueue(() => load({})) },
    /** Shown only: selecting and measuring change nothing in the canvas. */
    show(nodes, edges = state.edges) { if (nodes !== state.nodes || edges !== state.edges) set({ nodes, edges }) },
    setNodes, setEdges, adjust, updateData, adopt, readModels, select, add, remove, glide, travel, commit,
    editText: texts.edit,
    /** Writes what is due now; also what 重试 does. Settles once everything asked so far has been answered. */
    async flush() {
      gliding?.finish()
      texts.flush()
      await save()
      await queue
    },
    receive(event) {
      if (event.canvasId !== canvasId || !live) return
      if (event.kind === 'event') follower.receive(event.event)
      else if (event.kind === 'ended') set(['not-found', 'access-denied'].includes(event.code) ? { phase: 'ended', code: event.code } : { code: event.code })
      // The connection works again, so what could not be written is tried.
      if (state.save === 'failed' && event.kind === 'event' && !reading) schedule()
    },
    /** The canvas is no longer looked at. It goes on writing until it is closed, or is looked at again with `open`. */
    leave() {
      if (leaving) return
      leaving = true
      request('canvas/board/unfollow', { canvasId }).catch(() => { /* Following ends with the next canvas opened. */ })
    },
    /** Leaves the canvas for good: what is still due is written first. */
    async close() {
      this.leave()
      const written = this.flush()
      if (gliding) cancelAnimationFrame(gliding.frame)
      await written
      live = false
      clearTimeout(saving)
      for (const timer of timers) clearTimeout(timer)
      listeners.clear()
      results.close()
      texts.close()
    },
  }
}
