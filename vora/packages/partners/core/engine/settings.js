import { AVATAR_MAX_BYTES, AVATAR_SOURCE_MAX_BYTES } from '../partners/avatars.js'
import { PartnerError } from '../partners/errors.js'
import { assertLeaves } from '../partners/abilities.js'
import { spawn } from 'node:child_process'
import { basename } from 'node:path'
import { disabledApps, disabledConnectors, disabledSkills, memoryEnabled, partnerSpeaker, quickModel, withApp, withConnector, withMemory, withPartnerSpeaker, withPrimaryRoute, withQuickModel, withSkill } from './capabilities.js'
import { PERMISSION_ASK, PERMISSION_MODES, permissionOf } from './permissions.js'
import { DEFAULT_SPEAKER } from './spoken.js'
import { listFolderFiles } from './folder-files.js'

const folderBase = folder => (/[\\/]$/.test(folder) ? folder : `${folder}/`)

// What the partner settings change, each through the owner of the data: the
// registry for the profile and its versions and for linked projects, the
// partner home for memories, avatars and skills, the conductor for what a live
// session must notice and for the folders the host registered. What the composer reads
// and changes (model, skills, project files) is a chat's (conductor.js): a
// partner's, or a task's, which works in one project or in its dialogue directory.
export class PartnerSettings {
  /**
   * @param {object} options
   * @param {import('../partners/registry.js').PartnerRegistry} options.registry
   * @param {import('./conductor.js').PartnerConductor} options.conductor
   * @param {() => { engine: string, id: string, name: string, code: string, message: string }[]} [options.absentEngines] -
   *   the engines the host knows but cannot run now, each as a catalog failure with the reason in
   *   words for the user; the host may look for them again first.
   * @param {import('./model-picks.js').ModelPicks} options.picks - the starred and recently chosen models, shared by every partner.
   * @param {import('./default-model.js').DefaultModelChoice} options.defaultChoice - the model the user chose in the settings, for what has none of its own.
   * @param {import('./last-choice.js').LastChoice} options.lastChoice - what the user last chose in a conversation, for the next new one.
   * @param {((image: { mediaType: string, data: string }) => Promise<{ mediaType: string, data: string }>) | null} [options.fitImage] -
   *   re-encodes a picture smaller for the host; without it a picture over the avatar limit is refused.
   */
  constructor({ registry, conductor, picks, defaultChoice, lastChoice, absentEngines = () => [], fitImage = null }) {
    this.registry = registry
    this.conductor = conductor
    this.picks = picks
    this.defaultChoice = defaultChoice
    this.lastChoice = lastChoice
    this.absentEngines = absentEngines
    this.fitImage = fitImage
    conductor.attachSettings(this)
  }

  changed(partnerId) {
    const partner = this.registry.get(partnerId)
    this.conductor.emit(partnerId, { type: 'profile', partner })
    return partner
  }

  /**
   * A new partner with what the user chose for it before it exists; only a name is required.
   * @param {object} choices
   * @param {string} choices.name
   * @param {string} [choices.avatar] - a gallery face; an uploaded picture needs the partner's home first.
   * @param {string} [choices.jobTitle]
   * @param {string} [choices.description] - what the job is responsible for.
   * @param {string} [choices.soul] - its SOUL.md; without it the packaged one.
   * @param {string[]} [choices.projects] - project ids.
   * @param {string[]} [choices.disabledApps] - ids of the Apps it does not get.
   * @param {string[]} [choices.disabledSkills]
   * @param {string[]} [choices.disabledConnectors] - ids of the connectors it does not get.
   * @param {{ engine: string, provider: string, model: string, reasoningEffort?: string, preset?: string }} [choices.model] - with a `preset` where its engine has several ways of working.
   * @param {string} [choices.speaker] - who says its voice messages; without it the voice that goes with its avatar.
   * @param {Record<string, 'off' | 'ask' | 'always'>} [choices.system] - how far it may go with the system abilities; asked first where nothing is said.
   */
  async create({ name, avatar, jobTitle, description, soul, projects, disabledApps: apps = [], disabledSkills: skills = [], disabledConnectors: connectors = [], model, speaker, system }) {
    if (avatar !== undefined && !avatar.startsWith('gallery:')) throw new PartnerError('invalid-avatar', '新建时只能选图库里的头像')
    if (system) assertLeaves(system)
    for (const id of apps) this.assertApp(id)
    for (const id of connectors) this.assertConnector(id)
    let capabilities = {}
    for (const id of apps) capabilities = withApp(capabilities, id, false)
    for (const skill of skills) capabilities = withSkill(capabilities, skill, false)
    for (const id of connectors) capabilities = withConnector(capabilities, id, false)
    if (speaker !== undefined) capabilities = withPartnerSpeaker(capabilities, speaker)
    if (model) {
      const { preset, ...chosen } = model
      if (preset !== undefined && !(await this.conductor.engine(model.engine).workModes()).some(row => row.id === preset)) throw new PartnerError('invalid-route', '这种工作方式当前不可用')
      const { route } = await this.offeredRoute({ ...this.newRoute(model.engine), ...(preset === undefined ? {} : { preset }) }, chosen)
      capabilities = withPrimaryRoute(capabilities, route)
    }
    const { id } = this.make({ name, capabilities, ...(avatar === undefined ? {} : { avatar }), ...(jobTitle === undefined ? {} : { jobTitle }), ...(description === undefined ? {} : { description }), ...(soul === undefined ? {} : { soul }), ...(projects === undefined ? {} : { projects }) }, system)
    return this.changed(id)
  }

