/** Request records accepted by the existing WorkbenchRpc service. */
type Empty = Record<string, never>
type RecordData = Record<string, unknown>
type Revision = { expectedVersion: number }
type Item = Revision & { itemId: string }
type Project = Revision & { projectId: string }
type Plan = Revision & { cycleId: string; goal: string; decisions: Array<Item & { action: string }> }
type Patch = Revision & { patch: RecordData }
type RecordInfo = { id: string; version: number } & RecordData
type Space = RecordInfo & { name: string; key: string }
type Response<T> = { ok: true; value: T } | {
  ok: false; error: { code: string; message: string; details: {
    domainCode: string; field?: string; actualVersion?: number; actualRevision?: number; draft?: RecordData | null
  } }
}
type Call<T, Result = RecordData> = [T, Response<Result>]

export interface WorkbenchCalls {
  'workbench/changes/version': Call<Empty, { cursor: number }>
  'workbench/shell/get': Call<Empty, { spaces: Space[]; cursor: number; resolutions: RecordData; executors: RecordData[] }>
  'workbench/today/get': Call<Empty>
  'workbench/space/get': Call<{ spaceId: string }, { space: Space; projects: RecordInfo[]; items: RecordInfo[]; cursor: number } & RecordData>
  'workbench/items/get': Call<{ itemId: string }, { item: RecordInfo; activity: RecordData[]; cursor: number } & RecordData>
  'workbench/projects/get': Call<{ projectId: string }>
  'workbench/cycle/get': Call<{ number?: number }>
  'workbench/motto/get': Call<Empty>
  'workbench/advice/get': Call<Empty>
  'workbench/advice/generate': Call<Empty>
  'workbench/definitions/get': Call<Empty>
  'workbench/spaces/create': Call<{ name: string; key: string; brief?: string }, { space: Space }>
  'workbench/spaces/update': Call<Patch & { spaceId: string }>
  'workbench/spaces/set-archived': Call<Revision & { spaceId: string; archived: boolean }>
  'workbench/types/create': Call<{ name: string; base: 'normal' | 'issue'; requireVerification?: boolean; fields?: RecordData[] }>
  'workbench/types/update': Call<Patch & { typeId: string }>
  'workbench/tags/create': Call<{ label: string }>
  'workbench/tags/update': Call<Patch & { tagId: string }>
  'workbench/executors/create': Call<{ label: string }>
  'workbench/executors/update': Call<Patch & { executorId: string }>
  'workbench/resolutions/create': Call<{ label: string; outcome: 'achieved' | 'not_achieved'; appliesTo: 'normal' | 'issue' | 'work' | 'any' }>
  'workbench/resolutions/update': Call<Patch & { resolutionId: string }>
  'workbench/settings/update': Call<Patch>
  'workbench/cycle/save-draft': Call<Plan & { expectedRevision: number }>
  'workbench/cycle/confirm': Call<Omit<Plan, 'goal'> & { goal: string | null }>
  'workbench/projects/set-status': Call<Project & { status: 'active' | 'paused' | 'done' }>
  'workbench/projects/set-target-date': Call<Project & { targetDate: string | null }>
  'workbench/items/set-planned-date': Call<Item & { plannedDate: string | null }>
  'workbench/items/set-priority': Call<Item & { priority: number }>
  'workbench/items/set-status': Call<Item & { status: 'todo' | 'doing' | 'verify' | 'done'; resolutionId?: string }>
  'workbench/items/review': Call<Item & { result: 'pass' | 'fail'; method: 'review' | 'device'; rootCause?: string }>
  'workbench/items/check-step': Call<Item & { checklistItemId: string; done: boolean }>
}
export const workbenchOperations: Record<keyof WorkbenchCalls, (payload: unknown) => boolean>
export const workbenchExamples: { [K in keyof WorkbenchCalls]: WorkbenchCalls[K][0] }
