/** Only the execution settings exposed by the independent desktop profile. */
type Shell = { timeoutMs: number; maxOutputBytes: number }
type Billing = 'auto' | 'account' | 'api-key'
type Model = { provider: string; model: string }
interface Sections {
  permission: { defaultPreset: string }
  'session-log-deepseek': { enabled: boolean }
  'agent-loop': { maxParallelToolCalls: number }
  subagent: { maxDepth: number; maxActiveSubagents: number }
  'subagent-model-selection-settings': { enabled: boolean; allowedModels: Model[] }
  web: { searchProvider: string; fetchProvider: string }
  'web-search-deepseek': { baseURL: string; maxUses: number }
  'web-deepseek-api': { count: number; searchBilling: Billing; fetchBilling: Billing }
  'bash-sandbox': Shell
  'pwsh-sandbox': Shell
}
type Edit = { [N in keyof Sections]: {
  ns: N; revision: number; patch: { [K in keyof Sections[N]]?: Sections[N][K] | null }
} }[keyof Sections]
interface Snapshot {
  sections: { [N in keyof Sections]?: {
    revision: number; value: Partial<Sections[N]>; base: Partial<Sections[N]>; overridden: string[]
  } }
  writable: boolean
  credential: { writable: boolean; configured: boolean }
  permissions: { value: string; label: string }[]
  search: string[]
  fetch: string[]
  providers: string[]
  billingLocked: string[]
  maxTimeoutMs?: number
}
export interface ExecutionCalls {
  'execution/get': [Record<string, never>, Snapshot]
  'execution/save': [Edit, Snapshot]
  'execution/credential': [{ revision: number; key: string | null }, Snapshot]
  'execution/models': [{ provider: string }, string[]]
}
export const executionOperations: Record<keyof ExecutionCalls, (data: unknown) => boolean>
export const executionExamples: { [K in keyof ExecutionCalls]: ExecutionCalls[K][0] }
export const executionFields: { [N in keyof Sections]: Record<keyof Sections[N], (value: unknown) => boolean> }