  /**
   * Writes a new partner down, for the user's dialog and for a partner the user let make one; `changed` tells of it.
   * It answers at once from its quick model until the user switches that off (2026-12-30).
   * @param {object} profile - as `PartnerRegistry.create` takes it.
   * @param {Record<string, 'off' | 'ask' | 'always'>} [system]
   */
  make(profile, system) {
    const partner = this.registry.create({ ...profile, capabilities: withQuickModel(profile.capabilities ?? {}, { enabled: true }) })
    if (system) this.registry.setSystem(partner.id, system)
    return partner
  }

  // The profile as the settings show it. `version` is what an edit sends back
  // as `expectedVersion`, so an edit made against an older profile is refused.
  profile(partnerId) {
    const partner = this.registry.get(partnerId)
    return { ...partner, soul: this.registry.home(partnerId).readSoul() }
  }

  update(partnerId, changes, expectedVersion) {
    const edits = {}
    for (const key of ['name', 'jobTitle', 'description', 'avatar', 'soul']) if (changes[key] !== undefined) edits[key] = changes[key]
    if (edits.avatar !== undefined && edits.avatar.startsWith('upload:')) throw new PartnerError('invalid-avatar', '上传的头像要经头像上传保存')
    const called = `你叫 ${this.registry.get(partnerId).name}`
    if (edits.name !== undefined && edits.soul === undefined) {
      // A SOUL that opens with the name goes along with it: two names would both be told to the model.
      const soul = this.registry.home(partnerId).readSoul()
      if (soul.startsWith(called)) edits.soul = `你叫 ${edits.name.trim()}${soul.slice(called.length)}`
    }
    this.registry.update(partnerId, edits, { expectedVersion })
    if (edits.avatar !== undefined) this.registry.home(partnerId).avatars.prune(edits.avatar)
    return this.changed(partnerId)
  }

  // A picture over the stored limit (a photo, an image a model generated) is
  // shrunk first, so it becomes the avatar instead of being refused. Nothing says
  // which voice goes with it, so the partner keeps the one it has.
  async uploadAvatar(partnerId, image, expectedVersion) {
    const avatars = this.registry.home(partnerId).avatars, { avatar: before } = this.registry.get(partnerId)
    const avatar = avatars.save(await this.avatarImage(image))
    const held = capabilities => { const speaker = partnerSpeaker(capabilities, before); return speaker === DEFAULT_SPEAKER ? capabilities : { ...capabilities, speaker } }
    try {
      this.registry.update(partnerId, { avatar, capabilities: held }, { expectedVersion })
    } catch (error) {
      avatars.prune(this.registry.get(partnerId).avatar)
      throw error
    }
    avatars.prune(avatar)
    return this.changed(partnerId)
  }

  async avatarImage(image) {
    const bytes = typeof image?.data === 'string' ? Buffer.byteLength(image.data, 'base64') : 0
    if (bytes <= AVATAR_MAX_BYTES || !this.fitImage) return image
    if (bytes > AVATAR_SOURCE_MAX_BYTES) throw new PartnerError('avatar-too-large', `头像图片不能超过 ${AVATAR_SOURCE_MAX_BYTES / 1024 / 1024} MB`)
    return await this.fitImage(image)
  }

  avatar(partnerId) {
    return this.registry.home(partnerId).avatars.read(this.registry.get(partnerId).avatar)
  }

