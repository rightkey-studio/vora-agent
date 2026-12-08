import { PartnerError } from '../core/partners/errors.js'

// The partner chat's Connection RPC endpoints. Everything the browser shows
// comes from the partner store and the conductor; live events reach it by
// long polling `partners/events`, since Connection RPC is unary.
const PAGE_SIZE = 200
const CHAT_ENDPOINTS = ['partners/list', 'partners/chat', 'partners/events', 'partners/send', 'partners/interrupt', 'partners/queue/hold', 'partners/queue/release', 'partners/queue/edit', 'partners/queue/remove', 'partners/queue/resume', 'partners/respond', 'partners/attachment', 'partners/suggestion', 'partners/compact']
const SETTINGS_ENDPOINTS = ['partners/create', 'partners/profile', 'partners/profile/update', 'partners/avatar', 'partners/avatar/upload', 'partners/memory', 'partners/memory/update', 'partners/memory/remove', 'partners/memory/enabled', 'partners/memory/user',
  'partners/model', 'partners/model/describe', 'partners/model/set', 'partners/model/favorite', 'partners/work-mode/set', 'partners/auxiliary-model', 'partners/auxiliary-model/set', 'partners/tools', 'partners/skills', 'partners/skills/set', 'partners/skills/remove', 'partners/projects', 'partners/projects/set', 'partners/projects/pick', 'partners/projects/files',
  'partners/history/search', 'partners/folder', 'partners/folder/open',
  'partners/engines', 'partners/engines/codex/disconnect', 'partners/engines/codex/restore', 'partners/engines/codex/open-app', 'partners/engines/codex/own-config',
  'partners/pause', 'partners/hide', 'partners/pin', 'partners/delete']
const ENDPOINTS = new Set([...CHAT_ENDPOINTS, ...SETTINGS_ENDPOINTS])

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

/**
 * @param {{ retiredSessionIds?: () => Promise<string[]> }} [options] - DSH
 *   Sessions of the retired Assistant Main, hidden from engine UIs with the partners' own.
 */
