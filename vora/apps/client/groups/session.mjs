/** One open group: read once, then followed by long polling. What is said here is sent once, however often it is tried. */
import { ApiError } from '../../../packages/client-api/index.mjs'
import { REFUSED, readAttachment, withoutMeta } from '../conversation/session.mjs'
import { applyEvent, fromSnapshot, lacksAsking, withOlder } from './state.mjs'

const NOTHING = { images: [], files: [], quote: null }
// What a group looked like when it was left, and what stood in its composer beside the words, for as long as the window lives.
const left = new Map()
const extras = new Map()
const RETRY_MS = 1000
const KEPT = 100

const textKey = id => 'groupDraft:' + id
const sentKey = id => 'groupSend:' + id
/** Nothing of a deleted group stays here. */
export function forgetGroup(id) {
  left.delete(id)
  extras.delete(id)
  localStorage.removeItem(textKey(id))
  localStorage.removeItem(sentKey(id))
}

const signatureOf = ({ text, images, files, quote }) => JSON.stringify([text.trim(), images.map(row => row.id ?? row.key), files.map(row => row.id ?? row.key), quote?.messageId ?? null])
function readSent(id) {
  try { return JSON.parse(localStorage.getItem(sentKey(id))) } catch { return null /* SyntaxError: nothing usable is kept. */ }
}

/**
 * @param {string} groupId
 * @param {(view: object) => void} render `{ state, ready, gone, connection, failed, text, images, files, quote, sending, loadingOlder, status }`;
 *   `state` is null until the group was read once, `status` a key of the labels or the words of a refusal.
 */