  memory(partnerId) {
    const memory = this.registry.memory(partnerId)
    return { enabled: memoryEnabled(this.registry.capabilities(partnerId)), entries: memory.list() }
  }

  // One profile version per switch, like any other capability change.
  setMemoryEnabled(partnerId, enabled) {
    this.registry.update(partnerId, { capabilities: capabilities => withMemory(capabilities, enabled) })
    this.changed(partnerId)
    return this.memory(partnerId)
  }

  updateMemory(partnerId, filename, { title, body }, expectedUpdatedAt) {
    return this.registry.memory(partnerId).update(filename, { title, body }, expectedUpdatedAt)
  }

  removeMemory(partnerId, filename, expectedUpdatedAt) {
    this.registry.memory(partnerId).remove(filename, expectedUpdatedAt)
  }

  // Every settings page reads and writes the route the next input goes to,
  // as the model picker does: while a switch waits, that is the chosen
  // engine's, so a work mode chosen then is part of the switch.
  engineOf(chatId) {
    const { route } = this.routeView(chatId)
    return { route, engine: this.conductor.engine(route.engine) }
  }

  // The routes the composer shows: the one the next input goes to (an engine
  // switch the user chose waits for it, `pending`), the engine the session
  // runs on now, and the models of every engine, so the partner can move to
  // another one. An engine the host knows but cannot run now is among the
  // catalog's failures with the reason. `picks` are the starred and recently
  // chosen models of every partner. Partners and tasks alike can move to
  // any engine (partners-plan §4.3).
  // Without a chat: the model a new partner starts on, null when no engine has one.
  async model(chatId) {
    if (chatId === undefined) {
      const { current } = await this.defaultModel()
      const [catalog, ...modes] = await Promise.all([this.catalog(current?.engine), ...[...this.conductor.engines.values()].map(engine => engine.workModes().then(rows => rows.map(row => ({ ...row, engine: engine.id, isDefault: row.id === this.newRoute(engine.id).preset })), () => []))])
      return { route: current && { ...this.newRoute(current.engine), ...current }, catalog, workModes: modes.flat(), picks: this.picks.read() }
    }
    await this.conductor.settleStart(chatId)
    const view = this.routeView(chatId)
    const engine = this.conductor.engines.get(view.route.engine)
    const [catalog, workModes, permissionModes] = await Promise.all([this.catalog(view.route.engine), engine ? engine.workModes() : [], this.permissionModes(view.route)])
    return { ...view, catalog, workModes, permissionModes, picks: this.picks.read() }
  }

  // Only a model its engine lists now can be starred; unstarring always works.
  async setFavorite({ engine: engineId, provider, model }, favorite) {
    if (favorite) {
      const catalog = await this.conductor.engine(engineId).catalog()
      if (!catalog.sources.find(row => row.id === provider)?.models.some(row => row.id === model)) throw new PartnerError('invalid-route', '这个模型当前不可用')
    }
    return this.picks.setFavorite({ engine: engineId, provider, model }, favorite)
  }

  routeView(chatId) {
    const session = this.registry.session(this.conductor.sessionIdOf(chatId))
    const current = this.conductor.routeFor(session)
    const route = this.conductor.nextRoute(session)
    return { route, engine: current.engine, pending: route.engine !== current.engine }
  }

  // What each engine lists now; an engine that fails to list is one failure of its own.
  async listing(engine) {
    try { return { engine: engine.id, ...(await engine.catalog()) } } catch (error) {
      return { engine: engine.id, sources: [], fallback: null, failures: [{ id: engine.id, name: engine.id, code: 'unavailable', message: error?.message ?? String(error) }] }
    }
  }

  // Each source names its engine, and the model that engine starts on when it is among its own. `fallback` is that of
  // `engineId`, the engine of the shown route.
  async catalog(engineId) {
    const absent = this.absentEngines()
    const listings = await Promise.all([...this.conductor.engines.values()].map(engine => this.listing(engine)))
    return {
      sources: listings.flatMap(listing => listing.sources.map(source => ({ ...source, engine: listing.engine, ...(listing.fallback?.provider === source.id ? { fallback: listing.fallback.model } : {}) }))),
      fallback: listings.find(listing => listing.engine === engineId)?.fallback ?? null,
      failures: [...listings.flatMap(listing => listing.failures.map(failure => ({ ...failure, engine: listing.engine }))), ...absent],
    }
  }

