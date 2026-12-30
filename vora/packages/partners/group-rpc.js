import { speakerKey } from './core/engine/message-context.js'
import { PartnerError } from './core/partners/errors.js'
import { fields, flag, page, text } from './rpc-fields.js'

// The groups' Connection RPC endpoints. A client reads a group with
// `groups/open` and then follows it by long polling `groups/events`, as it does
// a chat. What a partner's work in a group asks the user comes with the work
// (`attention`) and is answered in the chat it names, with that chat's own
// endpoints: `partners/respond`, `partners/plan/start`, `partners/queue/resume`.
const PAGE_SIZE = 100
export const GROUP_ENDPOINTS = ['groups/list', 'groups/create', 'groups/open', 'groups/events', 'groups/send', 'groups/stop', 'groups/continue', 'groups/work/stop', 'groups/update', 'groups/delete', 'groups/avatar', 'groups/avatar/upload', 'groups/read/wrong', 'groups/search', 'groups/around', 'groups/context', 'groups/context/lanes', 'groups/attachment', 'groups/file']
const SETTINGS = ['name', 'avatar', 'answers', 'answererId', 'waitMinutes', 'maxSpeakers', 'projectIds']

/**
 * @param {{ groups: ReturnType<import('./core/groups/index.js').createGroups>, conductor: import('./core/engine/conductor.js').PartnerConductor, settings: import('./core/engine/settings.js').PartnerSettings, conversations: import('./core/conversations/index.js').Conversations }} partners
 * @returns {Record<string, (payload: object, signal?: AbortSignal) => unknown>} by endpoint.
 */
