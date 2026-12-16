/** Browser-safe operations shared by the renderer, desktop broker and Host. */
import { navigation } from './navigation.mjs'

const messages = {
  'unknown-outcome': '执行结果未知，请查询原请求',
  conflict: '记录已发生变化，请刷新后重试',
  'access-denied': '当前操作未获授权',
  'not-found': '未找到对应记录',
  'host-closed': '运行服务已关闭',
  'invalid-argument': '请求参数无效',
  'unsupported-operation': '当前版本不支持该操作',
  forbidden: '当前窗口或项目没有访问权限',
  cancelled: '操作已取消',
  timeout: '请求超时，请查询操作状态',
  'transfer-failed': '文件传输失败',
  'terminal-failed': '终端操作失败',
  'terminal-busy': '终端仍在执行上一条命令',
  'request-failed': '请求失败，请查询操作状态',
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
const text = value => typeof value === 'string' && value.length <= 1024 * 1024
const id = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !value.includes('\0')
const count = value => Number.isSafeInteger(value) && value >= 0
const positive = value => count(value) && value > 0
const name = value => id(value) && value.length <= 255 && !/[\\/:*?"<>|\x00-\x1f]|[. ]$/u.test(value) &&
  !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(value)
const engine = value => value === 'dsh' || value === 'codex'
const data = value => typeof value === 'string' && value.length <= 32 * 1024 * 1024 && /^[A-Za-z0-9+/]*={0,2}$/u.test(value)
const mediaType = value => ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(value)
const content = {
  text, images: list(shape({ data, mediaType }, { name })), files: list(shape({ data, name }, { mediaType: id })),
  quote: value => value === null || shape({ messageId: id })(value),
}
const message = (required, extra) => {
  const check = shape(required, { ...content, ...extra })
  return value => check(value) && Boolean(value.text?.trim() || value.images?.length || value.files?.length)
}
const approval = shape({ decision: value => value === 'allow' || value === 'reject' })
const questions = shape({ answers: list(shape({ id }, { selected: list(text), text, other: text })) })
const empty = shape()
const chat = { chatId: id }
const queued = { ...chat, inputId: id }
const model = { ...chat, provider: id, model: id }
const owner = { ...chat, workspaceId: id }
const terminal = { ...owner, terminalId: id }
const validators = {
  'host/status': empty,
  'partners/list': empty,
  'partners/create': shape({ name: id }, { avatar: text }),
  'partners/chat': shape(chat, { beforeSeq: positive }),
  'partners/status': shape({ ...chat, clientId: id }),
  'partners/send': message({ ...chat, clientId: id }, { timeZone: id }),
  'partners/respond': shape({ ...chat, interactionId: id, answer: value => approval(value) || questions(value) }),
  'partners/events': shape({ ...chat, cursor: shape({ epoch: id, seq: count }) }),
  'partners/attachment': shape({ ...chat, id, mediaType }),
  'partners/interrupt': shape(chat),
  'partners/compact': shape(chat),
  'partners/queue/resume': shape(chat),
  'partners/queue/remove': shape(queued),
  'partners/queue/edit': message(queued),
  'partners/queue/hold': shape(queued),
  'partners/queue/release': shape(queued),
  'partners/model': shape(chat),
  'partners/model/describe': shape(model, { engine }),
  'partners/model/set': shape(model, { engine, reasoningEffort: id }),
  'partners/permission/set': shape({ ...chat, mode: id }),
  'partners/projects': shape(chat),
  'partners/profile': shape({ partnerId: id }),
  'partners/profile/update': shape({ partnerId: id, expectedVersion: positive }, { name: id, avatar: text, description: text, soul: text }),
  'partners/history/search': shape({ partnerId: id, query: id }),
  'partners/engines': empty,
  'tasks/list': empty,
  'tasks/draft': shape({}, { workingDir: value => value === null || (text(value) && value.length > 0 && !value.includes('\0')), engine }),
  'tasks/rename': shape({ sessionId: id, title: id }),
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
  'dsh-content/social/status': empty,
  'dsh-news/changes/version': empty,
  'dsh-organizer/shell/get': empty,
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
