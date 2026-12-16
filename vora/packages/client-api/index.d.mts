/** Validated request payloads and client-visible results. */
type Navigation = {
  collapsed: Record<'partners' | 'projects' | 'dialogues', boolean>
  apps: { order: string[]; placement: Record<string, 'top' | 'more' | 'hidden'> }
}
type Empty = Record<string, never>
type Chat = { chatId: string }
type Queued = Chat & { inputId: string }
type Owner = Chat & { workspaceId: string }
type Terminal = Owner & { terminalId: string }
type Project = { projectId: string }
type FileGrant = { fileId: string; name: string; size: number }
type Cursor = { epoch: string; seq: number }
type Engine = 'dsh' | 'codex'
type Model = Chat & { provider: string; model: string; engine?: Engine }
type Media = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'
type Message = {
  text?: string
  images?: { mediaType: Media; data: string; name?: string }[]
  files?: { name: string; data: string; mediaType?: string }[]
  quote?: { messageId: string } | null
}
type Answer = { decision: 'allow' | 'reject' } | { answers: { id: string; selected?: string[]; text?: string; other?: string }[] }
type Draft = Chat & { text: string; revision: number }
type Task = { id: string; kind: 'dialogue' | 'project'; title: string; project: null | { name: string; path: string } }
type Detail = Record<string, unknown>

/** Operation to request and result tuple. Plugin-owned records retain their own fields. */
export interface Calls {
  'host/status': [Empty, { state: string; protocol: number; capabilities: string[]; generation?: string }]
  'partners/list': [Empty, { partners: Detail[]; hidden: Detail[] }]
  'partners/create': [{ name: string; avatar?: string }, Detail]
  'partners/chat': [Chat & { beforeSeq?: number }, Detail]
  'partners/status': [Chat & { clientId: string }, Chat & { clientId: string; status: 'accepted' | 'queued' | 'unknown' }]
  'partners/send': [Chat & Message & { clientId: string; timeZone?: string }, Detail]
  'partners/respond': [Chat & { interactionId: string; answer: Answer }, Empty]
  'partners/events': [Chat & { cursor: Cursor }, { reset: true } | { cursor: Cursor; events: Detail[] }]
  'partners/attachment': [Chat & { id: string; mediaType: Media }, { data: string }]
  'partners/interrupt': [Chat, unknown]
  'partners/compact': [Chat, { compacted: boolean }]
  'partners/queue/resume': [Chat, unknown]
  'partners/queue/remove': [Queued, unknown]
  'partners/queue/edit': [Queued & Message, unknown]
  'partners/queue/hold': [Queued, unknown]
  'partners/queue/release': [Queued, unknown]
  'partners/model': [Chat, Detail]
  'partners/model/describe': [Model, Detail]
  'partners/model/set': [Model & { reasoningEffort?: string }, Detail]
  'partners/permission/set': [Chat & { mode: string }, Detail]
  'partners/projects': [Chat, { projects: Detail[] }]
  'partners/profile': [{ partnerId: string }, Detail]
  'partners/profile/update': [{ partnerId: string; expectedVersion: number; name?: string; avatar?: string; description?: string; soul?: string }, Detail]
  'partners/history/search': [{ partnerId: string; query: string }, Detail]
  'partners/engines': [Empty, Detail]
  'tasks/list': [Empty, Detail]
  'tasks/draft': [{ workingDir?: string | null; engine?: Engine }, Task]
  'tasks/rename': [{ sessionId: string; title: string }, Task]
  'tasks/delete': [{ sessionId: string }, Empty]
  'draft/get': [Chat, Draft]
  'draft/save': [Draft, Draft]
  'models/list': [Empty, { providers: { id: string; name: string }[]; current: unknown }]
  'navigation/get': [Empty, Navigation]
  'navigation/set': [Navigation, Navigation]
  'settings/list': [Empty, { settings: Detail[] }]
  'plugins/list': [Empty, { plugins: Detail[] }]
  'workspaces/list': [Empty, { workspaces: { id: string; title: string; path: string }[] }]
  'dsh-vora/session/get': [Empty, Detail]
  'dsh-content/social/status': [Empty, Detail]
  'dsh-news/changes/version': [Empty, Detail]
  'dsh-organizer/shell/get': [Empty, Detail]
  'files/list': [Project, string[]]
  'files/upload': [Project & { fileId: string; name: string }, { name: string; size: number }]
  'files/download': [Project & { name: string }, FileGrant]
  'files/read': [{ fileId: string; offset: number; length: number }, Uint8Array]
  'terminal/open': [Owner, { terminalId: string; revision: number }]
  'terminal/send': [Terminal & { text: string; submit: boolean }, { revision: number }]
  'terminal/read': [Terminal & { after?: number }, { text: string; truncated: boolean; revision: number; state: string }]
  'terminal/close': [Terminal, Empty]
}

export type Operation = keyof Calls
export const operations: readonly Operation[]
export class ApiError extends Error {
  constructor(code: string)
  readonly code: string
}
export function validate<K extends Operation>(operation: K, payload: unknown): Calls[K][0]
export function createClient(transport: (operation: Operation, payload: Calls[Operation][0], options: {signal: AbortSignal}) => Promise<unknown>): {
  request<K extends Operation>(operation: K, payload: Calls[K][0], options?: { signal?: AbortSignal; timeoutMs?: number }): Promise<Calls[K][1]>
}
