import { isAbsolute } from 'node:path'
import { GALLERY, avatarTone, galleryFace } from '../partners/avatar-gallery.js'
import { readImageFile } from '../partners/attachments.js'
import { AVATAR_MEDIA_TYPES, AVATAR_SOURCE_MAX_BYTES, avatarMediaType } from '../partners/avatars.js'
import { PartnerError } from '../partners/errors.js'
import { ABILITIES, LEAVE_NAMES } from '../partners/abilities.js'
import { memoryEnabled, quickModel } from './capabilities.js'
import { nameInWords } from '../partners/user-name.js'
import { tool } from './tool.js'

// What a partner knows and can change of itself, as the user sees and changes
// it in the partner settings (Cindy's get_teammate_state and
// update_teammate_profile; agent-user parity). Every change goes through the
// settings' own write service, so it is checked, versioned and shown in the
// settings exactly as the user's own edit. Bound to one partner: no argument
// names another. What decides how far it reaches stays with the user: engine
// and work mode, the App switches, the projects whose folders it may write in,
// the memory switch, how far it may go with the system abilities, pausing and deleting.

const STRING = { type: 'string' }
const NAMES = { type: 'array', items: STRING }
const LATEST_IMAGE = 'latest-image'
const DEFAULT_AVATAR = 'default'
const RECENT_MESSAGES = 50

const galleryList = GALLERY.map(face => `${face.id}（${face.name}）`).join('、')

// A step that may fail on its own (an engine not running, a catalog that does
// not answer) leaves its reason in the result instead of failing the read.
async function attempt(read) {
  try { return { value: await read() } } catch (error) { return { error: error?.message ?? String(error) } }
}

// The effort the partner runs at, as the composer shows it: the one chosen in
// the settings, or else the model's own default.
function effortView(route, details) {
  const efforts = details?.value?.efforts ?? []
  const name = id => efforts.find(row => row.id === id)?.name ?? id
  if (route.reasoningEffort) return { id: route.reasoningEffort, name: name(route.reasoningEffort), source: '伙伴设置' }
  const fallback = details?.value?.defaultEffort
  if (fallback) return { id: fallback, name: name(fallback), source: '模型默认' }
  return { id: null, name: '模型默认', source: details?.error ? `读不到模型的档位：${details.error}` : '这个模型没有声明默认档位' }
}

function avatarView(partner, picture) {
  if (picture.error) return { kind: avatarTone(partner), unavailable: picture.error }
  if (!picture.value) return { kind: 'placeholder', name: '没有头像，界面显示通用占位图标' }
  const { tone, name, path, mediaType } = picture.value
  return { kind: tone, name, path, mediaType }
}

/**
 * @param {import('./settings.js').PartnerSettings} settings
 * @param {string} partnerId
 * @returns {import('./interface.js').PartnerTool[]}
 */
