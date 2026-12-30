import { appearanceOperations } from './appearance.mjs'
import { pluginOperations } from './plugins.mjs'
import { executionOperations } from './execution.mjs'
/** Browser-safe operations shared by the renderer, desktop broker and Host. */
import { contentOperations } from './content.mjs'
import { connectorOperations } from './connectors.mjs'
import { winAigcOperations } from './win-aigc.mjs'
import { canvasOperations } from './canvas.mjs'
import { voiceOperations } from './voice.mjs'
import { operations as workspace } from './workspace.mjs'
import { operations as automation } from './automation.mjs'
import { operations as replyFiles } from './reply-files.mjs'
import { navigation } from './navigation.mjs'

const messages = {
  'unknown-outcome': '执行结果未知，请查询原请求',
  conflict: '记录已发生变化，请刷新后重试',
  'access-denied': '当前操作未获授权',
  'invalid-input': '请检查消息的长度和附件数量',
  'invalid-attachment': '附件无法读取，请重新添加',
  'partner-unavailable': '请恢复伙伴后重试',
  'model-unavailable': '还没有可用的模型，请先选择或配置模型',
  'thread-in-use': '这个对话仍在 ChatGPT 或 Codex 中使用，请先完全退出',
  'input-sent': '原消息已发送',
  'input-held': '这条消息正在编辑，保存后才能立即发送',
  'steer-unavailable': '现在不能立即发送，消息会按顺序发送',
  'steer-refused': '没能立即发送，消息还在队列里',
  'not-found': '未找到对应记录',
  'duplicate-name': '已有同名伙伴',
  'connector-duplicate': '已有同名的连接器',
  'connector-hidden': '隐藏的密钥需要重新填写',
  'version-conflict': '内容在别处改过，请核对后重试',
  'invalid-group': '群聊的设置无效，请检查名称、成员和回答方式',
  'not-member': '这位伙伴不在群里',
  'clear-group-work': '正在做群里交办的工作，做完再清空',
  'group-work': '这是群里交办的工作，请到群里处理',
  'conversation-opened': '这是伙伴自己开的对话，请直接发一条消息',
  'already-started': '这件任务已经开工，不能再换负责人',
  'task-busy': '这件任务还在做，停下来以后再处理',
  'schedule-past': '这个时间已经过了，换一个以后的时间',
  'schedule-resting': '伙伴已暂停，或者对话已归档，恢复以后再执行',
  'schedule-exists': '这段对话里已经有同名的定时任务',
  'invalid-schedule': '请检查定时任务的时间',
  scheduled: '这是定时任务到点要做的事，在定时任务里重新执行',
  'invalid-task': '任务要有标题，也要交给能做它的伙伴',
  'plan-changed': '计划已经更新或已经批准，请看最新一版',
  'host-closed': '运行服务已关闭',
  'invalid-argument': '请求参数无效',
  'unsupported-operation': '当前版本不支持该操作',
  forbidden: '当前窗口或项目没有访问权限',
  cancelled: '操作已取消',
  timeout: '请求超时，请查询操作状态',
  'transfer-failed': '文件传输失败',
  'terminal-failed': '终端操作失败',
  'terminal-busy': '终端仍在执行上一条命令',
  'voice-key-missing': '还没有填写 MOSS 密钥',
  'voice-key-refused': 'MOSS 密钥不可用，请检查后重新填写',
  'voice-balance': 'MOSS 账户余额不足，请充值后再试',
  'voice-busy': 'MOSS 请求太频繁，请稍后再试',
  'voice-offline': '连不上 MOSS，请检查网络后重试',
  'voice-refused': 'MOSS 没有完成这次请求，请稍后再试',
  'voice-model-missing': '还没有下载语音识别模型',
  'voice-engine': '这台电脑上识别不了语音，可以在「设置 · 语音」里改用 MOSS',
  'voice-prompt-long': '伙伴的性格写得太长，通话里带不下，请精简后再打',
  'request-failed': '请求失败，请查询操作状态',
  'invalid-reference': '画布里有已经不能使用的文件',
  'too-large': '内容超过了大小上限',
  'group-running': '这个编组正在运行，结束后再改',
  'signed-out': '登录已失效，请重新登录',
  offline: '连不上 Vora，请检查网络后重试',
  'vora-unavailable': 'Vora 暂时没有响应，请稍后重试',
}

