import { canonical, closedObject, fail, isObject, optionalText, text, WorkbenchError } from './model/validate.js'
import { ADVICE_PROMPT_VERSION, generateAdvice, generateMotto, ModelUnavailableError, MOTTO_PROMPT_VERSION, resolveMainModel } from './overview-model.js'

const GENERATION_TIMEOUT = 120_000
const MAX_TITLE = 200
const MAX_BODY = 100_000
// workbenchCapture v2 is called when the user clicks「投递到工作台」in the
// content operations library, so it is a human action from that plugin's interface.
const CAPTURE_ACTOR = Object.freeze({ kind: 'human', ref: 'dsh-content', source: { kind: 'social-library' } })
const GENERATORS = {
  motto: { promptVersion: MOTTO_PROMPT_VERSION, source: (workbench) => workbench.mottoSource(), generate: generateMotto },
  advice: { promptVersion: ADVICE_PROMPT_VERSION, source: (workbench) => workbench.adviceSource(), generate: generateAdvice },
}

// Connection RPC failures must keep `details.issues` (KB-021).
export function failure(error) {
  if (error instanceof WorkbenchError) {
    return { ok: false, error: { code: 'bad-request', message: error.message, details: canonical({ ...error.details, domainCode: error.code, issues: [] }) } }
  }
  console.error('[dsh-workbench] internal command failure:', error)
  return { ok: false, error: { code: 'command-error', message: '工作台内部操作失败', details: { issues: [] } } }
}

function captureUrl(value, name) {
  const raw = text(value, name, { required: true, max: 2_000 })
  let url
  try {
    url = new URL(raw)
  } catch {
    fail('bad-request', `${name} 不是有效链接`)
  }
  if (!['http:', 'https:'].includes(url.protocol)) fail('bad-request', `${name} 只能是 http 或 https 链接`)
  return url.href
}

function externalRefs(value) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 10) fail('bad-request', 'externalRefs 必须是最多 10 项的数组')
  return value.map((entry, index) => {
    if (!isObject(entry) || !Object.values(entry).every((field) => typeof field === 'string' || Number.isFinite(field))) fail('bad-request', `externalRefs[${index}] 必须是只含字符串或数字的对象`)
    return canonical(entry)
  })
}

// The v2 payload shape is fixed by dsh-content. The user picks the space
// when delivering, and the delivery lands in「将来也许」until it is planned.
// Its text is stored as data only: nothing here reads it as an instruction or
// calls a model.
export function captureInput(payload) {
  closedObject(payload, ['spaceId', 'originKind', 'contentBlocks', 'contextText', 'externalRefs', 'idempotencyKey'], 'workbenchCapture')
  if (payload.originKind !== undefined && payload.originKind !== 'connector') fail('bad-request', 'originKind 只能是 connector')
  if (!Array.isArray(payload.contentBlocks) || payload.contentBlocks.length === 0 || payload.contentBlocks.length > 32) fail('bad-request', 'contentBlocks 必须是 1 到 32 项的数组')
  const texts = []
  const urls = []
  payload.contentBlocks.forEach((block, index) => {
    const name = `contentBlocks[${index}]`
    if (!isObject(block)) fail('bad-request', `${name} 必须是对象`)
    if (block.type === 'text') {
      closedObject(block, ['type', 'text'], name)
      const value = text(block.text, `${name}.text`, { max: MAX_BODY })
      if (value !== '') texts.push(value)
    } else if (block.type === 'url') {
      closedObject(block, ['type', 'url'], name)
      urls.push(captureUrl(block.url, `${name}.url`))
    } else {
      fail('bad-request', `${name} 只能是 text 或 url；工作台只保存正文和链接`)
    }
  })
  if (texts.length === 0 && urls.length === 0) fail('bad-request', '投递内容不能为空')
  const context = optionalText(payload.contextText, 'contextText', 500)
  const title = [...(texts[0]?.split('\n').find((line) => line.trim() !== '')?.trim() ?? urls[0])].slice(0, MAX_TITLE).join('')
  const body = [...texts, context, ...urls.map((url) => `[链接](${url})`)].filter(Boolean).join('\n\n').slice(0, MAX_BODY)
  const idempotencyKey = optionalText(payload.idempotencyKey, 'idempotencyKey', 200)
  return {
    spaceId: text(payload.spaceId, 'spaceId', { required: true, max: 100 }),
    title,
    body,
    someday: true,
    source: { kind: 'workbench-capture', urls, externalRefs: externalRefs(payload.externalRefs), ...(context === null ? {} : { context }) },
    ...(idempotencyKey === null ? {} : { idempotencyKey }),
  }
}

