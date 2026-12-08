import { failure } from './coordinator.js'
import { activityEntry } from './model/history.js'
import { boolean, closedObject, fail, id, integer, isObject, oneOf } from './model/validate.js'

// The channel name is shared with the voice task controls; it never changes.
export const RPC_CHANNEL = '/dsh-organizer'

const SPACE_PAGE = 500
const ACTIVITY_LIMIT = 50
const PROJECT_STATUSES = ['planned', 'active', 'paused', 'done', 'dropped']

function payload(value, endpoint, allowed) {
  if (value === undefined) return {}
  closedObject(value, allowed, endpoint)
  return value
}

function humanActor(endpoint) {
  return { kind: 'human', ref: 'user', source: { kind: 'workbench-ui', endpoint } }
}

// Which dates the detail panel marks as required when they are missing.
function requiredDates(workbench) {
  const { settings } = workbench.getSettings()
  return { plannedDate: settings.requirePlannedDate, projectTargetDate: settings.requireProjectTargetDate }
}

function spaceItems(workbench, spaceId) {
  const items = []
  for (let page; page === undefined || page.length === SPACE_PAGE; items.push(...page)) {
    page = workbench.listItems({ spaceId, limit: SPACE_PAGE, offset: items.length }).items
  }
  return items
}

export class WorkbenchRpc {
  constructor(workbench, coordinator) {
    this.workbench = workbench
    this.coordinator = coordinator
  }