/** Errors carry public, fixed messages. Native exceptions stay in the owning process. */
export class ApiError extends Error {
  constructor(code) {
    const safe = Object.hasOwn(messages, code) ? code : 'request-failed'
    super(messages[safe])
    this.name = 'ApiError'
    this.code = safe
  }
}

const record = value => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
const shape = (required = {}, optional = {}) => {
  const fields = { ...required, ...optional }
  return payload => record(payload) &&
    Object.keys(required).every(key => Object.hasOwn(payload, key)) &&
    Object.keys(payload).every(key => Object.hasOwn(fields, key) && fields[key](payload[key]))
}
const list = (check, limit = 64) => value => Array.isArray(value) && value.length <= limit && value.every(check)
const FOLDERS = list(value => text(value) && value.length > 0 && !value.includes('\0'), 16)
const text = value => typeof value === 'string' && value.length <= 1024 * 1024
const skillDir = value => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !value.includes('\0')
const id = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !value.includes('\0')
const count = value => Number.isSafeInteger(value) && value >= 0
const positive = value => count(value) && value > 0
const name = value => id(value) && value.length <= 255 && !/[\\/:*?"<>|\x00-\x1f]|[. ]$/u.test(value) &&
  !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(value)
const engine = value => ['dsh', 'codex', 'antigravity', 'opencode', 'pi'].includes(value)
const data = value => typeof value === 'string' && value.length <= 32 * 1024 * 1024 && /^[A-Za-z0-9+/]*={0,2}$/u.test(value)
const mediaType = value => ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(value)
const attachmentId = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value)
const storedImage = shape({ id: attachmentId, mediaType }, { name })
// A file kept as the record of a conversation says which; a conversation chosen for a message is only named (partners/core/conversations).
const storedFile = shape({ id: attachmentId, name }, { conversation: shape({ id, title: text }) })
const newConversation = shape({ conversation: id })
const newImage = shape({ data, mediaType }, { name })
const newFile = shape({ data, name }, { mediaType: id })
const content = {
  text: value => text(value) && value.length <= 100_000,
  images: list(item => storedImage(item) || newImage(item), 4),
  files: list(item => storedFile(item) || newFile(item) || newConversation(item), 10),
  quote: value => value === null || shape({ messageId: id })(value),
}
const message = (required, extra) => {
  const check = shape(required, { ...content, ...extra })
  return value => check(value) && Boolean(value.text?.trim() || value.images?.length || value.files?.length)
}
const approval = shape({ decision: value => value === 'allow' || value === 'reject' })
const questions = shape({ answers: list(shape({ id }, { selected: list(text), custom: text })) })
const empty = shape()
const partner = { partnerId: id }
const booleanFlag = value => typeof value === 'boolean'
const memoryEntry = { ...partner, filename: name, expectedUpdatedAt: id }
const chat = { chatId: id }
const queued = { ...chat, inputId: id }
const model = { provider: id, model: id }
// A partner that does not exist yet has no chat; what it can be given is read for the engine named.
const chosenOrNew = (required, optional) => value => shape({ ...chat, ...required }, optional)(value) || shape({ engine, ...required })(value)
const group = { groupId: id }
const groupSettings = {
  name: value => text(value) && value.length <= 255, avatar: value => text(value) && value.length <= 512,
  answers: value => ['all', 'mentioned', 'one'].includes(value), answererId: value => value === null || id(value),
  waitMinutes: value => [0, 1, 2, 5].includes(value), maxSpeakers: value => positive(value) && value <= 8, projectIds: list(id),
}
const nullableId = value => value === null || id(value)
const task = { taskId: id }
const taskOwner = value => value === null || shape({ kind: kind => kind === 'user' })(value) || shape({ kind: kind => kind === 'partner', id }, { name: text })(value)
const taskTitle = value => text(value) && value.trim().length > 0 && value.length <= 2000
// When a scheduled task is due; whether it is a time there is, the Host knows.
const clock = value => text(value) && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const scheduleRule = value => [
  shape({ repeat: kind => kind === 'once', time: clock, date: value => text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) }), shape({ repeat: kind => ['day', 'work'].includes(kind), time: clock }),
  shape({ repeat: kind => kind === 'week', time: clock, days: value => list(day => positive(day) && day <= 7)(value) && value.length > 0 }), shape({ repeat: kind => kind === 'month', time: clock, monthDay: day => positive(day) && day <= 31 }),
  shape({ repeat: kind => kind === 'every', minutes: positive, from: count }),
].some(check => check(value))
const due = value => value === null || positive(value)
const owner = { ...chat, workspaceId: id }
const terminal = { ...owner, terminalId: id }
const providerName = value => id(value) && /^[a-z][a-z0-9-]{0,47}$/.test(value) && !Object.hasOwn(Object.prototype, value)
const modelKey = value => text(value) && value.length <= 4096 && /^\S+$/.test(value)
function providerURL(value) {
  if (!id(value) || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
}
// How far a partner may go with each system ability; the Host knows which there are.
const leaves = value => record(value) && Object.values(value).every(leave => ['off', 'ask', 'always'].includes(leave))
const validators = {
  ...workspace, ...replyFiles, ...automation, ...contentOperations, ...winAigcOperations, ...canvasOperations, ...voiceOperations, ...pluginOperations, ...appearanceOperations, ...executionOperations, ...connectorOperations,
  'preferences/plugins': empty,
  'preferences/changes': empty,
  'preferences/presets': empty,
  'preferences/models': empty,
  'preferences/default-model': empty,
  'preferences/deepseek/start': empty,
  'preferences/deepseek/details': empty,
  'preferences/deepseek/authorize': empty,
  'preferences/deepseek/cancel': empty,
  'preferences/deepseek/sign-out': empty,
  'preferences/preset/read': shape({ id }),
  'preferences/preset/default': shape({ id }),
  'preferences/configure': shape({ plugin: v => v === 'assistant', revision: id, config: record }),
  'preferences/key': shape({ key: value => value === null || modelKey(value) }),
  'preferences/provider/add': shape({ name: providerName, url: providerURL, api: v => ['openai-completions', 'openai-responses', 'anthropic-messages'].includes(v), key: modelKey, models: v => list(id)(v) && v.length > 0 && new Set(v).size === v.length, revision: count }),
  'preferences/provider/remove': shape({ name: providerName, revision: count }),
  'preferences/provider/engine': shape({ name: providerName, engine: value => value === 'dsh' || value === 'pi' }),
  'preferences/model/select': shape({ engine, provider: id, model: id }),
  'partners/engines/codex/disconnect': empty,
  'partners/engines/codex/own-config': shape({ enabled: booleanFlag }),
  'account/avatar': shape({ ticket: value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(value) }),
  'account/session/get': shape({}, { fresh: booleanFlag }),
  'account/session/send-code': shape({ email: id }),
  'account/session/sign-in': value => shape({ method: v => v === 'email', email: id, code: id })(value) || shape({ method: v => v === 'browser' }, { provider: id })(value),
  'account/session/skip': empty,
  'account/session/cancel': empty,
  'account/session/reopen': empty,
  'account/session/sign-out': empty,
  'tools/mcp': shape(chat),
  'feedback/get': shape({ ...chat, seq: positive }),
  'feedback/set': shape({ ...chat, seq: positive, version: value => value === null || id(value),
    rating: value => value === null || value === 'positive' || value === 'negative' },
    { note: value => id(value) && value.length <= 500 }),
  'host/status': empty,
  'partners/list': empty,
  'partners/create': shape({ name: id }, {
    avatar: text, jobTitle: text, description: text, soul: text, projects: list(id), disabledApps: list(id), disabledSkills: list(id, 512), disabledConnectors: list(id), speaker: id, system: leaves,
    model: shape({ engine, provider: id, model: id }, { reasoningEffort: id }),
  }),
  'partners/chat': shape(chat, { beforeSeq: positive, limit: value => positive(value) && value <= 200 }),
  'partners/status': shape({ ...chat, clientId: id }),
  'partners/send': message({ ...chat, clientId: id }, { timeZone: id, taskId: id }),
  'partners/respond': shape({ ...chat, interactionId: id, answer: value => approval(value) || questions(value) }, { by: value => id(value) && value.length <= 80 }),
  'partners/request/answer': shape({ requestId: id, decision: value => ['once', 'always', 'refuse'].includes(value) }, { folders: FOLDERS }),
  'partners/first-talk/begin': shape({ ...chat, lang: value => ['zh', 'en'].includes(value) }, { want: text }),
  'partners/first-talk/set': shape(chat, { call: text, style: text, name: text }),
  'partners/events': shape({ ...chat, cursor: shape({ epoch: id, seq: count }) }),
  'partners/file': shape({ ...chat, id: attachmentId }),
  'partners/attachment': shape({ ...chat, id, mediaType }),
  'partners/interrupt': shape(chat),
  'partners/work/stop': shape({ ...chat, workId: id }),
  'partners/warm': shape(chat),
  'partners/compact': shape(chat),
  'partners/clear': shape(chat),
  'partners/continue': shape(chat),
  'partners/plan/set': shape({ ...chat, on: booleanFlag }),
  'partners/plan/start': shape({ ...chat, planId: id }),
  'partners/queue/resume': shape(chat),
  'partners/queue/remove': shape(queued),
  'partners/queue/edit': message(queued),
  'partners/queue/hold': shape(queued),
  'partners/queue/release': shape(queued),
  'partners/queue/steer': shape(queued),
  'partners/model': shape({}, chat),
  'partners/model/describe': chosenOrNew(model, { engine }),
  'partners/model/set': shape({ ...chat, ...model }, { engine, reasoningEffort: id }),
  'partners/permission/set': shape({ ...chat, mode: id }),
  'partners/folders': shape(chat),
  'partners/steer': message({ ...chat, clientId: id }, { timeZone: id }),
  'partners/suggestion': shape(chat),
  'partners/context': shape({ ...chat, messageId: id }),
  'partners/context/lanes': shape(chat),
  'partners/context/latest': shape(),
  'partners/skills': chosenOrNew({}),
  'skills/list': shape(), 'skills/read': shape({ dir: skillDir }), 'skills/save': shape({ dir: skillDir, text, revision: id }),
  'partners/folders/files': shape(chat),
  'partners/projects/set': shape({ ...partner, projectId: id, linked: booleanFlag }),
  'partners/skills/set': shape({ ...partner, names: list(id, 512), enabled: booleanFlag }),
  'partners/skills/remove': shape({ ...partner, name: id }),
  'partners/avatar/upload': shape({ ...partner, expectedVersion: positive, data, mediaType }),
  'partners/memory/update': shape(memoryEntry, { title: text, body: text }),
  'partners/memory/remove': shape(memoryEntry),
  'partners/user': empty,
  'partners/user/set': shape({}, { name: text, about: text }),
  'partners/prompts': empty,
  'partners/prompts/set': shape({ id, text: value => value === null || text(value) }),
  'partners/user/learned/enabled': shape({ enabled: booleanFlag }),
  'partners/user/learned/set': shape({ id, text }),
  'partners/user/learned/remove': shape({ id }),
  'partners/model/favorite': shape({ engine, provider: id, model: id, favorite: booleanFlag }),
  'partners/quick-model/set': shape(partner, { enabled: booleanFlag, route: shape({ engine, provider: id, model: id }, { reasoningEffort: value => value === null || id(value) }) }),
  'partners/work-mode/set': shape({ ...partner, preset: id }),
  'partners/apps': shape({}, partner),
  'partners/apps/set': shape({ ...partner, apps: list(id), enabled: booleanFlag }),
  'partners/connectors': shape({}, partner),
  'partners/connectors/set': shape({ ...partner, connectors: list(id), enabled: booleanFlag }),
  'partners/avatar': shape(partner),
  'partners/memory': shape(partner),
  'partners/folder': shape(partner),
  'partners/folder/open': shape(partner),
  'partners/quick-model': shape(partner),
  'partners/delete': shape(partner),
  'partners/memory/enabled': shape({ ...partner, enabled: booleanFlag }),
  'partners/pause': shape({ ...partner, paused: booleanFlag }),
  'partners/hide': shape({ ...partner, hidden: booleanFlag }),
  'partners/pin': shape({ ...partner, pinned: booleanFlag }),
  'partners/engines/codex/restore': empty,
  'partners/engines/codex/open-app': empty,
  'partners/profile': shape({ partnerId: id }),
  'partners/profile/update': shape({ partnerId: id, expectedVersion: positive }, { name: id, avatar: text, jobTitle: text, description: text, soul: text, system: leaves }),
  'partners/history/search': shape({ partnerId: id, query: id }),
  'partners/engines': empty,
  'partners/engines/antigravity': empty,
  'partners/engines/antigravity/disconnect': empty,
  'partners/engines/antigravity/restore': empty,
  'partners/engines/antigravity/own-config': shape({ enabled: booleanFlag }),
  'partners/engines/antigravity/start': shape({ task: value => value === 'install' || value === 'update' || value === 'login' }),
  'partners/engines/antigravity/cancel': empty,
  'partners/engines/opencode': empty,
  'partners/engines/opencode/disconnect': empty,
  'partners/engines/opencode/restore': empty,
  'partners/engines/opencode/own-config': shape({ enabled: booleanFlag }),
  'partners/engines/opencode/start': shape({ task: value => value === 'install' || value === 'update' || value === 'login' }),
  'partners/engines/opencode/cancel': empty,
  'partners/engines/pi': empty,
  'partners/engines/pi/start': shape({ task: value => value === 'install' || value === 'update' }),
  'partners/engines/pi/cancel': empty,
  'groups/list': empty,
  'groups/create': shape({ members: list(id) }, groupSettings),
  'groups/open': shape(group, { beforeSeq: positive, limit: value => positive(value) && value <= 100 }),
  'groups/events': shape({ ...group, cursor: shape({ epoch: id, seq: count }) }),
  'groups/send': message({ ...group, clientId: id }),
  'groups/stop': shape(group),
  'groups/continue': shape(group),
  'groups/work/stop': shape({ ...group, workId: id }),
  'groups/update': shape(group, { members: list(id), ...groupSettings }),
  'groups/delete': shape(group),
  'groups/avatar': shape(group),
  'groups/avatar/upload': shape({ ...group, data, mediaType }),
  'groups/read/wrong': shape({ ...group, messageId: id, partnerId: id, wrong: booleanFlag }),
  'groups/search': shape(group, { query: value => text(value) && value.length <= 512, kind: value => ['text', 'image', 'video', 'link', 'file'].includes(value), beforeSeq: positive, limit: value => positive(value) && value <= 100 }),
  'groups/around': shape({ ...group, messageId: id }),
  'groups/context': shape({ ...group, partnerId: id, messageId: id }),
  'groups/context/lanes': shape(group),
  'groups/attachment': shape({ ...group, id: attachmentId, mediaType }),
  'groups/file': shape({ ...group, id: attachmentId }),
  'schedules/list': empty,
  'schedules/events': shape({ cursor: shape({ epoch: id, seq: count }) }),
  'schedules/update': shape(task, { on: booleanFlag, rule: scheduleRule }),
  'schedules/delete': shape(task),
  'schedules/restore': shape(task),
  'schedules/run': shape(task),
  'board/list': empty,
  'board/events': shape({ cursor: shape({ epoch: id, seq: count }) }),
  'board/add': shape({ title: taskTitle }, { projectId: nullableId, dueAt: due }),
  'board/update': shape(task, { title: taskTitle, goal: value => text(value) && value.length <= 10_000, owner: taskOwner, projectId: nullableId, dueAt: due }),
  'board/move': shape({ ...task, beforeId: nullableId }),
  'board/open': shape(task),
  'board/start': shape(task),
  'board/accept': shape(task),
  'board/return': shape({ ...task, text: value => text(value) && value.trim().length > 0 && value.length <= 100_000 }),
  'board/carry-on': shape(task),
  'board/drop': shape(task),
  'board/reopen': shape(task),
  'board/delete': shape(task),
  'board/plan/start': shape({ planId: id, rows: list(shape({ id, on: booleanFlag, owner: taskOwner })) }),
  'board/plan/dismiss': shape({ planId: id }),
  'projects/list': shape({}, { archived: booleanFlag }),
  'projects/create': shape({ name: id }, { folders: FOLDERS, partners: list(id) }),
  'projects/update': shape({ projectId: id }, {
    name: id,
    folders: FOLDERS,
    partners: list(id),
    pinned: booleanFlag,
    archived: booleanFlag,
  }),
  'projects/delete': shape({ projectId: id }),
  'conversations/search': shape({}, { query: text, except: id, limit: value => positive(value) && value <= 50 }),
  'conversations/get': shape(chat),
  'conversations/markdown': shape(chat),
  'tasks/list': shape({}, { archived: booleanFlag }),
  'tasks/draft': shape({}, { projectId: value => value === null || id(value), engine }),
  'tasks/assign': shape({ sessionId: id, partnerId: value => value === null || id(value) }),
  'tasks/rename': shape({ sessionId: id, title: id }),
  'tasks/archive': shape({ sessionId: id, archived: booleanFlag }),
  'tasks/delete': shape({ sessionId: id }),
  'draft/get': shape(chat),
  'draft/save': shape({ ...chat, text, revision: count }),
  'models/list': empty,
  'navigation/get': empty,
  'navigation/set': navigation,
  'settings/list': empty,
  'plugins/list': empty,
  'workspaces/list': empty,
  'dsh-vora/session/get': empty,
  'files/list': shape({ projectId: id }),
  'files/upload': shape({ projectId: id, fileId: id, name }),
  'files/download': shape({ projectId: id, name }),
  'files/read': shape({ fileId: id, offset: count, length: n => positive(n) && n <= 1024 * 1024 }),
  'terminal/open': shape(owner),
  'terminal/send': shape({ ...terminal, text, submit: value => typeof value === 'boolean' }),
  'terminal/read': shape(terminal, { after: count }),
  'terminal/close': shape(terminal),
}

/** Frozen operation names for the capability handshake. */
export const operations = Object.freeze(Object.keys(validators))

/**
 * Validate only the payload. The service must also authorize the owner.
 * @param {string} operation Public operation name.
 * @param {unknown} payload Structured-clone input.
 * @returns {object} The original input after validation.
 */
export function validate(operation, payload) {
  if (typeof operation !== 'string' || !Object.hasOwn(validators, operation)) throw new ApiError('unsupported-operation')
  if (!validators[operation](payload)) throw new ApiError('invalid-argument')
  return payload
}

/**
 * Bound each call even when a disconnected transport never settles. No automatic retries.
 * @param {Function} transport Accepts operation, validated payload and an AbortSignal in options.
 * @returns {object} A request client with per-call cancellation and deadlines.
 */
export function createClient(transport) {
  return {
    async request(operation, payload, { signal, timeoutMs = 30000 } = {}) {
      validate(operation, payload)
      if (!positive(timeoutMs) || timeoutMs > 2147483647) throw new ApiError('invalid-argument')
      if (signal?.aborted) throw new ApiError('cancelled')
      const controller = new AbortController()
      const pending = Promise.withResolvers()
      const stop = code => {
        const error = new ApiError(code)
        pending.reject(error)
        controller.abort(error)
      }
      const cancel = () => stop('cancelled')
      signal?.addEventListener('abort', cancel, { once: true })
      const timer = setTimeout(() => stop('timeout'), timeoutMs)
      try {
        Promise.resolve(transport(operation, payload, { signal: controller.signal })).then(pending.resolve, pending.reject)
        return await pending.promise
      } catch (error) {
        throw error instanceof ApiError ? error : new ApiError(error?.code)
      } finally {
        clearTimeout(timer)
        signal?.removeEventListener('abort', cancel)
      }
    },
  }
}
