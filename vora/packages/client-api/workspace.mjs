/** Workspace registry mutations are Host calls. Only a native picker may supply a registration path. */
const id = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !value.includes('\0')
const shape = fields => value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
  Object.keys(value).length === Object.keys(fields).length &&
  Object.entries(fields).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]))
const workspace = { workspaceId: id }
const count = value => Number.isSafeInteger(value) && value >= 0
const positive = value => count(value) && value > 0
export const operations = {
  'workspace/register': shape({ path: value => typeof value === 'string' && value.length <= 32767 && !value.includes('\0') && /^(?:\/|[a-z]:[\\/]|\\\\)/iu.test(value) }),
  'workspace/checkPreview': shape({ ...workspace, port: value => Number.isInteger(value) && value >= 1 && value <= 65535 }),
  'workspace/remove': shape(workspace),
  'workspace/branches': shape(workspace),
  'workspace/switch': shape({ ...workspace, branch: value => id(value) && !value.startsWith('-') }),
  'workspace/changes': shape({ chatId: id }),
  'workspace/changes/diff': shape({ chatId: id, seq: positive, index: count }),
  'terminal/resize': shape({ ...workspace, chatId: id, terminalId: id,
    cols: value => Number.isInteger(value) && value >= 2 && value <= 400,
    rows: value => Number.isInteger(value) && value >= 1 && value <= 120 }),
}
export const examples = {
  'workspace/register': { path: '/project' },
  'workspace/checkPreview': { workspaceId: 'workspace', port: 8080 },
  'workspace/remove': { workspaceId: 'workspace' },
  'workspace/branches': { workspaceId: 'workspace' },
  'workspace/switch': { workspaceId: 'workspace', branch: 'main' },
  'workspace/changes': { chatId: 'chat' },
  'workspace/changes/diff': { chatId: 'chat', seq: 1, index: 0 },
  'terminal/resize': { workspaceId: 'workspace', chatId: 'chat', terminalId: 'terminal', cols: 80, rows: 24 },
}