  // The model whatever has none of its own takes: the one the user chose in the settings while its source lists it, else the first an engine can run now,
  // the default engine asked first and the others only when needed. An engine's own default comes before the rest of its
  // list. `current` is null when no engine has a model. The engine is told, so a session that names no model runs on
  // the same one.
  async defaultModel() {
    const chosen = this.defaultChoice.read()
    const { engines, defaultRoute } = this.conductor
    const first = [chosen?.engine, defaultRoute.engine]
    const order = [...new Set([...first, ...engines.keys()])].filter(id => engines.has(id))
    let current = null
    for (const id of order) {
      const { sources, fallback } = await this.listing(engines.get(id))
      const listed = route => Boolean(route && sources.find(row => row.id === route.provider)?.models.some(row => row.id === route.model))
      const source = sources.find(row => row.models.length)
      const route = chosen?.engine === id && listed(chosen) ? chosen
        : listed(fallback) ? fallback
          : source ? { provider: source.id, model: source.models[0].id } : null
      if (!route) continue
      current = { engine: id, provider: route.provider, model: route.model }
      if (fallback?.provider !== current.provider || fallback?.model !== current.model) await this.adoptDefault(current)
      break
    }
    this.conductor.startEngine = current && current.engine !== defaultRoute.engine ? current.engine : null
    return { chosen, current }
  }

  // Failing to store it leaves the engine on its previous default; the task still starts and says what it runs on.
  async adoptDefault({ engine, provider, model }) {
    try { await this.conductor.engine(engine).setDefaultModel?.({ provider, model }) } catch (error) { this.conductor.report(error, '保存默认模型失败') }
  }

  // Only a model its engine lists now can be chosen. It is also the user's latest choice, so new conversations take it.
  async chooseDefaultModel({ engine, provider, model }) {
    const { sources } = await this.conductor.engine(engine).catalog()
    if (!sources.find(row => row.id === provider)?.models.some(row => row.id === model)) throw new PartnerError('invalid-route', '这个模型当前不可用')
    this.defaultChoice.write({ engine, provider, model })
    this.lastChoice.noteModel({ engine, provider, model })
    return this.defaultModel()
  }

  // A provider's models moved to another engine: the default model and the last choice go along when they are among them,
  // to the same model or, where the other engine has it not, the provider's first there. `current` is the default model
  // from before the move: one the user never chose goes along too, or the next engine's own model would replace it.
  async moveProvider(provider, from, to, current) {
    const { sources } = await this.listing(this.conductor.engine(to))
    const models = sources.find(row => row.id === provider)?.models ?? []
    if (!models.length) return
    const moved = route => ({ engine: to, provider, model: models.some(row => row.id === route.model) ? route.model : models[0].id })
    const isMoving = route => route?.engine === from && route.provider === provider
    const chosen = this.defaultChoice.read() ?? current
    if (isMoving(chosen)) this.defaultChoice.write(moved(chosen))
    const { model: last } = this.lastChoice.read()
    // Another engine names its efforts differently, so the model starts on its own.
    if (isMoving(last)) this.lastChoice.noteModel(moved(last))
  }

  // The route a new conversation starts on: what the user last chose, by name, so a later choice elsewhere leaves it
  // alone. While no engine lists that model, or before the first choice, it names none and follows the default model;
  // the choice is kept, so the next new conversation takes it again once its source is back.
  async startRoute() {
    const { model: chosen } = this.lastChoice.read()
    const engine = chosen && this.conductor.engines.get(chosen.engine)
    const { sources } = engine ? await this.listing(engine) : { sources: [] }
    if (sources.find(row => row.id === chosen?.provider)?.models.some(row => row.id === chosen.model)) {
      const { reasoningEffort, ...model } = chosen
      const route = { ...this.newRoute(engine.id), ...model }
      // An effort the model no longer has gives way to the model's own default.
      const efforts = reasoningEffort ? await engine.describeModel(route).then(({ efforts }) => efforts, () => []) : []
      return this.startPermission(efforts.some(row => row.id === reasoningEffort) ? { ...route, reasoningEffort } : route)
    }
    const { current: fallback } = await this.defaultModel()
    return this.startPermission(this.newRoute(fallback?.engine ?? this.conductor.defaultRoute.engine))
  }

