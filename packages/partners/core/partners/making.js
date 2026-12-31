// Partners making a project or another partner for the user (伙伴自己新建项目、新建伙伴): the `project_create` and
// `partner_create` tools, what the user sees of them, and what they do. Whether the user is asked first, and what an
// answer does, is the same for every ability (system/requests.js); what is made is made by the code the user's own
// dialogs use (engine/settings.js).
//
// No tool names a folder: a partner reads and writes in the folders of its projects, so only the user opens one to it, on
// the card or in the project's settings. A new partner begins like any other, asking first for every ability.
import { REASON_MAX } from '../system/limits.js'
import { withPartnerSpeaker } from '../engine/capabilities.js'
import { SPEAKER_LOOKS, SPEAKERS } from '../engine/spoken.js'
import { quoteReference } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { alike, named, saidOf } from '../system/matter.js'
import { GALLERY } from './avatar-gallery.js'
import { PartnerError } from './errors.js'
import { FACE_VOICES } from './face-voices.js'
import { validatePartnerName } from './names.js'
import { DESCRIPTION_MAX_LENGTH, JOB_TITLE_MAX_LENGTH, PROJECT_NAME_MAX_LENGTH } from './registry.js'

const PERSONALITY_MAX = 1000
// What a new partner keeps of the matter it was made for.
const SAID_LENGTH = 300
const FIRST_MAX = 200
const cut = (text, max) => [...text.trim()].slice(0, max).join('')
const line = text => text.replace(/\s+/g, ' ')
// How a new partner may look and sound, for the model that chooses.
const FACES = GALLERY.map(({ id }) => `${id}（${FACE_VOICES[id].look}）`).join('、')
const VOICES = SPEAKERS.map(id => `${id}（${SPEAKER_LOOKS[id]}）`).join('、')
const QUOTES = { type: 'array', items: { type: 'string' }, description: '用户说到这件事的原话，每句照抄开头十几个字就行' }
const REASON = { type: 'string', description: '为什么要新建，一句话，给用户看' }
const waitingNote = what => `还没有建：要用户先点「允许」，请求卡片已经放在这段对话里。现在用一句话告诉用户你想新建什么${what}、为什么，等 TA 点「允许」，然后结束这一轮。有了结果你会收到。`

class Making {
  /** @param {{ conductor: import('../engine/conductor.js').PartnerConductor, requests: import('../system/requests.js').SystemRequests }} options */
  constructor({ conductor, requests }) {
    Object.assign(this, { conductor, requests })
  }

  get registry() { return this.conductor.registry }

  // Asks for it, or does it: what the tool answers either way.
  want(state, { name, reason, quotes, ...rest }) {
    const { partnerId, sessionId } = state
    const done = this.requests.act({ ability: this.ability, partnerId, sessionId, groupId: null, name, reason: cut(reason, REASON_MAX), ...rest, said: saidOf(this.registry, sessionId, quotes) })
    return done ? { created: true, name, note: done.text } : { created: false, waiting: true, note: waitingNote(this.thing) }
  }
}

/** @implements {import('../system/requests.js').Provided} */
export class ProjectMaking extends Making {
  ability = 'projects'
  thing = '项目'

  constructor(options) {
    super(options)
    options.requests.provide('projects', this)
  }

  twin(name) { return this.registry.projects().find(project => alike(project.name) === alike(name)) ?? null }

  possible({ name }) { return !this.twin(name) }

  // Whoever is gone meanwhile is left out.
  workers({ partnerId, partnerIds }) { return this.registry.list({ includeHidden: true }).filter(partner => partner.id === partnerId || partnerIds.includes(partner.id)) }

  shown(request) {
    const { name, reason } = request
    return { name, reason, members: this.workers(request).map(({ id, name: called }) => ({ id, name: called })) }
  }

  grant(request, { folders = [] } = {}) {
    const partners = this.workers(request).map(partner => partner.id)
    const { id, name } = this.registry.createProject({ name: request.name, folders, partners })
    return { made: { kind: 'project', id }, fresh: true, name, text: projectText({ name, folders }), announce: () => this.conductor.settings.projectsChanged(partners) }
  }

  standing(id) {
    const project = this.registry.projects().find(row => row.id === id)
    return project ? { name: project.name } : null
  }

  refused({ name }) { return `用户没有同意新建项目「${quoteReference(name)}」。用户没有再说话之前不要再提，也不要自己建文件夹来代替。告诉用户你知道了，然后结束这一轮。` }

