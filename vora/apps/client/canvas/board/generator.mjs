/**
 * Starting generations and image tools from an open canvas. Every one of them is a press of the user's. A press keeps its token until Vora has
 * answered it, over lost answers, repeated presses and a restart, so it is made and charged once at most.
 */
import { createStore } from './store.mjs'
import { withMembers } from './model/groups.mjs'
import { present } from './model/marks.mjs'
import { isToolType } from './model/nodes.mjs'
import { submissionOf } from './model/submission.mjs'
import { activeStatuses } from './model/tasks.mjs'
import { toolSubmission } from './model/tools.mjs'

const KEPT = 'canvasPresses'
const DAY = 86_400_000
const PRICE_AGE = 60_000
/** Right after a press the button takes no other for this long: a double click is one press. */
export const GUARD = 1200
const AGAIN = [1000, 3000]
// How many of a batch are sent at a time.
const LANES = 3
// Sending again answers none of these.
const final = new Set(['signed-out', 'access-denied', 'invalid-argument', 'cancelled'])
const keyOf = asset => asset.kind + ':' + asset.id

function createPresses(storage, now) {
  let kept = {}
  try { kept = Object.fromEntries(Object.entries(JSON.parse(storage?.getItem(KEPT)) ?? {}).filter(([, press]) => now() - press.at < DAY)) } catch { /* SyntaxError: nothing was kept. */ }
  const write = () => { try { storage?.setItem(KEPT, JSON.stringify(kept)) } catch { /* QuotaExceededError: the press is still kept while the window is open. */ } }
  return {
    /** The token of a press: the same for the same content while its answer is owed. */
    take(key, content) {
      if (kept[key]?.content !== content) { kept[key] = { content, token: crypto.randomUUID(), at: now() }; write() }
      return kept[key].token
    },
    done(key, token) { if (kept[key]?.token === token) { delete kept[key]; write() } },
  }
}

/**
 * @param {object} options
 * @param {ReturnType<typeof import('./document.mjs').createDocument>} options.document
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {() => Promise<number | null>} options.balance Reads the account's credits now. Null when they are not known.
 * @param {(n: number) => string} options.label How the n-th picture is called in a prompt.
 * @param {Storage} [options.storage]
 * @returns The state as a store, by node: `sending`, `sent` (just sent), `notices` (why a press came to nothing) and `retrying` (`generation:slot`);
 *   `batching`: several nodes are being sent; `tools`: the image tools as Vora declares them, null until read, and `toolsFailed`;
 *   `balance` in credits, null until read; `facts` of files by `kind:id`; `said`: what Vora found wrong with a reference, by link; `round` goes up when every price is to be read again.
 */
