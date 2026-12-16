/** Closed list of settings that the desktop may read and edit. Null restores the inherited field. */
const record = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
const exact = (value, names) => record(value) && Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name))
const name = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 500 && !/[\x00-\x1f]/u.test(value)
const nonnegative = value => Number.isSafeInteger(value) && value >= 0
const positive = value => nonnegative(value) && value > 0
const toggle = value => typeof value === 'boolean'
const billing = value => ['auto', 'account', 'api-key'].includes(value)
function endpoint(value) {
  if (!name(value) || !URL.canParse(value)) return false
  const url = new URL(value)
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
}
const shell = { timeoutMs: positive, maxOutputBytes: positive }
export const executionFields = {
  permission: { defaultPreset: name },
  'session-log-deepseek': { enabled: toggle },
  'agent-loop': { maxParallelToolCalls: positive },
  subagent: { maxDepth: nonnegative, maxActiveSubagents: positive },
  'subagent-model-selection-settings': {
    enabled: toggle,
    allowedModels: rows => Array.isArray(rows) &&
      rows.every(row => exact(row, ['provider', 'model']) && name(row.provider) && name(row.model)) &&
      new Set(rows.map(row => JSON.stringify([row.provider, row.model]))).size === rows.length,
  },
  web: { searchProvider: name, fetchProvider: name },
  'web-search-deepseek': { baseURL: endpoint, maxUses: positive },
  'web-deepseek-api': { count: value => positive(value) && value <= 50, searchBilling: billing, fetchBilling: billing },
  'bash-sandbox': shell,
  'pwsh-sandbox': shell,
}
export const executionOperations = {
  'execution/get': data => exact(data, []),
  'execution/models': data => exact(data, ['provider']) && name(data.provider),
  'execution/credential': data => exact(data, ['revision', 'key']) && nonnegative(data.revision) &&
    (data.key === null || typeof data.key === 'string' && data.key.trim().length > 0 && data.key.length <= 8192 && !/[\r\n\0]/u.test(data.key)),
  'execution/save': data => exact(data, ['ns', 'revision', 'patch']) && typeof data.ns === 'string' &&
    Object.hasOwn(executionFields, data.ns) && nonnegative(data.revision) && record(data.patch) &&
    Object.keys(data.patch).length > 0 && Object.entries(data.patch).every(([key, value]) => {
      const fields = executionFields[data.ns]
      return Object.hasOwn(fields, key) && (value === null || fields[key](value))
    }),
}
export const executionExamples = {
  'execution/get': {},
  'execution/models': { provider: 'vora-offline' },
  'execution/credential': { revision: 0, key: 'offline-fixture' },
  'execution/save': { ns: 'agent-loop', revision: 0, patch: { maxParallelToolCalls: 4 } },
}