export function groupHandlers({ groups, conductor, settings, conversations }) {
  const { store, coordinator, work, feed, board } = groups
  const groupOf = (endpoint, payload, required = [], optional = []) => {
    const given = fields(endpoint, payload, ['groupId', ...required], optional)
    store.require(given.groupId)
    return given
  }
  const withAttention = row => ({ ...row, attention: work.attentionOf(row) })
  // The lead asked the user something that is still open.
  const waits = ({ id }) => {
    const whole = store.board.ofGroup(id)
    return Boolean(whole && whole.closed === null && whole.deliveredAt === null && store.openQuestion(id))
  }
  // `working` counts the work under way; `asking` is whether the user is waited for.
  const summary = group => {
    const open = store.work(group.id, { states: ['pending', 'running'] })
    return { ...group, working: open.length, asking: group.halt === 'asking' || waits(group) || open.some(row => work.attentionOf(row)) }
  }
  return {
    'groups/list': payload => {
      fields('groups/list', payload, [])
      return { groups: store.list().map(summary) }
    },
    'groups/create': payload => coordinator.create(fields('groups/create', payload, ['members'], SETTINGS)),
    // The cursor is read before the store, in the same tick, so no event falls between the two.
    'groups/open': payload => {
      const { groupId, beforeSeq, limit = PAGE_SIZE } = groupOf('groups/open', payload, [], ['beforeSeq', 'limit'])
      page(limit, beforeSeq, PAGE_SIZE)
      if (beforeSeq !== undefined) return store.page(groupId, { beforeSeq, limit })
      const { cursor } = feed.watch(groupId)
      const snapshot = coordinator.snapshot(groupId, { limit })
      return { ...snapshot, work: snapshot.work.map(withAttention), task: board.ofGroup(groupId), cursor }
    },
    'groups/events': (payload, signal) => {
      const { groupId, cursor } = groupOf('groups/events', payload, ['cursor'])
      return feed.wait(groupId, cursor, signal)
    },
    'groups/send': payload => {
      const { groupId, clientId, text: words = '', images = [], files = [], quote = null } = groupOf('groups/send', payload, ['clientId'], ['text', 'images', 'files', 'quote'])
      const attachments = store.attachments(groupId)
      return { message: coordinator.send(groupId, {
        clientId: text(clientId, 'clientId '), text: words, quoteId: quote?.messageId ?? null,
        images: images.map(image => (typeof image?.id === 'string' ? image : attachments.save(image ?? {}))), files: conversations.files({ text: words, files }, () => attachments, groupId),
      }) }
    },
    // Stops whoever is thinking or writing; the work under way goes on (groups/work/stop).
    'groups/stop': payload => {
      coordinator.stop(groupOf('groups/stop', payload).groupId)
      return {}
    },
    // After the partners talked on among themselves for long, the user lets them go on.
    'groups/continue': payload => {
      coordinator.carryOn(groupOf('groups/continue', payload).groupId)
      return {}
    },
    'groups/work/stop': payload => {
      const { groupId, workId } = groupOf('groups/work/stop', payload, ['workId'])
      if (store.getWork(text(workId, 'workId ')).groupId !== groupId) throw new PartnerError('not-found', '没有这件工作')
      return work.stop(workId)
    },
    'groups/update': payload => {
      const { groupId, ...changes } = groupOf('groups/update', payload, [], ['members', ...SETTINGS])
      return coordinator.update(groupId, changes)
    },
    'groups/delete': payload => {
      coordinator.delete(groupOf('groups/delete', payload).groupId)
      return {}
    },
    'groups/avatar': payload => store.avatarImage(groupOf('groups/avatar', payload).groupId),
    'groups/avatar/upload': async payload => {
      const { groupId, mediaType, data } = groupOf('groups/avatar/upload', payload, ['mediaType', 'data'])
      const image = await settings.avatarImage({ mediaType: text(mediaType, 'mediaType '), data: text(data, 'data ') })
      const group = store.saveAvatar(groupId, image)
      coordinator.groupChanged(groupId)
      return group
    },
    // The user says a partner should, or should not, have answered.
    'groups/read/wrong': payload => {
      const { groupId, messageId, partnerId, wrong } = groupOf('groups/read/wrong', payload, ['messageId', 'partnerId', 'wrong'])
      return coordinator.markWrong(groupId, text(messageId, 'messageId '), text(partnerId, 'partnerId '), flag(wrong, 'wrong '))
    },
    'groups/search': payload => {
      const { groupId, ...search } = groupOf('groups/search', payload, [], ['query', 'kind', 'beforeSeq', 'limit'])
      page(search.limit ?? PAGE_SIZE, search.beforeSeq, PAGE_SIZE)
      return store.search(groupId, search)
    },
    'groups/around': payload => {
      const { groupId, messageId } = groupOf('groups/around', payload, ['messageId'])
      return { messages: store.around(groupId, text(messageId, 'messageId ')) }
    },
    // What the members' models read to speak here (engine/message-context.js): their turns, and one of them whole.
    'groups/context/lanes': async payload => {
      const { groupId } = groupOf('groups/context/lanes', payload)
      return { members: await Promise.all(store.get(groupId).members.map(async ({ id }) => ({ partnerId: id, lanes: await conductor.contexts.lanes(speakerKey(groupId, id)) }))) }
    },
    'groups/context': payload => {
      const { groupId, partnerId, messageId } = groupOf('groups/context', payload, ['partnerId', 'messageId'])
      if (!store.get(groupId).members.some(member => member.id === partnerId)) throw new PartnerError('not-member', '群里没有这位伙伴')
      return conductor.contexts.read(speakerKey(groupId, partnerId), text(messageId, 'messageId '))
    },
    'groups/attachment': payload => {
      const { groupId, id, mediaType } = groupOf('groups/attachment', payload, ['id', 'mediaType'])
      return { data: store.attachments(groupId).read({ id, mediaType }) }
    },
    'groups/file': payload => {
      const { groupId, id } = groupOf('groups/file', payload, ['id'])
      return { data: store.attachments(groupId).readFile({ id }).toString('base64') }
    },
  }
}
