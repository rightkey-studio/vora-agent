import { PartnerError } from './core/partners/errors.js'
import { assertLeaves } from './core/partners/abilities.js'
import { DEFAULT_SOUL } from './core/partners/home.js'
import { TASK_WRITTEN } from './core/partners/registry.js'
import { speakerKey } from './core/engine/message-context.js'
import { firstWords } from './core/engine/title.js'
import { GROUP_ENDPOINTS, groupHandlers } from './group-rpc.js'
import { SCHEDULE_ENDPOINTS, scheduleHandlers } from './schedules-rpc.js'
import { fields, flag, page, text, texts } from './rpc-fields.js'

// The chat's Connection RPC endpoints. Everything the browser shows comes from
// the partner store and the conductor; live events reach it by long polling
// `partners/events`, since Connection RPC is unary. A chat is a partner's or a
// task's (conductor.js): the endpoints of the conversation and of what its
// composer reads and changes name it by `chatId`; those of a partner's
// profile, memory and roster by `partnerId`; `tasks/*` list, start, hand over,
// rename and delete tasks; `conversations/*` find and hand on conversations of any
// kind; `groups/*` are in group-rpc.js.
const PAGE_SIZE = 200
const CHAT_ENDPOINTS = ['partners/list', 'partners/chat', 'partners/events', 'partners/send', 'partners/warm', 'partners/interrupt', 'partners/clear', 'partners/work/stop', 'partners/queue/hold', 'partners/queue/release', 'partners/queue/edit', 'partners/queue/remove', 'partners/queue/resume', 'partners/queue/steer', 'partners/respond', 'partners/allowed/remove', 'partners/request/answer', 'partners/greet', 'partners/first-talk/begin', 'partners/first-talk/set', 'partners/attachment', 'partners/suggestion', 'partners/context', 'partners/context/lanes', 'partners/context/usage', 'partners/context/latest', 'partners/compact', 'partners/continue', 'partners/plan/set', 'partners/plan/start']
const TASK_ENDPOINTS = ['tasks/list', 'tasks/draft', 'tasks/assign', 'tasks/rename', 'tasks/archive', 'tasks/delete']
const CONVERSATION_ENDPOINTS = ['conversations/search', 'conversations/get', 'conversations/markdown']
const PROJECT_ENDPOINTS = ['projects/list', 'projects/create', 'projects/update', 'projects/delete']
// The official programs the user installs (program-access.js), by engine ID.
const PROGRAMS = ['antigravity', 'opencode']
// Pi runs on the user's API keys: there is no account to disconnect and no setup of the user's to take along.
const PI_ENDPOINTS = ['', '/start', '/cancel'].map(path => `partners/engines/pi${path}`)
const SETTINGS_ENDPOINTS = ['partners/create', 'partners/profile', 'partners/profile/update', 'partners/avatar', 'partners/avatar/upload', 'partners/memory', 'partners/memory/update', 'partners/memory/remove', 'partners/memory/enabled', 'partners/user', 'partners/user/set', 'partners/user/learned/enabled', 'partners/user/learned/set', 'partners/user/learned/remove', 'partners/prompts', 'partners/prompts/set',
  'partners/model', 'partners/model/describe', 'partners/model/set', 'partners/model/favorite', 'partners/permission/set', 'partners/work-mode/set', 'partners/quick-model', 'partners/quick-model/set', 'partners/apps', 'partners/apps/set', 'partners/connectors', 'partners/connectors/set', 'partners/skills', 'partners/skills/set', 'partners/skills/remove', 'partners/projects/set', 'partners/folders', 'partners/folders/files',
  'partners/history/search', 'partners/folder', 'partners/folder/open',
  'partners/engines', 'partners/engines/codex/disconnect', 'partners/engines/codex/restore', 'partners/engines/codex/open-app', 'partners/engines/codex/own-config', ...PROGRAMS.flatMap(id => ['', '/start', '/cancel', '/disconnect', '/restore', '/own-config'].map(path => `partners/engines/${id}${path}`)), ...PI_ENDPOINTS,
  'partners/pause', 'partners/hide', 'partners/pin', 'partners/delete']
const ENDPOINTS = new Set([...CHAT_ENDPOINTS, ...TASK_ENDPOINTS, ...CONVERSATION_ENDPOINTS, ...PROJECT_ENDPOINTS, ...SETTINGS_ENDPOINTS])

// What puts a conversation away, brings it back or names it otherwise: the scheduled tasks in it are shown with it.
const PLACES_CHANGED = new Set(['tasks/archive', 'tasks/rename', 'tasks/delete', 'projects/update', 'projects/delete'])

export const isPartnerEndpoint = endpoint => ENDPOINTS.has(endpoint) || GROUP_ENDPOINTS.includes(endpoint) || SCHEDULE_ENDPOINTS.includes(endpoint)

const version = value => {
  if (!Number.isSafeInteger(value) || value < 1) throw new PartnerError('bad-request', 'expectedVersion 必须是正整数')
  return value
}

