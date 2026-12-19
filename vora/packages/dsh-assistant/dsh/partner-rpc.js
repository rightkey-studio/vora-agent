import { PartnerError } from '../core/partners/errors.js'

// The chat's Connection RPC endpoints. Everything the browser shows comes from
// the partner store and the conductor; live events reach it by long polling
// `partners/events`, since Connection RPC is unary. A chat is a partner's or a
// task's (conductor.js): the endpoints of the conversation and of what its
// composer reads and changes name it by `chatId`; those of a partner's
// profile, memory and roster by `partnerId`; `tasks/*` list, start, rename and
// delete tasks.
const PAGE_SIZE = 200
const CHAT_ENDPOINTS = ['partners/list', 'partners/chat', 'partners/events', 'partners/send', 'partners/interrupt', 'partners/queue/hold', 'partners/queue/release', 'partners/queue/edit', 'partners/queue/remove', 'partners/queue/resume', 'partners/respond', 'partners/attachment', 'partners/suggestion', 'partners/compact']
const TASK_ENDPOINTS = ['tasks/list', 'tasks/draft', 'tasks/rename', 'tasks/delete']
const SETTINGS_ENDPOINTS = ['partners/create', 'partners/profile', 'partners/profile/update', 'partners/avatar', 'partners/avatar/upload', 'partners/memory', 'partners/memory/update', 'partners/memory/remove', 'partners/memory/enabled', 'partners/memory/user',
  'partners/model', 'partners/model/describe', 'partners/model/set', 'partners/model/favorite', 'partners/permission/set', 'partners/work-mode/set', 'partners/auxiliary-model', 'partners/auxiliary-model/set', 'partners/tools', 'partners/skills', 'partners/skills/set', 'partners/skills/remove', 'partners/projects', 'partners/projects/set', 'partners/projects/pick', 'partners/projects/files',
  'partners/history/search', 'partners/folder', 'partners/folder/open',
  'partners/engines', 'partners/engines/codex/disconnect', 'partners/engines/codex/restore', 'partners/engines/codex/open-app', 'partners/engines/codex/own-config', 'partners/engines/antigravity', 'partners/engines/antigravity/start', 'partners/engines/antigravity/cancel',
  'partners/pause', 'partners/hide', 'partners/pin', 'partners/delete']
const ENDPOINTS = new Set([...CHAT_ENDPOINTS, ...TASK_ENDPOINTS, ...SETTINGS_ENDPOINTS])
// A task's title is taken from the user's first words until it has one.
const AUTO_TITLE_LENGTH = 40

export const isPartnerEndpoint = endpoint => ENDPOINTS.has(endpoint)

function fields(endpoint, payload, required, optional = []) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) throw new PartnerError('bad-request', `${endpoint} 的参数必须是对象`)
  for (const key of Object.keys(payload)) if (!required.includes(key) && !optional.includes(key)) throw new PartnerError('bad-request', `${endpoint} 不接受参数 ${key}`)
  for (const key of required) if (!Object.hasOwn(payload, key)) throw new PartnerError('bad-request', `${endpoint} 缺少参数 ${key}`)
  return payload
}

const text = (value, label) => {
  if (typeof value !== 'string' || !value) throw new PartnerError('bad-request', `${label}必须是非空文字`)
  return value
}

const flag = (value, label) => {
  if (typeof value !== 'boolean') throw new PartnerError('bad-request', `${label}必须是布尔值`)
  return value
}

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
  return { role: message.role, text: message.content.text ?? '', images: message.content.images?.length ?? 0, files: message.content.files?.length ?? 0, createdAt: message.createdAt }
}

