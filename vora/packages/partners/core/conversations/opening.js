// Partners opening a conversation of their own for something the user asked for (伙伴自己新建对话): the `conversation_open`
// tool, what the user sees of it, and what it does. Whether the user is asked first, and what an answer does, is the
// same for every ability (system/requests.js).
//
// It is always the partner's own, in a project it works in already, so nobody is sent to work and no folder is opened to
// it. A conversation opened this way opens no other.
import { randomUUID } from 'node:crypto'
import { GOAL_MAX, REASON_MAX, TITLE_MAX } from '../system/limits.js'
import { quoteReference } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { PartnerError } from '../partners/errors.js'
import { alike, named, saidOf } from '../system/matter.js'
import { conversationLink } from './link.js'

const NOBODY = Object.freeze({ userTask: false, todo: false })
const cut = (text, max) => [...text.trim()].slice(0, max).join('')
const linkTo = ({ id, title }) => `[${title.replace(/[[\]]/g, '')}](${conversationLink(id)})`

/** @implements {import('../system/requests.js').Provided} */
export class ConversationOpening {
  /** @param {{ conductor: import('../engine/conductor.js').PartnerConductor, requests: import('../system/requests.js').SystemRequests }} options */
  constructor({ conductor, requests }) {
    Object.assign(this, { conductor, requests })
    requests.provide('conversations', this)
  }

  get registry() { return this.conductor.registry }

  // ── what is asked for, and doing it ──

  // The project it is to be in, while the partner works there.
  placeOf({ partnerId, projectId }) { return this.registry.partnerProjects(partnerId).find(project => project.id === projectId) ?? null }

  possible(request) { return this.placeOf(request) !== null }

  shown(request) {
    const { name, goal, reason } = request
    return { name, goal, reason, projectName: this.placeOf(request)?.name ?? '' }
  }

  grant(request) { return this.registry.db.transaction(() => this.open(request)) }

  open({ partnerId, sessionId, name, goal, projectId, said }) {
    const { conductor, registry } = this
    const id = randomUUID()
    const from = this.origin(sessionId, partnerId)
    conductor.startConversation({ id, projectId, partnerId, title: name })
    const text = openedText({ name, goal, said, from })
    const input = {
      clientId: `conversation-opened:${id}`, timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
      content: { text, opened: { title: name, goal, by: { id: partnerId, name: registry.get(partnerId).name }, from, said }, inputs: [{ text, grants: NOBODY, source: { kind: 'host' } }] },
    }
    registry.enqueueInput(id, input)
    return { made: { kind: 'conversation', id }, fresh: true, name, text: grantedText({ id, title: name }), announce: () => conductor.takeGroupWork(id, id, input) }
  }

  standing(id) {
    if (!this.registry.isTask(id)) return null
    const { title, projectId } = this.registry.session(id)
    return { name: title, projectName: projectId ? this.registry.project(projectId).name : '' }
  }

  refused({ name }) { return `用户没有同意新建对话「${quoteReference(name)}」。用户没有再说话之前不要再提。能在这里做的就在这里接着做；不能，就告诉用户为什么，然后结束这一轮。` }

  gone({ name }) { return `没有新建对话「${quoteReference(name)}」：你已经不在那个项目里，或者项目归档了。告诉用户，然后结束这一轮。` }

  // Where it was asked for, as the user finds it.
  origin(sessionId, partnerId) {
    const id = this.registry.isTask(sessionId) ? sessionId : partnerId
    return { id, title: this.conductor.conversations.find(id)?.title ?? '' }
  }

  // ── the tool ──

