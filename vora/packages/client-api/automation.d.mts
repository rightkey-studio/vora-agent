/** Request tuples for the renderer, with DSH native Session handles resolved in the Host. */
type Chat = { chatId: string }
type Id = { id: string }
type Version = Id & { expectedUpdatedAt: string | null }
type Local = { time: string; time_zone: string }
type Timing =
  | { kind: 'after'; after_seconds: number }
  | { kind: 'every'; every_seconds: number }
  | { kind: 'at'; at: string }
  | { kind: 'daily'; daily: Local }
  | { kind: 'weekly'; weekly: Local & { weekdays: number[] } }
  | { kind: 'cron'; cron: { expression: string; time_zone: string } }
  | { kind: 'rrule'; rrule: string }
type Target = ({ kind: 'session' } & Chat) | { kind: 'new' | 'new_once'; workspaceId?: string }
type Schedule = { title: string; prompt: string; timing: Timing; target: Target }
type Row = Id & { title: string; prompt: string; target: Target | { kind: 'native' }; status: 'active' | 'paused' | 'ended'; scheduledAt: string; updatedAt?: string; kind: Timing['kind'] }
type Detail = Record<string, unknown>
export interface AutomationOperations {
  'automation/list': [Record<string, never>, { items: Row[]; chats: { id: string; title: string }[] }]
  'automation/create': [Schedule, Row]
  'automation/edit': [Version & { patch: Partial<Schedule & { active: boolean }> }, Row]
  'automation/run': [Id, Row]
  'automation/delete': [Version, Id & { deleted: true }]
  'automation/execution': [Id & { messageId: string; before?: string }, { status: string; text: string; chatId?: string }]
  'automation/history': [Id & { before?: string }, { records: Detail[]; nextBefore?: string }]
  'automation/progress': [Chat, { jobs: Detail[]; history: Detail[]; children: Detail[]; tasks: Detail[]; workflows: Detail[]; plan: Detail; goal: Detail | null; team: boolean }]
  'automation/job/kill': [Chat & { jobId: string }, { outcome: string }]
  'automation/job/output': [Chat & { jobId: string }, { text: string; lossy: boolean }]
  'automation/plan': [Chat & { enabled: boolean }, { status: string }]
  'automation/team': [Chat & { enabled: boolean }, { enabled: boolean }]
  'automation/team/create': [Chat & { subject: string; description: string }, Detail]
  'automation/team/update': [Chat & { taskId: string; revision: number; action: 'claim'|'release'|'complete'|'reopen'|'delete' }, Detail]
  'automation/delegate': [Chat & { label: string; prompt: string }, { childId: string }]
  'automation/interrupt': [Chat & { childId: string }, Detail]
  'automation/goal/create': [Chat & { objective: string }, Detail]
  'automation/goal/change': [Chat & Id & { revision: number; action: 'pause'|'resume'|'complete'|'clear' }, Detail]
  'automation/workflow': [Chat & { title: string; steps: string[] }, { runId: string; jobId: string }]
  'automation/workflow/resume': [Chat & { runId: string }, { runId: string; jobId: string }]
}
export const operations: { [K in keyof AutomationOperations]: (payload: unknown) => boolean }
export const examples: { [K in keyof AutomationOperations]: AutomationOperations[K][0] }