export function createGenerator({ document, request, balance: readBalance, label, storage = globalThis.localStorage, now = Date.now, waits = AGAIN }) {
  const store = createStore({ balance: null, sending: {}, sent: {}, notices: {}, retrying: {}, facts: {}, said: {}, round: 0, tools: null, toolsFailed: false, batching: false })
  const presses = createPresses(storage, now)
  const prices = new Map()
  const asked = new Set()
  const under = new Set()
  const put = (part, id, value) => store.set(state => {
    const { [id]: _old, ...rest } = state[part]
    return { [part]: value === undefined ? rest : { ...rest, [id]: value } }
  })
  const notice = (id, value) => { if (value || store.get().notices[id]) put('notices', id, value) }

  async function deliver(key, operation, payload) {
    const token = presses.take(key, JSON.stringify([operation, payload]))
    for (let turn = 0; ; turn++) {
      try {
        const answer = await request(operation, { ...payload, clientToken: token })
        presses.done(key, token)
        return answer
      } catch (error) {
        if (final.has(error?.code) || turn >= waits.length) throw error
        await new Promise(resolve => setTimeout(resolve, waits[turn]))
      }
    }
  }
  /** Leaving the canvas waits for what is under way, so that a generation always finds its node. */
  function track(work) {
    under.add(work)
    const over = () => { under.delete(work) }
    work.then(over, over)
    return work
  }

  async function credits() {
    const balance = await readBalance()
    store.set({ balance })
    return balance
  }
  async function quote(what) {
    const key = JSON.stringify(what)
    const held = prices.get(key)
    if (held && now() - held.at < PRICE_AGE) return held.price
    // Nodes set up alike ask once.
    const price = request(what.tool ? 'canvas/board/tool-quote' : 'canvas/board/quote', what)
    prices.set(key, { at: now(), price })
    price.catch(() => { if (prices.get(key)?.price === price) prices.delete(key) })
    return price
  }
  let reading = null
  function readTools() {
    if (store.get().tools) return reading
    return reading ??= request('canvas/board/tools', {}).then(({ tools }) => store.set({ tools, toolsFailed: false }), () => { reading = null; store.set({ toolsFailed: true }) })
  }
  const unread = []
  /** Reads size and type of the references the board knows neither of, each file once and those asked for together in one go. */
  function learn(references) {
    const files = references.filter(({ kind, size, asset }) => kind !== 'text' && !size && (asset?.kind === 'upload' || asset?.kind === 'generation') && !asked.has(keyOf(asset))).map(({ asset }) => ({ kind: asset.kind, id: asset.id }))
    if (!files.length) return
    for (const file of files) asked.add(keyOf(file))
    if (!unread.length) queueMicrotask(() => { for (const all = unread.splice(0); all.length;) readFacts(all.splice(0, 100)) })
    unread.push(...files)
  }
  function readFacts(files) {
    request('canvas/board/facts', { files }).then(({ files: known }) => {
      store.set(({ facts }) => ({ facts: { ...facts, ...Object.fromEntries(known.map(file => [keyOf(file), { size: file.size, type: file.type }])) } }))
    }, () => { for (const file of files) asked.delete(keyOf(file)) })
  }
  const factOf = ({ asset }) => asset && store.get().facts[keyOf(asset)]

  /** Vora's word on a reference is about its place among those sent, from 1. */
  function located(refusal, sent, model) {
    if (refusal.reason !== 'input') return refusal
    const item = sent[refusal.index - 1]
    const issue = { reason: refusal.issue, limit: refusal.limit, type: refusal.type }
    if (item) put('said', item.edge, { model, issue })
    return { reason: 'input', edge: item?.edge, issue }
  }

  const labelled = node => {
    const { nodes, edges, settings } = document.getSnapshot()
    return submissionOf({ node, nodes, edges, settings, label, factOf })
  }
  /**
   * One press of 生成, or of an image tool's button.
   * @param {string} id
   * @param {{ amount: number } | null} [price] What the button said, to tell a balance that is short before anything is sent.
   * @returns {Promise<boolean>} Whether a run was made.
   */
  async function generate(id, price = null) {
    const node = document.node(id)
    const { sending, sent } = store.get()
    if (!node || sending[id] || sent[id]) return false
    const { nodes, edges, canvas } = document.getSnapshot()
    const tool = isToolType(node.type)
    const made = tool ? toolSubmission({ node, nodes, edges, tools: store.get().tools }) : labelled(node)
    if (made.refusal) { notice(id, { ...made.refusal, at: now() }); return false }
    put('sending', id, true)
    notice(id)
    try {
      let { balance } = store.get()
      // The balance on the page may be older than a top-up.
      if (price && balance !== null && price.amount > balance) balance = await credits()
      if (price && balance !== null && price.amount > balance) { notice(id, { reason: 'credits', need: price.amount, has: balance, at: now() }); return false }
      const { generation, task, refusal } = await deliver(document.canvasId + ':' + id, tool ? 'canvas/board/tool-run' : 'canvas/board/generate', { canvasId: document.canvasId, projectId: canvas.projectId, nodeId: id, ...made.request })
      if (refusal) {
        if (refusal.reason === 'model' || refusal.reason === 'plan') void document.readModels(0)
        const has = refusal.reason === 'credits' ? await credits() : null
        notice(id, { ...(tool ? refusal : located(refusal, made.sent, made.request.model)), ...(has !== null && { need: price?.amount, has }), at: now() })
        return false
      }
      document.adopt(id, generation ?? task)
      put('sent', id, true)
      setTimeout(() => put('sent', id), GUARD)
      void credits()
      return true
    } catch (error) {
      notice(id, { reason: final.has(error?.code) ? error.code : tool ? 'toolUnconfirmed' : 'unconfirmed', at: now() })
      return false
    } finally { put('sending', id) }
  }
  /**
   * The generation nodes among these, and in the groups among these, that a press of 生成 would send now. One that is generating is left out.
   * @returns {{ ready: { id: string, priced: object, sent: object[] }[], held: { id: string, refusal: { reason: string } }[], running: number }}
   */
  function batchOf(ids) {
    const all = new Set(withMembers(document.nodes, ids))
    const ready = []
    const held = []
    let running = 0
    for (const node of document.nodes) {
      if (!all.has(node.id) || node.type !== 'generate' || !present(node)) continue
      if (node.data.tasks?.some(task => activeStatuses.has(task.status))) { running++; continue }
      const { refusal, priced, sent } = labelled(node)
      if (refusal) held.push({ id: node.id, refusal })
      else ready.push({ id: node.id, priced, sent })
    }
    return { ready, held, running }
  }
  /**
   * One press for several nodes. Each is a submission of its own, with its own token.
   * @param {{ id: string, price: { amount: number } }[]} list What the button counted and priced.
   * @returns {Promise<{ made: number, failed: number }>}
   */
  async function generateAll(list) {
    if (store.get().batching || !list.length) return { made: 0, failed: 0 }
    store.set({ batching: true })
    let made = 0
    const waiting = [...list]
    const lane = async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) if (await generate(next.id, next.price)) made++
    }
    try { await Promise.all(Array.from({ length: LANES }, lane)) }
    finally { setTimeout(() => store.set({ batching: false }), GUARD) }
    return { made, failed: list.length - made }
  }
  /** Makes one failed result of a generation again, as a generation of its own. */
  async function retry(id, generationId, slot) {
    const key = generationId + ':' + slot
    if (store.get().retrying[key] || !document.node(id)) return false
    put('retrying', key, 'busy')
    let reason
    try {
      const { generation, refusal } = await deliver(document.canvasId + ':' + key, 'canvas/board/retry', { generationId, slot })
      reason = refusal?.reason
      if (generation) { document.adopt(id, generation); void credits() }
    } catch (error) { reason = final.has(error?.code) ? error.code : 'unconfirmed' }
    put('retrying', key, reason)
    return !reason
  }

  return {
    get: store.get, subscribe: store.subscribe, credits, quote, learn, readTools, batchOf,
    generateAll: list => track(generateAll(list)),
    generate: (...press) => track(generate(...press)),
    retry: (...press) => track(retry(...press)),
    /** Says why a press was not sent. */
    hold: (id, why) => notice(id, { ...why, at: now() }),
    dismiss: id => notice(id),
    /** Prices differ after a top-up or a new membership. */
    forgetPrices() { prices.clear(); store.set(({ round }) => ({ round: round + 1 })) },
    async idle() { while (under.size) await Promise.allSettled(under) },
  }
}
