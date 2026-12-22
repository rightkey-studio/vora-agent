import type { AppearanceCalls } from './appearance.mjs'
import type { PluginCalls } from './plugins.mjs'
import type { ExecutionCalls } from './execution.mjs'
/** Validated request payloads and client-visible results. */
import type { ContentCalls } from './content.mjs'
import type { WorkbenchCalls } from './workbench.mjs'
import type { WinAigcCalls } from './win-aigc.mjs'
import type { SkillMapCalls } from './skill-map.mjs'
import type { WorkspaceCalls } from './workspace.mjs'
import type { AutomationOperations } from './automation.mjs'
type Navigation = {
  collapsed: Record<'partners' | 'projects' | 'dialogues', boolean>
  apps: { order: string[]; placement: Record<string, 'top' | 'more' | 'hidden'> }
}
type Feedback = { rating: 'positive' | 'negative'; note: string; version: string }
type Empty = Record<string, never>
type Partner = { partnerId: string }
type MemoryEntry = Partner & { filename: string; expectedUpdatedAt: string }
type Chat = { chatId: string }
type Queued = Chat & { inputId: string }
type Owner = Chat & { workspaceId: string }
type Terminal = Owner & { terminalId: string }
type Project = { projectId: string }
type FileGrant = { fileId: string; name: string; size: number }
type Cursor = { epoch: string; seq: number }
type Engine = 'dsh' | 'codex' | 'antigravity'
type Model = Chat & { provider: string; model: string; engine?: Engine }
type Media = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'
type Message = {
  text?: string
  images?: ({ mediaType: Media; name?: string } & ({ data: string } | { id: string }))[]
  files?: ({ name: string } & ({ data: string; mediaType?: string } | { id: string }))[]
  quote?: { messageId: string } | null
}
type Answer = { decision: 'allow' | 'reject' } | { answers: { id: string; selected?: string[]; custom?: string }[] }
type Draft = Chat & { text: string; revision: number }
type Task = { id: string; kind: 'dialogue' | 'project'; title: string; project: null | { name: string; path: string } }
type Detail = Record<string, unknown>

