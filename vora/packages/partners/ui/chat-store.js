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
  phase: 'loading', error: '', notice: '', partner: null, task: null, messages: [], hasMore: false, loadingOlder: false,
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
  // chatId → the timeline position a suggestion was last asked for.
  const askedSuggestions = new Map()

  const notify = () => { for (const listener of listeners) listener() }
  const get = chatId => chats.get(chatId) ?? EMPTY_CHAT
  function set(chatId, next) {
    chats.set(chatId, next)
    notify()
    reconcileEdit(chatId)
  }
  const patch = (chatId, changes) => set(chatId, { ...get(chatId), ...changes })

  const draft = chatId => drafts.get(chatId) ?? EMPTY_DRAFT
  function setDraft(chatId, next) {
    drafts.set(chatId, next)
    notify()
  }
  const updateDraft = (chatId, update) => setDraft(chatId, update(draft(chatId)))
  // Applies `update` only while the draft still edits `inputId`: an answer that arrives after the edit ended changes nothing.
  function updateEdit(chatId, inputId, update) {
    const current = draft(chatId)
    if (current.edit?.inputId === inputId) setDraft(chatId, update(current))
  }

  function endEdit(chatId) {
    stopRenewal(chatId)
    const { edit } = draft(chatId)
    if (edit) setDraft(chatId, { ...edit.stash, focus: Date.now() })
  }

  // Hold, renewal, save and release of one partner reach the Host one after
  // another, so a renewal can never land after the save or release that ended the hold.
  function inOrder(chatId, run) {
    const next = (holdCalls.get(chatId) ?? Promise.resolve()).catch(() => {}).then(run)
    holdCalls.set(chatId, next)
    next.catch(() => {}).finally(() => { if (holdCalls.get(chatId) === next) holdCalls.delete(chatId) })
    return next
  }

  // The hold is a lease on the Host; renewing it at a quarter of its length rides out throttled timers.
  function renew(chatId, inputId, heldMs) {
    stopRenewal(chatId)
    const timer = setInterval(() => {
      const { edit } = draft(chatId)
      if (edit?.inputId !== inputId || edit.phase === 'detached') return stopRenewal(chatId)
      if (edit.phase !== 'editing') return
      inOrder(chatId, async () => {
        if (draft(chatId).edit?.phase !== 'editing') return
        await call('partners/queue/hold', { chatId, inputId })
      }).catch(error => {
        if (LEFT_QUEUE.has(error.code)) leaveQueue(chatId, inputId, error.code)
      })
    }, heldMs / 4)
    renewals.set(chatId, timer)
  }

  function stopRenewal(chatId) {
    clearInterval(renewals.get(chatId))
    renewals.delete(chatId)
  }

  // The edited input left the queue: an unchanged draft just closes with a
  // notice; one with changes stays, detached, for the user to send or discard.
  function leaveQueue(chatId, inputId, code) {
    const current = draft(chatId)
    if (current.edit?.inputId !== inputId || !['editing', 'saving'].includes(current.edit.phase)) return
    stopRenewal(chatId)
    if (signature(current) === current.edit.original) {
      endEdit(chatId)
      patch(chatId, { notice: GONE_NOTICE[code] })
    } else setDraft(chatId, { ...current, edit: { ...current.edit, phase: 'detached', gone: code } })
  }

  // The queue shown no longer has the edited input (the hold lapsed, another view deleted it).
  function reconcileEdit(chatId) {
    const { edit } = draft(chatId)
    const chat = get(chatId)
    if (edit?.phase !== 'editing' || chat.phase !== 'ready' || chat.queue.inputs.some(input => input.id === edit.inputId)) return
    leaveQueue(chatId, edit.inputId, chat.messages.some(message => message.id === edit.inputId) ? 'input-sent' : 'not-found')
  }

  async function startEdit(chatId, input) {
    if (draft(chatId).edit) return false
    updateDraft(chatId, current => ({ ...current, edit: { inputId: input.id, phase: 'holding' } }))
    let lease
    try {
      lease = await inOrder(chatId, () => call('partners/queue/hold', { chatId, inputId: input.id }))
    } catch (error) {
      updateEdit(chatId, input.id, current => ({ ...current, edit: null }))
      patch(chatId, { notice: error.message || String(error) })
      return false
    }
    // What the user typed while the hold was asked for stays in the draft given back afterwards.
    updateEdit(chatId, input.id, current => {
      const editing = { ...draftOfInput(input.content), focus: Date.now() }
      const { edit, ...typed } = current
      return { ...editing, edit: { inputId: input.id, phase: 'editing', original: signature(editing), stash: { ...typed, edit: null } } }
    })
    renew(chatId, input.id, lease.heldMs)
    return true
  }

  async function saveEdit(chatId, current) {
    const { inputId } = current.edit
    setDraft(chatId, { ...current, edit: { ...current.edit, phase: 'saving' } })
    try {
      await inOrder(chatId, () => call('partners/queue/edit', { chatId, inputId, ...payloadOf(current) }))
    } catch (error) {
      updateEdit(chatId, inputId, latest => ({ ...latest, edit: { ...latest.edit, phase: 'editing' } }))
      if (LEFT_QUEUE.has(error.code)) leaveQueue(chatId, inputId, error.code)
      else patch(chatId, { notice: error.message || String(error) })
      return false
    }
    if (draft(chatId).edit?.inputId === inputId) endEdit(chatId)
    if (get(chatId).notice) patch(chatId, { notice: '' })
    return true
  }

  async function sendDetached(chatId, current) {
    const { inputId } = current.edit
    setDraft(chatId, { ...current, edit: { ...current.edit, phase: 'sending' } })
    const sent = await send(chatId, payloadOf(current))
    if (sent) {
      if (draft(chatId).edit?.inputId === inputId) endEdit(chatId)
    } else updateEdit(chatId, inputId, latest => ({ ...latest, edit: { ...latest.edit, phase: 'detached' } }))
    return Boolean(sent)
  }

  async function submit(chatId) {
    const current = draft(chatId)
    if (!hasContent(current)) return false
    switch (current.edit?.phase) {
      case 'editing': return saveEdit(chatId, current)
      case 'detached': return sendDetached(chatId, current)
      case undefined: break
      default: return false
    }
    // A new message: the composer empties at once so the next one can be
    // typed; a failed send gives the draft back unless something was started meanwhile.
    setDraft(chatId, { ...EMPTY_DRAFT, focus: Date.now() })
    const sent = await send(chatId, payloadOf(current))
    if (!sent) updateDraft(chatId, latest => (hasContent(latest) || latest.quote || latest.edit ? latest : { ...current, focus: Date.now() }))
    return Boolean(sent)
  }

  // Cancelling an edit leaves the input as it was; discarding a detached draft drops the changes the user chose to drop.
  function cancelEdit(chatId) {
    const { edit } = draft(chatId)
    if (!edit || !['editing', 'detached'].includes(edit.phase)) return
    if (edit.phase === 'editing') inOrder(chatId, () => call('partners/queue/release', { chatId, inputId: edit.inputId })).catch(() => {})
    endEdit(chatId)
  }

  // Deleting the input being edited ends its edit; the Host drops the hold with the input.
  function removeQueued(chatId, inputId) {
    const { edit } = draft(chatId)
    if (edit?.inputId === inputId && edit.phase === 'editing') endEdit(chatId)
    return act(chatId, 'partners/queue/remove', { inputId })
  }

  // An input that left the queue while the click was on its way went to the agent as asked, or was deleted elsewhere.
  function steerQueued(chatId, inputId) {
    return call('partners/queue/steer', { chatId, inputId }).catch(error => {
      if (!LEFT_QUEUE.has(error?.code)) patch(chatId, { notice: error.message || String(error) })
    })
  }

  // A closing page cannot finish its edits; the inputs go on instead of waiting out their holds.
  function releaseHolds() {
    for (const [chatId, value] of drafts) {
      if (value.edit?.phase === 'editing') call('partners/queue/release', { chatId, inputId: value.edit.inputId }).catch(() => {})
      stopRenewal(chatId)
    }
  }
  page.defaultView?.addEventListener('pagehide', releaseHolds)

  async function load(chatId, signal) {
    const snapshot = await call('partners/chat', { chatId }, signal)
    askedSuggestions.delete(chatId)
    set(chatId, {
      ...EMPTY_CHAT, phase: 'ready', notice: get(chatId).notice, partner: snapshot.partner ?? null, task: snapshot.task ?? null, messages: snapshot.messages, hasMore: snapshot.hasMore,
      queue: snapshot.queue, interactions: snapshot.interactions, running: (snapshot.partner ?? snapshot.task).running, streaming: snapshot.streaming,
    })
    return snapshot.cursor
  }

  async function follow(chatId, signal) {
    let cursor = null
    while (!signal.aborted) {
      try {
        cursor ??= await load(chatId, signal)
        const result = await call('partners/events', { chatId, cursor }, signal)
        if (signal.aborted) return
        if (result.reset) { cursor = null; continue }
        if (result.events.length) {
          let chat = get(chatId)
          for (const { event } of result.events) chat = reduce(chat, event)
          set(chatId, chat)
          onActivity(chatId)
        }
        cursor = result.cursor
      } catch (error) {
        if (signal.aborted) return
        cursor = null
        if (get(chatId).phase !== 'ready') patch(chatId, { phase: 'error', error: error.message || String(error) })
        await sleep(RETRY_MS, signal)
      }
    }
  }

  // One follower per partner while any view watches it and the page is visible.
  function watch(chatId) {
    let watcher = watchers.get(chatId)
    if (!watcher) {
      watcher = { count: 0, controller: null }
      const start = () => {
        if (watcher.controller || page.visibilityState === 'hidden') return
        watcher.controller = new AbortController()
        follow(chatId, watcher.controller.signal)
      }
      const stop = () => { watcher.controller?.abort(); watcher.controller = null }
      watcher.visibility = () => (page.visibilityState === 'hidden' ? stop() : start())
      watcher.start = start
      watcher.stop = stop
      page.addEventListener('visibilitychange', watcher.visibility)
      watchers.set(chatId, watcher)
    }
    watcher.count += 1
    watcher.start()
    return () => {
      watcher.count -= 1
      if (watcher.count > 0) return
      watcher.stop()
      page.removeEventListener('visibilitychange', watcher.visibility)
      watchers.delete(chatId)
    }
  }

  // Sends of one partner go out one after another, so they reach the queue in
  // the order they were written. Each carries the browser's time zone: the
  // partner's clock reads in it, so "today" is the user's day.
  const sending = new Map()
  function send(chatId, payload) {
    const previous = sending.get(chatId) ?? Promise.resolve()
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const next = previous.then(() => act(chatId, 'partners/send', { clientId: crypto.randomUUID(), ...payload, ...(timeZone ? { timeZone } : {}) }))
    sending.set(chatId, next)
    return next
  }

  const newestSeq = chat => chat.messages.at(-1)?.seq ?? null

  function suggestion(chatId) {
    const chat = get(chatId)
    const shown = chat.suggestion
    return shown && !chat.running && chat.interactions.length === 0 && shown.revision === newestSeq(chat) ? shown.text : null
  }

  // Asks once per turn; no answer, or an answer for another turn, is simply no suggestion.
  function requestSuggestion(chatId) {
    const chat = get(chatId)
    const revision = newestSeq(chat)
    if (chat.phase !== 'ready' || chat.running || revision === null || askedSuggestions.get(chatId) === revision) return
    askedSuggestions.set(chatId, revision)
    call('partners/suggestion', { chatId }).then(value => {
      if (value?.text && value.revision === revision && newestSeq(get(chatId)) === revision) patch(chatId, { suggestion: { revision, text: value.text } })
    }, () => {})
  }

  // Taking the suggestion uses it up: it becomes the draft, and does not come back once that is cleared.
  function takeSuggestion(chatId) {
    const text = suggestion(chatId)
    if (text === null) return false
    patch(chatId, { suggestion: null })
    updateDraft(chatId, current => ({ ...current, text }))
    return true
  }

  // An action's failure is shown in the chat it came from; the caller learns
  // whether it went through. `subject` is how the endpoint names the chat: by
  // `chatId`, or by `partnerId` for a partner's own settings.
  async function act(chatId, endpoint, payload, subject = { chatId }) {
    try {
      const value = await call(endpoint, { ...subject, ...payload })
      if (get(chatId).notice) patch(chatId, { notice: '' })
      return value
    } catch (error) {
      patch(chatId, { notice: error.message || String(error) })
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
    steerQueued,
    act,
    interrupt: chatId => act(chatId, 'partners/interrupt', {}),
    // A command clears the draft at once, like a send; its failure is the chat's notice.
    runCommand(chatId, name) {
      setDraft(chatId, { ...EMPTY_DRAFT, focus: Date.now() })
      return act(chatId, `partners/${name}`, {})
    },
    resumeQueue: chatId => act(chatId, 'partners/queue/resume', {}),
    // A paused partner's chat offers to resume the partner itself.
    // The partner of a project task is not its chat.
    resumePartner: (chatId, partnerId = chatId) => act(chatId, 'partners/pause', { paused: false }, { partnerId }),
    respond: (chatId, interactionId, answer) => act(chatId, 'partners/respond', { interactionId, answer }),
    notify: (chatId, notice) => patch(chatId, { notice }),
    dismissNotice: chatId => patch(chatId, { notice: '' }),
    // One page before the oldest row shown; callers asking while it loads share the request.
    loadOlder(chatId) {
      const chat = get(chatId)
      if (older.has(chatId)) return older.get(chatId)
      if (!chat.hasMore || chat.messages.length === 0) return Promise.resolve()
      patch(chatId, { loadingOlder: true })
      const pending = call('partners/chat', { chatId, beforeSeq: chat.messages[0].seq }).then(page => {
        const current = get(chatId)
        const known = new Set(current.messages.map(row => row.id))
        patch(chatId, { loadingOlder: false, hasMore: page.hasMore, messages: [...page.messages.filter(row => !known.has(row.id)), ...current.messages] })
      }, error => {
        patch(chatId, { loadingOlder: false, notice: error.message || String(error) })
      }).finally(() => older.delete(chatId))
      older.set(chatId, pending)
      return pending
    },
    // A stored image as a data URL; each image is fetched once per page.
    image(chatId, ref) {
      const key = `${chatId}:${ref.id}`
      let pending = images.get(key)
      if (!pending) {
        pending = call('partners/attachment', { chatId, id: ref.id, mediaType: ref.mediaType }).then(value => `data:${ref.mediaType};base64,${value.data}`)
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