const optionalText = (value, label) => {
  if (value !== undefined && typeof value !== 'string') throw new PartnerError('bad-request', `${label}必须是文字`)
  return value
}

function preview(message) {
  if (!message) return null
  return { role: message.role, text: message.content.text ?? '', ...(message.content.spoken ? { spoken: true } : {}), images: message.content.images?.length ?? 0, files: message.content.files?.length ?? 0, createdAt: message.createdAt }
}

export function createPartnerRpc({ registry, conductor, feed, settings, prompts = null, suggestions, engines, groups = null }) {
  const { conversations } = conductor
  // What a chat waits for from the user, what it asks for with a system ability included.
  const waitingFor = chatId => conductor.waitingFor(chatId) ?? (groups?.requests.requestsOf(chatId).length ? 'approval' : null)

  function summary(partner) {
    const session = partner.canonicalSessionId ? registry.session(partner.canonicalSessionId) : null
    return {
      id: partner.id, kind: partner.kind, name: partner.name, jobTitle: partner.jobTitle, description: partner.description, avatar: partner.avatar,
      status: partner.status, pinnedAt: partner.pinnedAt, hidden: partner.hiddenAt !== null, running: conductor.activity(partner.id).running,
      waiting: waitingFor(partner.id), engine: conductor.engineStatus(partner.id),
      updatedAt: session?.updatedAt ?? partner.updatedAt, preview: preview(session && registry.lastConversationMessage(session.id, conductor.runningWork(partner.id)?.id, conductor.coming(partner.id))),
    }
  }

  // A task as the sidebar and the chat show it: a dialogue has no project, and `partner` is who does it, null for the plain Agent.
  // `group` is the group it was begun for while that is there; `errand` says that it is no conversation of the user's but one a
  // group had the partner do, by whom.
  function taskSummary(session) {
    let project = null
    if (session.taskKind === 'project' && session.projectId) {
      const proj = registry.project(session.projectId)
      project = {
        id: proj.id,
        name: proj.name,
        folders: proj.folders.map(path => ({ path, name: settings.projectName(path) })),
      }
    }
    return {
      id: session.id, kind: session.taskKind, title: session.title, project,
      partner: session.partnerId ? { ...conductor.face(session.partnerId), status: registry.get(session.partnerId).status } : null,
      archived: session.archivedAt !== null, group: groups?.store.origin(session.id) ?? null, errand: session.errand && { groupName: session.errand.groupName, by: session.errand.by },
      running: conductor.activity(session.id).running, waiting: waitingFor(session.id), engine: conductor.engineStatus(session.id),
      updatedAt: session.updatedAt, preview: preview(registry.lastConversationMessage(session.id)),
    }
  }

  function projectSummary(project) {
    const registered = conductor.projects.list()
    const byPath = new Map(registered.map(item => [item.path, item]))
    const rows = registry.db.all(`SELECT s.updated_at FROM tasks t JOIN sessions s ON s.id = t.session_id
      WHERE t.project_id = ? AND t.archived_at IS NULL AND ${TASK_WRITTEN}`, project.id)
    const lastActivity = rows.reduce((max, row) => Math.max(max, row.updated_at), project.updatedAt)
    return {
      id: project.id,
      name: project.name,
      folders: project.folders.map(path => ({
        path,
        name: byPath.get(path)?.name ?? settings.projectName(path),
        workspaceId: byPath.get(path)?.id ?? null,
      })),
      pinned: project.pinnedAt !== null,
      archived: project.archivedAt !== null,
      partners: registry.projectPartners(project.id).map(({ id, kind, name, avatar }) => ({ id, kind, name, avatar })),
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      lastActivity,
    }
  }

  function assertFoldersRegistered(folders) {
    if (!Array.isArray(folders)) throw new PartnerError('bad-request', 'folders 必须是数组')
    const registered = new Set(conductor.projects.list().map(item => item.path))
    for (const folder of folders) {
      if (typeof folder !== 'string' || !folder || !registered.has(folder)) {
        throw new PartnerError('access-denied', '文件夹尚未授权或已失效，请重新添加')
      }
    }
  }

  // The profile the settings edit, with the version an edit must name. The text a partner starts with speaks to the
  // model about a personality nobody wrote yet, so the settings see none.
  function profile(partner) {
    const { soul } = settings.profile(partner.id)
    return { ...summary(partner), version: partner.version, system: partner.system, soul: soul === DEFAULT_SOUL ? '' : soul }
  }

  const partnerOf = (endpoint, payload, required = [], optional = []) => fields(endpoint, payload, ['partnerId', ...required], optional)
  // Without a chat: what a partner that does not exist yet can be given.
  const maybeChatOf = (endpoint, payload, required = [], optional = []) => fields(endpoint, payload, required, ['chatId', ...optional])
  const chatOf = (endpoint, payload, required = [], optional = []) => fields(endpoint, payload, ['chatId', ...required], optional)
  const taskOf = (endpoint, payload, required = []) => fields(endpoint, payload, ['sessionId', ...required])

  const aboutUser = () => ({ ...registry.user.read(), learned: registry.learned.view() })

  // The user's first words name a task that has no title yet, until title.js names what it is about.
  function titleFromFirstWords(chatId, words) {
    if (!registry.isTask(chatId) || registry.task(chatId).title) return
    const title = firstWords(words)
    if (title) registry.renameTask(chatId, title)
  }

  function programHandlers(id) {
    const program = () => engines.programs[id]
    const base = `partners/engines/${id}`
    const plain = (path, run) => ({ [`${base}${path}`]: payload => { fields(`${base}${path}`, payload, []); return run() } })
    return {
      ...plain('', () => program().status()),
      ...plain('/cancel', () => program().cancel()),
      ...plain('/disconnect', () => program().disconnect()),
      ...plain('/restore', () => program().restore()),
      [`${base}/start`]: payload => {
        const { task } = fields(`${base}/start`, payload, ['task'])
        return program().start(text(task, 'task '))
      },
      [`${base}/own-config`]: payload => {
        const { enabled } = fields(`${base}/own-config`, payload, ['enabled'])
        return program().setOwnConfig(flag(enabled, 'enabled '))
      },
    }
  }
  const handlers = {
    // Hidden partners stay out of the roster.
    'partners/list': payload => {
      fields('partners/list', payload, [])
      return { partners: registry.list().map(summary), hidden: registry.hidden().map(summary) }
    },
    // The cursor is read before the store, in the same tick, so no event falls between the two.
    'partners/chat': payload => {
      const { chatId, beforeSeq, limit = PAGE_SIZE } = chatOf('partners/chat', payload, [], ['beforeSeq', 'limit'])
      page(limit, beforeSeq, PAGE_SIZE)
      // The row that stands where the chat was cleared is no message of it.
      const cleared = registry.clearedSeq(conductor.sessionIdOf(chatId))
      const shown = page => {
        const messages = page.messages.filter(row => row.seq !== cleared)
        return { ...page, messages: groups?.requests.asTheyStand(messages) ?? messages }
      }
      if (beforeSeq !== undefined) return shown(registry.messagePage(conductor.sessionIdOf(chatId), { beforeSeq, limit }))
      const subject = registry.isTask(chatId) ? { task: taskSummary(registry.task(chatId)) } : { partner: summary(registry.get(chatId)) }
      const live = feed.watch(chatId)
      const sessionId = conductor.sessionIdOf(chatId)
      // The steps of the task under way come with the task: they are no part of the conversation until it is done.
      return {
        ...subject, ...shown(registry.messagePage(sessionId, { limit, exceptWork: conductor.runningWork(chatId)?.id })), cleared, queue: conductor.queue(chatId),
        quick: conductor.quickActive(chatId), replying: conductor.replying(chatId), compacting: conductor.compacting(chatId), work: conductor.work(chatId),
        interactions: conductor.pendingInteractions(chatId), allowed: conductor.allowed(chatId).list(), requests: groups?.requests.requestsOf(chatId) ?? [], ...(subject.task ? { plan: settings.plan(chatId) } : { errands: groups?.work.errandsOf(chatId) ?? [], greeting: conductor.greetings?.view(chatId) ?? null, first: conductor.firstTalk?.view(chatId) ?? null, noted: conductor.firstTalk?.noted(chatId) ?? null }), ...live,
      }
    },
    'partners/events': (payload, signal) => {
      const { chatId, cursor } = chatOf('partners/events', payload, ['cursor'])
      conductor.chat(chatId)
      return feed.wait(chatId, cursor, signal)
    },
    'partners/send': async payload => {
      const { chatId, clientId, text: words = '', images = [], files = [], quote = null, timeZone } = chatOf('partners/send', payload, ['clientId'], ['text', 'images', 'files', 'quote', 'timeZone'])
      const sent = await conductor.converse(chatId, { clientId: text(clientId, 'clientId '), text: words, images, files, quote, timeZone })
      if (typeof words === 'string') titleFromFirstWords(chatId, words)
      return sent
    },
    // The user starts writing in the chat: its engine session opens meanwhile.
    'partners/warm': payload => {
      conductor.warm(chatOf('partners/warm', payload).chatId)
      return {}
    },
    'partners/interrupt': payload => conductor.interrupt(chatOf('partners/interrupt', payload).chatId),
    // A partner's own chat begins anew.
    'partners/clear': payload => conductor.clear(chatOf('partners/clear', payload).chatId),
    // One task of a partner that answers with its quick model: the one it is on, or one that waits.
    'partners/work/stop': payload => {
      const { chatId, workId } = chatOf('partners/work/stop', payload, ['workId'])
      return conductor.stopWork(chatId, text(workId, 'workId '))
    },
    'partners/queue/hold': payload => {
      const { chatId, inputId } = chatOf('partners/queue/hold', payload, ['inputId'])
      return conductor.holdQueued(chatId, text(inputId, 'inputId '))
    },
    'partners/queue/release': payload => {
      const { chatId, inputId } = chatOf('partners/queue/release', payload, ['inputId'])
      return conductor.releaseQueued(chatId, text(inputId, 'inputId '))
    },
    'partners/queue/edit': payload => {
      const { chatId, inputId, text: words = '', images = [], files = [], quote = null } = chatOf('partners/queue/edit', payload, ['inputId'], ['text', 'images', 'files', 'quote'])
      return conductor.editQueued(chatId, text(inputId, 'inputId '), { text: words, images, files, quote })
    },
    'partners/queue/remove': payload => {
      const { chatId, inputId } = chatOf('partners/queue/remove', payload, ['inputId'])
      return conductor.removeQueued(chatId, text(inputId, 'inputId '))
    },
    'partners/queue/steer': payload => {
      const { chatId, inputId } = chatOf('partners/queue/steer', payload, ['inputId'])
      return conductor.steerQueued(chatId, text(inputId, 'inputId '))
    },
    'partners/queue/resume': payload => conductor.resumeQueue(chatOf('partners/queue/resume', payload).chatId),
    'partners/respond': payload => {
      const { chatId, interactionId, answer, by } = chatOf('partners/respond', payload, ['interactionId', 'answer'], ['by'])
      conductor.respond(chatId, text(interactionId, 'interactionId '), answer, optionalText(by, 'by '))
      return {}
    },
    // The user wants to be asked again about what they had allowed for good in this chat.
    'partners/allowed/remove': payload => {
      const { chatId, keys } = chatOf('partners/allowed/remove', payload, ['keys'])
      conductor.forgetAllowed(chatId, texts(keys, 'keys'))
      return {}
    },
    // The user's say on what a partner asked for with a system ability: only here, never through a tool. Answered again, it tells what came of the first.
    'partners/request/answer': payload => {
      const { requestId, decision, folders } = fields('partners/request/answer', payload, ['requestId', 'decision'], ['folders'])
      if (folders !== undefined) assertFoldersRegistered(folders)
      if (!groups) throw new PartnerError('not-found', '没有这条请求')
      return groups.requests.answer(text(requestId, 'requestId '), text(decision, 'decision '), folders === undefined ? {} : { folders })
    },
    // The user looks at the chat of a partner they have not met: it greets them, unless it did.
    'partners/greet': payload => {
      const { chatId, lang } = chatOf('partners/greet', payload, ['lang'])
      if (!['zh', 'en'].includes(lang)) throw new PartnerError('bad-request', 'lang 无效')
      if (!registry.isTask(chatId)) void conductor.greetings?.greet(chatId, lang).catch(() => { /* Deleted, or the app closes: nobody is there to greet, or it is done next time. */ })
      return {}
    },
    // The default partner speaks to a new user first; what it noted of them is put right on its card.
    'partners/first-talk/begin': payload => {
      const { chatId, lang, want } = chatOf('partners/first-talk/begin', payload, ['lang'], ['want'])
      if (!['zh', 'en'].includes(lang)) throw new PartnerError('bad-request', 'lang 无效')
      conductor.firstTalk?.begin(chatId, { lang, want: optionalText(want, 'want ') })
      return {}
    },
    'partners/first-talk/set': payload => {
      const { chatId, ...changes } = chatOf('partners/first-talk/set', payload, [], ['call', 'style', 'name'])
      for (const [key, value] of Object.entries(changes)) optionalText(value, `${key} `)
      return { noted: conductor.firstTalk?.set(chatId, changes) ?? null }
    },
    'partners/attachment': payload => {
      const { chatId, id, mediaType } = chatOf('partners/attachment', payload, ['id', 'mediaType'])
      return { data: conductor.chat(chatId).attachments().read({ id, mediaType }) }
    },
    'partners/compact': payload => conductor.compact(chatOf('partners/compact', payload).chatId),
    // Plan mode of a task (plan.js), and the user letting its newest plan go ahead.
    'partners/plan/set': payload => {
      const { chatId, on } = chatOf('partners/plan/set', payload, ['on'])
      return settings.setPlan(chatId, flag(on, 'on '))
    },
    'partners/plan/start': payload => {
      const { chatId, planId } = chatOf('partners/plan/start', payload, ['planId'])
      return conductor.startPlan(chatId, text(planId, 'planId '))
    },
    // A task whose engine session another program holds goes on in a new one; replies with its `id`.
    'partners/continue': payload => conductor.continueInNew(chatOf('partners/continue', payload).chatId),
    // The prompt suggestion for the chat's last completed turn, generated on the first ask.
    'partners/suggestion': payload => suggestions.suggest(chatOf('partners/suggestion', payload).chatId),
    // What the model read for a message the user sent (message-context.js).
    'partners/context': payload => {
      const { chatId, messageId } = chatOf('partners/context', payload, ['messageId'])
      return conductor.contexts.read(chatId, text(messageId, 'messageId '))
    },
    // The models of the chat, each with the messages it read and what they took.
    'partners/context/lanes': async payload => ({ lanes: await conductor.contexts.lanes(chatOf('partners/context/lanes', payload).chatId) }),
    // How full it is now; null before anything was counted.
    'partners/context/usage': payload => ({ usage: conductor.contexts.latest(chatOf('partners/context/usage', payload).chatId) }),
    // How full every chat is, and every partner that spoke in a group, and what all of them took today.
    'partners/context/latest': payload => {
      fields('partners/context/latest', payload, [])
      const { contexts } = conductor
      const chats = [...registry.list({ includeHidden: true }).filter(partner => partner.canonicalSessionId).map(partner => partner.id), ...registry.tasks({ errands: true }).map(task => task.id)]
      const speakers = (groups?.store.list() ?? []).flatMap(group => group.members.map(({ id }) => ({ groupId: group.id, partnerId: id })))
      return {
        chats: Object.fromEntries(chats.map(chatId => [chatId, contexts.latest(chatId)])),
        groups: speakers.map(row => ({ ...row, usage: contexts.latest(speakerKey(row.groupId, row.partnerId)) })).filter(row => row.usage),
        today: contexts.today([...chats, ...speakers.map(row => speakerKey(row.groupId, row.partnerId))]),
      }
    },
    'projects/list': payload => {
      const { archived = false } = fields('projects/list', payload, [], ['archived'])
      if (typeof archived !== 'boolean') throw new PartnerError('bad-request', 'archived 必须是布尔值')
      const rows = registry.projects({ archived })
      const summaries = rows.map(row => ({ raw: row, view: projectSummary(row) }))
      summaries.sort((a, b) => {
        if (a.view.pinned !== b.view.pinned) return a.view.pinned ? -1 : 1
        if (a.view.pinned && b.view.pinned) return (a.raw.pinnedAt ?? 0) - (b.raw.pinnedAt ?? 0)
        return b.view.lastActivity - a.view.lastActivity
      })
      return { projects: summaries.map(item => item.view) }
    },
    'projects/create': payload => {
      const { name, folders = [], partners = [] } = fields('projects/create', payload, ['name'], ['folders', 'partners'])
      assertFoldersRegistered(folders)
      const project = registry.createProject({ name: text(name, '项目名称'), folders, partners: texts(partners, 'partners') })
      settings.projectsChanged(partners)
      return projectSummary(project)
    },
    'projects/update': async payload => {
      const { projectId, name, folders, partners, pinned, archived } = fields('projects/update', payload, ['projectId'], ['name', 'folders', 'partners', 'pinned', 'archived'])
      text(projectId, 'projectId ')
      const before = registry.projectPartners(projectId).map(partner => partner.id)
      if (folders !== undefined) assertFoldersRegistered(folders)
      const working = partners === undefined ? before : texts(partners, 'partners')
      const leaving = before.filter(id => !working.includes(id))
      const project = await conductor.leaveProject(leaving, projectId, () => registry.updateProject(projectId, {
        ...(name === undefined ? {} : { name: text(name, '项目名称') }),
        ...(folders === undefined ? {} : { folders }),
        ...(pinned === undefined ? {} : { pinned: flag(pinned, 'pinned ') }),
        ...(partners === undefined ? {} : { partners }),
        ...(archived === undefined ? {} : { archived: flag(archived, 'archived ') }),
      }))
      settings.projectsChanged(new Set([...before, ...(partners ?? [])]))
      groups?.projectChanged(groups.store.groupsOn(projectId))
      return projectSummary(project)
    },
    'projects/delete': async payload => {
      const { projectId } = fields('projects/delete', payload, ['projectId'])
      text(projectId, 'projectId ')
      registry.project(projectId)
      const taskRows = registry.db.all('SELECT session_id FROM tasks WHERE project_id = ?', projectId)
      for (const row of taskRows) await conductor.release(row.session_id)
      const partners = registry.projectPartners(projectId).map(partner => partner.id)
      const withGroups = groups?.store.groupsOn(projectId)
      registry.deleteProject(projectId)
      settings.projectsChanged(partners)
      groups?.projectChanged(withGroups)
      return {}
    },
    'tasks/list': payload => {
      const { archived = false, errands = false } = fields('tasks/list', payload, [], ['archived', 'errands'])
      if (typeof archived !== 'boolean' || typeof errands !== 'boolean') throw new PartnerError('bad-request', 'archived 和 errands 必须是布尔值')
      return { tasks: registry.tasks({ archived, errands }).map(taskSummary) }
    },
    // The new conversation's draft: a dialogue, or a task in one of the user's projects; the one already
    // there, else a new task on the default engine. It is listed once the user writes to it. `engine` moves the draft
    // to that engine's default model, as choosing one of its models in the picker would. A draft without a partner takes
    // what the user last chose in any conversation (startRoute) each time it is opened.
    'tasks/draft': async payload => {
      const { projectId = null, engine } = fields('tasks/draft', payload, [], ['projectId', 'engine'])
      if (projectId !== null) {
        text(projectId, 'projectId ')
        const proj = registry.project(projectId)
        if (proj.archivedAt !== null) throw new PartnerError('not-found', '项目已归档')
      }
      const kind = projectId === null ? 'dialogue' : 'project'
      const { engine: defaultEngine, preset } = conductor.defaultRoute
      const draft = registry.taskDraft({ kind, projectId }) ?? registry.createTask({ kind, projectId, route: { engine: defaultEngine, ...(preset ? { preset } : {}) } })
      // An opened draft holds a move to another engine as its pending switch, so the route it goes to is what counts.
      const { route: current } = settings.routeView(draft.id)
      const route = engine !== undefined ? await settings.engineRoute(draft.id, text(engine, 'engine ')) : draft.partnerId ? current : await settings.startRoute()
      if (['engine', 'provider', 'model', 'reasoningEffort', 'permission'].some(key => route[key] !== current[key])) await conductor.changeRoute(draft.id, route)
      return taskSummary(registry.task(draft.id))
    },
    // Who does a project task: a partner, or null for the plain Agent.
    'tasks/assign': async payload => {
      const { sessionId, partnerId } = taskOf('tasks/assign', payload, ['partnerId'])
      await settings.assign(text(sessionId, 'sessionId '), partnerId === null ? null : text(partnerId, 'partnerId '))
      return taskSummary(registry.task(sessionId))
    },
    'tasks/rename': payload => {
      const { sessionId, title } = taskOf('tasks/rename', payload, ['title'])
      const task = registry.renameTask(text(sessionId, 'sessionId '), optionalText(title, '标题'))
      if (task.errand) groups?.work.listed(task.partnerId)
      return taskSummary(task)
    },
    'tasks/archive': payload => {
      const { sessionId, archived } = taskOf('tasks/archive', payload, ['archived'])
      return taskSummary(registry.setTaskArchived(text(sessionId, 'sessionId '), flag(archived, 'archived ')))
    },
    'conversations/search': payload => {
      const { query, except, limit } = fields('conversations/search', payload, [], ['query', 'except', 'limit'])
      if (limit !== undefined) page(limit, undefined, 50)
      return { conversations: conversations.search({ query, except, limit }) }
    },
    // What a link leads to.
    'conversations/get': payload => ({ conversation: conversations.get(chatOf('conversations/get', payload).chatId) }),
    // For the clipboard: it may go to somebody else, so it names no folder of this computer.
    'conversations/markdown': payload => conversations.markdown(chatOf('conversations/markdown', payload).chatId),
    // Its live engine session ends first; each engine keeps its own copy of the native session.
    'tasks/delete': async payload => {
      const { sessionId } = taskOf('tasks/delete', payload)
      const { errand, partnerId } = registry.task(text(sessionId, 'sessionId '))
      await conductor.release(sessionId)
      registry.deleteTask(sessionId)
      if (errand && partnerId) groups?.work.listed(partnerId)
      return {}
    },
    'partners/create': async payload => {
      const choices = fields('partners/create', payload, ['name'], ['avatar', 'jobTitle', 'description', 'soul', 'projects', 'disabledApps', 'disabledSkills', 'disabledConnectors', 'model', 'speaker', 'system'])
      text(choices.name, '名字')
      for (const [key, label] of [['avatar', '头像'], ['jobTitle', '岗位'], ['description', '岗位职责'], ['soul', '性格'], ['speaker', '音色']]) optionalText(choices[key], label)
      for (const key of ['projects', 'disabledApps', 'disabledSkills', 'disabledConnectors']) if (choices[key] !== undefined) texts(choices[key], key)
      if (choices.system !== undefined) assertLeaves(choices.system)
      const model = choices.model === undefined ? undefined : fields('partners/create', choices.model, ['engine', 'provider', 'model'], ['reasoningEffort', 'preset'])
      if (model) for (const [key, value] of Object.entries(model)) text(value, key)
      if (choices.soul?.trim() === '') delete choices.soul
      return summary(await settings.create({ ...choices, model }))
    },
    'partners/profile': payload => profile(registry.get(partnerOf('partners/profile', payload).partnerId)),
    'partners/profile/update': payload => {
      const { partnerId, expectedVersion, ...changes } = partnerOf('partners/profile/update', payload, ['expectedVersion'], ['name', 'jobTitle', 'description', 'avatar', 'soul', 'system'])
      const { system, ...words } = changes
      for (const [key, value] of Object.entries(words)) optionalText(value, key)
      if (system !== undefined) assertLeaves(system)
      if (words.soul?.trim() === '') words.soul = DEFAULT_SOUL
      // How far it may go with a system ability is no part of the versions: alone it makes none.
      const partner = Object.keys(words).length || system === undefined ? settings.update(partnerId, words, version(expectedVersion)) : registry.get(partnerId)
      return profile(system === undefined ? partner : settings.setSystem(partnerId, system))
    },
    'partners/avatar': payload => settings.avatar(partnerOf('partners/avatar', payload).partnerId),
    'partners/avatar/upload': async payload => {
      const { partnerId, expectedVersion, mediaType, data } = partnerOf('partners/avatar/upload', payload, ['expectedVersion', 'mediaType', 'data'])
      return profile(await settings.uploadAvatar(partnerId, { mediaType: text(mediaType, 'mediaType '), data: text(data, 'data ') }, version(expectedVersion)))
    },
    'partners/memory': payload => settings.memory(partnerOf('partners/memory', payload).partnerId),
    'partners/memory/update': payload => {
      const { partnerId, filename, title, body, expectedUpdatedAt } = partnerOf('partners/memory/update', payload, ['filename', 'expectedUpdatedAt'], ['title', 'body'])
      return { entry: settings.updateMemory(partnerId, text(filename, 'filename '), { title: optionalText(title, '标题'), body: optionalText(body, '正文') }, text(expectedUpdatedAt, 'expectedUpdatedAt ')) }
    },
    'partners/memory/remove': payload => {
      const { partnerId, filename, expectedUpdatedAt } = partnerOf('partners/memory/remove', payload, ['filename', 'expectedUpdatedAt'])
      settings.removeMemory(partnerId, text(filename, 'filename '), text(expectedUpdatedAt, 'expectedUpdatedAt '))
      return settings.memory(partnerId)
    },
    'partners/memory/enabled': payload => {
      const { partnerId, enabled } = partnerOf('partners/memory/enabled', payload, ['enabled'])
      return settings.setMemoryEnabled(partnerId, flag(enabled, 'enabled '))
    },
    // What the user says of themself, shared by every partner and task.
    'partners/user': payload => {
      fields('partners/user', payload, [])
      return aboutUser()
    },
    'partners/user/set': payload => {
      registry.user.update(fields('partners/user/set', payload, [], ['name', 'about']))
      return aboutUser()
    },
    // The prompts the app brought (prompts/shipped.js). A null text goes back to the app's own.
    'partners/prompts': payload => {
      fields('partners/prompts', payload, [])
      return { prompts: prompts.list() }
    },
    'partners/prompts/set': payload => {
      const { id, text: value } = fields('partners/prompts/set', payload, ['id', 'text'])
      prompts.set(text(id, 'id '), value)
      conductor.refreshPartners()
      return { prompts: prompts.list() }
    },
    // What Vora understood of the user from their conversations (profile-study.js).
    'partners/user/learned/enabled': payload => {
      registry.learned.setEnabled(flag(fields('partners/user/learned/enabled', payload, ['enabled']).enabled, 'enabled '))
      return aboutUser()
    },
    'partners/user/learned/set': payload => {
      const { id, text: value } = fields('partners/user/learned/set', payload, ['id', 'text'])
      registry.learned.correct(text(id, 'id '), value)
      return aboutUser()
    },
    'partners/user/learned/remove': payload => {
      registry.learned.remove(text(fields('partners/user/learned/remove', payload, ['id']).id, 'id '))
      return aboutUser()
    },
    'partners/model': payload => settings.model(maybeChatOf('partners/model', payload).chatId),
    'partners/model/describe': payload => {
      const { chatId, engine, provider, model } = maybeChatOf('partners/model/describe', payload, ['provider', 'model'], ['engine'])
      return settings.describeModel(chatId, { ...(engine === undefined ? {} : { engine: text(engine, 'engine ') }), provider: text(provider, 'provider '), model: text(model, 'model ') })
    },
    'partners/model/set': payload => {
      const { chatId, engine, provider, model, reasoningEffort } = chatOf('partners/model/set', payload, ['provider', 'model'], ['engine', 'reasoningEffort'])
      return settings.setModel(chatId, { ...(engine === undefined ? {} : { engine: text(engine, 'engine ') }), provider: text(provider, 'provider '), model: text(model, 'model '), ...(reasoningEffort === undefined ? {} : { reasoningEffort: text(reasoningEffort, 'reasoningEffort ') }) })
    },
    'partners/permission/set': payload => {
      const { chatId, mode } = chatOf('partners/permission/set', payload, ['mode'])
      return settings.setPermission(chatId, text(mode, 'mode '))
    },
    'partners/model/favorite': payload => {
      const { engine, provider, model, favorite } = fields('partners/model/favorite', payload, ['engine', 'provider', 'model', 'favorite'])
      return settings.setFavorite({ engine: text(engine, 'engine '), provider: text(provider, 'provider '), model: text(model, 'model ') }, flag(favorite, 'favorite '))
    },
    // The engines every partner shares: no partner is named.
    'partners/engines': payload => { fields('partners/engines', payload, []); return engines.status() },
    'partners/engines/codex/disconnect': payload => { fields('partners/engines/codex/disconnect', payload, []); return engines.disconnectCodex() },
    'partners/engines/codex/restore': payload => { fields('partners/engines/codex/restore', payload, []); return engines.restoreCodex() },
    'partners/engines/codex/open-app': payload => { fields('partners/engines/codex/open-app', payload, []); return engines.openCodexApp() },
    ...Object.assign({}, ...PROGRAMS.map(programHandlers)),
    ...Object.fromEntries(Object.entries(programHandlers('pi')).filter(([endpoint]) => PI_ENDPOINTS.includes(endpoint))),
    'partners/engines/codex/own-config': payload => {
      const { enabled } = fields('partners/engines/codex/own-config', payload, ['enabled'])
      return engines.setCodexOwnConfig(flag(enabled, 'enabled '))
    },
    'partners/quick-model': payload => settings.quickModel(partnerOf('partners/quick-model', payload).partnerId),
    'partners/quick-model/set': payload => {
      const { partnerId, enabled, route } = partnerOf('partners/quick-model/set', payload, [], ['enabled', 'route'])
      if (enabled !== undefined) flag(enabled, 'enabled ')
      if (route !== undefined) {
        const { reasoningEffort, ...model } = fields('partners/quick-model/set', route, ['engine', 'provider', 'model'], ['reasoningEffort'])
        for (const [key, value] of Object.entries(model)) text(value, `${key} `)
        if (reasoningEffort !== undefined && reasoningEffort !== null) text(reasoningEffort, 'reasoningEffort ')
      }
      return settings.setQuickModel(partnerId, { enabled, route })
    },
    'partners/work-mode/set': payload => {
      const { partnerId, preset } = partnerOf('partners/work-mode/set', payload, ['preset'])
      return settings.setWorkMode(partnerId, text(preset, 'preset '))
    },
    // Without a partner: what one that does not exist yet can be given, everything on.
    'partners/apps': payload => {
      const { partnerId } = fields('partners/apps', payload, [], ['partnerId'])
      return { apps: settings.apps(partnerId) }
    },
    'partners/apps/set': payload => {
      const { partnerId, apps, enabled } = partnerOf('partners/apps/set', payload, ['apps', 'enabled'])
      return { apps: settings.setApps(partnerId, texts(apps, 'apps'), flag(enabled, 'enabled ')) }
    },
    'partners/connectors': payload => {
      const { partnerId } = fields('partners/connectors', payload, [], ['partnerId'])
      return { connectors: settings.connectors(partnerId) }
    },
    'partners/connectors/set': payload => {
      const { partnerId, connectors, enabled } = partnerOf('partners/connectors/set', payload, ['connectors', 'enabled'])
      return { connectors: settings.setConnectors(partnerId, texts(connectors, 'connectors'), flag(enabled, 'enabled ')) }
    },
    'partners/skills': async payload => {
      const { chatId, engine } = maybeChatOf('partners/skills', payload, [], ['engine'])
      return { skills: chatId === undefined ? await settings.newSkills(text(engine, 'engine ')) : await settings.skills(chatId) }
    },
    'partners/skills/set': async payload => {
      const { partnerId, names, enabled } = partnerOf('partners/skills/set', payload, ['names', 'enabled'])
      return { skills: await settings.setSkills(partnerId, texts(names, 'names'), flag(enabled, 'enabled ')) }
    },
    'partners/skills/remove': async payload => {
      const { partnerId, name } = partnerOf('partners/skills/remove', payload, ['name'])
      return { skills: await settings.removeSkill(partnerId, text(name, 'name ')) }
    },
    'partners/history/search': payload => {
      const { partnerId, query } = partnerOf('partners/history/search', payload, ['query'])
      return {
        hits: settings.searchHistory(partnerId, text(query, '检索词')).map(message => ({
          id: message.id, sessionId: message.sessionId, sessionRole: message.linkRole, role: message.role, createdAt: message.createdAt, text: message.content.text ?? '',
        })),
      }
    },
    'partners/folder': payload => settings.folder(partnerOf('partners/folder', payload).partnerId),
    'partners/folder/open': payload => settings.openFolder(partnerOf('partners/folder/open', payload).partnerId),
    'partners/folders': payload => ({ folders: settings.folders(chatOf('partners/folders', payload).chatId) }),
    'partners/projects/set': async payload => {
      const { partnerId, projectId, linked } = partnerOf('partners/projects/set', payload, ['projectId', 'linked'])
      await settings.setProject(partnerId, text(projectId, 'projectId '), flag(linked, 'linked '))
      return {}
    },
    'partners/folders/files': payload => settings.folderFiles(chatOf('partners/folders/files', payload).chatId),
    'partners/pause': async payload => {
      const { partnerId, paused } = partnerOf('partners/pause', payload, ['paused'])
      return profile(await settings.setPaused(partnerId, flag(paused, 'paused ')))
    },
    'partners/hide': payload => {
      const { partnerId, hidden } = partnerOf('partners/hide', payload, ['hidden'])
      return profile(settings.setHidden(partnerId, flag(hidden, 'hidden ')))
    },
    'partners/pin': payload => {
      const { partnerId, pinned } = partnerOf('partners/pin', payload, ['pinned'])
      return profile(settings.setPinned(partnerId, flag(pinned, 'pinned ')))
    },
    'partners/delete': async payload => {
      await settings.remove(partnerOf('partners/delete', payload).partnerId)
      return {}
    },
  }

  if (groups) Object.assign(handlers, groupHandlers({ groups, conductor, settings, conversations }), scheduleHandlers({ schedules: groups.schedules }))

  return async (endpoint, payload, signal) => {
    const result = await handlers[endpoint](payload, signal)
    if (PLACES_CHANGED.has(endpoint)) groups?.schedules.lookSoon()
    return result
  }
}
