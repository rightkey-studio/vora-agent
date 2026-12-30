import type { AppearanceCalls } from './appearance.mjs'
import type { PluginCalls } from './plugins.mjs'
import type { ExecutionCalls } from './execution.mjs'
/** Validated request payloads and client-visible results. */
import type { ContentCalls } from './content.mjs'
import type { WinAigcCalls } from './win-aigc.mjs'
import type { CanvasCalls } from './canvas.mjs'
import type { VoiceCalls } from './voice.mjs'
import type { WorkspaceCalls } from './workspace.mjs'
import type { AutomationOperations } from './automation.mjs'
type Navigation = {
  collapsed: Record<'partners' | 'projects' | 'dialogues', boolean>
  apps: { order: string[]; placement: Record<string, 'top' | 'more' | 'hidden'> }
}
type Feedback = { rating: 'positive' | 'negative'; note: string; version: string }
type Empty = Record<string, never>
/** What a message took of its model. `used` is what the window held after its last request; the others are null or 0 for an engine that only says that. */
export type MessageUsage = { clientId: string; quick?: boolean; engine: string; model: string | null; at: number; used: number; window: number | null; input: number | null; cached: number | null; output: number; requests: number; total: { input: number; cached: number } }
/** One model of a chat, or of a partner in a group, and the messages it read. */
export type SkillHome = {
  id: string; kind: 'agent' | 'partner' | 'project' | 'app'; name: string; ownerId?: string; dir: string
  skills: { name: string; description: string; dir: string; real: string; hash: string; files: number; modified: string; problems: ('differs' | 'undescribed')[]; others: string[] }[]
  broken: { name: string; dir: string; target: string }[]
}
export type ContextLane = { id: 'work' | 'quick' | 'speak'; engine: string | null; model: string | null; tidying: { afterMs: number; share: number } | null; messages: { id: string; number: number; title: string; at: number; usage: MessageUsage | null }[] }
/** One text the model read. `stale` marks an older copy left in the history, `deferred` a tool the model is not told of yet. */
export type ContextRow = { section: 'before' | 'now' | 'after'; kind: string; name?: string; text: string; length?: number; source: 'vora' | 'engine'; stale?: boolean; deferred?: boolean }
/** A prompt the app brought. `text` is the one in use, `shipped` the app's own, `slots` what the code puts in at each `{{slot}}`. */
export type ShippedPrompt = { id: string; group: 'chat' | 'group' | 'background'; label: Words; description: Words; slots: Record<string, Words>; text: string; shipped: string }
type Words = { zh: string; en: string }
export type MessageContext = { engine: string | null; model: string | null; recorded: boolean; readable: boolean; complete: boolean; usage: MessageUsage | null; rows: ContextRow[] }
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
type NewModel = { engine: Engine; provider: string; model: string }
type Media = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'
type Message = {
  text?: string
  images?: ({ mediaType: Media; name?: string } & ({ data: string } | { id: string }))[]
  files?: (({ name: string } & ({ data: string; mediaType?: string } | { id: string; conversation?: { id: string; title: string } })) | { conversation: string })[]
  quote?: { messageId: string } | null
}
type Conversation = { id: string; kind: 'partner' | 'task' | 'group'; title: string; project: string | null; partner: { id: string; name: string; avatar: string } | null; archived: boolean; updatedAt: number }
type Answer = { decision: 'allow' | 'reject' } | { answers: { id: string; selected?: string[]; custom?: string }[] }
type Draft = Chat & { text: string; revision: number }
type Task = { id: string; kind: 'dialogue' | 'project'; title: string; project: null | { name: string; path: string } }
type Detail = Record<string, unknown>
type GroupOf = { groupId: string }
type GroupSettings = {
  name: string
  /** '' shows the members' faces, `icon:<name>:<hue>` a preset, `upload:<file>` the picture `groups/avatar` reads. */
  avatar: string
  /** Who answers a message that names nobody; with `one`, `answererId`. */
  answers: 'all' | 'mentioned' | 'one'
  answererId: string | null
  waitMinutes: 0 | 1 | 2 | 5
  maxSpeakers: number
  projectId: string | null
}
type Group = GroupSettings & {
  id: string
  /** `asking`: the partners wait for the user to say whether they talk on; `stopped`: the user said no. */
  halt: 'asking' | 'stopped' | null
  members: { id: string; name: string; joinedAt: number; resting: boolean }[]
  /** What it was opened for, and how many of its parts are done; null in a group for talk of any kind. */
  goal: { taskId: string; text: string; done: number; total: number } | null
  /** The partner that opened it; null when the user did. */
  openedBy: string | null
  createdAt: number
  updatedAt: number
}
/** `working` counts the work under way; `asking` is whether the user is waited for. */
type GroupSummary = Group & { last: GroupMessage | null; working: number; asking: boolean }
type GroupRead = {
  messageId: string; partnerId: string; state: 'unread' | 'thinking' | 'chosen' | 'typing' | 'later' | 'done' | 'passed' | 'withdrawn' | 'failed'
  /** Whether the user marked the decision as wrong. */
  verdict: 'mine' | 'could' | 'no' | 'mentioned' | 'appointed' | 'fallback' | null; reason: string; late: boolean; wrong: boolean; updatedAt: number
}
type GroupMessage = {
  id: string; groupId: string; seq: number; clientId: string
  author: { kind: 'user' } | { kind: 'partner'; id: string; name: string } | { kind: 'host' }
  /** A row of the host's says what happened in `kind`: `stopped`; `opened`, `by` whom with which `members`; `brief`, what the user `said` of the matter elsewhere. A file of a partner's may be one on this computer, by its `path`. */
  content: { text?: string; images?: { id: string; mediaType: Media; bytes: number; name: string }[]; files?: { id?: string; path?: string; name: string; bytes?: number }[]; links?: string[]; kind?: string; by?: { id: string; name: string }; members?: { id: string; name: string }[]; said?: { id: string; text: string }[]; asks?: { question: string; options: string[] } }
  mentions: string[]; answersId: string | null; quoteId: string | null; chained: boolean; createdAt: number
  /** With the messages of `groups/open` and `groups/around`. */
  reads?: GroupRead[]; work?: GroupWork[]
}
type GroupWork = {
  id: string; groupId: string; partnerId: string; messageId: string; assignedBy: string | null; title: string
  request: { brief: string; messageIds: string[] }; reportId: string | null
  /** Where it is done: a project conversation, or the main session of the partner's chat. */
  sessionId: string | null
  state: 'pending' | 'running' | 'waiting' | 'done' | 'failed' | 'stopped'
  done: number | null; total: number | null; now: string; waitingFor: string | null
  result: { text: string; files?: { path: string; name: string }[] } | null
  createdAt: number; updatedAt: number; endedAt: number | null
}
/** What a work's session asks the user (an approval with the `call` it is about, when the engine names one); answered in the chat it names with `partners/respond`, `partners/plan/start` or `partners/queue/resume`. */
type GroupAttention = { chatId: string; interactions: Detail[]; plan: { id: string; title: string; summary: string } | null; held: { reason: string | null } | null; requests: SystemRequest[] }
/** How far a partner may go with each system ability: not at all, after asking, or always. */
type SystemLeaves = Record<'groups' | 'conversations' | 'projects' | 'partners' | 'schedules', 'off' | 'ask' | 'always'>
/** What a partner asks for with a system ability; answered with `partners/request/answer`. `groups`: to open a group, or to bring others into the one `groupId` names. `conversations`: to open a conversation of its own in a project. `projects`: to make a project, which `members` work in. `partners`: to make another partner. `schedules`: to set a scheduled task, or change one; of a change only what is another is given. `always` says that it may do so unasked, but is asking because the user is not there. */
type SystemRequest = { id: string; partnerId: string; chatId: string; name: string; reason: string; createdAt: number; always?: boolean } & (
  | { ability: 'groups'; goal: string; groupId: string | null; projectName: string | null; members: { id: string; name: string; duty: string }[] }
  | { ability: 'conversations'; goal: string; projectName: string }
  | { ability: 'projects'; members: { id: string; name: string }[] }
  | { ability: 'partners'; jobTitle: string; description: string; personality: string; projectName: string }
  | { ability: 'schedules'; change: 'create' | 'update' | 'pause' | 'resume' | 'delete'; rule: ScheduleRule | null; words: string | null })