export function groupSession(groupId, render) {
  const request = (op, payload = {}) => window.vora.request(op, { groupId, ...payload }).catch(error => { throw new ApiError(error.code) })
  let view = { state: left.get(groupId) ?? null, ready: false, gone: false, connection: 'connecting', failed: false, sending: false, loadingOlder: false, status: '',
    text: localStorage.getItem(textKey(groupId)) ?? '', ...NOTHING, ...extras.get(groupId) }
  let sent = readSent(groupId)
  // Pictures, files and a quote are gone when the window was loaded anew since.
  const reloaded = !extras.has(groupId)
  let generation = 0
  let hostGeneration
  let disposed = false
  let timer = null
  let dropped = false
  let reading = Promise.resolve()
  let paging = null

  const current = turn => !disposed && turn === generation
  function update(change) {
    if (disposed) return
    view = { ...view, ...change }
    render(view)
  }
  function write(change) {
    const { text, images, files, quote } = { ...view, ...change }
    if (text) localStorage.setItem(textKey(groupId), text)
    else localStorage.removeItem(textKey(groupId))
    extras.set(groupId, { images, files, quote })
    update(change)
  }
  /** The message on its way is in the group: the composer is done with it, unless something else was typed since. */
  function settle(state) {
    if (!sent || !state.messages.some(row => row.author.kind === 'user' && row.clientId === sent.clientId)) return
    const { text, images, files, quote } = view
    const same = signatureOf(view) === sent.signature || reloaded && text.trim() === sent.text && !images.length && !files.length && !quote
    sent = null
    localStorage.removeItem(sentKey(groupId))
    if (same) write({ text: '', ...NOTHING, status: '' })
  }
  function show(state, change = {}) {
    update({ state, ...change })
    settle(state)
  }

  /** Reads the group anew. What was read of its past stays, read again with it, so nothing jumps. */
  async function load(turn) {
    const snapshot = await request('groups/open')
    const first = view.ready || view.failed ? view.state?.messages[0]?.seq : undefined
    let { hasMore } = snapshot
    let older = []
    while (current(turn) && hasMore && first < (older[0] ?? snapshot.messages[0]).seq) {
      const page = await request('groups/open', { beforeSeq: (older[0] ?? snapshot.messages[0]).seq })
      if (!page.messages.length) break
      older = [...page.messages, ...older]
      hasMore = page.hasMore
    }
    if (!current(turn)) return null
    show(fromSnapshot(snapshot, older, hasMore), { ready: true, failed: false, loadingOlder: false })
    return snapshot.cursor
  }
  async function follow(turn, cursor) {
    while (current(turn)) {
      let result
      try { result = await request('groups/events', { cursor }) }
      catch (error) {
        if (error.code === 'timeout') continue
        throw error
      }
      if (!current(turn)) return
      if (!result.reset) {
        cursor = result.cursor
        const state = result.events.reduce((state, { event }) => applyEvent(state, event), view.state)
        if (state.gone) return gone()
        if (result.events.length) show(state)
        if (!lacksAsking(state)) continue
      }
      cursor = await load(turn)
    }
  }
  function gone() {
    generation++
    forgetGroup(groupId)
    update({ gone: true, ready: false })
    // Nothing is kept of it on leaving either.
    disposed = true
    unsubscribe()
  }
  /** Reads the group and goes on following it, again after a while when that fails. */
  function open() {
    clearTimeout(timer)
    const turn = ++generation
    void load(turn).then(cursor => cursor && follow(turn, cursor)).catch(error => {
      if (!current(turn)) return
      if (error.code === 'not-found') return gone()
      update({ ready: false, failed: true, loadingOlder: false })
      timer = setTimeout(open, RETRY_MS)
    })
  }
  function connect({ type, state, generation: of }) {
    if (state !== 'ready') {
      generation++
      clearTimeout(timer)
      return update({ connection: 'offline', ready: false, failed: true, loadingOlder: false })
    }
    if (type === 'host.status' && view.connection === 'ready' && of === hostGeneration) return
    hostGeneration = of
    update({ connection: 'ready' })
    open()
  }
  const unsubscribe = window.vora.subscribe(event => {
    if (event.type === 'host.status') connect(event)
    if (event.type === 'desktop.files' || event.type === 'desktop.error') {
      const mine = dropped
      dropped = false
      if (mine && event.type === 'desktop.files') void attach(event.files)
    }
  })
  async function reload() {
    try { connect(await window.vora.request('host/status', {})) }
    catch { update({ failed: true }) /* The next `host.status` opens it. */ }
  }

  /** Reads the page before the loaded ones; whoever asks meanwhile waits for the same one. Whether there was more. */
  function older() {
    return paging ??= readOlder().finally(() => { paging = null })
  }
  async function readOlder() {
    const { state } = view
    if (!view.ready || !state.hasMore) return false
    const turn = generation
    update({ loadingOlder: true })
    try {
      const page = await request('groups/open', { beforeSeq: state.messages[0].seq })
      if (!current(turn)) return false
      update({ state: withOlder(view.state, page) })
      return page.messages.length > 0
    } catch { return false /* The button stays, and says so by itself. */ }
    finally { if (current(turn)) update({ loadingOlder: false }) }
  }
  /** Reads back until a message is loaded: false when there is no such message, null when what is before could not be read. */
  async function reach(messageId) {
    const has = () => view.state?.messages.some(row => row.id === messageId)
    while (!disposed && !has() && await older());
    return has() ? true : view.state?.hasMore === false ? false : null
  }

  async function send() {
    const { text, images, files, quote } = view
    if (!view.ready || view.sending || !text.trim() && !images.length && !files.length) return
    const signature = signatureOf(view)
    // The same message tried again is the same message, whether or not the first try arrived.
    if (sent?.signature !== signature) sent = { clientId: crypto.randomUUID(), signature, text: text.trim() }
    localStorage.setItem(sentKey(groupId), JSON.stringify(sent))
    update({ sending: true, status: '' })
    try {
      const { message } = await request('groups/send', { clientId: sent.clientId, text, ...(images.length && { images: images.map(withoutMeta) }),
        ...(files.length && { files: files.map(withoutMeta) }), ...(quote && { quote: { messageId: quote.messageId } }) })
      if (!disposed) show(applyEvent(view.state, { type: 'message', message }))
    } catch (error) {
      if (!sent) return
      const refused = REFUSED.has(error.code)
      if (refused) {
        sent = null
        localStorage.removeItem(sentKey(groupId))
      }
      update({ status: refused ? error.message : 'undelivered' })
    } finally { update({ sending: false }) }
  }
  /** Says something in the group by a button; what stands in the composer stays there. The same `clientId` is the same message. */
  async function say(text, clientId) {
    const { message } = await request('groups/send', { clientId, text })
    if (!disposed) show(applyEvent(view.state, { type: 'message', message }))
  }
  function attach(chosen) {
    reading = reading.then(async () => {
      for (const file of chosen) {
        if (disposed || view.sending) return
        const read = await readAttachment(window.vora.request, file, () => view).catch(() => null)
        if (disposed || view.sending) return
        if (read) write({ [read.field]: [...view[read.field], read.item], status: '' })
        else update({ status: 'tooLarge' })
      }
    })
    return reading
  }

  render(view)
  void reload()
  return {
    request, send, say, attach, older, reach, reload, gone,
    save: text => write({ text }),
    modify: write,
    /** What `groups/update` answers, before its event does. */
    changed(group) { if (view.state) update({ state: applyEvent(view.state, { type: 'group', group }) }) },
    marked(read) { if (view.state) update({ state: applyEvent(view.state, { type: 'read', read }) }) },
    beginDrop() { dropped = true },
    dispose() {
      if (disposed) return
      disposed = true
      generation++
      clearTimeout(timer)
      unsubscribe()
      const { state } = view
      // Opened again it starts at its end, so a page is enough.
      if (state) left.set(groupId, { ...state, messages: state.messages.slice(-KEPT), hasMore: state.hasMore || state.messages.length > KEPT })
    },
  }
}
