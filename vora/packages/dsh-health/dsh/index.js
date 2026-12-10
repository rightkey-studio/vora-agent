import { HealthDomain, HealthError } from './domain.js'
import { HealthStore } from './store.js'
import { createAssistantTools, HEALTH_SKILL_DIRECTORY } from './tools.js'

export const name = 'dsh-health'
export const inject = ['connection', 'webServer']
export const RPC_CHANNEL = '/dsh-health'

function object(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new HealthError('INVALID_INPUT', '请求参数必须是对象')
  return value
}

export class HealthCoordinator {
  constructor(domain) { this.domain = domain }

  dispatch(endpoint, rawPayload) {
    const payload = object(rawPayload)
    if (endpoint === 'changes/version') return { cursor: this.domain.latestCursor() }
    if (endpoint === 'calendar/range') return this.domain.listDays(payload.from, payload.to)
    if (endpoint === 'day/get') return this.domain.getDay(payload.date)
    if (endpoint === 'goals/effective') return this.domain.effectiveGoals(payload.date)
    if (endpoint === 'library/search') return this.domain.searchLibrary(payload)
    if (endpoint === 'library/get') return this.domain.libraryItem(payload.id)
    if (endpoint === 'receipt/get') return this.domain.getReceipt(payload.requestId, 'human')
    if (endpoint === 'training/plan') return this.domain.saveFact('training_plan', payload)
    if (endpoint === 'training/record') return this.domain.saveFact('training_actual', payload)
    if (endpoint === 'meals/plan') return this.domain.saveFact('meal_plan', payload)
    if (endpoint === 'meals/record') return this.domain.saveFact('meal_actual', payload)
    if (endpoint === 'body/record') return this.domain.saveFact('body', payload)
    if (endpoint === 'goals/save') return this.domain.saveGoal(payload)
    if (endpoint === 'library/save') return this.domain.saveLibrary(payload)
    if (endpoint === 'record/correct') return this.domain.correctRecord(payload)
    throw new HealthError('INVALID_INPUT', `未知健康插件接口：${endpoint}`)
  }
}

export function createHealthRpcHandler(coordinator) {
  return async (endpoint, payload, signal) => {
    try {
      signal?.throwIfAborted()
      const value = coordinator.dispatch(endpoint, payload)
      signal?.throwIfAborted()
      return { ok: true, value }
    } catch (error) {
      if (signal?.aborted) return { ok: false, error: { code: 'aborted', message: '请求已取消', details: { fieldIssues: [] } } }
      if (error instanceof HealthError) return { ok: false, error: { code: 'bad-request', message: error.message, details: { domainCode: error.code, ...error.details, fieldIssues: error.details.fieldIssues ?? [] } } }
      console.error('[dsh-health] request failed:', error)
      return { ok: false, error: { code: 'command-error', message: '健康插件操作失败', details: { domainCode: 'STORAGE_FAILURE', fieldIssues: [] } } }
    }
  }
}

export function apply(ctx) {
  const store = new HealthStore()
  const domain = new HealthDomain(store)
  const coordinator = new HealthCoordinator(domain)
  // Vora's main task gets the health tools and the health-record skill on
  // whichever engine runs it; the Assistant may arrive after this plugin.
  ctx.inject(['assistantMain'], (scope) => {
    scope.effect(() => scope.assistantMain.provideCapabilities('健身饮食', { tools: createAssistantTools(domain), skills: [HEALTH_SKILL_DIRECTORY] }), 'dsh-health: assistant capabilities')
  })
  const stopRpc = ctx.connection.register(ctx, RPC_CHANNEL, createHealthRpcHandler(coordinator), { authority: 'loopback' })
  ctx.effect(() => async () => {
    await stopRpc()
    store.close()
  }, 'dsh-health: lifecycle')
}

