type Project = { workspaceId: string }
type Branches = { repository: false } | { repository: true; current: string | null; commit: string | null; branches: string[] }
type WorkspaceChangedFile = {
  path: string
  display: string
  added: number
  deleted: number
  binary?: true
  oversized?: true
}
type WorkspaceChangesTurn = {
  turn: number
  seq: number
  anchorSeq: number | null
  files: WorkspaceChangedFile[]
  total: number
  added: number
  deleted: number
}
type WorkspaceDiffHunk = {
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  lines: string[]
}
type WorkspaceFileDiff =
  | { kind: 'text'; path: string; display: string; before: boolean; after: boolean; hunks: WorkspaceDiffHunk[]; coarse: boolean; truncated?: true }
  | { kind: 'binary'; path: string; display: string }
  | { kind: 'oversized'; path: string; display: string }
/** Calls forwarded to the running DSH profile. */
export interface WorkspaceCalls {
  'workspace/register': [{ path: string }, { id: string; path: string; title: string }]
  'workspace/checkPreview': [Project & { port: number }, Record<string, never>]
  'workspace/remove': [Project, { removed: boolean }]
  'workspace/branches': [Project, Branches]
  'workspace/switch': [Project & { branch: string }, Branches]
  'workspace/changes': [{ chatId: string }, { turns: WorkspaceChangesTurn[] }]
  'workspace/changes/diff': [{ chatId: string; seq: number; index: number }, WorkspaceFileDiff]
  'terminal/resize': [Project & { chatId: string; terminalId: string; cols: number; rows: number }, { revision: number }]
}
export const operations: Record<keyof WorkspaceCalls, (value: unknown) => boolean>
export const examples: { [K in keyof WorkspaceCalls]: WorkspaceCalls[K][0] }
