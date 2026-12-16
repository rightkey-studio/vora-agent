type Project = { workspaceId: string }
type Branches = { repository: false } | { repository: true; current: string | null; commit: string | null; branches: string[] }
/** Calls forwarded to the running DSH profile. */
export interface WorkspaceCalls {
  'workspace/register': [{ path: string }, { id: string; path: string; title: string }]
  'workspace/checkPreview': [Project & { port: number }, Record<string, never>]
  'workspace/remove': [Project, { removed: boolean }]
  'workspace/branches': [Project, Branches]
  'workspace/switch': [Project & { branch: string }, Branches]
  'terminal/resize': [Project & { chatId: string; terminalId: string; cols: number; rows: number }, { revision: number }]
}
export const operations: Record<keyof WorkspaceCalls, (value: unknown) => boolean>
export const examples: { [K in keyof WorkspaceCalls]: WorkspaceCalls[K][0] }
