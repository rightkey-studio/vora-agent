// Client state of every open partner chat. A chat starts from a snapshot of
// the Host's partner store and then follows the conductor's events by long
// polling, so the timeline shown is always the stored one plus what has been
// streamed since. Nothing here is authoritative: a lost cursor, a Host restart
// or any error simply reloads the snapshot.
//
// Drafts live here too, one per partner, so what the user wrote outlives
// switching partners and the panel. A draft that edits a queued input carries
// `edit`: the input, its content as it was, the draft it replaced (given back
// when the edit ends) and a phase:
//   holding   the Host is asked to hold the input; the composer still shows the draft
//   editing   the Host holds the input (renewed here), so it is not sent meanwhile
//   saving    the edit is on its way
//   detached  the input left the queue (sent or deleted) while the draft held
//             changes; the draft can go as a new message or be discarded
//   sending   a detached draft is on its way as a new message
//
// A chat may carry the thinking suggestion of its last completed turn
// (`suggestion`, see core/engine/suggestion.js). It is asked for once per turn,
// when the composer is empty and ready, and holds only while that turn is
// still the newest row and nothing runs; the Host decides whether there is one.
const RETRY_MS = 2000
const EMPTY_QUEUE = Object.freeze({ paused: false, inputs: [] })
const IDLE_STREAM = Object.freeze({ text: '', reasoning: '' })
export const EMPTY_CHAT = Object.freeze({
  phase: 'loading', error: '', notice: '', partner: null, messages: [], hasMore: false, loadingOlder: false,
  queue: EMPTY_QUEUE, interactions: [], running: false, streaming: IDLE_STREAM, suggestion: null,
})
export const EMPTY_DRAFT = Object.freeze({ text: '', images: [], files: [], quote: null, focus: 0, edit: null })
// Refusals that mean the input is no longer queued.
const LEFT_QUEUE = new Set(['input-sent', 'not-found'])
const GONE_NOTICE = { 'input-sent': '这条消息已经发出', 'not-found': '这条消息已被删除' }

function draftOfInput(content) {
  return {
    text: content.text ?? '',
    images: (content.images ?? []).map(image => ({ ...image, key: image.id, kind: 'stored' })),
    files: (content.files ?? []).map(file => ({ ...file, key: file.id, kind: 'stored' })),
    quote: content.quote ? { messageId: content.quote.messageId, role: content.quote.role, text: content.quote.text, ...(content.quote.images ? { images: content.quote.images } : {}) } : null,
  }
}

// What an edit compares to tell whether the user changed anything.
const signature = draft => JSON.stringify([draft.text, draft.images.map(image => image.key), draft.files.map(file => file.key), draft.quote?.messageId ?? null])

function payloadOf(draft) {
  return {
    text: draft.text,
    images: draft.images.map(image => (image.kind === 'new' ? { data: image.data, mediaType: image.mediaType, name: image.name } : { id: image.id, mediaType: image.mediaType, name: image.name })),
    files: draft.files.map(file => (file.kind === 'new' ? { data: file.data, name: file.name } : { id: file.id, name: file.name })),
    quote: draft.quote ? { messageId: draft.quote.messageId } : null,
  }
}

const hasContent = draft => Boolean(draft.text.trim() || draft.images.length || draft.files.length)

const sleep = (ms, signal) => new Promise(resolve => {
  const timer = setTimeout(resolve, ms)
  signal.addEventListener('abort', () => { clearTimeout(timer); resolve() }, { once: true })
})

function insertMessage(messages, message) {
  const index = messages.findIndex(row => row.id === message.id)
  if (index !== -1) return messages.with(index, message)
  if (messages.length === 0 || messages.at(-1).seq < message.seq) return [...messages, message]
  return [...messages, message].sort((left, right) => left.seq - right.seq)
}