  // A new conversation also asks as much, or as little, as the user last chose, where its engine offers that.
  async startPermission({ permission: _previous, ...route }) {
    const { permission } = this.lastChoice.read()
    if (!permission || permission === PERMISSION_ASK) return route
    const offered = await this.conductor.engines.get(route.engine)?.permissionModes().catch(() => []) ?? []
    return offered.includes(permission) ? { ...route, permission } : route
  }

  // A draft moved to one engine takes the model it starts on by name; that is a choice like any other.
  async engineRoute(chatId, engineId) {
    const { sources, fallback } = await this.listing(this.conductor.engine(engineId))
    const listed = fallback && sources.find(row => row.id === fallback.provider)?.models.some(row => row.id === fallback.model)
    if (!listed) return this.baseRoute(chatId, engineId)
    this.lastChoice.noteModel({ engine: engineId, ...fallback })
    return this.startPermission({ ...this.newRoute(engineId), provider: fallback.provider, model: fallback.model })
  }

  // A conversation nobody has written to yet.
  isDraft(chatId) {
    return this.registry.isTask(chatId) && this.conductor.latestSeq(chatId) === null
  }

  // The engine a model is chosen on: the one named, else that of the route the next input goes to.
  targetEngine(chatId, engineId) {
    return this.conductor.engine(engineId ?? this.routeView(chatId).route.engine)
  }

  // Without a chat, for a new partner, the engine is named.
  async describeModel(chatId, { engine: engineId, provider, model }) {
    const engine = chatId === undefined ? this.conductor.engine(engineId) : this.targetEngine(chatId, engineId)
    const base = chatId === undefined ? this.newRoute(engine.id) : this.baseRoute(chatId, engine.id)
    return engine.describeModel({ ...base, provider, model })
  }

  // What a route on `engineId` keeps of the partner's: on the engine the
  // session runs on, the session's own route, so choosing it again while a
  // switch waits only cancels the switch (Cindy's same-engine no-op) and the
  // work mode stays; on the engine a waiting switch goes to, that switch's
  // route; else what a new conversation starts with.
  baseRoute(chatId, engineId) {
    const session = this.registry.session(this.conductor.sessionIdOf(chatId))
    for (const route of [this.conductor.routeFor(session), this.conductor.nextRoute(session)]) if (route.engine === engineId) return route
    return this.newRoute(engineId)
  }

  // The conductor's default work mode when it is the default engine's, else nothing beyond the engine.
  newRoute(engineId) {
    const { defaultRoute } = this.conductor
    return defaultRoute.engine === engineId && defaultRoute.preset ? { engine: engineId, preset: defaultRoute.preset } : { engine: engineId }
  }

  // Only a model its engine lists now is taken, and only an effort the model has.
  async offeredRoute(base, { provider, model, reasoningEffort }) {
    const engine = this.conductor.engine(base.engine)
    const { sources, fallback } = await engine.catalog()
    const entry = sources.find(row => row.id === provider)?.models.find(row => row.id === model)
    if (!entry) throw new PartnerError('invalid-route', '这个模型当前不可用')
    if (reasoningEffort === undefined) return { route: { ...base, provider, model }, fallback, entry, effort: null }
    const { efforts } = await engine.describeModel({ ...base, provider, model })
    const effort = efforts.find(row => row.id === reasoningEffort)
    if (!effort) throw new PartnerError('invalid-route', '这个模型没有该思考档位')
    return { route: { ...base, provider, model, reasoningEffort }, fallback, entry, effort }
  }

  // A model of another engine is a switch, made when the next input goes.
  async setModel(chatId, { engine: engineId, provider, model, reasoningEffort }) {
    const engine = this.targetEngine(chatId, engineId)
    const { reasoningEffort: _previous, ...kept } = this.baseRoute(chatId, engine.id)
    // Another engine asks for everything again, except in a new conversation, which has the user's latest mode.
    const base = this.isDraft(chatId) ? await this.startPermission(kept) : kept
    const { route, fallback, entry, effort } = await this.offeredRoute(base, { provider, model, reasoningEffort })
    // A session that names no model answers with the engine's default; choosing that one changes nothing it says (B-009).
    const running = !base.model && !base.reasoningEffort && reasoningEffort === undefined && fallback?.provider === provider && fallback?.model === model
    const view = await this.applyRoute(chatId, route, { modelName: entry.name, effortName: effort?.name, running })
    this.picks.noteChosen({ engine: engine.id, provider, model })
    if (this.registry.isTask(chatId)) this.lastChoice.noteModel(route)
    return view
  }