/** When a scheduled task is due, on the clock of the computer. `days` counts from Monday, 1; `monthDay` is the last day in a shorter month; `every` counts from `from`. */
export type ScheduleRule =
  | { repeat: 'once'; time: string; date: string } | { repeat: 'day' | 'work'; time: string } | { repeat: 'week'; time: string; days: number[] }
  | { repeat: 'month'; time: string; monthDay: number } | { repeat: 'every'; minutes: number; from: number }
/** A scheduled task (docs/scheduled-tasks/README.md). `conversation` is the title of the conversation it belongs to, null in a partner's own chat; `nextAt` is null while it is off; `resting` says what keeps it from being done though it is on. `runs` are the last times, newest first: `at` is when it was due, `messageId` the row that began it. */
export type ScheduledTask = {
  id: string; chatId: string; partnerId: string | null; conversation: string | null; title: string; words: string; rule: ScheduleRule
  nextAt: number | null; resting: 'partner' | 'conversation' | null; createdAt: number
  runs: { id: string; at: number; late: boolean; state: 'waiting' | 'running' | 'done' | 'failed' | 'stopped'; messageId: string | null; result: string }[]
}
type GroupPage = { messages: GroupMessage[]; hasMore: boolean }
type GroupSnapshot = GroupPage & {
  group: Group; work: (GroupWork & { attention: GroupAttention | null })[]; reporting: Detail[]
  asking: { partners: string[]; count: number } | null; task: BoardTask | null; cursor: Cursor
}
type GroupEvent =
  | { type: 'message'; message: GroupMessage } | { type: 'read'; read: GroupRead } | { type: 'work'; work: GroupWork }
  | { type: 'attention'; workId: string; attention: GroupAttention | null } | { type: 'group'; group: Group }
  | { type: 'reporting'; partnerId: string; reporting: Detail | null } | { type: 'deleted'; groupId: string } | { type: 'task'; task: BoardTask | null }