function reduce(chat, event) {
  switch (event.type) {
    case 'message': {
      const { message } = event
      const streaming = message.role === 'assistant' ? { ...chat.streaming, text: '' } : message.role === 'thinking' ? { ...chat.streaming, reasoning: '' } : chat.streaming
      return { ...chat, messages: insertMessage(chat.messages, message), streaming, running: chat.running || message.role === 'user' }
    }
    case 'queue':
      return { ...chat, queue: event.queue }
    case 'delta':
      return { ...chat, running: true, streaming: { ...chat.streaming, [event.block === 'reasoning' ? 'reasoning' : 'text']: chat.streaming[event.block === 'reasoning' ? 'reasoning' : 'text'] + event.text } }
    case 'status':
      return { ...chat, running: event.running }
    case 'interaction':
      return chat.interactions.some(item => item.id === event.interaction.id) ? chat : { ...chat, interactions: [...chat.interactions, event.interaction] }
    case 'interaction-settled':
      return { ...chat, interactions: chat.interactions.filter(item => item.id !== event.id) }
    case 'turn-end':
      return { ...chat, running: false, streaming: IDLE_STREAM }
    case 'rebuild-failed':
      return { ...chat, notice: `重建上下文失败：${event.message}` }
    // The settings changed what the chat shows of the partner: name, avatar, status.
    case 'profile': {
      const { name, description, avatar, status, pinnedAt, hiddenAt, kind } = event.partner
      return chat.partner ? { ...chat, partner: { ...chat.partner, name, description, avatar, status, pinnedAt, kind, hidden: hiddenAt !== null } } : chat
    }
    default:
      return chat
  }
}