export function createPartnerRpc({ registry, conductor, feed, settings, suggestions, engines }, { retiredSessionIds = async () => [] } = {}) {
  function summary(partner) {
    const session = partner.canonicalSessionId ? registry.session(partner.canonicalSessionId) : null
    return {
      id: partner.id, kind: partner.kind, name: partner.name, description: partner.description, avatar: partner.avatar,
      status: partner.status, pinnedAt: partner.pinnedAt, hidden: partner.hiddenAt !== null, running: conductor.activity(partner.id).running,
      engine: conductor.engineStatus(partner.id),
      updatedAt: session?.updatedAt ?? partner.updatedAt, preview: preview(session && registry.lastConversationMessage(session.id)),
    }
  }

  // The profile the settings edit, with the version an edit must name.
  function profile(partner) {
    return { ...summary(partner), version: partner.version, soul: settings.profile(partner.id).soul }
  }

  const partnerOf = (endpoint, payload, required = [], optional = []) => fields(endpoint, payload, ['partnerId', ...required], optional)

  function canonical(partnerId) {
    const sessionId = registry.get(partnerId).canonicalSessionId
    if (!sessionId) throw new PartnerError('not-found', '伙伴没有主任务')
    return sessionId
  }

  const handlers = {
    // Hidden partners stay out of the roster; their engine sessions are hidden from engine UIs all the same.
    'partners/list': async payload => {
      fields('partners/list', payload, [])
      const engineSessionIds = [...new Set([...registry.engineSessionIds().map(row => row.engineSessionId), ...await retiredSessionIds()])]
      return { partners: registry.list().map(summary), hidden: registry.hidden().map(summary), engineSessionIds }
    },
    // The cursor is read before the store, in the same tick, so no event falls between the two.
    'partners/chat': payload => {
      const { partnerId, beforeSeq } = fields('partners/chat', payload, ['partnerId'], ['beforeSeq'])
      if (beforeSeq !== undefined) {
        if (!Number.isSafeInteger(beforeSeq) || beforeSeq < 1) throw new PartnerError('bad-request', 'beforeSeq 必须是正整数')
        return registry.messagePage(canonical(partnerId), { beforeSeq, limit: PAGE_SIZE })
      }
      const partner = registry.get(partnerId)
      const live = feed.watch(partnerId)
      const sessionId = canonical(partnerId)
      return {
        partner: summary(partner), ...registry.messagePage(sessionId, { limit: PAGE_SIZE }), queue: registry.queue(sessionId),
        interactions: conductor.pendingInteractions(partnerId), ...live,
      }
    },
    'partners/events': (payload, signal) => {
      const { partnerId, cursor } = fields('partners/events', payload, ['partnerId', 'cursor'])
      registry.get(partnerId)
      return feed.wait(partnerId, cursor, signal)
    },
    'partners/send': async payload => {
      const { partnerId, clientId, text: words = '', images = [], files = [], quote = null, timeZone } = fields('partners/send', payload, ['partnerId', 'clientId'], ['text', 'images', 'files', 'quote', 'timeZone'])
      return conductor.send(partnerId, { clientId: text(clientId, 'clientId '), text: words, images, files, quote, timeZone })
    },
    'partners/interrupt': payload => conductor.interrupt(fields('partners/interrupt', payload, ['partnerId']).partnerId),
    'partners/queue/hold': payload => {
      const { partnerId, inputId } = fields('partners/queue/hold', payload, ['partnerId', 'inputId'])
      return conductor.holdQueued(partnerId, text(inputId, 'inputId '))
    },
    'partners/queue/release': payload => {
      const { partnerId, inputId } = fields('partners/queue/release', payload, ['partnerId', 'inputId'])
      return conductor.releaseQueued(partnerId, text(inputId, 'inputId '))
    },
    'partners/queue/edit': payload => {
      const { partnerId, inputId, text: words = '', images = [], files = [], quote = null } = fields('partners/queue/edit', payload, ['partnerId', 'inputId'], ['text', 'images', 'files', 'quote'])
      return conductor.editQueued(partnerId, text(inputId, 'inputId '), { text: words, images, files, quote })
    },
    'partners/queue/remove': payload => {
      const { partnerId, inputId } = fields('partners/queue/remove', payload, ['partnerId', 'inputId'])
      return conductor.removeQueued(partnerId, text(inputId, 'inputId '))
    },
    'partners/queue/resume': payload => conductor.resumeQueue(fields('partners/queue/resume', payload, ['partnerId']).partnerId),
    'partners/respond': payload => {
      const { partnerId, interactionId, answer } = fields('partners/respond', payload, ['partnerId', 'interactionId', 'answer'])
      conductor.respond(partnerId, text(interactionId, 'interactionId '), answer)
      return {}
    },
    'partners/attachment': payload => {
      const { partnerId, id, mediaType } = fields('partners/attachment', payload, ['partnerId', 'id', 'mediaType'])
      return { data: registry.home(partnerId).attachments.read({ id, mediaType }) }
    },
    'partners/compact': payload => conductor.compact(partnerOf('partners/compact', payload).partnerId),
    // The thinking suggestion for the partner's last completed turn, generated on the first ask.
    'partners/suggestion': payload => suggestions.suggest(partnerOf('partners/suggestion', payload).partnerId),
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
    'partners/model': payload => settings.model(partnerOf('partners/model', payload).partnerId),
    'partners/model/describe': payload => {
      const { partnerId, engine, provider, model } = partnerOf('partners/model/describe', payload, ['provider', 'model'], ['engine'])
      return settings.describeModel(partnerId, { ...(engine === undefined ? {} : { engine: text(engine, 'engine ') }), provider: text(provider, 'provider '), model: text(model, 'model ') })
    },
    'partners/model/set': payload => {
      const { partnerId, engine, provider, model, reasoningEffort } = partnerOf('partners/model/set', payload, ['provider', 'model'], ['engine', 'reasoningEffort'])
      return settings.setModel(partnerId, { ...(engine === undefined ? {} : { engine: text(engine, 'engine ') }), provider: text(provider, 'provider '), model: text(model, 'model '), ...(reasoningEffort === undefined ? {} : { reasoningEffort: text(reasoningEffort, 'reasoningEffort ') }) })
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
    'partners/skills': async payload => ({ skills: await settings.skills(partnerOf('partners/skills', payload).partnerId) }),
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
    'partners/projects': payload => ({ projects: settings.projects(partnerOf('partners/projects', payload).partnerId) }),
    // A folder chosen on this computer: registered as a DSH project if it is not one yet, then linked.
    'partners/projects/pick': async (payload, signal) => ({ projects: await settings.pickProject(partnerOf('partners/projects/pick', payload).partnerId, signal) }),
    'partners/projects/set': payload => {
      const { partnerId, path, linked } = partnerOf('partners/projects/set', payload, ['path', 'linked'])
      return { projects: settings.setProject(partnerId, text(path, 'path '), flag(linked, 'linked ')) }
    },
    'partners/projects/files': payload => settings.projectFiles(partnerOf('partners/projects/files', payload).partnerId),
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