  gone({ name }) { return `没有新建项目「${quoteReference(name)}」：已经有同名的项目了。告诉用户，然后结束这一轮。` }

  tools(state) {
    return [tool('project_create', '新建一个项目，放一件长期的事和它的对话、文件。用户让你建项目，或者 TA 要开始一件新的、长期的事而现有项目都不合适时才用。建好以后你自动关联它。文件夹只能由用户自己选，你不能指定。你还不能自己新建项目时，用户会看到一张请求卡片，这时说一句想建什么，等 TA 点「允许」，就结束这一轮。', {
      name: { type: 'string', description: '项目的名字，不超过 20 个字' },
      reason: REASON,
      partners: { type: 'array', items: { type: 'string' }, description: '还要关联哪些伙伴，写名字。用户说过才写；你自己不用写' },
      quotes: QUOTES,
    }, ['name', 'reason'], (args, call) => this.use(state, args, call))]
  }

  use(state, { name: wanted, reason, partners = [], quotes = [] }, call) {
    const name = cut(line(wanted), PROJECT_NAME_MAX_LENGTH)
    if (!this.requests.mayMake(state, 'projects', name, call)) return { created: false, refused: true, note: '用户刚刚没有同意新建项目。用户没有再说话之前不要再提。' }
    if (!name) throw new PartnerError('invalid-input', '新建项目要写名字（name）')
    const twin = this.twin(name)
    if (twin) throw new PartnerError('project-exists', `已经有叫「${twin.name}」的项目${this.registry.partnerProjects(state.partnerId).some(project => project.id === twin.id) ? '，你已经关联它，直接用' : '，你还没有关联它。告诉用户可以在项目设置里把你加进去'}`)
    const roster = this.registry.list({ includeHidden: true })
    const partnerIds = partners.map(row => {
      const found = roster.find(partner => alike(partner.name) === alike(row.replace(/^[@＠]/, '')))
      if (!found) throw new PartnerError('not-found', `没有叫「${row}」的伙伴`)
      return found.id
    }).filter(id => id !== state.partnerId)
    return this.want(state, { name, reason, quotes, partnerIds: [...new Set(partnerIds)] })
  }
}

/** @implements {import('../system/requests.js').Provided} */
export class PartnerMaking extends Making {
  ability = 'partners'
  thing = '伙伴'

  constructor(options) {
    super(options)
    options.requests.provide('partners', this)
  }

  possible({ name }) {
    try { this.registry.assertNameFree(validatePartnerName(name).nameKey) } catch (error) {
      if (!(error instanceof PartnerError)) throw error
      return false
    }
    return true
  }

  // The projects it is to work in: those the one who asks works in still.
  places({ partnerId, projectIds }) { return this.registry.partnerProjects(partnerId).filter(project => projectIds.includes(project.id)) }

  freeFaces() {
    const taken = new Set(this.registry.list({ includeHidden: true }).map(partner => partner.avatar))
    return GALLERY.filter(face => !taken.has(`gallery:${face.id}`))
  }

  shown(request) {
    const { name, reason, jobTitle, description, personality, first } = request
    return { name, reason, jobTitle, description, personality, first, projectName: this.places(request).map(project => project.name).join('、') }
  }

  grant(request) {
    const { name, jobTitle, description, personality, reason, said, first, partnerId, face, speaker } = request
    const free = this.freeFaces(), faces = free.length ? free : GALLERY
    const { id } = this.conductor.settings.make({
      name, jobTitle, description, avatar: `gallery:${face ?? faces[Math.floor(Math.random() * faces.length)].id}`, ...(speaker && { capabilities: withPartnerSpeaker({}, speaker) }), projects: this.places(request).map(project => project.id),
      origin: { by: { id: partnerId, name: this.registry.get(partnerId).name }, reason, said: said.map(row => cut(row.text, SAID_LENGTH)), first },
      ...(personality && { soul: `你是${name}${jobTitle && `，${jobTitle}`}。\n\n性格：${personality}\n` }),
    })
    return { made: { kind: 'partner', id }, fresh: true, name, text: partnerText({ id, name }), announce: () => this.conductor.settings.changed(id) }
  }

  standing(id) {
    const partner = this.registry.list({ includeHidden: true }).find(row => row.id === id)
    return partner ? { name: partner.name, avatar: partner.avatar, jobTitle: partner.jobTitle } : null
  }

  refused({ name }) { return `用户没有同意新建伙伴「${quoteReference(name)}」。用户没有再说话之前不要再提。告诉用户你知道了，然后结束这一轮。` }