type TaskOwner = { kind: 'partner'; id: string; name: string } | { kind: 'user' } | null
/** One task of the board, as docs/features/task-board.md describes it. `now` comes with `doing`, `ask` with `confirm`; `ask` names the task the user is to decide on, which may be a part of this one. */
export type BoardTask = {
  id: string; parentId: string | null; kind: 'task' | 'bug'; title: string; goal: string; steps: string
  owner: TaskOwner; assignedBy: string | null; raisedBy: string | null; crew: string[]
  projectId: string | null; groupId: string | null; chatId: string | null
  column: 'confirm' | 'doing' | 'todo' | 'done'; dropped: boolean; returns: number; dueAt: number | null; position: number
  now: { kind: 'working' | 'queued' | 'waiting' | 'reviewing' | 'returned' | 'concluding'; text: string; partnerId: string | null; done: number | null; total: number | null } | null
  ask: { kind: 'request' | 'approval' | 'question' | 'plan' | 'held' | 'talked' | 'returns' | 'review' | 'interrupted'; text: string; taskId: string; title: string; returns: number; options: string[] } | null
  result: { text: string; files?: { path: string; name: string }[] } | null
  children: { done: number; total: number } | null; source: { text: string; links: string[] } | null
  createdAt: number; updatedAt: number; closedAt: number | null
}
/** What a partner proposes to do, waiting for the user in its chat (`partners/chat`, `taskPlan`). */
export type TaskPlan = { id: string; title: string; rows: { id: string; title: string; goal: string; owner: TaskOwner; on: boolean; candidate: boolean }[] }
type TaskOf = { taskId: string }
/** Where a task is talked of; `draft` is what to say of one nobody began on. */
type TaskPlace = { kind: 'group'; groupId: string } | { kind: 'chat'; chatId: string; draft: string | null }
type GivenOwner = { kind: 'partner'; id: string; name?: string } | { kind: 'user' } | null