  // Whether the quick model answers the user, the model in use, whether its engine lists it now, and the models of every
  // engine: it needs not run where the primary one does.
  async quickModel(partnerId) {
    const { enabled } = quickModel(this.registry.capabilities(partnerId))
    await this.conductor.settleStart(partnerId)
    const [quick, catalog] = await Promise.all([this.conductor.quickRoute(partnerId), this.catalog(this.routeView(partnerId).route.engine)])
    return { enabled, ...quick, catalog }
  }

  // A model chosen without an effort starts on the low one where it has it; null keeps the model's own default.
  async setQuickModel(partnerId, { enabled, route }) {
    const current = quickModel(this.registry.capabilities(partnerId))
    let next = current.route
    if (route) {
      const { reasoningEffort, ...model } = route
      const offered = await this.offeredRoute({ engine: model.engine }, { ...model, ...(reasoningEffort ? { reasoningEffort } : {}) })
      next = reasoningEffort === undefined ? await this.conductor.lowEffort(offered.route) : offered.route
    }
    this.registry.update(partnerId, { capabilities: capabilities => withQuickModel(capabilities, { enabled: enabled ?? current.enabled, route: next }) })
    this.conductor.quickChanged(partnerId)
    this.changed(partnerId)
    return this.quickModel(partnerId)
  }

  // The permission modes the engine of `route` offers now, in order of how
  // much they allow, and the one the route runs with. An engine that cannot
  // run now offers nothing.
  async permissionModes(route) {
    const engine = this.conductor.engines.get(route.engine)
    const offered = engine ? await engine.permissionModes().catch(() => []) : []
    return { current: permissionOf(route, offered), options: Object.values(PERMISSION_MODES).filter(mode => offered.includes(mode.id)) }
  }

  // Only a mode the engine of the next input offers is taken. The route keeps
  // its model and the rest; `ask` is stored as no mode at all.
  async setPermission(chatId, mode) {
    const { route } = this.routeView(chatId)
    const engine = this.conductor.engine(route.engine)
    if (!(await engine.permissionModes()).includes(mode)) throw new PartnerError('invalid-route', '这种审批方式当前不可用')
    const { permission: _previous, ...base } = route
    const view = await this.applyRoute(chatId, mode === PERMISSION_ASK ? base : { ...base, permission: mode })
    if (this.registry.isTask(chatId)) this.lastChoice.notePermission(mode)
    return { ...view, permissionModes: await this.permissionModes(view.route) }
  }

  // Whether the user's own conversation is planning, and whether the engine its next input goes to can. A partner's chat
  // has no plan mode.
  plan(chatId) {
    const { route } = this.routeView(chatId)
    return { on: Boolean(route.plan), engine: route.engine, supported: this.conductor.engines.get(route.engine)?.capabilities.plan ?? false }
  }

  async setPlan(chatId, on) {
    if (!this.registry.isTask(chatId)) throw new PartnerError('plan-unsupported', '伙伴的对话没有计划模式')
    const { on: current, supported } = this.plan(chatId)
    if (on && !supported) throw new PartnerError('plan-unsupported', '当前引擎没有计划模式')
    if (on !== current) await this.conductor.changeRoute(chatId, { ...this.routeView(chatId).route, plan: on })
    return this.plan(chatId)
  }

  async setWorkMode(partnerId, preset) {
    const { route, engine } = this.engineOf(partnerId)
    if (!(await engine.workModes()).some(row => row.id === preset)) throw new PartnerError('invalid-route', '这种工作方式当前不可用')
    return this.applyRoute(partnerId, { ...route, preset })
  }

  // The session takes the route first (a work mode rebuilds it); a partner's
  // profile records it only once that succeeded. On another engine the
  // profile's route is the one its sessions start on. A task's route is its
  // session's alone.
  async applyRoute(chatId, route, names) {
    await this.conductor.changeRoute(chatId, route, names)
    if (!this.registry.isTask(chatId)) {
      this.registry.update(chatId, { capabilities: capabilities => withPrimaryRoute(capabilities, route) })
      // A quick model the user never chose is the one of the engine the primary model runs on.
      this.conductor.quickChanged(chatId)
      this.changed(chatId)
    }
    return this.routeView(chatId)
  }