  tools(state) {
    const places = this.registry.partnerProjects(state.partnerId)
    if (!places.length || this.registry.openedByPartner(state.sessionId)) return []
    return [tool('conversation_open', '在你关联的项目里新开一个你自己的对话，把用户交代的一件事单独放到那里做。用户让你另开一个对话，或者这件事要在项目里做很久、和这里正在聊的不相干时才用；几句话能做完的就在这里做。只能给自己开，要别的伙伴一起做就拉群。开好以后你会在那个对话里自动开始做。一次开一个。你还不能自己新建对话时，用户会看到一张请求卡片，这时说一句想开什么，等 TA 点「允许」，就结束这一轮。', {
      title: { type: 'string', description: '对话的名字，就是这件事，不超过 20 个字' },
      goal: { type: 'string', description: '完成标准：做到什么算完。只写用户说过的，不要自己加要求' },
      reason: { type: 'string', description: '为什么要单独开一个对话，一句话，给用户看' },
      project: { type: 'string', description: `在哪个项目里做，写项目名。你关联的有：${named(places)}` },
      quotes: { type: 'array', items: { type: 'string' }, description: '用户交代这件事时说的原话，每句照抄开头十几个字就行，整句会自动带过去。只写和这件事有关的' },
    }, ['title', 'goal', 'reason', 'project'], (args, call) => this.use(state, args, call))]
  }

  use(state, { title, goal, reason, project, quotes = [] }, call) {
    const { registry, requests } = this
    const { partnerId, sessionId } = state
    const name = cut(title.replace(/\s+/g, ' '), TITLE_MAX)
    if (!requests.mayMake(state, 'conversations', name, call)) return { opened: false, refused: true, note: '用户刚刚没有同意新建对话。用户没有再说话之前不要再提：能在这里做的先做，做不了就告诉用户。' }
    if (registry.openedByPartner(sessionId)) throw new PartnerError('not-now', '这个对话就是你新开的，在这里做完，不能再开')
    if (!name || !goal.trim()) throw new PartnerError('invalid-input', '新建对话要写名字（title）和完成标准（goal）')
    const places = registry.partnerProjects(partnerId)
    const place = places.find(row => alike(row.name) === alike(project))
    if (!place) throw new PartnerError('no-project', `你没有关联叫「${project}」的项目。${places.length ? `你关联的有：${named(places)}` : '你现在没有关联项目，请用户在伙伴设置里关联'}`)
    // The same matter in the same place is no other conversation, whatever the model makes of it.
    const twin = registry.partnerTasks(partnerId, place.id).find(task => !task.archivedAt && alike(task.title) === alike(name) && registry.openedByPartner(task.id))
    if (twin) throw new PartnerError('conversation-exists', `已经有做这件事的对话：${linkTo(twin)}。不要重复开，告诉用户到那里接着说`)

    const done = requests.act({
      ability: 'conversations', partnerId, sessionId, groupId: null, name, goal: cut(goal, GOAL_MAX), reason: cut(reason, REASON_MAX),
      projectId: place.id, said: saidOf(registry, sessionId, quotes),
    })
    if (!done) return { opened: false, waiting: true, note: '还没有开：要用户先点「允许」，请求卡片已经放在这段对话里。现在用一句话告诉用户你想单独开什么、为什么，等 TA 点「允许」，然后结束这一轮。有了结果你会收到。' }
    return { opened: true, title: name, note: grantedNote({ id: done.made.id, title: name }) }
  }
}

const grantedNote = made => `你会在新对话里自动开始做，不要在这里再做一遍。现在用一句话告诉用户，附上链接 ${linkTo(made)}（照抄，用户能点开），然后结束这一轮。`
const grantedText = made => `用户同意了，对话「${quoteReference(made.title)}」已经开好。${grantedNote({ ...made, title: quoteReference(made.title) })}`

// What the partner reads first in the new conversation: the host's words, with the user's own quoted.
function openedText({ name, goal, said, from }) {
  return [
    `这是你为一件事新开的对话，现在就在这里开始做：「${quoteReference(name)}」`,
    goal && `完成标准：${quoteReference(goal)}`,
    said.length && `用户交代这件事时的原话：\n${said.map(row => `> ${quoteReference(row.text).replace(/\n/g, '\n> ')}`).join('\n')}`,
    `它来自对话「${quoteReference(from.title)}」：${conversationLink(from.id)}。缺背景、缺材料时用 conversation_read 看，那里别的事和这件无关。`,
    '最后说的话就是给用户的结果。要用户批准或回答时照常问。',
  ].filter(Boolean).join('\n\n')
}