function mottoView(date, overview) {
  if (overview === null) return { date, status: 'none', text: null }
  return { date: overview.date, status: overview.status, text: overview.status === 'ready' ? overview.payload.motto : null }
}

function adviceView(date, overview) {
  if (overview === null) return { date, status: 'none', suggestions: [], generatedAt: null, model: null, error: null }
  return { date: overview.date, status: overview.status, suggestions: overview.payload.suggestions ?? [], generatedAt: overview.generatedAt, model: overview.model, error: overview.error }
}

export class WorkbenchCoordinator {
  constructor(ctx, workbench, { resolveModel = resolveMainModel } = {}) {
    this.ctx = ctx
    this.workbench = workbench
    this.resolveModel = resolveModel
    this.generations = new Map()
    this.lifetime = new AbortController()
  }

  assertOpen() {
    if (this.lifetime.signal.aborted) throw new WorkbenchError('unavailable', '工作台已停用')
  }

  capture(payload) {
    this.assertOpen()
    return this.workbench.createItem(captureInput(payload), CAPTURE_ACTOR)
  }

  // The in-process task is registered before the first await, so concurrent
  // requests share it; the database claim keeps another process (or a stale
  // row) from starting a second generation.
  async generate(kind, { regenerate }) {
    this.assertOpen()
    const date = this.workbench.workDate()
    const key = `${date}:${kind}`
    const running = this.generations.get(key)
    if (running !== undefined) return running
    const existing = this.workbench.getOverview({ kind, date })
    if (!regenerate && existing !== null && existing.status !== 'generating') return existing
    const task = this.run(kind, date, regenerate).finally(() => this.generations.delete(key))
    this.generations.set(key, task)
    return task
  }

  async run(kind, date, regenerate) {
    const model = await this.resolveModel(this.ctx)
    this.assertOpen()
    const generator = GENERATORS[kind]
    const claim = this.workbench.claimOverview({ kind, date, promptVersion: generator.promptVersion, regenerate })
    if (!claim.claimed) return claim.overview
    const { generationId } = claim
    const signal = AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(GENERATION_TIMEOUT)])
    try {
      const result = await generator.generate(model, generator.source(this.workbench), signal)
      this.assertOpen()
      return this.workbench.finishOverview({ kind, date, generationId, payload: result.payload, model: result.model })
    } catch (error) {
      this.assertOpen()
      return this.workbench.failOverview({ kind, date, generationId, error: error?.message })
    }
  }

  // Generated once on the first request of the work day; a failed or
  // unavailable model leaves the motto empty, never a fallback text.
  async motto() {
    const date = this.workbench.workDate()
    try {
      return mottoView(date, await this.generate('motto', { regenerate: false }))
    } catch (error) {
      if (error instanceof ModelUnavailableError) return { date, status: 'unavailable', text: null }
      throw error
    }
  }

  getAdvice() {
    this.assertOpen()
    const date = this.workbench.workDate()
    return adviceView(date, this.workbench.getOverview({ kind: 'advice', date }))
  }

  // Only an explicit request generates advice; failures are retryable errors.
  async generateAdvice() {
    let overview
    try {
      overview = await this.generate('advice', { regenerate: true })
    } catch (error) {
      if (error instanceof ModelUnavailableError) throw new WorkbenchError('model-unavailable', `今日建议暂时无法生成：${error.message}`, { retryable: true })
      throw error
    }
    if (overview.status === 'failed') throw new WorkbenchError('model-failed', `今日建议生成失败：${overview.error}`, { retryable: true })
    return adviceView(overview.date, overview)
  }

  async close() {
    this.lifetime.abort()
    await Promise.allSettled(this.generations.values())
  }
}
