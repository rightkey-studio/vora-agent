/** One editor serves the full page and side panel. Reads commit only in the current conversation. */
import { createChatStore } from '../../../packages/partners/ui/chat-store.js'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { withReference } from '../../../packages/partners/core/conversations/link.js'
import { REFUSED, outboxOf, withoutMeta } from '../talk/outbox.mjs'
import { clearScreen, restoreScreen, screenStart } from '../talk/screen.mjs'
import { beginsOf, setBegins } from '../board/begin.mjs'

export const initial = { connection: 'connecting', text: '', chat: null, ready: false, status: '', opened: 0 }
export function rosterChanged() { window.dispatchEvent(new Event('vora:roster-change')) }

export function mergePage(messages, page) {
  const byId = new Map(messages.map(row => [row.id, row]))
  for (const row of page) byId.set(row.id, row)
  return [...byId.values()].sort((a, b) => a.seq - b.seq)
}

const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export { REFUSED, withoutMeta }

/** File grants from the desktop carry names and sizes. Never accept a native path from a message. */
export async function readGrant(request, file) {
  const bytes = new Uint8Array(file.size)
  for (let offset = 0; offset < file.size;) {
    const length = Math.min(file.size - offset, 1024 * 1024)
    const part = await request('files/read', { fileId: file.fileId, offset, length })
    if (part.length !== length) throw new Error('transfer-failed')
    bytes.set(part, offset)
    offset += length
  }
  const type = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' })[file.name.split('.').at(-1).toLowerCase()]
  return new File([bytes], file.name, { type })
}

/**
 * Read one chosen, pasted or dropped file as a composer keeps it.
 * @param {(operation: string, payload: object) => Promise<any>} request Host call, for files the desktop granted.
 * @param {File | { fileId: string, name: string, size: number }} file
 * @param {() => { images: object[], files: object[] }} kept What the composer has by the time the file is read.
 * @returns {Promise<{ field: 'images' | 'files', item: object } | null>} Null when it is empty, too large or one too many.
 */
export async function readAttachment(request, file, kept) {
  if (!file.size || file.size > 20 * 1024 * 1024) return null
  const blob = file.fileId ? await readGrant(request, file) : file
  const image = imageTypes.includes(blob.type)
  const field = image ? 'images' : 'files'
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
  if (kept()[field].length >= (image ? 4 : 10) || (image && blob.size > 10 * 1024 * 1024)) return null
  return { field, item: { kind: 'new', key: crypto.randomUUID(), data, name: blob.name, bytes: blob.size, ...(image ? { mediaType: blob.type } : {}) } }
}

// What stood in a composer beside its words when its view went away: files the Host does not have until they are sent.
const leftOver = new Map()

/**
 * @param {(view: object) => void} render
 * @param {(destination?: string | object) => void} onOpen Another conversation is asked for; a view that stays with its own opens nothing itself.
 * @param {() => boolean} active Whether the view is in sight.
 * @param {{ chatId?: string, root?: () => ParentNode }} [own] `chatId` is the one conversation this view stays with, `root` what it is drawn in.
 */