/** Operation to request and result tuple. Plugin-owned records retain their own fields. */
export interface Calls extends WorkspaceCalls, AutomationOperations, ContentCalls, WorkbenchCalls, WinAigcCalls, SkillMapCalls, ExecutionCalls, PluginCalls, AppearanceCalls {
  'preferences/plugins': [Empty, Detail]
  'preferences/changes': [Empty, Detail[]]
  'preferences/context/preview': [Empty, Detail]
  'preferences/presets': [Empty, Detail]
  'preferences/models': [Empty, Detail]
  'preferences/deepseek/start': [Empty, Detail]
  'preferences/deepseek/details': [Empty, Detail]
  'preferences/deepseek/authorize': [Empty, string | null]
  'preferences/deepseek/cancel': [Empty, Detail]
  'preferences/deepseek/sign-out': [Empty, Detail]
  'preferences/preset/read': [{ id: string }, Detail]
  'preferences/preset/default': [{ id: string }, Detail]
  'preferences/configure': [{ plugin: 'assistant'; revision: string; config: Detail }, Detail]
  'preferences/context/usage': [{ date?: string; model?: string }, Detail]
  'preferences/key': [{ key: string | null }, Detail]
  'preferences/provider/add': [{ name: string; url: string; api: 'openai-completions' | 'openai-responses' | 'anthropic-messages'; key: string; models: string[]; revision: number }, Detail]
  'preferences/provider/remove': [{ name: string; revision: number }, Detail]
  'preferences/model/select': [{ provider: string; model: string }, Detail]
  'partners/engines/codex/disconnect': [Empty, Detail]
  'partners/engines/codex/own-config': [{ enabled: boolean }, Detail]
  'account/avatar': [{ ticket: string }, string | null]
  'account/session/get': [Empty, Detail]
  'account/session/send-code': [{ email: string }, Detail]
  'account/session/sign-in': [{ method: 'email'; email: string; code: string } | { method: 'browser'; provider?: string }, Detail]
  'account/session/skip': [Empty, Detail]
  'account/session/cancel': [Empty, Detail]
  'account/session/reopen': [Empty, Detail]
  'account/session/sign-out': [Empty, Detail]
  'tools/mcp': [Chat, { servers: {name:string;state:string;count:number}[]; tools: string[] }]
  'feedback/get': [Chat & { seq: number }, Feedback | null]
  'feedback/set': [Chat & { seq: number; rating: Feedback['rating'] | null; note?: string; version: string | null }, Feedback | null]
  'host/status': [Empty, { state: string; protocol: number; capabilities: string[]; generation?: string }]
  'partners/list': [Empty, { partners: Detail[]; hidden: Detail[] }]
  'partners/create': [{ name: string; avatar?: string }, Detail]
  'partners/chat': [Chat & { beforeSeq?: number }, Detail]
  'partners/status': [Chat & { clientId: string }, Chat & { clientId: string; status: 'accepted' | 'queued' | 'unknown' }]
  'partners/send': [Chat & Message & { clientId: string; timeZone?: string }, Detail]
  'partners/respond': [Chat & { interactionId: string; answer: Answer }, Empty]
  'partners/events': [Chat & { cursor: Cursor }, { reset: true } | { cursor: Cursor; events: Detail[] }]
  'partners/file': [Chat & { id: string }, { data: string }],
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
  'partners/steer': [Chat & { clientId: string; text: string }, Detail],
  'partners/suggestion': [Chat, Detail],
  'partners/skills': [Chat, Detail],
  'partners/projects/files': [Chat, Detail],
  'partners/projects/set': [Partner & { path: string; linked: boolean }, Detail],
  'partners/skills/set': [Partner & { name: string; enabled: boolean }, Detail],
  'partners/skills/remove': [Partner & { name: string }, Detail],
  'partners/avatar/upload': [Partner & { expectedVersion: number; data: string; mediaType: Media }, Detail],
  'partners/memory/update': [MemoryEntry & { title?: string; body?: string }, Detail],
  'partners/memory/remove': [MemoryEntry, Detail],
  'partners/memory/user': [Partner & { text: string }, Detail],
  'partners/model/favorite': [Omit<Model, 'chatId'> & { engine: Engine; favorite: boolean }, Detail],
  'partners/auxiliary-model/set': [Partner & { provider: string; model: string }, Detail],
  'partners/work-mode/set': [Partner & { preset: string }, Detail],
  'partners/tools': [Partner, Detail],
  'partners/avatar': [Partner, Detail],
  'partners/memory': [Partner, Detail],
  'partners/folder': [Partner, Detail],
  'partners/folder/open': [Partner, Detail],
  'partners/projects/pick': [Partner, Detail],
  'partners/auxiliary-model': [Partner, Detail],
  'partners/delete': [Partner, Detail],
  'partners/memory/enabled': [Partner & { enabled: boolean }, Detail],
  'partners/pause': [Partner & { paused: boolean }, Detail],
  'partners/hide': [Partner & { hidden: boolean }, Detail],
  'partners/pin': [Partner & { pinned: boolean }, Detail],
  'partners/engines/codex/restore': [Empty, Detail],
  'partners/engines/codex/open-app': [Empty, Detail],
  'partners/profile': [{ partnerId: string }, Detail]
  'partners/profile/update': [{ partnerId: string; expectedVersion: number; name?: string; avatar?: string; description?: string; soul?: string }, Detail]
  'partners/history/search': [{ partnerId: string; query: string }, Detail]
  'partners/engines': [Empty, Detail]
  'partners/engines/antigravity': [Empty, Detail]
  'partners/engines/antigravity/start': [{ task: 'install' | 'update' | 'login' }, Detail]
  'partners/engines/antigravity/cancel': [Empty, Detail]
  'partners/engines/antigravity/disconnect': [Empty, Detail]
  'partners/engines/antigravity/restore': [Empty, Detail]
  'partners/engines/antigravity/own-config': [{ enabled: boolean }, Detail]
  'projects/list': [{ archived?: boolean }, Detail]
  'projects/create': [{ name: string; folders?: string[] }, Detail]
  'projects/update': [{ projectId: string; name?: string; folders?: string[]; pinned?: boolean; archived?: boolean }, Detail]
  'projects/delete': [{ projectId: string }, Empty]
  'tasks/list': [{ archived?: boolean }, Detail]
  'tasks/draft': [{ projectId?: string | null; engine?: Engine }, Task]
  'tasks/rename': [{ sessionId: string; title: string }, Task]
  'tasks/archive': [{ sessionId: string; archived: boolean }, Task]
  'tasks/delete': [{ sessionId: string }, Empty]
  'draft/get': [Chat, Draft]
  'draft/save': [Draft, Draft]
  'models/list': [Empty, { providers: { id: string; name: string }[]; current: unknown }]
  'navigation/get': [Empty, Navigation]
  'navigation/set': [Navigation, Navigation]
  'settings/list': [Empty, { settings: Detail[] }]
  'plugins/list': [Empty, { plugins: Detail[] }]
  'workspaces/list': [Empty, { workspaces: { id: string; title: string; path: string; projectIds: string[] }[] }]
  'dsh-vora/session/get': [Empty, Detail]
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