  async dispatch(endpoint, raw) {
    if (raw !== undefined && !isObject(raw)) fail('bad-request', `${endpoint} payload 必须是对象`)
    const workbench = this.workbench
    switch (endpoint) {
      case 'changes/version':
        payload(raw, endpoint, [])
        return { cursor: workbench.latestCursor() }
      case 'shell/get': {
        payload(raw, endpoint, [])
        const { resolutions, executors } = workbench.listDefinitions()
        return {
          spaces: workbench.spaceSummaries(),
          resolutions: Object.fromEntries(resolutions.map(({ id: resolutionId, label, outcome }) => [resolutionId, { label, outcome }])),
          executors: executors.map(({ id: executorId, label, archivedAt }) => ({ id: executorId, label, archived: archivedAt !== null })),
          cursor: workbench.latestCursor(),
        }
      }
      case 'today/get':
        payload(raw, endpoint, [])
        return workbench.today()
      case 'space/get': {
        const spaceId = id(payload(raw, endpoint, ['spaceId']).spaceId, 'spaceId')
        // First, so a rollover it performs is already reflected in the items;
        // the「本期」filter compares item.cycleId with it.
        const cycle = workbench.ensureCurrentCycle()
        const space = workbench.spaceSummaries().find((entry) => entry.id === spaceId) ?? fail('not-found', `找不到空间 ${spaceId}`)
        return {
          space,
          types: workbench.listDefinitions().types.filter((type) => type.enabled),
          projects: workbench.listProjects({ spaceId, statuses: PROJECT_STATUSES }).projects,
          items: spaceItems(workbench, spaceId),
          cycle,
          date: workbench.workDate(),
          cursor: workbench.latestCursor(),
        }
      }
      case 'items/get': {
        const { itemId } = payload(raw, endpoint, ['itemId'])
        const { item } = workbench.getItem({ itemId })
        return { item, activity: workbench.auditLog({ recordKind: 'item', recordId: item.id, limit: ACTIVITY_LIMIT }).map(activityEntry), required: requiredDates(workbench), cursor: workbench.latestCursor() }
      }
      case 'projects/get':
        return { ...workbench.getProject(payload(raw, endpoint, ['projectId'])), required: requiredDates(workbench) }
      case 'cycle/get': {
        const { number } = payload(raw, endpoint, ['number'])
        return workbench.getCycle(number === undefined ? {} : { number: integer(number, 'number', { min: 1 }) })
      }
      case 'motto/get':
        payload(raw, endpoint, [])
        return this.coordinator.motto()
      case 'advice/get':
        payload(raw, endpoint, [])
        return this.coordinator.getAdvice()
      case 'advice/generate':
        payload(raw, endpoint, [])
        return this.coordinator.generateAdvice()
      case 'definitions/get': {
        payload(raw, endpoint, [])
        const tagUsage = workbench.tagUsage()
        const executorUsage = workbench.executorUsage()
        const { cursor, ...definitions } = workbench.listDefinitions()
        const { settings, version: settingsVersion } = workbench.getSettings()
        return {
          ...definitions,
          tags: definitions.tags.map((tag) => ({ ...tag, usage: tagUsage[tag.id] ?? 0 })),
          executors: definitions.executors.map((executor) => ({ ...executor, usage: executorUsage[executor.id] ?? 0 })),
          settings, settingsVersion, cursor,
        }
      }
      case 'spaces/create':
        return workbench.createSpace(payload(raw, endpoint, ['key', 'name', 'brief']), humanActor(endpoint))
      case 'spaces/update':
        return workbench.updateSpace(payload(raw, endpoint, ['spaceId', 'expectedVersion', 'patch']), humanActor(endpoint))
      case 'spaces/set-archived':
        return workbench.setSpaceArchived(payload(raw, endpoint, ['spaceId', 'expectedVersion', 'archived']), humanActor(endpoint))
      case 'types/create':
        return workbench.createType(payload(raw, endpoint, ['name', 'base', 'requireVerification', 'fields']), humanActor(endpoint))
      case 'types/update':
        return workbench.updateType(payload(raw, endpoint, ['typeId', 'expectedVersion', 'patch']), humanActor(endpoint))
      case 'tags/create':
        return workbench.createTag(payload(raw, endpoint, ['label']), humanActor(endpoint))
      case 'tags/update':
        return workbench.updateTag(payload(raw, endpoint, ['tagId', 'expectedVersion', 'patch']), humanActor(endpoint))
      case 'executors/create':
        return workbench.createExecutor(payload(raw, endpoint, ['label']), humanActor(endpoint))
      case 'executors/update':
        return workbench.updateExecutor(payload(raw, endpoint, ['executorId', 'expectedVersion', 'patch']), humanActor(endpoint))
      case 'resolutions/create':
        return workbench.createResolution(payload(raw, endpoint, ['label', 'outcome', 'appliesTo']), humanActor(endpoint))
      case 'resolutions/update':
        return workbench.updateResolution(payload(raw, endpoint, ['resolutionId', 'expectedVersion', 'patch']), humanActor(endpoint))
      case 'settings/update':
        return workbench.updateSettings(payload(raw, endpoint, ['expectedVersion', 'patch']), humanActor(endpoint))
      case 'cycle/save-draft':
        return workbench.saveCycleDraft(payload(raw, endpoint, ['cycleId', 'expectedVersion', 'expectedRevision', 'goal', 'decisions']), humanActor(endpoint))
      case 'cycle/confirm':
        return workbench.confirmCyclePlan(payload(raw, endpoint, ['cycleId', 'expectedVersion', 'goal', 'decisions']), humanActor(endpoint))
      case 'projects/set-status': {
        const { projectId, expectedVersion, status } = payload(raw, endpoint, ['projectId', 'expectedVersion', 'status'])
        return workbench.setProjectStatus({ projectId, expectedVersion, status: oneOf(status, ['active', 'paused', 'done'], 'status') }, humanActor(endpoint))
      }
      case 'projects/set-target-date': {
        const { projectId, expectedVersion, targetDate } = payload(raw, endpoint, ['projectId', 'expectedVersion', 'targetDate'])
        if (targetDate === undefined) fail('bad-request', 'targetDate 必须是日期或 null')
        return workbench.updateProject({ projectId, expectedVersion, patch: { targetDate } }, humanActor(endpoint))
      }
      // A date always takes the item out of「将来也许」; clearing leaves that choice alone.
      case 'items/set-planned-date': {
        const { itemId, expectedVersion, plannedDate } = payload(raw, endpoint, ['itemId', 'expectedVersion', 'plannedDate'])
        if (plannedDate === undefined) fail('bad-request', 'plannedDate 必须是日期或 null')
        return workbench.updateItem({ itemId, expectedVersion, patch: plannedDate === null ? { plannedDate } : { plannedDate, someday: false } }, humanActor(endpoint))
      }
      case 'items/set-priority': {
        const { itemId, expectedVersion, priority } = payload(raw, endpoint, ['itemId', 'expectedVersion', 'priority'])
        return workbench.updateItem({ itemId, expectedVersion, patch: { priority: integer(priority, 'priority', { min: 0, max: 4 }) } }, humanActor(endpoint))
      }
      case 'items/set-status':
        return workbench.setStatus(payload(raw, endpoint, ['itemId', 'expectedVersion', 'status', 'resolutionId']), humanActor(endpoint))
      case 'items/review':
        return workbench.reviewItem(payload(raw, endpoint, ['itemId', 'expectedVersion', 'result', 'method', 'rootCause']), humanActor(endpoint))
      case 'items/check-step': {
        const input = payload(raw, endpoint, ['itemId', 'expectedVersion', 'checklistItemId', 'done'])
        return workbench.updateChecklistItem({ ...input, done: boolean(input.done, 'done') }, humanActor(endpoint))
      }
      default:
        fail('bad-request', `未知工作台 endpoint：${endpoint}`)
    }
  }
}

export function createRpcHandler(rpc) {
  return async (endpoint, raw, signal) => {
    try {
      signal?.throwIfAborted()
      const value = await rpc.dispatch(endpoint, raw)
      signal?.throwIfAborted()
      return { ok: true, value }
    } catch (error) {
      if (signal?.aborted) return { ok: false, error: { code: 'aborted', message: '工作台请求已取消', details: { issues: [] } } }
      return failure(error)
    }
  }
}