/** Operation to request and result tuple. Plugin-owned records retain their own fields. */
export interface Calls extends WorkspaceCalls, AutomationOperations, ContentCalls, WinAigcCalls, CanvasCalls, VoiceCalls, ExecutionCalls, PluginCalls, AppearanceCalls {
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
  'preferences/model/select': [NewModel, Detail]
  'partners/engines/codex/disconnect': [Empty, Detail]
  'partners/engines/codex/own-config': [{ enabled: boolean }, Detail]
  'account/avatar': [{ ticket: string }, string | null]
  'account/session/get': [{ fresh?: boolean }, Detail]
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
  'partners/create': [{ name: string; avatar?: string; description?: string; projects?: string[]; disabledApps?: string[]; disabledSkills?: string[]; speaker?: string; system?: Partial<SystemLeaves>; model?: { engine: Engine; provider: string; model: string; reasoningEffort?: string } }, Detail]
  'partners/chat': [Chat & { beforeSeq?: number; limit?: number }, Detail]
  'partners/status': [Chat & { clientId: string }, Chat & { clientId: string; status: 'accepted' | 'queued' | 'unknown' }]
  'partners/send': [Chat & Message & { clientId: string; timeZone?: string; taskId?: string }, Detail]
  'partners/request/answer': [{ requestId: string; decision: 'once' | 'always' | 'refuse'; folders?: string[] }, { state: 'granted' | 'refused' | 'void'; made: { kind: 'group' | 'conversation' | 'project' | 'partner' | 'schedule'; id: string } | null }]
  'partners/first-talk/begin': [Chat & { lang: 'zh' | 'en'; want?: string }, Empty]
  'partners/first-talk/set': [Chat & { call?: string; style?: string; name?: string }, { noted: { call: string; style: string; name: string } | null }]
  'partners/respond': [Chat & { interactionId: string; answer: Answer; by?: string }, Empty]
  'partners/events': [Chat & { cursor: Cursor }, { reset: true } | { cursor: Cursor; events: Detail[] }]
  'partners/file': [Chat & { id: string }, { data: string }],
  'partners/attachment': [Chat & { id: string; mediaType: Media }, { data: string }]
  'partners/warm': [Chat, Empty]
  'partners/interrupt': [Chat, unknown]
  'partners/compact': [Chat, { compacted: boolean; stopped?: boolean }]
  'partners/clear': [Chat, { cleared: boolean }]
  'partners/queue/resume': [Chat, unknown]
  'partners/queue/remove': [Queued, unknown]
  'partners/queue/edit': [Queued & Message, unknown]
  'partners/queue/hold': [Queued, unknown]
  'partners/queue/release': [Queued, unknown]
  /** Without a chat: the models a new partner can start on and the one it would. */
  'partners/model': [Partial<Chat>, Detail]
  'partners/model/describe': [Model | NewModel, Detail]
  'partners/model/set': [Model & { reasoningEffort?: string }, Detail]
  'partners/permission/set': [Chat & { mode: string }, Detail]
  'partners/folders': [Chat, { folders: Detail[] }]
  'partners/steer': [Chat & { clientId: string; text: string }, Detail],
  'partners/prompts': [Empty, { prompts: ShippedPrompt[] }]
  'partners/prompts/set': [{ id: string; text: string | null }, { prompts: ShippedPrompt[] }]
  'partners/context': [Chat & { messageId: string }, MessageContext]
  'partners/context/lanes': [Chat, { lanes: ContextLane[] }]
  /** What the last message of every chat, and of every partner in a group, was counted at. A chat with none may only not have been counted yet. */
  'partners/context/latest': [Empty, { chats: Record<string, MessageUsage | null>; groups: { groupId: string; partnerId: string; usage: MessageUsage }[] }]
  'partners/suggestion': [Chat, { revision: number | null; text: string | null; more?: string[] }],
  /** With an engine instead of a chat: the skills a new partner on it would have. */
  'partners/skills': [Chat | { engine: Engine }, Detail],
  /** The folders on this computer that keep skills; `dir` names a skill of the last list. */
  'skills/list': [Empty, { homes: SkillHome[] }]
  'skills/read': [{ dir: string }, { text: string; revision: string }]
  'skills/save': [{ dir: string; text: string; revision: string }, { text: string; revision: string }]
  'partners/folders/files': [Chat, Detail],
  'partners/projects/set': [Partner & { projectId: string; linked: boolean }, Empty],
  'partners/skills/set': [Partner & { names: string[]; enabled: boolean }, Detail],
  'partners/skills/remove': [Partner & { name: string }, Detail],
  'partners/avatar/upload': [Partner & { expectedVersion: number; data: string; mediaType: Media }, Detail],
  'partners/memory/update': [MemoryEntry & { title?: string; body?: string }, Detail],
  'partners/memory/remove': [MemoryEntry, Detail],
  'partners/memory/user': [Partner & { text: string }, Detail],
  'partners/model/favorite': [Omit<Model, 'chatId'> & { engine: Engine; favorite: boolean }, Detail],
  'partners/auxiliary-model/set': [Partner & { provider: string; model: string }, Detail],
  'partners/work-mode/set': [Partner & { preset: string }, Detail],
  'partners/apps': [Partial<Partner>, { apps: { id: string; name: string; description: string; enabled: boolean }[] }],
  'partners/apps/set': [Partner & { apps: string[]; enabled: boolean }, { apps: Detail[] }],
  'partners/avatar': [Partner, Detail],
  'partners/memory': [Partner, Detail],
  'partners/folder': [Partner, Detail],
  'partners/folder/open': [Partner, Detail],
  'partners/auxiliary-model': [Partner, Detail],
  'partners/delete': [Partner, Detail],
  'partners/memory/enabled': [Partner & { enabled: boolean }, Detail],
  'partners/pause': [Partner & { paused: boolean }, Detail],
  'partners/hide': [Partner & { hidden: boolean }, Detail],
  'partners/pin': [Partner & { pinned: boolean }, Detail],
  'partners/engines/codex/restore': [Empty, Detail],
  'partners/engines/codex/open-app': [Empty, Detail],
  'partners/profile': [{ partnerId: string }, Detail]
  'partners/profile/update': [{ partnerId: string; expectedVersion: number; name?: string; avatar?: string; description?: string; soul?: string; system?: Partial<SystemLeaves> }, Detail]
  'partners/history/search': [{ partnerId: string; query: string }, Detail]
  'partners/engines': [Empty, Detail]
  'partners/engines/antigravity': [Empty, Detail]
  'partners/engines/antigravity/start': [{ task: 'install' | 'update' | 'login' }, Detail]
  'partners/engines/antigravity/cancel': [Empty, Detail]
  'partners/engines/antigravity/disconnect': [Empty, Detail]
  'partners/engines/antigravity/restore': [Empty, Detail]
  'partners/engines/antigravity/own-config': [{ enabled: boolean }, Detail]
  'groups/list': [Empty, { groups: GroupSummary[] }]
  'groups/create': [Partial<GroupSettings> & { members: string[] }, Group]
  /** With `beforeSeq`, an older page of messages; without, the group as it stands and where its events go on. */
  'groups/open': [GroupOf & { beforeSeq?: number; limit?: number }, GroupSnapshot | GroupPage]
  'groups/events': [GroupOf & { cursor: Cursor }, { reset: true } | { cursor: Cursor; events: { seq: number; event: GroupEvent }[] }]
  /** Sent again with the same `clientId`, it answers with the first message and does nothing else. */
  'groups/send': [GroupOf & Message & { clientId: string }, { message: GroupMessage }]
  'groups/stop': [GroupOf, Empty]
  'groups/continue': [GroupOf, Empty]
  'groups/work/stop': [GroupOf & { workId: string }, { stopped: boolean }]
  'groups/update': [GroupOf & Partial<GroupSettings> & { members?: string[] }, Group]
  'groups/delete': [GroupOf, Empty]
  'groups/avatar': [GroupOf, { data: string; mediaType: Media }]
  'groups/avatar/upload': [GroupOf & { data: string; mediaType: Media }, Group]
  'groups/read/wrong': [GroupOf & { messageId: string; partnerId: string; wrong: boolean }, GroupRead]
  'groups/search': [GroupOf & { query?: string; kind?: 'text' | 'image' | 'video' | 'link' | 'file'; beforeSeq?: number; limit?: number }, GroupPage]
  'groups/context': [GroupOf & { partnerId: string; messageId: string }, MessageContext]
  'groups/context/lanes': [GroupOf, { members: { partnerId: string; lanes: ContextLane[] }[] }]
  'groups/around': [GroupOf & { messageId: string }, { messages: GroupMessage[] }]
  'groups/attachment': [GroupOf & { id: string; mediaType: Media }, { data: string }]
  'groups/file': [GroupOf & { id: string }, { data: string }]
  /** The thoughts nobody decided on are left out. */
  'schedules/list': [Empty, { tasks: ScheduledTask[]; cursor: Cursor }]
  'schedules/events': [{ cursor: Cursor }, { reset: true } | { cursor: Cursor; events: { seq: number; event: { type: 'task'; task: ScheduledTask } | { type: 'removed'; taskId: string } }[] }]
  /** Another `rule` turns it on. */
  'schedules/update': [TaskOf & { on?: boolean; rule?: ScheduleRule }, ScheduledTask]
  'schedules/delete': [TaskOf, Empty]
  /** Takes a deletion back until the app is closed. */
  'schedules/restore': [TaskOf, ScheduledTask]
  /** Has it done now; while it is under way, it leads there. */
  'schedules/run': [TaskOf, { chatId: string; messageId: string }]
  'board/list': [Empty, { tasks: BoardTask[]; cursor: Cursor }]
  'board/events': [{ cursor: Cursor }, { reset: true } | { cursor: Cursor; events: { seq: number; event: { type: 'task'; task: BoardTask } | { type: 'removed'; taskId: string } }[] }]
  'board/add': [{ title: string; projectId?: string | null; dueAt?: number | null }, BoardTask]
  'board/update': [TaskOf & { title?: string; goal?: string; owner?: GivenOwner; projectId?: string | null; dueAt?: number | null }, BoardTask]
  'board/move': [TaskOf & { beforeId: string | null }, BoardTask]
  'board/open': [TaskOf, TaskPlace]
  /** Asked again, it begins nothing twice. */
  'board/start': [TaskOf, TaskPlace]
  'board/accept': [TaskOf, BoardTask]
  'board/return': [TaskOf & { text: string }, BoardTask]
  'board/carry-on': [TaskOf, BoardTask]
  'board/drop': [TaskOf, BoardTask]
  'board/reopen': [TaskOf, BoardTask]
  'board/delete': [TaskOf, Empty]
  /** Pressed again, it answers with the tasks of the first time. */
  'board/plan/start': [{ planId: string; rows: { id: string; on: boolean; owner: GivenOwner }[] }, { started: string[]; failed: { taskId: string; message: string }[] }]
  'board/plan/dismiss': [{ planId: string }, Empty]
  'projects/list': [{ archived?: boolean }, Detail]
  'projects/create': [{ name: string; folders?: string[]; partners?: string[] }, Detail]
  'projects/update': [{ projectId: string; name?: string; folders?: string[]; partners?: string[]; pinned?: boolean; archived?: boolean }, Detail]
  'projects/delete': [{ projectId: string }, Empty]
  'conversations/search': [{ query?: string; except?: string; limit?: number }, { conversations: (Conversation & { excerpt: string | null })[] }]
  'conversations/get': [Chat, { conversation: Conversation }]
  'conversations/markdown': [Chat, { title: string; markdown: string }]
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