export function selfTools(settings, partnerId) {
  const { registry, conductor } = settings

  async function quick() {
    const { value, error } = await attempt(() => conductor.quickRoute(partnerId))
    const { enabled } = quickModel(registry.capabilities(partnerId))
    return value ? { quickReplies: enabled, engine: value.route?.engine ?? null, model: value.route?.model ?? null, modelName: value.name, available: value.available } : { quickReplies: enabled, unavailable: error }
  }

  async function profile({ includeModels = false } = {}) {
    const partner = registry.get(partnerId)
    const home = registry.home(partnerId)
    const picture = await attempt(() => home.avatars.picture(partner))
    const { route, pending } = settings.routeView(partnerId)
    const engine = conductor.engines.get(route.engine) ?? null
    const [catalog, details, workModes, skills] = await Promise.all([
      attempt(() => (engine ? engine.catalog() : Promise.reject(new Error(conductor.unavailable(route.engine) ?? `引擎 ${route.engine} 当前不可用`)))),
      engine && route.provider && route.model ? attempt(() => engine.describeModel(route)) : null,
      attempt(() => (engine ? engine.workModes() : [])),
      attempt(() => settings.skills(partnerId)),
    ])
    const source = catalog.value?.sources.find(row => row.id === route.provider)
    const model = {
      engine: route.engine,
      ...(route.provider ? { provider: route.provider } : {}),
      ...(route.model ? { model: route.model, modelName: source?.models.find(row => row.id === route.model)?.name ?? route.model } : { model: null, modelName: '引擎默认模型' }),
      reasoningEffort: effortView(route, details),
      ...(route.preset ? { workMode: workModes.value?.find(row => row.id === route.preset)?.name ?? route.preset } : {}),
      ...(pending ? { engineSwitchPending: true } : {}),
    }
    const view = {
      version: partner.version,
      name: partner.name,
      jobTitle: partner.jobTitle,
      description: partner.description,
      defaultPartner: partner.kind === 'default',
      avatar: avatarView(partner, picture),
      model,
      quickModel: await quick(),
      memoryEnabled: memoryEnabled(registry.capabilities(partnerId)),
      systemAbilities: Object.entries(partner.system).map(([id, leave]) => ({ name: ABILITIES[id].name, leave: LEAVE_NAMES[leave] })),
      skills: skills.value ? skills.value.map(skill => ({ name: skill.name, origin: skill.origin, enabled: skill.enabled, description: skill.description })) : { unavailable: skills.error },
      apps: settings.apps(partnerId).map(app => ({ name: app.name, enabled: app.enabled })),
      projects: registry.partnerProjects(partnerId).map(project => ({ name: project.name, folders: project.folders })),
      home: home.root,
      note: '以上是伙伴设置里的配置，不证明本轮实际用了哪个模型；改动从下一次模型请求起生效。',
    }
    if (includeModels) view.models = modelChoices(catalog, details)
    return view
  }

  // The models the partner can move to without leaving its engine, and the efforts of the one it uses.
  function modelChoices(catalog, details) {
    if (!catalog.value) return { unavailable: catalog.error }
    return {
      sources: catalog.value.sources.map(source => ({ provider: source.id, name: source.name, models: source.models.map(row => ({ model: row.id, name: row.name })) })),
      ...(details?.value ? { currentModelEfforts: details.value.efforts.map(row => ({ id: row.id, name: row.name })) } : {}),
    }
  }

  // The newest image in the conversation: one the user sent, or one the partner generated.
  function latestImage() {
    const { messages } = registry.messagePage(registry.get(partnerId).canonicalSessionId, { limit: RECENT_MESSAGES, roles: ['user', 'tool_result'] })
    const image = messages.toReversed().find(message => message.content.images?.length)?.content.images.at(-1)
    if (!image) throw new PartnerError('not-found', '最近的对话里没有图片')
    if (!AVATAR_MEDIA_TYPES[image.mediaType]) throw new PartnerError('invalid-avatar', '头像只支持 PNG、JPEG 与 WebP 图片')
    if (image.bytes > AVATAR_SOURCE_MAX_BYTES) throw new PartnerError('avatar-too-large', `头像图片不能超过 ${AVATAR_SOURCE_MAX_BYTES / 1024 / 1024} MB`)
    return { mediaType: image.mediaType, data: registry.home(partnerId).attachments.read(image) }
  }

  function imageAt(path) {
    const bytes = readImageFile(path, AVATAR_SOURCE_MAX_BYTES)
    const mediaType = avatarMediaType(bytes)
    if (!mediaType) throw new PartnerError('invalid-avatar', '头像只支持 PNG、JPEG 与 WebP 图片')
    return { mediaType, data: bytes.toString('base64') }
  }

  // The avatar argument as either a profile value (a gallery face, or none) or an image to upload.
  function avatarChange(value) {
    if (value === DEFAULT_AVATAR) return { value: '' }
    if (galleryFace(value)) return { value: `gallery:${value}` }
    if (value === LATEST_IMAGE) return { image: latestImage }
    if (isAbsolute(value)) return { image: () => imageAt(value) }
    throw new PartnerError('invalid-avatar', `头像只能是图库 ID（${galleryList}）、${DEFAULT_AVATAR}、${LATEST_IMAGE} 或图片文件的绝对路径`)
  }

  async function update(args) {
    if (registry.get(partnerId).version !== args.version) throw new PartnerError('version-conflict', '资料在你读取后已经变过，先用 self_profile 重新读取再改')
    const applied = []
    try {
      const avatar = args.avatar === undefined ? null : avatarChange(args.avatar)
      // Read before anything changes, so a missing or unusable image changes nothing.
      const image = avatar?.image?.() ?? null
      const edits = Object.fromEntries([['name', args.name], ['jobTitle', args.job_title], ['description', args.description], ['soul', args.soul]].filter(([, value]) => value !== undefined))
      if (avatar && 'value' in avatar) edits.avatar = avatar.value
      if (Object.keys(edits).length) {
        settings.update(partnerId, edits, args.version)
        applied.push(...Object.keys(edits).map(key => ({ name: '名字', jobTitle: '岗位', description: '岗位职责', soul: '性格', avatar: '头像' })[key]))
      }
      if (image) {
        await settings.uploadAvatar(partnerId, image, registry.get(partnerId).version)
        applied.push('头像')
      }
      if (args.provider !== undefined || args.model !== undefined || args.reasoning_effort !== undefined) {
        const { route } = settings.routeView(partnerId)
        const provider = args.provider ?? route.provider
        const model = args.model ?? route.model
        if (!provider || !model) throw new PartnerError('invalid-route', '现在用的是引擎默认模型，换模型或思考档位要同时给出 provider 和 model')
        await settings.setModel(partnerId, { engine: route.engine, provider, model, ...(args.reasoning_effort === undefined ? {} : { reasoningEffort: args.reasoning_effort }) })
        applied.push('模型')
      }
      for (const name of args.enable_skills ?? []) { await settings.setSkills(partnerId, [name], true); applied.push(`启用技能 ${name}`) }
      for (const name of args.disable_skills ?? []) { await settings.setSkills(partnerId, [name], false); applied.push(`停用技能 ${name}`) }
      for (const name of args.delete_skills ?? []) { await settings.removeSkill(partnerId, name); applied.push(`删除技能 ${name}`) }
    } catch (error) {
      if (!applied.length) throw error
      throw new PartnerError(error?.code ?? 'update-failed', `已生效：${applied.join('、')}；之后的改动没有完成：${error?.message ?? String(error)}`)
    }
    if (!applied.length) throw new PartnerError('invalid-arguments', '没有要改的项')
    return { applied, profile: await profile() }
  }

  return [
    tool('self_profile', '读取你自己在伙伴设置里的当前资料：名字、岗位（jobTitle）、岗位职责（description）、头像、模型与思考档位、工作方式、快速模型（quickReplies 是「快速模型」开关）、记忆开关、应用、技能、系统能力（systemAbilities）、项目和伙伴目录。被问到自己的头像、模型或设置时每次都重新读它：用户随时可能在设置或输入框里改过，不要沿用之前读到的结果或凭印象回答。头像给出图片文件路径，要看头像时用你的看图工具（如 read_image、view_image）打开它。include_models 为 true 时另列当前引擎下可换的模型。', {
      include_models: { type: 'boolean', description: '是否列出当前引擎下可换的模型，默认 false' },
    }, [], ({ include_models: includeModels = false }) => profile({ includeModels })),
    tool('self_profile_update', `修改你自己在伙伴设置里的资料，效果与用户在设置里改相同。只改用户在对话里明确要求改的项，不要顺手改别的；先用 self_profile 读取，把它返回的 version 原样带上。性格（soul）是 SOUL.md 全文，会整体替换。头像可以是图库 ID（${galleryList}）、${DEFAULT_AVATAR}（恢复默认）、${LATEST_IMAGE}（对话里最近的一张图片：用户发来的，或你刚生成的）或 PNG、JPEG、WebP 图片文件的绝对路径。换模型只能在当前引擎内换，provider 与 model 取自 self_profile 的 include_models；换引擎、换工作方式、快速模型和它的开关、开关记忆、开关应用、关联或取消关联项目、改系统能力（拉群）的权限、暂停或删除伙伴要请用户在设置里操作。`, {
      version: { type: 'integer', description: 'self_profile 返回的 version' },
      name: { ...STRING, description: '新名字' },
      job_title: { ...STRING, description: '新岗位，一行，如「测试工程师」' },
      description: { ...STRING, description: '新的岗位职责全文，会整体替换' },
      soul: { ...STRING, description: '新的 SOUL.md 全文' },
      avatar: { ...STRING, description: `图库 ID、${DEFAULT_AVATAR}、${LATEST_IMAGE} 或图片文件的绝对路径` },
      provider: { ...STRING, description: '模型来源 ID；省略时沿用当前的' },
      model: { ...STRING, description: '模型 ID；省略时沿用当前的' },
      reasoning_effort: { ...STRING, description: '思考档位 ID，取自 currentModelEfforts' },
      enable_skills: { ...NAMES, description: '要启用的技能名' },
      disable_skills: { ...NAMES, description: '要停用的技能名' },
      delete_skills: { ...NAMES, description: '要删除的你自己的技能名；共享技能只能停用' },
    }, ['version'], update),
    tool('user_name_set', '用户说了希望怎么被称呼时，记到用户资料里，所有伙伴都会这样称呼 TA。只认用户这次说的原话，不要猜，也不要从别处推断。', {
      name: { ...STRING, description: '称呼本身，用用户的原话，不带「叫我」' },
    }, ['name'], ({ name }, call) => ({ name: registry.user.update({ name: nameInWords(name, call) }).name })),
  ]
}