export function createPartnerRpc({ registry, conductor, feed, settings, suggestions, engines }) {
  function summary(partner) {
    const session = partner.canonicalSessionId ? registry.session(partner.canonicalSessionId) : null
    return {
      id: partner.id, kind: partner.kind, name: partner.name, description: partner.description, avatar: partner.avatar,
      status: partner.status, pinnedAt: partner.pinnedAt, hidden: partner.hiddenAt !== null, running: conductor.activity(partner.id).running,
      engine: conductor.engineStatus(partner.id),
      updatedAt: session?.updatedAt ?? partner.updatedAt, preview: preview(session && registry.lastConversationMessage(session.id)),
    }
  }

  // A task as the sidebar and the chat show it: a dialogue has no project.
  function taskSummary(session) {
    return {
      id: session.id, kind: session.taskKind, title: session.title, project: session.taskKind === 'project' ? { name: settings.projectName(session.workingDir), path: session.workingDir } : null,
      running: conductor.activity(session.id).running, engine: conductor.engineStatus(session.id),
      updatedAt: session.updatedAt, preview: preview(registry.lastConversationMessage(session.id)),
    }
  }

  // The profile the settings edit, with the version an edit must name.
  function profile(partner) {
    return { ...summary(partner), version: partner.version, soul: settings.profile(partner.id).soul }
  }

  const partnerOf = (endpoint, payload, required = [], optional = []) => fields(endpoint, payload, ['partnerId', ...required], optional)
  const chatOf = (endpoint, payload, required = [], optional = []) => fields(endpoint, payload, ['chatId', ...required], optional)
  const taskOf = (endpoint, payload, required = []) => fields(endpoint, payload, ['sessionId', ...required])

  // The first line of the user's first words names a task that has no title yet.
  function titleFromFirstWords(chatId, words) {
    if (!registry.isTask(chatId) || registry.task(chatId).title) return
    const line = words.trim().split('\n')[0] ?? ''
    if (line) registry.renameTask(chatId, [...line].length > AUTO_TITLE_LENGTH ? `${[...line].slice(0, AUTO_TITLE_LENGTH).join('')}…` : line)
  }

  const handlers = {
    // Hidden partners stay out of the roster.
    'partners/list': payload => {
      fields('partners/list', payload, [])
      return { partners: registry.list().map(summary), hidden: registry.hidden().map(summary) }
    },
    // The cursor is read before the store, in the same tick, so no event falls between the two.
    'partners/chat': payload => {
      const { chatId, beforeSeq } = chatOf('partners/chat', payload, [], ['beforeSeq'])
      if (beforeSeq !== undefined) {
        if (!Number.isSafeInteger(beforeSeq) || beforeSeq < 1) throw new PartnerError('bad-request', 'beforeSeq 必须是正整数')
        return registry.messagePage(conductor.sessionIdOf(chatId), { beforeSeq, limit: PAGE_SIZE })
      }
      const subject = registry.isTask(chatId) ? { task: taskSummary(registry.task(chatId)) } : { partner: summary(registry.get(chatId)) }
      const live = feed.watch(chatId)
      const sessionId = conductor.sessionIdOf(chatId)
      return {
        ...subject, ...registry.messagePage(sessionId, { limit: PAGE_SIZE }), queue: registry.queue(sessionId),
        interactions: conductor.pendingInteractions(chatId), ...live,
      }
    },
    'partners/events': (payload, signal) => {
      const { chatId, cursor } = chatOf('partners/events', payload, ['cursor'])
      conductor.chat(chatId)
      return feed.wait(chatId, cursor, signal)
    },
    'partners/send': async payload => {
      const { chatId, clientId, text: words = '', images = [], files = [], quote = null, timeZone } = chatOf('partners/send', payload, ['clientId'], ['text', 'images', 'files', 'quote', 'timeZone'])
      const sent = await conductor.send(chatId, { clientId: text(clientId, 'clientId '), text: words, images, files, quote, timeZone })
      if (typeof words === 'string') titleFromFirstWords(chatId, words)
      return sent
    },
    'partners/interrupt': payload => conductor.interrupt(chatOf('partners/interrupt', payload).chatId),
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
    'partners/queue/resume': payload => conductor.resumeQueue(chatOf('partners/queue/resume', payload).chatId),
    'partners/respond': payload => {
      const { chatId, interactionId, answer } = chatOf('partners/respond', payload, ['interactionId', 'answer'])
      conductor.respond(chatId, text(interactionId, 'interactionId '), answer)
      return {}
    },
    'partners/attachment': payload => {
      const { chatId, id, mediaType } = chatOf('partners/attachment', payload, ['id', 'mediaType'])
      return { data: conductor.chat(chatId).attachments().read({ id, mediaType }) }
    },
    'partners/compact': payload => conductor.compact(chatOf('partners/compact', payload).chatId),
    // The thinking suggestion for the chat's last completed turn, generated on the first ask.
    'partners/suggestion': payload => suggestions.suggest(chatOf('partners/suggestion', payload).chatId),
    'tasks/list': payload => {
      fields('tasks/list', payload, [])
      return { tasks: registry.tasks().map(taskSummary) }
    },
    // The new conversation's draft: a dialogue, or a task in one of the host's registered projects; the one already
    // there, else a new task on the default engine. It is listed once the user writes to it. `engine` moves the draft
    // to that engine's default model, as choosing one of its models in the picker would. A draft nobody chose a model
    // or an engine for moves off an engine that cannot route its default model, to the first one that can.
    'tasks/draft': async payload => {
      const { workingDir = null, engine } = fields('tasks/draft', payload, [], ['workingDir', 'engine'])
      if (workingDir !== null) {
        text(workingDir, '工作目录')
        if (!conductor.projects.list().some(project => project.path === workingDir)) throw new PartnerError('not-found', '这个项目没有登记')
      }
      const kind = workingDir === null ? 'dialogue' : 'project'
      const { engine: defaultEngine, preset } = conductor.defaultRoute
      const draft = registry.taskDraft({ kind, workingDir }) ?? registry.createTask({ kind, workingDir, route: { engine: defaultEngine, ...(preset ? { preset } : {}) } })
      const target = engine !== undefined ? text(engine, 'engine ') : draft.route.model ? draft.route.engine : await settings.startEngine(draft.route.engine)
      if (target !== draft.route.engine) await conductor.changeRoute(draft.id, { engine: target })
      return taskSummary(registry.task(draft.id))
    },
    'tasks/rename': payload => {
      const { sessionId, title } = taskOf('tasks/rename', payload, ['title'])
      return taskSummary(registry.renameTask(text(sessionId, 'sessionId '), optionalText(title, '标题')))
    },
    // Its live engine session ends first; each engine keeps its own copy of the native session.
    'tasks/delete': async payload => {
      const { sessionId } = taskOf('tasks/delete', payload)
      registry.task(text(sessionId, 'sessionId '))
      await conductor.release(sessionId)
      registry.deleteTask(sessionId)
      return {}
    },
    'partners/create': payload => {
      const { name, avatar } = fields('partners/create', payload, ['name'], ['avatar'])
      return summary(settings.create({ name: text(name, '名字'), ...(avatar === undefined ? {} : { avatar: optionalText(avatar, '头像') }) }))
    },
    'partners/profile': payload => profile(registry.get(partnerOf('partners/profile', payload).partnerId)),
    'partners/profile/update': payload => {
      const { partnerId, expectedVersion, ...changes } = partnerOf('partners/profile/update', payload, ['expectedVersion'], ['name', 'description', 'avatar', 'soul'])
      for (const [key, value] of Object.entries(changes)) optionalText(value, key)
      return profile(settings.update(partnerId, changes, version(expectedVersion)))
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
    'partners/memory/user': payload => {
      const { partnerId, text: words } = partnerOf('partners/memory/user', payload, ['text'])
      return settings.setUser(partnerId, words)
    },
    'partners/model': payload => settings.model(chatOf('partners/model', payload).chatId),
    'partners/model/describe': payload => {
      const { chatId, engine, provider, model } = chatOf('partners/model/describe', payload, ['provider', 'model'], ['engine'])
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
    'partners/engines/antigravity': payload => { fields('partners/engines/antigravity', payload, []); return engines.antigravityStatus() },
    'partners/engines/antigravity/start': payload => {
      const { task } = fields('partners/engines/antigravity/start', payload, ['task'])
      return engines.startAntigravityTask(text(task, 'task '))
    },
    'partners/engines/antigravity/cancel': payload => { fields('partners/engines/antigravity/cancel', payload, []); return engines.cancelAntigravityTask() },
    'partners/engines/codex/own-config': payload => {
      const { enabled } = fields('partners/engines/codex/own-config', payload, ['enabled'])
      return engines.setCodexOwnConfig(flag(enabled, 'enabled '))
    },
    'partners/auxiliary-model': payload => settings.auxiliaryModel(partnerOf('partners/auxiliary-model', payload).partnerId),
    'partners/auxiliary-model/set': payload => {
      const { partnerId, provider, model } = partnerOf('partners/auxiliary-model/set', payload, ['provider', 'model'])
      return settings.setAuxiliaryModel(partnerId, { provider: text(provider, '来源'), model: text(model, '模型') })
    },
    'partners/work-mode/set': payload => {
      const { partnerId, preset } = partnerOf('partners/work-mode/set', payload, ['preset'])
      return settings.setWorkMode(partnerId, text(preset, 'preset '))
    },
    'partners/tools': async payload => settings.tools(partnerOf('partners/tools', payload).partnerId),
    'partners/skills': async payload => ({ skills: await settings.skills(chatOf('partners/skills', payload).chatId) }),
    'partners/skills/set': async payload => {
      const { partnerId, name, enabled } = partnerOf('partners/skills/set', payload, ['name', 'enabled'])
      return { skills: await settings.setSkill(partnerId, text(name, 'name '), flag(enabled, 'enabled ')) }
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
    'partners/projects': payload => ({ projects: settings.projects(chatOf('partners/projects', payload).chatId) }),
    // A folder chosen on this computer: registered as a DSH project if it is not one yet, then linked.
    'partners/projects/pick': async (payload, signal) => ({ projects: await settings.pickProject(partnerOf('partners/projects/pick', payload).partnerId, signal) }),
    'partners/projects/set': payload => {
      const { partnerId, path, linked } = partnerOf('partners/projects/set', payload, ['path', 'linked'])
      return { projects: settings.setProject(partnerId, text(path, 'path '), flag(linked, 'linked ')) }
    },
    'partners/projects/files': payload => settings.projectFiles(chatOf('partners/projects/files', payload).chatId),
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

  return async (endpoint, payload, signal) => handlers[endpoint](payload, signal)
}
