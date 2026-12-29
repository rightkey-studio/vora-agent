/**
 * What a phone may do here: read and use the conversations with partners and with groups of them. Everything a phone can ask for is named in this
 * file. Installing engines, plugins, connectors, keys, terminals, project files, the account and settings are not.
 */
import { createHash } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { extname } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { mediaTypes } from '../../../packages/runtime-adapter/media-types.mjs'
import { chatState, slimChat, slimEvents, slimGroup, slimGroupEvents, slimGroupPage, slimPartner, slimRow, waitOf, workSteps } from './slim.mjs'

/** Host operations passed on as they are; each names the partner's conversation as `chatId`. */
const conversation = [
  'partners/send', 'partners/steer', 'partners/status', 'partners/interrupt', 'partners/work/stop', 'partners/warm', 'partners/compact',
  'partners/queue/hold', 'partners/queue/release', 'partners/queue/edit', 'partners/queue/remove', 'partners/queue/resume', 'partners/queue/steer',
  'partners/file', 'partners/attachment', 'partners/suggestion', 'partners/skills',
  'partners/model', 'partners/model/describe', 'partners/model/set', 'partners/permission/set',
  'feedback/get', 'feedback/set',
]
/** The same for groups, named as `groupId`: the Host knows none but the user's own. */
const inGroup = ['groups/send', 'groups/stop', 'groups/continue', 'groups/work/stop', 'groups/avatar']
/** What the user may say of a task that came back, by what the phone calls it. */
const VERDICTS = { accept: 'board/accept', return: 'board/return', continue: 'board/carry-on', drop: 'board/drop' }
const PAGE = 30
const LARGEST_PAGE = 50
const LARGEST_GROUP_PAGE = 100
// How far back the beginning of a piece of work is looked for in the conversation it is done in.
const WORK_PAGES = 4
const DEVICE_NAME = 80
// Text arrives a few letters at a time; joined over this long it costs the phone one message instead of many.
const JOIN_MS = 60
// How long a phone that has nothing to show yet waits for the Host to come back.
const HOST_WAIT_MS = 10_000
const RETRY_MS = 1000
// As base64 it has to fit into one message of the connection (remote-link, MAX_MESSAGE_BYTES).
const FILE_MAX_BYTES = 5.5 * 1024 * 1024
/** What phones can draw. */
const PICTURES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 22)
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
const deviceName = phone => String(phone.name ?? '').replace(/\p{Cc}/gu, ' ').trim().slice(0, DEVICE_NAME).toWellFormed()

/**
 * @param {{ request(operation: string, payload?: object, signal?: AbortSignal): Promise<any> }} host The desktop's Host supervisor.
 * @returns {{ methods: Record<string, Function>, topics: Record<string, Function>, hostEvent(event: object): void }}
 *   `methods` and `topics` as RemoteHost takes them; `hostEvent` hears what the Host tells the pages.
 */