  // A task no partner does has the engine's own skills for where it works, none switched off.
  async skills(chatId) {
    const { route, engine } = this.engineOf(chatId)
    const chat = this.conductor.chat(chatId)
    if (!chat.partnerId) return (await engine.sharedSkills({ workingDir: chat.workingDir, route })).map(skill => ({ name: skill.name, description: skill.description, origin: 'shared', enabled: true, userInvocable: skill.userInvocable, path: skill.path ?? null }))
    const { partnerId } = chat
    const disabled = disabledSkills(this.registry.capabilities(partnerId))
    const own = this.registry.home(partnerId).ownSkills.list()
    const shared = await engine.sharedSkills({ workingDir: chat.workingDir, route })
    // A partner's own skill shadows a product or shared one of the same name, and a product skill a shared one, as in the engine.
    const ownNames = new Set(own.map(skill => skill.name))
    const bundled = this.conductor.products.skills(disabledApps(this.registry.capabilities(partnerId))).filter(skill => !ownNames.has(skill.name))
    const taken = new Set([...ownNames, ...bundled.map(skill => skill.name)])
    const row = (skill, origin, userInvocable) => ({ name: skill.name, description: skill.description, origin, enabled: !disabled.includes(skill.name), userInvocable, path: skill.path ?? null })
    return [
      ...own.map(skill => row(skill, 'own', true)),
      ...bundled.map(skill => row(skill, 'product', true)),
      ...shared.filter(skill => !taken.has(skill.name)).map(skill => row(skill, 'shared', skill.userInvocable)),
    ]
  }

  // What a new partner on `engineId` would have; `app` is the App that brings a skill, which goes when that App is off.
  async newSkills(engineId) {
    const engine = this.conductor.engine(engineId)
    const bundled = this.conductor.products.skills()
    const taken = new Set(bundled.map(skill => skill.name))
    const shared = await engine.sharedSkills({ workingDir: this.registry.root, route: this.newRoute(engineId) })
    return [...bundled.map(({ name, description, app }) => ({ name, description, app })), ...shared.filter(skill => !taken.has(skill.name)).map(({ name, description }) => ({ name, description }))]
  }

  // The built-in Apps this computer offers, and which of them the partner may work in.
  // Without a partner every one is on, as a new partner has them.
  apps(partnerId) {
    const disabled = partnerId === undefined ? [] : disabledApps(this.registry.capabilities(partnerId))
    return this.conductor.products.list().map(app => ({ ...app, enabled: !disabled.includes(app.id) }))
  }

  assertApp(id) {
    if (!this.conductor.products.list().some(app => app.id === id)) throw new PartnerError('not-found', '没有这个应用')
  }

  setApps(partnerId, ids, enabled) {
    for (const id of ids) this.assertApp(id)
    this.registry.update(partnerId, { capabilities: capabilities => ids.reduce((all, id) => withApp(all, id, enabled), capabilities) })
    this.conductor.refresh(partnerId)
    this.changed(partnerId)
    return this.apps(partnerId)
  }

  // The connectors of the app with how they stand, and which of them the partner may use; every one is on for a new partner.
  connectors(partnerId) {
    const disabled = partnerId === undefined ? [] : disabledConnectors(this.registry.capabilities(partnerId))
    return this.conductor.connectors.list().map(row => ({ ...row, enabled: !disabled.includes(row.id) }))
  }

  assertConnector(id) {
    if (!this.conductor.connectors.list().some(row => row.id === id)) throw new PartnerError('not-found', '没有这个连接器')
  }

  setConnectors(partnerId, ids, enabled) {
    for (const id of ids) this.assertConnector(id)
    this.registry.update(partnerId, { capabilities: capabilities => ids.reduce((all, id) => withConnector(all, id, enabled), capabilities) })
    this.conductor.refresh(partnerId)
    this.changed(partnerId)
    return this.connectors(partnerId)
  }

  // Only the partner's own skills can be deleted; shared ones are switched off instead.
  async removeSkill(partnerId, name) {
    this.registry.home(partnerId).ownSkills.remove(name)
    this.registry.update(partnerId, { capabilities: capabilities => withSkill(capabilities, name, true) })
    this.conductor.refresh(partnerId)
    this.changed(partnerId)
    return this.skills(partnerId)
  }

  async setSkills(partnerId, names, enabled) {
    const listed = new Set((await this.skills(partnerId)).map(skill => skill.name))
    if (names.some(name => !listed.has(name))) throw new PartnerError('not-found', '没有这个技能')
    this.registry.update(partnerId, { capabilities: capabilities => names.reduce((all, name) => withSkill(all, name, enabled), capabilities) })
    this.conductor.refresh(partnerId)
    this.changed(partnerId)
    return this.skills(partnerId)
  }

