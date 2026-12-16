/** Existing domain DTOs remain plugin-owned. All requests are closed at the process boundary. */
type Empty = Record<string, never>
type Data = Record<string, unknown>
type Id = { id: string }
type TaskId = { taskId: string }
type Report = { kind: 'daily' | 'weekly' | 'monthly'; key: string }
type Change = { revision: string; patch: Record<string, string | number | boolean> }
type Source = { source: Data & { name: string; kind: string } }
type Search = { query?: string; view?: 'all' | 'selected' | 'starred'; category?: string; topic?: string; sourceId?: string; limit?: number; offset?: number }
type Job = TaskId & { status: string }
type Usage = { date?: string; model?: string }
type Page = { items: Data[]; total: number; limit: number; offset: number }
export interface NewsOperations {
  'dsh-news/site/get': [{ path: string }, Data]
  'dsh-news/admin/get': [{ path: string }, Data]
  'dsh-news/reader/get': [Empty, { starred: Data[]; read: string[] }]
  'dsh-news/bookmark/save': [Id & { starred?: boolean; read?: boolean }, { saved: true }]
  'dsh-news/news/list': [Search, Page]
  'dsh-news/news/search': [Search, Page]
  'dsh-news/news/get': [Id, Data]
  'dsh-news/topics/list': [Empty, Data]
  'dsh-news/hot/list': [Empty, Data[]]
  'dsh-news/story/get': [Id, Data]
  'dsh-news/reports/list': [Empty, Data[]]
  'dsh-news/reports/get': [Report, Data | null]
  'dsh-news/reports/generate': [Report, Job]
  'dsh-news/sources/list': [Empty, Data[]]
  'dsh-news/sources/save': [Source & { revision?: number }, Data]
  'dsh-news/sources/probe': [Source, Job]
  'dsh-news/sources/collect': [{ sourceId: string; limit?: number }, Job]
  'dsh-news/content/import': [{ sourceId: string; items: Data[] }, Data[]]
  'dsh-news/content/list': [Empty, Data[]]
  'dsh-news/content/diagnose': [Id, Data]
  'dsh-news/content/reprocess': [Id, Job]
  'dsh-news/group/manual': [Id & { factId: number | null }, Data]
  'dsh-news/group/reprocess': [Id, Job]
  'dsh-news/runs/list': [Empty, { jobs: Data[]; receipts: Data[] }]
  'dsh-news/tasks/get': [TaskId, Data | null]
  'dsh-news/tasks/retry': [TaskId, TaskId]
  'dsh-news/receipt/retry': [{ id: number; possibleDuplicateCharge: true }, unknown]
  'dsh-news/status/get': [Empty, Data]
  'dsh-news/settings/get': [Empty, Data]
  'dsh-news/settings/save': [Change, Data]
  'dsh-news/prompts/save': [Change, Data]
  'dsh-news/models/list': [Empty, Data[]]
  'dsh-news/context/preview': [{ purpose?: string }, Data]
  'dsh-news/context/usage': [Usage, Data]
  'dsh-news/usage/get': [Usage, Data]
  'dsh-news/pipeline/get': [Empty, Data]
  'dsh-news/evaluations/list': [Empty, Data[]]
  'dsh-news/evaluations/create': [{ name: string; items: (Id & { selected: boolean })[] }, Job & { evaluationId: string }]
}
export const newsOperations: { [K in keyof NewsOperations]: (payload: unknown) => boolean }
export const newsExamples: { [K in keyof NewsOperations]: NewsOperations[K][0] }