export function createOffer(host) {
  const known = new Set()
  const rosterListeners = new Set()
  const groupsListeners = new Set()
  const hostListeners = new Set()
  const voiceListeners = new Set()

  async function assertPartner(id) {
    if (typeof id !== 'string') throw new ApiError('invalid-argument')
    if (known.has(id)) return
    const { partners, hidden } = await host.request('partners/list')
    for (const partner of [...partners, ...hidden]) known.add(partner.id)
    if (!known.has(id)) throw new ApiError('access-denied')
  }

  /** Waits for the Host to run; `timeoutMs` null waits as long as `signal` lets it. */
  async function hostReady(signal, timeoutMs) {
    if ((await host.request('host/status')).state === 'ready') return
    const { promise, resolve, reject } = Promise.withResolvers()
    const gone = () => reject(new ApiError('cancelled'))
    const timer = timeoutMs === null ? null : setTimeout(() => reject(new ApiError('host-closed')), timeoutMs)
    hostListeners.add(resolve)
    signal.addEventListener('abort', gone, { once: true })
    try { await promise } finally {
      clearTimeout(timer)
      hostListeners.delete(resolve)
      signal.removeEventListener('abort', gone)
    }
  }

  const roster = async () => ({ partners: (await host.request('partners/list')).partners.map(slimPartner) })

  const groupPage = (params, signal) => host.request('groups/open', params, signal)
  /** Every group, with what it waits for from the user and from whom that comes. */
  const groups = async () => {
    const { groups: rows } = await host.request('groups/list')
    return { groups: await Promise.all(rows.map(async row => slimGroup(row, row.asking ? await groupPage({ groupId: row.id, limit: 1 }).then(waitOf, () => null) : null))) }
  }
  /** @returns {Promise<object>} A piece of work of this group, with the conversation it is done in as `chatId`. */
  async function workOf({ groupId, workId }) {
    const work = (await groupPage({ groupId, limit: 1 })).work.find(row => row.id === workId)
    if (!work?.sessionId) throw new ApiError('not-found')
    return { ...work, chatId: work.sessionId === work.id ? work.id : work.partnerId }
  }

  async function readMessage(chatId, seq) {
    if (!Number.isSafeInteger(seq) || seq < 1) throw new ApiError('invalid-argument')
    const { messages: [message] } = await host.request('partners/chat', { chatId, beforeSeq: seq + 1, limit: 1 })
    if (message?.seq !== seq) throw new ApiError('not-found')
    return { message }
  }
  /** A picture the Host found on disk. Nothing but a picture leaves it. */
  async function readPicture(found) {
    const path = found.path && await realpath(found.kept ?? found.path).catch(() => null)
    if (!path) throw new ApiError('not-found')
    // What a group keeps lies there without its name.
    const mediaType = mediaTypes.get(extname(found.stored && !extname(path) ? found.name ?? '' : path).toLowerCase())
    const info = await lstat(path)
    if (!PICTURES.has(mediaType) || !info.isFile() || info.nlink !== 1) throw new ApiError('access-denied')
    if (info.size > FILE_MAX_BYTES) throw new ApiError('unsupported-operation')
    return { mediaType, data: (await readFile(path)).toString('base64') }
  }
  /**
   * `sounds` tells the phone that voice messages can be heard, `cards` that everything the conversation waits for can be answered:
   * an older computer sends how they stand, and takes neither.
   */
  const snapshot = async (chatId, voices, signal) => {
    const chat = slimChat(await host.request('partners/chat', { chatId, limit: PAGE }, signal))
    return { ...chat, messages: chat.messages.map(voices.on), sounds: true, cards: true }
  }

  /** How the sound of each voice message of a conversation stands. The Host tells it beside the conversation's own events, so an answer under way may be older. */
  function followVoices(chatId, signal) {
    const told = new Map()
    let tell = null
    function hear(event) {
      // Another run of the Host looks at them anew.
      if (event.type === 'host.status') return told.clear()
      if (event.chatId !== chatId) return
      told.set(event.id, event.view)
      tell?.([{ id: event.id, view: event.view }])
    }
    voiceListeners.add(hear)
    if (signal.aborted) voiceListeners.delete(hear)
    else signal.addEventListener('abort', () => voiceListeners.delete(hear), { once: true })
    const on = row => told.has(row.id) ? { ...row, voice: told.get(row.id) } : row
    return {
      /** @returns {object} The row with what was told of it last. */
      on,
      /** @returns {Promise<object>} A message as the conversation's events bring it, with how its sound stands. */
      async complete(message) {
        if (!message.content.spoken) return message
        const { messages: [row] } = await host.request('partners/chat', { chatId, beforeSeq: message.seq + 1, limit: 1 }, signal)
        return on(row?.id === message.id ? { ...message, voice: row.voice } : message)
      },
      /** From now on every change goes to `listener`. */
      start(listener) { tell = listener },
      /** @returns {Promise<{ id: string, view: object }[]>} How those of the newest page stand: a phone that was away was not told. */
      async now() {
        const { messages } = await host.request('partners/chat', { chatId, limit: PAGE }, signal)
        return messages.map(on).filter(row => row.voice).map(({ id, voice }) => ({ id, view: voice }))
      },
    }
  }

  /** Answers what a conversation asks, in the name of the phone. */
  function respond(answer, phone) {
    const name = deviceName(phone)
    return host.request('partners/respond', { ...answer, ...(name && { by: name }) })
  }

  // The Host names what it waits for by id alone, so each answer below first looks whether it stands in the conversation the phone means.
  const chatNow = async chatId => {
    await assertPartner(chatId)
    return host.request('partners/chat', { chatId, limit: 1 })
  }

  /** The user's say on what a partner asked for. A folder is given at the computer alone. */
  async function decide(requests, { requestId, decision }) {
    if (!requests?.some(row => row.id === requestId)) throw new ApiError('not-found')
    await host.request('partners/request/answer', { requestId, decision })
    return {}
  }

  /** The user's say on a task that came back; `text` is what is wrong with it. */
  async function settle(task, { taskId, verdict, text }) {
    if (!task?.ask || task.ask.taskId !== taskId) throw new ApiError('not-found')
    if (!Object.hasOwn(VERDICTS, verdict)) throw new ApiError('invalid-argument')
    await host.request(VERDICTS[verdict], { taskId, ...(verdict === 'return' && { text }) })
    return {}
  }

  /** @returns {Promise<object>} What a piece of work waits for, when `planId` is the plan it waits with. */
  async function plannedBy({ groupId, workId, planId }) {
    const { attention } = await workOf({ groupId, workId })
    if (!attention?.plan || attention.plan.id !== planId) throw new ApiError('not-found')
    return attention
  }

  const methods = {
    ...Object.fromEntries(conversation.map(operation => [operation, async params => {
      await assertPartner(record(params).chatId)
      return host.request(operation, params)
    }])),
    'partners/list': roster,
    'partners/avatar': async params => {
      await assertPartner(record(params).partnerId)
      return host.request('partners/avatar', params)
    },
    /** Without `beforeSeq` the newest messages, with it those before. */
    'partners/chat': async params => {
      const { limit = PAGE, ...rest } = record(params)
      await assertPartner(rest.chatId)
      return slimChat(await host.request('partners/chat', { ...rest, limit: Math.min(limit, LARGEST_PAGE) }))
    },
    /** One message with nothing left out. */
    'partners/message': async params => {
      const { chatId, seq } = record(params)
      await assertPartner(chatId)
      return readMessage(chatId, seq)
    },
    /** A picture an answer shows by its address. Only the Host turns the message's own words into a place on disk. */
    'partners/picture': async params => {
      const { chatId, messageId, href } = record(params)
      await assertPartner(chatId)
      return readPicture(await host.request('reply-files/locate', { chatId, messageId, href }))
    },
    /** The sound of a voice message. */
    'partners/voice': async params => {
      const { chatId, id } = record(params)
      await assertPartner(chatId)
      const { audio, mediaType } = await host.request('voice/message/audio', { chatId, id, small: true })
      if (audio.byteLength > FILE_MAX_BYTES) throw new ApiError('unsupported-operation')
      return { mediaType, data: Buffer.from(audio.buffer, audio.byteOffset, audio.byteLength).toString('base64') }
    },
    'partners/voice/heard': async params => {
      const { chatId, id } = record(params)
      await assertPartner(chatId)
      return host.request('voice/message/heard', { chatId, id })
    },
    'partners/respond': async (params, { phone }) => {
      const { by, ...answer } = record(params)
      await assertPartner(answer.chatId)
      return respond(answer, phone)
    },
    'partners/decide': async params => {
      const { chatId, ...answer } = record(params)
      return decide((await chatNow(chatId)).requests, answer)
    },
    'partners/settle': async params => {
      const { chatId, ...answer } = record(params)
      return settle((await chatNow(chatId)).boardTask, answer)
    },
    /** Begins what is ticked of the tasks a partner put before the user; without `rows` they are put away. */
    'partners/tasks': async params => {
      const { chatId, planId, rows } = record(params)
      if ((await chatNow(chatId)).taskPlan?.id !== planId) throw new ApiError('not-found')
      if (!rows) return host.request('board/plan/dismiss', { planId })
      const { started, failed } = await host.request('board/plan/start', { planId, rows })
      return { started: started.length, failed: failed.length }
    },

    ...Object.fromEntries(inGroup.map(operation => [operation, params => host.request(operation, params)])),
    'groups/list': groups,
    /** Without `beforeSeq` the newest messages, with it those before and the work they began. */
    'groups/open': async params => {
      const { groupId, beforeSeq, limit = PAGE } = record(params)
      const page = await groupPage({ groupId, ...(beforeSeq !== undefined && { beforeSeq }), limit: Math.min(limit, LARGEST_PAGE) })
      return slimGroupPage(page.work ? page : { ...page, work: (await groupPage({ groupId, limit: 1 })).work })
    },
    /** Whether a message got there, for a phone that lost the answer. */
    'groups/status': async params => {
      const { groupId, clientId } = record(params)
      const { messages } = await groupPage({ groupId, limit: LARGEST_GROUP_PAGE })
      return { status: messages.some(row => row.author.kind === 'user' && row.clientId === clientId) ? 'accepted' : 'unknown' }
    },
    /** Who answers what names nobody; the other settings of a group stay at the computer. */
    'groups/answers': async params => {
      const { groupId, answers, answererId = null } = record(params)
      await host.request('groups/update', { groupId, answers, answererId })
      return {}
    },
    /** A picture a message brings. */
    'groups/picture': async params => {
      const { groupId, messageId, attachment } = record(params)
      return readPicture(await host.request('reply-files/locate', { groupId, messageId, attachment }))
    },
    /** What work asks is answered in the conversation it is done in, which only the computer names. */
    'groups/respond': async (params, { phone }) => {
      const { groupId, workId, interactionId, answer } = record(params)
      const { attention } = await workOf({ groupId, workId })
      if (!attention?.interactions.some(row => row.id === interactionId)) throw new ApiError('not-found')
      return respond({ chatId: attention.chatId, interactionId, answer }, phone)
    },
    'groups/decide': async params => {
      const { groupId, workId, ...answer } = record(params)
      return decide((await workOf({ groupId, workId })).attention?.requests, answer)
    },
    'groups/settle': async params => {
      const { groupId, ...answer } = record(params)
      return settle((await groupPage({ groupId, limit: 1 })).task, answer)
    },
    /** The whole of a plan; the group brings its beginning alone. */
    'groups/plan': async params => {
      const { chatId, plan } = await plannedBy(record(params))
      const { messages } = await host.request('partners/chat', { chatId, limit: LARGEST_PAGE })
      const row = messages.find(message => message.id === plan.id)
      if (!row) throw new ApiError('not-found')
      return { text: row.content.text }
    },
    'groups/plan/start': async params => {
      const { chatId, plan } = await plannedBy(record(params))
      await host.request('partners/plan/start', { chatId, planId: plan.id })
      return {}
    },
    /** Lets work go on that stopped by itself. */
    'groups/work/resume': async params => {
      const { attention } = await workOf(record(params))
      if (!attention?.held) throw new ApiError('not-found')
      return host.request('partners/queue/resume', { chatId: attention.chatId })
    },
    /** What was done for a piece of work so far, first to last; nothing else that was said where it is done. */
    'groups/work': async params => {
      const { id, chatId } = await workOf(record(params))
      const newest = await host.request('partners/chat', { chatId, limit: LARGEST_PAGE })
      const found = rows => workSteps(rows, { id, own: chatId === id, tasks: newest.work })
      let rows = newest.messages
      let page = newest
      for (let n = 1; n < WORK_PAGES && page.hasMore && page.messages.length && !found(rows).whole; n++) {
        page = await host.request('partners/chat', { chatId, beforeSeq: page.messages[0].seq, limit: LARGEST_PAGE })
        rows = [...page.messages, ...rows]
      }
      return { steps: found(rows).steps.map(slimRow) }
    },
    /** One row of it with nothing left out. */
    'groups/work/message': async params => {
      const { chatId } = await workOf(record(params))
      return readMessage(chatId, record(params).seq)
    },
  }

  /**
   * Sends what happens after `place.at` until the phone stops listening.
   * @param {{ at: object }} place Moves on with what was sent.
   * @param {{ read(cursor: object): Promise<object>, anew(): Promise<[data: object, cursor: object]>, tell(events: object[]): Promise<object> }} source
   *   `read` waits for the next events, `anew` gives everything to a phone too far behind, `tell` makes events what a phone gets.
   */
  async function follow(place, { read, anew, tell }, { signal, emit }) {
    while (!signal.aborted) {
      try {
        const page = await read(place.at)
        if (page.reset) {
          const [data, cursor] = await anew()
          place.at = cursor
          emit(data, cursor)
          continue
        }
        if (page.events.length) emit(await tell(page.events), page.cursor)
        place.at = page.cursor
        if (page.events.length) await sleep(JOIN_MS, undefined, { signal })
      } catch (error) {
        if (signal.aborted) return
        if (error.code === 'not-found') return emit({ removed: true }, place.at)
        // A cursor that is none: any other run's gets everything anew.
        if (error.code === 'invalid-argument') place.at = { epoch: 'none', seq: 0 }
        await Promise.all([hostReady(signal, null), sleep(RETRY_MS, undefined, { signal })]).catch(() => {})
      }
    }
  }

  /** A list as a topic: whole each time it changes. `listeners` are told when it may have. */
  const listTopic = (read, listeners) => async (_params, { cursor, signal, emit }) => {
    await hostReady(signal, HOST_WAIT_MS)
    let sent
    let running = false
    let again = false
    async function update() {
      again = true
      if (running) return
      running = true
      while (again && !signal.aborted) {
        again = false
        // A Host that is gone says when it is back.
        const list = await read().catch(() => null)
        if (!list || signal.aborted || digest(list) === sent) continue
        sent = digest(list)
        emit(list, sent)
      }
      running = false
    }
    const first = await read()
    const from = sent = digest(first)
    listeners.add(update)
    signal.addEventListener('abort', () => listeners.delete(update), { once: true })
    void update()
    return cursor === from ? { cursor: from } : { cursor: from, data: first }
  }

  const topics = {
    partners: listTopic(roster, rosterListeners),
    groups: listTopic(groups, groupsListeners),
    /**
     * One conversation. The snapshot is the conversation; events are `{ events, state?, voices? }` (slim.mjs), `{ chat }` when the
     * phone must replace what it has, or `{ removed: true }` when the partner is gone.
     */
    chat: async (params, context) => {
      const { chatId } = record(params)
      await hostReady(context.signal, HOST_WAIT_MS)
      await assertPartner(chatId)
      const { cursor, signal, emit } = context
      const voices = followVoices(chatId, signal)
      const chat = cursor ? null : await snapshot(chatId, voices, signal)
      const at = chat?.cursor ?? cursor
      const place = { at }
      voices.start(changed => emit({ events: [], voices: changed }, place.at))
      void follow(place, {
        read: at => host.request('partners/events', { chatId, cursor: at }, signal),
        async anew() {
          const chat = await snapshot(chatId, voices, signal)
          return [{ chat }, chat.cursor]
        },
        async tell(page) {
          const { events, changed } = slimEvents(page)
          const state = changed ? chatState(await host.request('partners/chat', { chatId, limit: 1 }, signal)) : null
          for (const event of events) if (event.type === 'message') event.message = await voices.complete(event.message)
          return { events, ...(state && { state }) }
        },
      }, context)
      if (!chat) void voices.now().then(now => { if (now.length && !signal.aborted) emit({ events: [], voices: now }, at) }, () => { /* The Host left; what follows its return tells the rest. */ })
      return chat ? { cursor: at, data: chat } : { cursor: at }
    },
    /**
     * One group. The snapshot is the group; events are `{ events, asking? }` (slim.mjs), `{ group }` when the phone must replace
     * what it has, or `{ removed: true }` when the group is gone. `asking` says who talked on for how long, which no event does.
     */
    group: async (params, context) => {
      const { groupId } = record(params)
      const { cursor, signal } = context
      await hostReady(signal, HOST_WAIT_MS)
      const open = async () => ({ ...slimGroupPage(await groupPage({ groupId, limit: PAGE }, signal)), cards: true })
      const group = cursor ? null : await open()
      const at = group?.cursor ?? cursor
      void follow({ at }, {
        read: at => host.request('groups/events', { groupId, cursor: at }, signal),
        async anew() {
          const group = await open()
          return [{ group }, group.cursor]
        },
        async tell(page) {
          const events = slimGroupEvents(page)
          const stops = events.some(event => event.type === 'group' && event.group.halt === 'asking')
          return { events, ...(stops && { asking: (await groupPage({ groupId, limit: 1 }, signal)).asking }) }
        },
      }, context)
      return group ? { cursor: at, data: group } : { cursor: at }
    },
  }

  return {
    methods, topics,
    hostEvent(event) {
      const ready = event.type === 'host.status' && event.state === 'ready'
      if (ready) for (const listener of [...hostListeners]) listener()
      if (ready || event.type === 'voice.message') for (const listener of [...voiceListeners]) listener(event)
      if (ready || event.type === 'partners.changed') for (const listener of rosterListeners) void listener()
      if (ready || event.type === 'groups.changed') for (const listener of groupsListeners) void listener()
    },
  }
}