  gone({ name }) { return `没有新建伙伴「${quoteReference(name)}」：已经有同名的伙伴了。告诉用户，然后结束这一轮。` }

  tools(state) {
    const places = this.registry.partnerProjects(state.partnerId)
    return [tool('partner_create', '给用户新建一位伙伴，长期负责一类事。用户让你建，或者 TA 要的是一个长期的角色而现在没有合适的伙伴时才用；只是这一次缺人手，就自己做或拉群。名字、岗位、职责、性格按用户说的写，没说的写得朴素，不要编经历。你还不能自己新建伙伴时，用户会看到一张请求卡片，这时说一句想建谁，等 TA 点「允许」，就结束这一轮。', {
      name: { type: 'string', description: '名字，像人名，不超过 10 个字。不能和现有伙伴重名' },
      job_title: { type: 'string', description: `岗位，比如「测试工程师」，不超过 ${JOB_TITLE_MAX_LENGTH} 个字` },
      duties: { type: 'string', description: `负责什么，不超过 ${DESCRIPTION_MAX_LENGTH} 个字` },
      personality: { type: 'string', description: '性格和说话习惯，两三句' },
      avatar: { type: 'string', enum: GALLERY.map(face => face.id), description: `头像。用户说了长相、性别或动物就照着选，没说就按名字、岗位和性格选最像 TA 的，不要总选同一个：${FACES}` },
      voice: { type: 'string', enum: [...SPEAKERS], description: `发语音消息的音色。性别必须和头像一致：男性头像用男声，女性头像用女声；动物头像按名字和性格选：${VOICES}` },
      reason: REASON,
      first_task: { type: 'string', description: '建好以后 TA 先做什么，一句话，TA 第一次见用户时会提起。用户说过，或已经和用户商量好才写' },
      ...(places.length && { projects: { type: 'array', items: { type: 'string' }, description: `TA 要在哪些项目里做事，写项目名。只能选你关联的：${named(places)}。TA 会看到里面的文件，用户没提就留空` } }),
      quotes: QUOTES,
    }, ['name', 'job_title', 'duties', 'avatar', 'voice', 'reason'], (args, call) => this.use(state, args, call))]
  }

  use(state, { name: wanted, job_title: job, duties, personality = '', avatar: face, voice: speaker, reason, first_task: first = '', projects = [], quotes = [] }, call) {
    if (!this.requests.mayMake(state, 'partners', cut(line(wanted), PROJECT_NAME_MAX_LENGTH), call)) return { created: false, refused: true, note: '用户刚刚没有同意新建伙伴。用户没有再说话之前不要再提。' }
    const { displayName: name, nameKey } = validatePartnerName(wanted)
    this.registry.assertNameFree(nameKey)
    const free = this.freeFaces()
    if (free.length && !free.some(row => row.id === face)) throw new PartnerError('avatar-taken', `这个头像已经有伙伴在用。还能选：${free.map(({ id }) => `${id}（${FACE_VOICES[id].look}）`).join('、')}。换头像时音色也要跟着对上`)
    const places = this.registry.partnerProjects(state.partnerId)
    const projectIds = projects.map(row => {
      const place = places.find(project => alike(project.name) === alike(row))
      if (!place) throw new PartnerError('no-project', `你没有关联叫「${row}」的项目${places.length ? `。你关联的有：${named(places)}` : ''}`)
      return place.id
    })
    return this.want(state, { name, reason, quotes, jobTitle: cut(line(job), JOB_TITLE_MAX_LENGTH), description: cut(duties, DESCRIPTION_MAX_LENGTH), personality: cut(personality, PERSONALITY_MAX), first: cut(line(first), FIRST_MAX), face, speaker, projectIds: [...new Set(projectIds)] })
  }
}

// The host shows a card that leads there, so nothing of it has to be told.
const ONWARDS = '用户已经看到一张能点开的卡片，不用再写链接。用户交代的事里还有没做完的，现在接着做；都做完了，就用一句话告诉用户，然后结束这一轮。'
const projectText = ({ name, folders }) => `项目「${quoteReference(name)}」已经建好，你已经关联它。${folders.length ? `用户给它选了文件夹：${folders.map(quoteReference).join('、')}。` : '它还没有文件夹，用户可以在项目设置里添加。'}${ONWARDS}用户没说要在里面做什么，就等用户说。`
const partnerText = ({ name }) => `伙伴「${quoteReference(name)}」已经建好。${ONWARDS}用户没说要 TA 做什么，就不要替用户派活。`