  // The folders a chat works in, for the composer: every folder of a
  // partner's projects, or where a task works. `base` is how a mention names a
  // path in the folder: relative inside the working directory, else in full.
  folders(chatId) {
    const chat = this.conductor.chat(chatId)
    if (this.registry.isTask(chatId)) return this.taskFolders(chat)
    return this.registry.partnerProjects(chatId).flatMap(project => project.folders.map(folder => ({ name: this.projectName(folder), path: folder, project: project.name, base: folderBase(folder) })))
  }

  // Where a task works, named as the user knows it.
  taskFolders(chat) {
    const task = this.registry.task(chat.id)
    if (task.taskKind === 'dialogue') {
      return [{ name: '对话', path: chat.workingDir, project: null, base: './' }]
    }
    const project = this.registry.project(task.projectId)
    return project.folders.map((folder, index) => ({
      name: this.projectName(folder),
      path: folder,
      project: project.name,
      base: index === 0 ? './' : folderBase(folder),
    }))
  }

  // A project as the host registered it, else its folder's name.
  projectName(path) {
    return this.conductor.projects.list().find(project => project.path === path)?.name ?? basename(path)
  }

  async setProject(partnerId, projectId, linked) {
    const commit = () => this.registry.setPartnerProject(partnerId, projectId, linked)
    if (linked) commit()
    else await this.conductor.leaveProject([partnerId], projectId, commit)
    this.projectsChanged([partnerId])
  }

  // Gives a project task to a partner, which answers with the model it has in its own chat, or back to the plain Agent
  // (null), which starts like a new conversation in a task nobody has written to. The model in use stays where there is no such
  // model: a partner nobody chose one for, a conversation given back. The approval mode is the task's own: choosing who
  // works never widens it.
  async assign(taskId, partnerId) {
    if (partnerId !== null) this.conductor.sessionOf(partnerId)
    const { route: current } = this.routeView(taskId)
    const own = partnerId !== null ? this.routeView(partnerId).route : null
    const { permission: _own, ...route } = own?.model ? own : own || !this.isDraft(taskId) ? current : await this.startRoute()
    await this.conductor.assign(taskId, partnerId, { ...route, ...(current.permission ? { permission: current.permission } : {}) })
    if (partnerId !== null) this.projectsChanged([partnerId])
  }

  // Partners whose projects, or the folders of those, are not what they were: their live sessions take the folders
  // they have now.
  projectsChanged(partnerIds) {
    for (const id of partnerIds) this.conductor.refresh(id)
  }

  // What the composer's `@` picker offers.
  folderFiles(chatId) {
    return listFolderFiles(this.folders(chatId))
  }

  async setPaused(partnerId, paused) {
    const partner = this.registry.get(partnerId)
    if (paused === (partner.status === 'paused')) return partner
    this.registry.setStatus(partnerId, paused ? 'paused' : 'active')
    if (paused) await this.conductor.pause(partnerId)
    else this.conductor.resume(partnerId)
    return this.changed(partnerId)
  }

  // As in Cindy, the default partner can be hidden too; only deleting it is refused.
  setHidden(partnerId, hidden) {
    this.registry.setHidden(partnerId, hidden)
    return this.changed(partnerId)
  }

  setPinned(partnerId, pinned) {
    this.registry.setPinned(partnerId, pinned)
    return this.changed(partnerId)
  }

  // An ability that is off is no tool of the partner's from its next request on; one the engine still holds is refused.
  setSystem(partnerId, changes) {
    this.registry.setSystem(partnerId, changes)
    this.conductor.refresh(partnerId)
    return this.changed(partnerId)
  }

  // The settings' history page searches the same store as history_search.
  searchHistory(partnerId, query) {
    if (typeof query !== 'string' || !query.trim()) throw new PartnerError('invalid-query', '检索词不能为空')
    return this.registry.searchMessages(partnerId, query.trim(), { limit: 20 })
  }

  folder(partnerId) {
    return { path: this.registry.home(partnerId).root }
  }

  // Opens the partner's folder in the system file manager.
  openFolder(partnerId) {
    const { path } = this.folder(partnerId)
    const [command, args] = process.platform === 'darwin' ? ['open', [path]] : process.platform === 'win32' ? ['explorer', [path]] : ['xdg-open', [path]]
    spawn(command, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
    return { path }
  }

  remove(partnerId) {
    return this.conductor.remove(partnerId)
  }
}
