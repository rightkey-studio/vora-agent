import { AVATAR_MAX_BYTES, AVATAR_SOURCE_MAX_BYTES } from '../partners/avatars.js'
import { PartnerError } from '../partners/errors.js'
import { spawn } from 'node:child_process'
import { basename } from 'node:path'
import { readableProjects } from '../partners/workbench.js'
import { disabledSkills, memoryEnabled, withAuxiliaryRoute, withMemory, withPrimaryRoute, withSkill } from './capabilities.js'
import { PERMISSION_ASK, PERMISSION_MODES, permissionOf } from './permissions.js'
import { listProjectFiles } from './projects.js'

// What the partner settings change, each through the owner of the data: the
// registry for the profile and its versions, the partner home for memories,
// avatars, skills and linked projects, the conductor for what a live session
// must notice and for the host's registered projects. What the composer reads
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
   * @param {import('./default-model.js').DefaultModelChoice} options.defaultChoice - the model the user chose for new tasks.
   * @param {((image: { mediaType: string, data: string }) => Promise<{ mediaType: string, data: string }>) | null} [options.fitImage] -
   *   re-encodes a picture smaller for the host; without it a picture over the avatar limit is refused.
   */
  constructor({ registry, conductor, picks, defaultChoice, absentEngines = () => [], fitImage = null }) {
    this.registry = registry
    this.conductor = conductor
    this.picks = picks
    this.defaultChoice = defaultChoice
    this.absentEngines = absentEngines
    this.fitImage = fitImage
    conductor.attachSettings(this)
  }

  changed(partnerId) {
    const partner = this.registry.get(partnerId)
    this.conductor.emit(partnerId, { type: 'profile', partner })
    return partner
  }

  create({ name, avatar }) {
    if (avatar !== undefined && !avatar.startsWith('gallery:')) throw new PartnerError('invalid-avatar', '新建时只能选图库里的头像')
    return this.registry.create({ name, ...(avatar === undefined ? {} : { avatar }) })
  }

  // The profile as the settings show it. `version` is what an edit sends back
  // as `expectedVersion`, so an edit made against an older profile is refused.
  profile(partnerId) {
    const partner = this.registry.get(partnerId)
    return { ...partner, soul: this.registry.home(partnerId).readSoul() }
  }

  update(partnerId, changes, expectedVersion) {
    const edits = {}
    for (const key of ['name', 'description', 'avatar', 'soul']) if (changes[key] !== undefined) edits[key] = changes[key]
    if (edits.avatar !== undefined && edits.avatar.startsWith('upload:')) throw new PartnerError('invalid-avatar', '上传的头像要经头像上传保存')
    this.registry.update(partnerId, edits, { expectedVersion })
    if (edits.avatar !== undefined) this.registry.home(partnerId).avatars.prune(edits.avatar)
    return this.changed(partnerId)
  }

  // A picture over the stored limit (a photo, an image a model generated) is
  // shrunk first, so it becomes the avatar instead of being refused.
  async uploadAvatar(partnerId, image, expectedVersion) {
    const avatars = this.registry.home(partnerId).avatars
    const avatar = avatars.save(await this.avatarImage(image))
    try {
      this.registry.update(partnerId, { avatar }, { expectedVersion })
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
    return { enabled: memoryEnabled(this.registry.capabilities(partnerId)), entries: memory.list(), user: memory.readUser() }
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

  setUser(partnerId, text) {
    if (typeof text !== 'string') throw new PartnerError('invalid-text', '内容必须是文字')
    this.registry.memory(partnerId).writeUser(text)
    return this.memory(partnerId)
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
  async model(chatId) {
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

  // Each source names its engine. `fallback` is that of `engineId`, the engine
  // of the shown route.
  async catalog(engineId) {
    const absent = this.absentEngines()
    const listings = await Promise.all([...this.conductor.engines.values()].map(engine => this.listing(engine)))
    return {
      sources: listings.flatMap(listing => listing.sources.map(source => ({ ...source, engine: listing.engine }))),
      fallback: listings.find(listing => listing.engine === engineId)?.fallback ?? null,
      failures: [...listings.flatMap(listing => listing.failures.map(failure => ({ ...failure, engine: listing.engine }))), ...absent],
    }
  }

  // The model new tasks take: the one the user chose while its source lists it, else the first an engine can run now,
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
    return { chosen, current }
  }

  // Failing to store it leaves the engine on its previous default; the task still starts and says what it runs on.
  async adoptDefault({ engine, provider, model }) {
    try { await this.conductor.engine(engine).setDefaultModel?.({ provider, model }) } catch (error) { this.conductor.report(error, '保存默认模型失败') }
  }

  // Only a model its engine lists now can be chosen.
  async chooseDefaultModel({ engine, provider, model }) {
    const { sources } = await this.conductor.engine(engine).catalog()
    if (!sources.find(row => row.id === provider)?.models.some(row => row.id === model)) throw new PartnerError('invalid-route', '这个模型当前不可用')
    this.defaultChoice.write({ engine, provider, model })
    return this.defaultModel()
  }

  // The route a new conversation nobody chose a model for starts on; it names no model, so it follows the default
  // until the user chooses one. The default engine when none can run one.
  async startRoute(chatId) {
    const { current } = await this.defaultModel()
    return this.baseRoute(chatId, current?.engine ?? this.conductor.defaultRoute.engine)
  }

  // A draft moved to one engine takes the model it starts on by name, so it no longer follows the default model.
  async engineRoute(chatId, engineId) {
    const { sources, fallback } = await this.listing(this.conductor.engine(engineId))
    const listed = fallback && sources.find(row => row.id === fallback.provider)?.models.some(row => row.id === fallback.model)
    return { ...this.baseRoute(chatId, engineId), ...(listed ? { provider: fallback.provider, model: fallback.model } : {}) }
  }

  // The engine a model is chosen on: the one named, else that of the route the next input goes to.
  targetEngine(chatId, engineId) {
    return this.conductor.engine(engineId ?? this.routeView(chatId).route.engine)
  }

  async describeModel(chatId, { engine: engineId, provider, model }) {
    const engine = this.targetEngine(chatId, engineId)
    return engine.describeModel({ ...this.baseRoute(chatId, engine.id), provider, model })
  }

  // What a route on `engineId` keeps of the partner's: on the engine the
  // session runs on, the session's own route, so choosing it again while a
  // switch waits only cancels the switch (Cindy's same-engine no-op) and the
  // work mode stays; on the engine a waiting switch goes to, that switch's
  // route; else the conductor's default work mode when it is the default
  // engine's, else nothing beyond the engine.
  baseRoute(chatId, engineId) {
    const session = this.registry.session(this.conductor.sessionIdOf(chatId))
    for (const route of [this.conductor.routeFor(session), this.conductor.nextRoute(session)]) if (route.engine === engineId) return route
    const { defaultRoute } = this.conductor
    return defaultRoute.engine === engineId && defaultRoute.preset ? { engine: engineId, preset: defaultRoute.preset } : { engine: engineId }
  }

  // Only a route the engine offers is taken: the model must be listed by its
  // source, the effort by the model, the work mode by the engine. A model of
  // another engine is a switch, made when the next input goes.
  async setModel(chatId, { engine: engineId, provider, model, reasoningEffort }) {
    const engine = this.targetEngine(chatId, engineId)
    const catalog = await engine.catalog()
    const entry = catalog.sources.find(row => row.id === provider)?.models.find(row => row.id === model)
    if (!entry) throw new PartnerError('invalid-route', '这个模型当前不可用')
    const { reasoningEffort: _previous, ...base } = this.baseRoute(chatId, engine.id)
    let effort = null
    if (reasoningEffort !== undefined) {
      const details = await engine.describeModel({ ...base, provider, model })
      effort = details.efforts.find(row => row.id === reasoningEffort)
      if (!effort) throw new PartnerError('invalid-route', '这个模型没有该思考档位')
    }
    // A session that names no model answers with the engine's default; choosing that one changes nothing it says (B-009).
    const running = !base.model && !base.reasoningEffort && reasoningEffort === undefined && catalog.fallback?.provider === provider && catalog.fallback?.model === model
    const view = await this.applyRoute(chatId, { ...base, provider, model, ...(reasoningEffort === undefined ? {} : { reasoningEffort }) }, { modelName: entry.name, effortName: effort?.name, running })
    this.picks.noteChosen({ engine: engine.id, provider, model })
    return view
  }

  // The auxiliary model in use (`chosen` false while it is the engine's
  // default), whether its source lists it now, and what can be chosen.
  async auxiliaryModel(partnerId) {
    const { engine } = this.engineOf(partnerId)
    const catalog = await engine.catalog()
    const route = this.conductor.auxiliaryRoute(partnerId)
    const listed = route ? catalog.sources.find(row => row.id === route.provider)?.models.find(row => row.id === route.model) : null
    return { route, available: Boolean(listed), name: listed?.name ?? route?.model ?? null, catalog }
  }

  // Only a model the engine lists is taken; it is asked with reasoning off, so no effort is stored.
  async setAuxiliaryModel(partnerId, { provider, model }) {
    const { route, engine } = this.engineOf(partnerId)
    const catalog = await engine.catalog()
    if (!catalog.sources.find(row => row.id === provider)?.models.some(row => row.id === model)) throw new PartnerError('invalid-route', '这个模型当前不可用')
    this.registry.update(partnerId, { capabilities: capabilities => withAuxiliaryRoute(capabilities, { engine: route.engine, provider, model }) })
    return this.auxiliaryModel(partnerId)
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
    return { ...view, permissionModes: await this.permissionModes(view.route) }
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
    if (this.conductor.chat(chatId).partnerId) {
      this.registry.update(chatId, { capabilities: capabilities => withPrimaryRoute(capabilities, route) })
      this.changed(chatId)
    }
    return this.routeView(chatId)
  }

  // A task has the engine's own skills for where it works, none switched off.
  async skills(chatId) {
    const { route, engine } = this.engineOf(chatId)
    const chat = this.conductor.chat(chatId)
    if (!chat.partnerId) return (await engine.sharedSkills({ workingDir: chat.workingDir, route })).map(skill => ({ name: skill.name, description: skill.description, origin: 'shared', enabled: true, userInvocable: skill.userInvocable }))
    const partnerId = chatId
    const disabled = disabledSkills(this.registry.capabilities(partnerId))
    const own = this.registry.home(partnerId).ownSkills.list()
    const shared = await engine.sharedSkills({ workingDir: this.registry.home(partnerId).workspace, route })
    // A partner's own skill shadows a product or shared one of the same name, and a product skill a shared one, as in the engine.
    const ownNames = new Set(own.map(skill => skill.name))
    const mainTask = this.conductor.isMainTask(partnerId, this.registry.get(partnerId).canonicalSessionId)
    const bundled = mainTask ? this.conductor.products.skills().filter(skill => !ownNames.has(skill.name)) : []
    const taken = new Set([...ownNames, ...bundled.map(skill => skill.name)])
    const row = (skill, origin, userInvocable) => ({ name: skill.name, description: skill.description, origin, enabled: !disabled.includes(skill.name), userInvocable })
    return [
      ...own.map(skill => row(skill, 'own', true)),
      ...bundled.map(skill => row(skill, 'product', true)),
      ...shared.filter(skill => !taken.has(skill.name)).map(skill => row(skill, 'shared', skill.userInvocable)),
    ]
  }

  async tools(partnerId) {
    return { engine: this.routeView(partnerId).route.engine, ...(await this.conductor.toolView(partnerId)) }
  }

  // Only the partner's own skills can be deleted; shared ones are switched off instead.
  async removeSkill(partnerId, name) {
    this.registry.home(partnerId).ownSkills.remove(name)
    this.registry.update(partnerId, { capabilities: capabilities => withSkill(capabilities, name, true) })
    this.conductor.refreshSkills(partnerId)
    this.changed(partnerId)
    return this.skills(partnerId)
  }

  async setSkill(partnerId, name, enabled) {
    if (!(await this.skills(partnerId)).some(skill => skill.name === name)) throw new PartnerError('not-found', '没有这个技能')
    this.registry.update(partnerId, { capabilities: capabilities => withSkill(capabilities, name, enabled) })
    this.conductor.refreshSkills(partnerId)
    this.changed(partnerId)
    return this.skills(partnerId)
  }

  // Registered projects with whether this partner links them, then links
  // whose project is no longer registered: the partner no longer sees or reads
  // them, and here they can be removed.
  // A task has its one folder, fixed: its project, or its dialogue
  // directory. `base` is how a mention names a path in a project: by project
  // name for a partner (project_read), relative to the working directory for
  // a task.
  projects(chatId) {
    const chat = this.conductor.chat(chatId)
    if (!chat.partnerId) return this.taskFolders(chat)
    const linked = this.registry.home(chatId).workbench.projects()
    const registered = this.conductor.projects.list()
    const known = new Set(registered.map(project => project.path))
    const row = (project, values) => ({ name: project.name, path: project.path, ...values, fixed: false, base: `${project.name}/` })
    return [
      ...registered.map(project => row(project, { linked: linked.some(item => item.path === project.path), registered: true })),
      ...linked.filter(item => !known.has(item.path)).map(item => row(item, { linked: true, registered: false })),
    ]
  }

  // Where a task works, named as the user knows it.
  taskFolders(chat) {
    const task = this.registry.task(chat.id)
    if (task.taskKind === 'dialogue') {
      return [{ name: '对话', path: chat.workingDir, linked: true, registered: true, fixed: true, base: './' }]
    }
    const project = this.registry.project(task.projectId)
    return project.folders.map((folder, index) => ({
      name: this.projectName(folder),
      path: folder,
      linked: true,
      registered: true,
      fixed: true,
      base: index === 0 ? './' : (/[\\/]$/.test(folder) ? folder : `${folder}/`),
    }))
  }

  // A project as the host registered it, else its folder's name.
  projectName(path) {
    return this.conductor.projects.list().find(project => project.path === path)?.name ?? basename(path)
  }

  // Any folder on this computer, as Cindy's directories: the host's own
  // chooser picks it, DSH registers it as a project (a known path keeps its
  // record), and the partner links it. Null when the chooser was cancelled.
  async pickProject(partnerId, signal) {
    const picked = await this.conductor.projects.pick(signal)
    if (!picked) return this.projects(partnerId)
    this.registry.home(partnerId).workbench.link({ path: picked.path, name: picked.name })
    return this.projects(partnerId)
  }

  setProject(partnerId, path, linked) {
    const workbench = this.registry.home(partnerId).workbench
    if (linked) {
      const project = this.conductor.projects.list().find(row => row.path === path)
      if (!project) throw new PartnerError('not-found', '这个项目没有登记')
      workbench.link({ path: project.path, name: project.name })
    } else {
      workbench.unlink(path)
    }
    return this.projects(partnerId)
  }

  // What the composer's `@` picker offers: the files and folders of the
  // projects this partner may read, the same ones project_read opens, or of
  // where a task works; each says how a mention names it (`base`).
  async projectFiles(chatId) {
    const chat = this.conductor.chat(chatId)
    const projects = chat.partnerId ? readableProjects(this.registry.home(chatId).workbench, this.conductor.projects.list()) : [this.taskFolder(chat)]
    const listing = await listProjectFiles(projects)
    return { ...listing, files: listing.files.map(file => ({ ...file, base: chat.partnerId ? `${file.project}/` : './' })) }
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

