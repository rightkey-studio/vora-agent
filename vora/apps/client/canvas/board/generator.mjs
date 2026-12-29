/**
 * Starting generations from an open canvas. Every one of them is a press of the user's. A press keeps its token until Vora has
 * answered it, over lost answers, repeated presses and a restart, so it is made and charged once at most.
 */
import { createStore } from './store.mjs'
import { submissionOf } from './model/submission.mjs'

const KEPT = 'canvasPresses'
const DAY = 86_400_000
const PRICE_AGE = 60_000
/** Right after a press the button takes no other for this long: a double click is one press. */
export const GUARD = 1200
const AGAIN = [1000, 3000]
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
 *   `balance` in credits, null until read; `facts` of files by `kind:id`; `said`: what Vora found wrong with a reference, by link; `round` goes up when every price is to be read again.
 */
export function createGenerator({ document, request, balance: readBalance, label, storage = globalThis.localStorage, now = Date.now, waits = AGAIN }) {
  const store = createStore({ balance: null, sending: {}, sent: {}, notices: {}, retrying: {}, facts: {}, said: {}, round: 0 })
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
    const price = await request('canvas/board/quote', what)
    prices.set(key, { at: now(), price })
    return price
  }
  /** Reads size and type of the references the board knows neither of, each file once. */
  function learn(references) {
    const files = references.filter(({ kind, size, asset }) => kind !== 'text' && !size && (asset?.kind === 'upload' || asset?.kind === 'generation') && !asked.has(keyOf(asset))).map(({ asset }) => ({ kind: asset.kind, id: asset.id }))
    if (!files.length) return
    for (const file of files) asked.add(keyOf(file))
    request('canvas/board/facts', { files: files.slice(0, 100) }).then(({ files: known }) => {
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

  /**
   * One press of 生成.
   * @param {string} id
   * @param {{ amount: number } | null} [price] What the button said, to tell a balance that is short before anything is sent.
   * @returns {Promise<boolean>} Whether a generation was made.
   */
  async function generate(id, price = null) {
    const node = document.node(id)
    const { sending, sent } = store.get()
    if (!node || sending[id] || sent[id]) return false
    const { nodes, edges, settings, canvas } = document.getSnapshot()
    const made = submissionOf({ node, nodes, edges, settings, label, factOf })
    if (made.refusal) { notice(id, { ...made.refusal, at: now() }); return false }
    put('sending', id, true)
    notice(id)
    try {
      let { balance } = store.get()
      // The balance on the page may be older than a top-up.
      if (price && balance !== null && price.amount > balance) balance = await credits()
      if (price && balance !== null && price.amount > balance) { notice(id, { reason: 'credits', need: price.amount, has: balance, at: now() }); return false }
      const { generation, refusal } = await deliver(document.canvasId + ':' + id, 'canvas/board/generate', { canvasId: document.canvasId, projectId: canvas.projectId, nodeId: id, ...made.request })
      if (refusal) {
        if (refusal.reason === 'model' || refusal.reason === 'plan') void document.readModels(0)
        const has = refusal.reason === 'credits' ? await credits() : null
        notice(id, { ...located(refusal, made.sent, made.request.model), ...(has !== null && { need: price?.amount, has }), at: now() })
        return false
      }
      document.adopt(id, generation)
      put('sent', id, true)
      setTimeout(() => put('sent', id), GUARD)
      void credits()
      return true
    } catch (error) {
      notice(id, { reason: final.has(error?.code) ? error.code : 'unconfirmed', at: now() })
      return false
    } finally { put('sending', id) }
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
    get: store.get, subscribe: store.subscribe, credits, quote, learn,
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