export function createChatStore({ call, onActivity = () => {}, document: page = globalThis.document }) {
  const chats = new Map()
  const drafts = new Map()
  const renewals = new Map()
  const holdCalls = new Map()
  const listeners = new Set()
  const watchers = new Map()
  const images = new Map()
  const older = new Map()
  // partnerId → the timeline position a suggestion was last asked for.
  const askedSuggestions = new Map()

  const notify = () => { for (const listener of listeners) listener() }
  const get = partnerId => chats.get(partnerId) ?? EMPTY_CHAT
  function set(partnerId, next) {
    chats.set(partnerId, next)
    notify()
    reconcileEdit(partnerId)
  }
  const patch = (partnerId, changes) => set(partnerId, { ...get(partnerId), ...changes })

  const draft = partnerId => drafts.get(partnerId) ?? EMPTY_DRAFT
  function setDraft(partnerId, next) {
    drafts.set(partnerId, next)
    notify()
  }
  const updateDraft = (partnerId, update) => setDraft(partnerId, update(draft(partnerId)))
  // Applies `update` only while the draft still edits `inputId`: an answer that arrives after the edit ended changes nothing.
  function updateEdit(partnerId, inputId, update) {
    const current = draft(partnerId)
    if (current.edit?.inputId === inputId) setDraft(partnerId, update(current))
  }

  function endEdit(partnerId) {
    stopRenewal(partnerId)
    const { edit } = draft(partnerId)
    if (edit) setDraft(partnerId, { ...edit.stash, focus: Date.now() })
  }

  // Hold, renewal, save and release of one partner reach the Host one after
  // another, so a renewal can never land after the save or release that ended the hold.
  function inOrder(partnerId, run) {
    const next = (holdCalls.get(partnerId) ?? Promise.resolve()).catch(() => {}).then(run)
    holdCalls.set(partnerId, next)
    next.catch(() => {}).finally(() => { if (holdCalls.get(partnerId) === next) holdCalls.delete(partnerId) })
    return next
  }

  // The hold is a lease on the Host; renewing it at a quarter of its length rides out throttled timers.
  function renew(partnerId, inputId, heldMs) {
    stopRenewal(partnerId)
    const timer = setInterval(() => {
      const { edit } = draft(partnerId)
      if (edit?.inputId !== inputId || edit.phase === 'detached') return stopRenewal(partnerId)
      if (edit.phase !== 'editing') return
      inOrder(partnerId, async () => {
        if (draft(partnerId).edit?.phase !== 'editing') return
        await call('partners/queue/hold', { partnerId, inputId })
      }).catch(error => {
        if (LEFT_QUEUE.has(error.code)) leaveQueue(partnerId, inputId, error.code)
      })
    }, heldMs / 4)
    renewals.set(partnerId, timer)
  }

  function stopRenewal(partnerId) {
    clearInterval(renewals.get(partnerId))
    renewals.delete(partnerId)
  }

  // The edited input left the queue: an unchanged draft just closes with a
  // notice; one with changes stays, detached, for the user to send or discard.
  function leaveQueue(partnerId, inputId, code) {
    const current = draft(partnerId)
    if (current.edit?.inputId !== inputId || !['editing', 'saving'].includes(current.edit.phase)) return
    stopRenewal(partnerId)
    if (signature(current) === current.edit.original) {
      endEdit(partnerId)
      patch(partnerId, { notice: GONE_NOTICE[code] })
    } else setDraft(partnerId, { ...current, edit: { ...current.edit, phase: 'detached', gone: code } })
  }

  // The queue shown no longer has the edited input (the hold lapsed, another view deleted it).
  function reconcileEdit(partnerId) {
    const { edit } = draft(partnerId)
    const chat = get(partnerId)
    if (edit?.phase !== 'editing' || chat.phase !== 'ready' || chat.queue.inputs.some(input => input.id === edit.inputId)) return
    leaveQueue(partnerId, edit.inputId, chat.messages.some(message => message.id === edit.inputId) ? 'input-sent' : 'not-found')
  }

  async function startEdit(partnerId, input) {
    if (draft(partnerId).edit) return false
    updateDraft(partnerId, current => ({ ...current, edit: { inputId: input.id, phase: 'holding' } }))
    let lease
    try {
      lease = await inOrder(partnerId, () => call('partners/queue/hold', { partnerId, inputId: input.id }))
    } catch (error) {
      updateEdit(partnerId, input.id, current => ({ ...current, edit: null }))
      patch(partnerId, { notice: error.message || String(error) })
      return false
    }
    // What the user typed while the hold was asked for stays in the draft given back afterwards.
    updateEdit(partnerId, input.id, current => {
      const editing = { ...draftOfInput(input.content), focus: Date.now() }
      const { edit, ...typed } = current
      return { ...editing, edit: { inputId: input.id, phase: 'editing', original: signature(editing), stash: { ...typed, edit: null } } }
    })
    renew(partnerId, input.id, lease.heldMs)
    return true
  }

  async function saveEdit(partnerId, current) {
    const { inputId } = current.edit
    setDraft(partnerId, { ...current, edit: { ...current.edit, phase: 'saving' } })
    try {
      await inOrder(partnerId, () => call('partners/queue/edit', { partnerId, inputId, ...payloadOf(current) }))
    } catch (error) {
      updateEdit(partnerId, inputId, latest => ({ ...latest, edit: { ...latest.edit, phase: 'editing' } }))
      if (LEFT_QUEUE.has(error.code)) leaveQueue(partnerId, inputId, error.code)
      else patch(partnerId, { notice: error.message || String(error) })
      return false
    }
    if (draft(partnerId).edit?.inputId === inputId) endEdit(partnerId)
    if (get(partnerId).notice) patch(partnerId, { notice: '' })
    return true
  }

  async function sendDetached(partnerId, current) {
    const { inputId } = current.edit
    setDraft(partnerId, { ...current, edit: { ...current.edit, phase: 'sending' } })
    const sent = await send(partnerId, payloadOf(current))
    if (sent) {
      if (draft(partnerId).edit?.inputId === inputId) endEdit(partnerId)
    } else updateEdit(partnerId, inputId, latest => ({ ...latest, edit: { ...latest.edit, phase: 'detached' } }))
    return Boolean(sent)
  }

  async function submit(partnerId) {
    const current = draft(partnerId)
    if (!hasContent(current)) return false
    switch (current.edit?.phase) {
      case 'editing': return saveEdit(partnerId, current)
      case 'detached': return sendDetached(partnerId, current)
      case undefined: break
      default: return false
    }
    // A new message: the composer empties at once so the next one can be
    // typed; a failed send gives the draft back unless something was started meanwhile.
    setDraft(partnerId, { ...EMPTY_DRAFT, focus: Date.now() })
    const sent = await send(partnerId, payloadOf(current))
    if (!sent) updateDraft(partnerId, latest => (hasContent(latest) || latest.quote || latest.edit ? latest : { ...current, focus: Date.now() }))
    return Boolean(sent)
  }

  // Cancelling an edit leaves the input as it was; discarding a detached draft drops the changes the user chose to drop.
  function cancelEdit(partnerId) {
    const { edit } = draft(partnerId)
    if (!edit || !['editing', 'detached'].includes(edit.phase)) return
    if (edit.phase === 'editing') inOrder(partnerId, () => call('partners/queue/release', { partnerId, inputId: edit.inputId })).catch(() => {})
    endEdit(partnerId)
  }

  // Deleting the input being edited ends its edit; the Host drops the hold with the input.
  function removeQueued(partnerId, inputId) {
    const { edit } = draft(partnerId)
    if (edit?.inputId === inputId && edit.phase === 'editing') endEdit(partnerId)
    return act(partnerId, 'partners/queue/remove', { inputId })
  }

  // A closing page cannot finish its edits; the inputs go on instead of waiting out their holds.
  function releaseHolds() {
    for (const [partnerId, value] of drafts) {
      if (value.edit?.phase === 'editing') call('partners/queue/release', { partnerId, inputId: value.edit.inputId }).catch(() => {})
      stopRenewal(partnerId)
    }
  }
  page.defaultView?.addEventListener('pagehide', releaseHolds)

  async function load(partnerId, signal) {
    const snapshot = await call('partners/chat', { partnerId }, signal)
    askedSuggestions.delete(partnerId)
    set(partnerId, {
      ...EMPTY_CHAT, phase: 'ready', notice: get(partnerId).notice, partner: snapshot.partner, messages: snapshot.messages, hasMore: snapshot.hasMore,
      queue: snapshot.queue, interactions: snapshot.interactions, running: snapshot.partner.running, streaming: snapshot.streaming,
    })
    return snapshot.cursor
  }

  async function follow(partnerId, signal) {
    let cursor = null
    while (!signal.aborted) {
      try {
        cursor ??= await load(partnerId, signal)
        const result = await call('partners/events', { partnerId, cursor }, signal)
        if (signal.aborted) return
        if (result.reset) { cursor = null; continue }
        if (result.events.length) {
          let chat = get(partnerId)
          for (const { event } of result.events) chat = reduce(chat, event)
          set(partnerId, chat)
          onActivity(partnerId)
        }
        cursor = result.cursor
      } catch (error) {
        if (signal.aborted) return
        cursor = null
        if (get(partnerId).phase !== 'ready') patch(partnerId, { phase: 'error', error: error.message || String(error) })
        await sleep(RETRY_MS, signal)
      }
    }
  }

  // One follower per partner while any view watches it and the page is visible.
  function watch(partnerId) {
    let watcher = watchers.get(partnerId)
    if (!watcher) {
      watcher = { count: 0, controller: null }
      const start = () => {
        if (watcher.controller || page.visibilityState === 'hidden') return
        watcher.controller = new AbortController()
        follow(partnerId, watcher.controller.signal)
      }
      const stop = () => { watcher.controller?.abort(); watcher.controller = null }
      watcher.visibility = () => (page.visibilityState === 'hidden' ? stop() : start())
      watcher.start = start
      watcher.stop = stop
      page.addEventListener('visibilitychange', watcher.visibility)
      watchers.set(partnerId, watcher)
    }
    watcher.count += 1
    watcher.start()
    return () => {
      watcher.count -= 1
      if (watcher.count > 0) return
      watcher.stop()
      page.removeEventListener('visibilitychange', watcher.visibility)
      watchers.delete(partnerId)
    }
  }

  // Sends of one partner go out one after another, so they reach the queue in
  // the order they were written. Each carries the browser's time zone: the
  // partner's clock reads in it, so "today" is the user's day.
  const sending = new Map()
  function send(partnerId, payload) {
    const previous = sending.get(partnerId) ?? Promise.resolve()
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const next = previous.then(() => act(partnerId, 'partners/send', { clientId: crypto.randomUUID(), ...payload, ...(timeZone ? { timeZone } : {}) }))
    sending.set(partnerId, next)
    return next
  }

  const newestSeq = chat => chat.messages.at(-1)?.seq ?? null

  function suggestion(partnerId) {
    const chat = get(partnerId)
    const shown = chat.suggestion
    return shown && !chat.running && chat.interactions.length === 0 && shown.revision === newestSeq(chat) ? shown.text : null
  }

  // Asks once per turn; no answer, or an answer for another turn, is simply no suggestion.
  function requestSuggestion(partnerId) {
    const chat = get(partnerId)
    const revision = newestSeq(chat)
    if (chat.phase !== 'ready' || chat.running || revision === null || askedSuggestions.get(partnerId) === revision) return
    askedSuggestions.set(partnerId, revision)
    call('partners/suggestion', { partnerId }).then(value => {
      if (value?.text && value.revision === revision && newestSeq(get(partnerId)) === revision) patch(partnerId, { suggestion: { revision, text: value.text } })
    }, () => {})
  }

  // Taking the suggestion uses it up: it becomes the draft, and does not come back once that is cleared.
  function takeSuggestion(partnerId) {
    const text = suggestion(partnerId)
    if (text === null) return false
    patch(partnerId, { suggestion: null })
    updateDraft(partnerId, current => ({ ...current, text }))
    return true
  }

  // An action's failure is shown in the chat it came from; the caller learns whether it went through.
  async function act(partnerId, endpoint, payload) {
    try {
      const value = await call(endpoint, { partnerId, ...payload })
      if (get(partnerId).notice) patch(partnerId, { notice: '' })
      return value
    } catch (error) {
      patch(partnerId, { notice: error.message || String(error) })
      return null
    }
  }

  return {
    get,
    watch,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    draft,
    updateDraft,
    submit,
    suggestion,
    requestSuggestion,
    takeSuggestion,
    startEdit,
    cancelEdit,
    removeQueued,
    act,
    interrupt: partnerId => act(partnerId, 'partners/interrupt', {}),
    // A command clears the draft at once, like a send; its failure is the chat's notice.
    runCommand(partnerId, name) {
      setDraft(partnerId, { ...EMPTY_DRAFT, focus: Date.now() })
      return act(partnerId, `partners/${name}`, {})
    },
    resumeQueue: partnerId => act(partnerId, 'partners/queue/resume', {}),
    respond: (partnerId, interactionId, answer) => act(partnerId, 'partners/respond', { interactionId, answer }),
    notify: (partnerId, notice) => patch(partnerId, { notice }),
    dismissNotice: partnerId => patch(partnerId, { notice: '' }),
    // One page before the oldest row shown; callers asking while it loads share the request.
    loadOlder(partnerId) {
      const chat = get(partnerId)
      if (older.has(partnerId)) return older.get(partnerId)
      if (!chat.hasMore || chat.messages.length === 0) return Promise.resolve()
      patch(partnerId, { loadingOlder: true })
      const pending = call('partners/chat', { partnerId, beforeSeq: chat.messages[0].seq }).then(page => {
        const current = get(partnerId)
        const known = new Set(current.messages.map(row => row.id))
        patch(partnerId, { loadingOlder: false, hasMore: page.hasMore, messages: [...page.messages.filter(row => !known.has(row.id)), ...current.messages] })
      }, error => {
        patch(partnerId, { loadingOlder: false, notice: error.message || String(error) })
      }).finally(() => older.delete(partnerId))
      older.set(partnerId, pending)
      return pending
    },
    // A stored image as a data URL; each image is fetched once per page.
    image(partnerId, ref) {
      const key = `${partnerId}:${ref.id}`
      let pending = images.get(key)
      if (!pending) {
        pending = call('partners/attachment', { partnerId, id: ref.id, mediaType: ref.mediaType }).then(value => `data:${ref.mediaType};base64,${value.data}`)
        pending.catch(() => images.delete(key))
        images.set(key, pending)
      }
      return pending
    },
    dispose() {
      releaseHolds()
      page.defaultView?.removeEventListener('pagehide', releaseHolds)
      for (const watcher of watchers.values()) {
        watcher.stop()
        page.removeEventListener('visibilitychange', watcher.visibility)
      }
      watchers.clear()
      listeners.clear()
    },
  }
}