export function taskSession(render, onOpen, active, { chatId: only, root = () => document } = {}) {
  const request = window.vora.request
  let view = initial
  let chatId = only ?? localStorage.getItem('activeChat')
  let revision = 0
  let generation = 0
  let navigation = 0
  let hostGeneration
  let serial = 0
  let disposed = false
  let writes = Promise.resolve()
  const drafts = new Map()
  const answering = new Set()
  let queuedRefresh = null
  let dropTurn = null
  let warmed = null
  let asked = null
  // What was said to a partner and is not in its chat yet; other conversations send from the composer (`send`).
  let outbox = null
  let unwatch = () => {}
  const store = createChatStore({
    async call(op, payload) {
      // The desktop broker passes an error's code alone; the store shows its words.
      const value = await request(op, payload).catch(error => { throw new ApiError(error.code) })
      if (op.startsWith('partners/queue/') && chatId === payload.chatId && !disposed) scheduleRefresh()
      return value
    },
  })
  function update(change) {
    if (disposed) return
    view = { ...view, ...change, store, draft: store.draft(chatId), notice: store.get(chatId).notice, begins: beginsOf(chatId) }
    render(view)
  }
  store.subscribe(() => update({}))
  const current = turn => !disposed && generation === turn
  function report(error) { update({ status: error.code === 'conflict' ? 'conflict' : 'failed' }) }
  function save(text) {
    const turn = generation
    const id = chatId
    if (store.draft(id).edit) {
      store.updateDraft(id, value => ({ ...value, text }))
      return Promise.resolve()
    }
    drafts.set(id, text)
    update({ text })
    // Only the latest queued snapshot needs a write. An in-flight write still owns its revision.
    const pending = writes.catch(() => {}).then(async () => {
      // The last words are written even when the view has just gone.
      if (generation !== turn || pending !== writes) return
      const result = await request('draft/save', { chatId: id, text, revision })
      if (!current(turn)) return
      revision = result.revision
      if (pending === writes) {
        drafts.delete(id)
        localStorage.removeItem('unsaved:' + id)
      }
    })
    writes = pending
    pending.catch(error => { if (current(turn) && pending === writes) report(error) })
    return pending
  }
  /** What the user types. Its first words have the Host open the engine session meanwhile, once each time the conversation is opened here. */
  function type(text) {
    if (text.trim() && view.ready && warmed !== generation) {
      warmed = generation
      // Sending opens the session as well, and says what is wrong.
      void request('partners/warm', { chatId }).catch(() => {})
    }
    return save(text)
  }
  async function refresh() {
    const read = ++serial
    const turn = generation
    const taken = outbox?.taken
    const chat = await request('partners/chat', { chatId })
    if (!current(turn) || read !== serial) return
    if (chat.cleared > view.chat.cleared) {
      outbox?.clear()
      modify({ quote: null })
    }
    settle(chat, taken)
    const known = view.chat.messages.filter(row => row.seq > chat.cleared)
    const older = known[0]?.seq < chat.messages[0]?.seq
    update({ chat: older ? { ...chat, messages: mergePage(known, chat.messages), hasMore: view.chat.hasMore } : chat })
  }
  /** What the chat has by now is no longer on its way. */
  function settle({ messages, queue }, taken) {
    store.waiting(chatId, queue.inputs)
    outbox?.settle(new Set([...messages, ...queue.inputs].map(row => row.clientId)), taken)
  }
  function follow(id, chat) {
    unwatch()
    outbox = chat.partner ? outboxOf(id, {
      async deliver({ clientId, text, files, images, quote, steer, begins }) {
        const result = await request(steer ? 'partners/steer' : 'partners/send', { chatId: id, clientId, text, ...(begins ? { taskId: begins.taskId } : {}),
          ...(files.length ? { files: files.map(withoutMeta) } : {}),
          ...(images.length ? { images: images.map(withoutMeta) } : {}),
          ...(quote ? { quote: { messageId: quote.messageId } } : {}) })
        rosterChanged()
        return result
      },
      ask: clientId => request('partners/status', { chatId: id, clientId }),
    }) : null
    unwatch = outbox?.watch(result => {
      update({ outbox: outbox.rows })
      if (result) scheduleRefresh()
    }) ?? (() => {})
    settle(chat)
  }
  /** What the user may send next, asked for once per answer. No answer, or one that comes too late, is no suggestion. */
  async function suggest() {
    const revision = view.chat?.messages.at(-1)?.seq
    const key = chatId + ':' + revision
    if (!revision || asked === key) return
    asked = key
    const turn = generation
    const { text, more = [], revision: answered } = await request('partners/suggestion', { chatId })
    if (current(turn) && text && answered === revision) update({ suggestion: { texts: [text, ...more], revision } })
  }
  function scheduleRefresh() {
    if (queuedRefresh) return
    queuedRefresh = setTimeout(() => {
      queuedRefresh = null
      if (view.ready && !disposed) void refresh().catch(error => only && error.code === 'not-found' ? onOpen() : report(error))
    }, 60)
  }
  async function older() {
    const beforeSeq = view.chat.messages[0]?.seq
    if (beforeSeq <= screenStart(chatId)) {
      restoreScreen(chatId)
      return true
    }
    if (!beforeSeq || !view.chat.hasMore || view.loadingOlder) return
    const turn = generation
    update({ loadingOlder: true })
    try {
      const page = await request('partners/chat', { chatId, beforeSeq })
      if (!current(turn) || page.messages[0]?.seq < view.chat.cleared) return
      update({ chat: { ...view.chat, messages: mergePage(page.messages, view.chat.messages), hasMore: page.hasMore } })
      return page.messages.length > 0 && page.messages[0].seq < beforeSeq
    } finally {
      if (current(turn)) update({ loadingOlder: false })
    }
  }
  async function jump(id) {
    const turn = generation
    if (!(view.chat.messages.find(message => message.id === id)?.seq > screenStart(chatId))) restoreScreen(chatId)
    while (current(turn) && !view.chat.messages.some(message => message.id === id) && view.chat.hasMore) {
      if (!await older()) break
    }
    requestAnimationFrame(() => {
      if (!current(turn)) return
      const element = root().querySelector(`[id="pc-message-${id}"]`)
      if (element) element.scrollIntoView({ block: 'center' })
      else update({ status: 'missing' })
    })
  }
  // What became of the last message. The Host answers once the send has settled, which can outlast one request; a
  // message it does not have was not delivered, so the composer opens again with everything still in it.
  async function query() {
    const turn = generation
    const clientId = localStorage.getItem('lastSend:' + chatId)
    if (!clientId) return
    let outcome
    while (!outcome) {
      try { ({ status: outcome } = await request('partners/status', { chatId, clientId })) }
      catch (error) { if (error.code !== 'timeout' || !current(turn)) throw error }
    }
    if (!current(turn)) return
    const pending = localStorage.getItem('pending:' + chatId) === clientId
    localStorage.removeItem('pending:' + chatId)
    if (outcome !== 'unknown' && pending) {
      clearExtras()
      setBegins(chatId, null)
      await save('')
      if (!current(turn)) return
    }
    const status = outcome === 'queued' ? 'queued' : outcome === 'unknown' && pending ? 'undelivered' : ''
    update({ unknown: false, status })
    await refresh()
  }
  async function workspaces() {
    const turn = generation
    const [{ workspaces }, { projects: projectList }] = await Promise.all([
      request('workspaces/list', {}),
      request('projects/list', {}),
    ])
    if (!current(turn)) return
    update({ workspaces, projects: projectList })
  }
  async function partnerRequest(operation, payload) {
    const result = await request(operation, payload)
    if (operation === 'partners/projects/set') {
      rosterChanged()
      if (payload.partnerId === chatId) void workspaces().catch(report)
    }
    return result
  }
  async function open(destination, arrived) {
    const turn = ++generation
    update({ ready: false, status: '', sending: false, loadingOlder: false, compacting: false, suggestion: null })
    try { await load(destination, turn, arrived) }
    catch (error) { if (current(turn)) throw error }
  }
  async function load(destination, turn, arrived) {
    const id = typeof destination === 'string' ? destination : (await request('tasks/draft', destination || {})).id
    if (!current(turn)) return
    const [draft, chat] = await Promise.all([request('draft/get', { chatId: id }), request('partners/chat', { chatId: id })])
    if (!current(turn)) return
    if (!only) {
      localStorage.setItem('activeChat', id)
      rosterChanged()
    }
    chatId = id
    const extras = leftOver.get(id)
    if (extras) {
      leftOver.delete(id)
      modify(extras)
    }
    revision = draft.revision
    writes = Promise.resolve()
    const unsaved = drafts.get(id) ?? localStorage.getItem('unsaved:' + id)
    const unknown = Boolean(localStorage.getItem('pending:' + id))
    follow(id, chat)
    update({ chat, id, outbox: outbox?.rows, text: unsaved ?? draft.text, ready: true, unknown, status: unknown ? 'unknown' : '', opened: view.opened + 1 })
    arrived?.()
    if (unsaved !== null) save(unsaved)
    void workspaces().catch(report)
    if (unknown) await query()
  }
  /** In sight again: its draft may have been written in another view meanwhile. */
  async function seen() {
    if (!view.ready || view.sending) return
    const turn = generation, pending = writes
    const draft = await request('draft/get', { chatId })
    if (!current(turn) || pending !== writes || view.sending || draft.revision === revision) return
    revision = draft.revision
    if (!store.draft(chatId).edit) update({ text: draft.text })
  }
  // An empty new conversation nobody chose a model for follows the default model, which the settings may just have
  // changed; asking for the draft again moves it. Opening it again reads its model anew (`opened`).
  async function followDefault() {
    const { chat, ready } = view
    if (ready && chat.task && !chat.messages.length && !chat.queue.inputs.length) await request('tasks/draft', chat.task.project ? { projectId: chat.task.project.id } : {})
  }
  async function connect(state) {
    if (disposed) return
    if (state.state === 'ready') {
      if (state.type === 'host.status' && view.connection === 'ready' && state.generation === hostGeneration) return
      hostGeneration = state.generation
      update({ connection: 'ready' })
      try { await open(chatId) }
      catch (error) {
        if (error.code !== 'not-found' || !chatId) throw error
        if (only) return onOpen()
        await open()
      }
    } else {
      generation++
      update({ connection: 'offline', ready: false })
    }
  }
  /**
   * Opens another conversation. It comes forward once it is read, so the last one is not seen in between; when it cannot
   * be opened, the last one comes forward and says why.
   * @param {boolean} [behind] The conversation stays where it is, behind what is open.
   * @param {string} [messageId] Shown once it is open.
   */
  async function change(destination, behind = false, messageId = undefined) {
    let waits = !behind && !only
    const forward = () => { if (waits) onOpen(); waits = false }
    if (view.connection !== 'ready' || view.sending) return forward()
    const turn = generation
    const target = ++navigation
    // The editor remains usable while Host commits the previous draft.
    let pending
    do {
      pending = writes
      await pending
      if (!current(turn) || target !== navigation || view.sending) return
    } while (pending !== writes)
    if (only) return onOpen(destination)
    try {
      await open(destination, forward)
      if (messageId && chatId === destination) await jump(messageId)
    }
    catch (error) {
      forward()
      await open(chatId)
      throw error
    }
  }
  function clearExtras() {
    store.updateDraft(chatId, value => ({ ...value, images: [], files: [], quote: null }))
  }
  async function send(steer = false) {
    const { files, images, quote, edit } = store.draft(chatId)
    if (!view.ready || view.sending || view.unknown) return
    if (edit) return store.submit(chatId)
    if (!view.text.trim() && !images.length && !files.length) return
    const turn = generation
    const id = chatId
    const clientId = crypto.randomUUID()
    const begins = beginsOf(id)
    update({ sending: true })
    try {
      await save(view.text)
      if (!current(turn)) return
      localStorage.setItem('lastSend:' + id, clientId)
      localStorage.setItem('pending:' + id, clientId)
      await request(steer ? 'partners/steer' : 'partners/send', { chatId: id, clientId, text: view.text, ...(begins ? { taskId: begins.taskId } : {}),
        ...(files.length ? { files: files.map(withoutMeta) } : {}),
        ...(images.length ? { images: images.map(withoutMeta) } : {}),
        ...(quote ? { quote: { messageId: quote.messageId } } : {}) })
      if (!current(turn)) return
      localStorage.removeItem('pending:' + id)
      setBegins(id, null)
      clearExtras()
      update({ status: '' })
      await save('')
      await refresh()
      rosterChanged()
    } catch (error) {
      if (current(turn)) {
        if (REFUSED.has(error.code)) localStorage.removeItem('pending:' + id)
        if (localStorage.getItem('pending:' + id)) {
          update({ unknown: true, status: 'unknown' })
          // With the Host gone, opening the conversation again once it is back asks instead.
          await query().catch(() => {})
        } else report(error)
      }
    } finally {
      if (current(turn)) update({ sending: false })
    }
  }
  /**
   * Says something to a partner. It shows at once and the composer is free for the next; what becomes of it shows on the message itself.
   * @returns {string | null} The key under which it stands in the talk.
   */
  function say(steer = false) {
    const { files, images, quote, edit } = store.draft(chatId)
    const { text, chat: { queue, quick, replying, partner } } = view
    if (!view.ready || view.unknown || edit || !text.trim() && !images.length && !files.length) return null
    // One that has to wait its turn shows among those that wait.
    const queues = !steer && !quick && Boolean(queue.paused || (replying ?? partner.running))
    const begins = beginsOf(chatId)
    setBegins(chatId, null)
    clearExtras()
    update({ status: '' })
    void save('').catch(() => { /* `save` reports it. */ })
    return outbox.add({ text, files, images, quote, steer, queues, begins })
  }
  /** Sends one again that did not go out. Its files may be gone since, and then its words are written again. */
  async function again(clientId) {
    if (outbox.again(clientId)) return
    if (view.text.trim() || store.draft(chatId).edit) return update({ status: 'finishDraft' })
    const { text, begins } = outbox.drop(clientId)
    if (begins) setBegins(chatId, begins)
    void save(text).catch(() => { /* `save` reports it. */ })
  }
  const drop = async clientId => outbox.drop(clientId)
  async function retry(message) {
    if (outbox) {
      const { text = '', quote = null, files = [], images = [] } = message.content
      return void outbox.add({ text, quote, files, images })
    }
    if (view.text || store.draft(chatId).edit || view.unknown || view.sending) return update({ status: 'finishDraft' })
    const turn = generation
    const { text = '', quote = null, files = [], images = [] } = message.content
    const stored = file => ({ ...file, key: file.id, kind: 'stored' })
    if (store.draft(chatId).images.length || store.draft(chatId).files.length || store.draft(chatId).quote) return update({ status: 'finishDraft' })
    modify({ quote, files: files.map(stored), images: images.map(stored) })
    await save(text)
    if (current(turn) && view.text === text) await send()
  }
  /** Takes what was said so far out of sight. */
  async function wipe() {
    const last = view.chat?.messages.at(-1)
    if (last) clearScreen(chatId, last.seq)
  }
  /** Has the older history summed up. The command leaves the composer at once; the conversation shows how it goes. */
  async function compact() {
    if (view.compacting || !view.ready || view.sending) return
    const turn = generation
    update({ compacting: true, status: '' })
    void save('').catch(() => { /* `save` reports it. */ })
    try {
      const { compacted, stopped } = await act('partners/compact')
      if (current(turn) && !compacted && !stopped) update({ status: 'unchanged' })
    } catch (error) {
      // It can outlast one request.
      if (error.code !== 'unknown-outcome') throw error
    } finally {
      if (current(turn)) update({ compacting: false })
    }
  }
  /** Plan mode of this conversation, for its next message on. `clear` takes away the command that asked for it. */
  /** Turns plan mode on or off, shown at once; `text` replaces the draft that asked for it. */
  async function plan(on, text) {
    if (!view.ready || !view.chat.plan || on && !view.chat.plan.supported) return
    const turn = generation
    if (text !== undefined) void save(text)
    update({ chat: { ...view.chat, plan: { ...view.chat.plan, on } } })
    try { await act('partners/plan/set', { on }) }
    catch (error) {
      if (current(turn)) scheduleRefresh()
      throw error
    }
  }
  /** `/plan` with what to plan after it: plan mode on, then those words sent. */
  async function planFor(text) {
    if (!view.ready || view.sending) return
    const turn = generation
    if (!view.chat.plan.on) await act('partners/plan/set', { on: true })
    if (!current(turn)) return
    await save(text)
    if (current(turn)) await send()
  }
  async function startPlan(planId) {
    try { await act('partners/plan/start', { planId }) }
    catch (error) { report(error); scheduleRefresh() }
  }
  async function act(operation, args = {}) {
    const turn = generation
    const result = await request(operation, { chatId, ...args })
    if (current(turn)) await refresh()
    return result
  }
  /** Another program holds this conversation: open the new one that goes on from here. */
  async function continueInNew() {
    const turn = generation
    const { id } = await request('partners/continue', { chatId })
    rosterChanged()
    if (current(turn)) await change(id)
  }
  /** Give the open project task to a partner, or back to the plain Agent (null). */
  async function assign(partnerId) {
    const turn = generation
    await request('tasks/assign', { sessionId: chatId, partnerId })
    rosterChanged()
    if (current(turn)) await refresh()
  }
  async function respond(interaction, answer) {
    if (answering.has(interaction.id)) return
    answering.add(interaction.id)
    try { await act('partners/respond', { interactionId: interaction.id, answer }) }
    catch (error) { report(error); scheduleRefresh() }
    finally { answering.delete(interaction.id) }
  }
  /** The words in the composer no longer begin a task; those it brought go with it unless they were changed. */
  function detach() {
    const begins = beginsOf(chatId)
    setBegins(chatId, null)
    if (begins && view.text === begins.text) return save('')
    update({})
  }
  function modify(change) { store.updateDraft(chatId, value => ({ ...value, ...change })) }
  /** Another conversation goes along with the message being written. */
  function refer(conversation) { modify({ files: withReference(store.draft(chatId).files, conversation) }) }
  let reading = Promise.resolve()
  function attach(files) {
    const turn = generation
    const editing = store.draft(chatId).edit?.inputId
    reading = reading.catch(() => {}).then(async () => {
      for (const file of files) {
        if (!current(turn) || view.sending || view.unknown) return
        const read = await readAttachment(request, file, () => store.draft(chatId))
        if (!current(turn) || view.sending || store.draft(chatId).edit?.inputId !== editing) return
        if (!read) { update({ status: 'tooLarge' }); continue }
        modify({ [read.field]: [...store.draft(chatId)[read.field], read.item] })
      }
    })
    return reading
  }
  const unsubscribe = window.vora.subscribe(event => {
    if (event.type === 'chat-changed' && event.chatId === chatId && view.ready) scheduleRefresh()
    if (event.type === 'voice.message' && event.chatId === chatId && view.ready) {
      // Read again as well: an answer under way may tell how it stood before.
      update({ chat: { ...view.chat, messages: view.chat.messages.map(row => row.id === event.id ? { ...row, voice: event.view } : row) } })
      scheduleRefresh()
    }
    if (event.type === 'host.status') void connect(event).catch(report)
    if (event.type === 'desktop.command' && event.command === 'newChat' && !only) void change().catch(report)
    if (event.type === 'desktop.files' || event.type === 'desktop.error') {
      const owned = current(dropTurn) && active() && view.ready
      dropTurn = null
      if (!owned) return
      if (event.type === 'desktop.files') void attach(event.files).catch(report)
      else report(event)
    }
  })
  const reload = async () => {
    const turn = generation
    const state = await request('host/status', {})
    if (current(turn)) await connect(state)
  }
  // The board wrote a task into the composer.
  const written = event => { if (event.detail === chatId) void seen().then(() => update({})).catch(report) }
  const page = window
  page.addEventListener?.('vora:draft', written)
  void reload().catch(report)
  return {
    get chatId() { return chatId },
    partnerRequest, save, detach, type, suggest, send, say, again, drop, reload, followDefault, act, assign, continueInNew, compact, wipe, plan, planFor, startPlan, retry, change, query, seen, report, attach, refresh, modify, refer, older, jump, respond,
    beginDrop() { dropTurn = generation },
    dispose() {
      const { images, files, quote, edit } = store.draft(chatId)
      if (!edit && (images.length || files.length || quote)) leftOver.set(chatId, { images, files, quote })
      disposed = true; unsubscribe(); unwatch(); page.removeEventListener?.('vora:draft', written); clearTimeout(queuedRefresh); store.dispose()
    },
  }
}
