/** Only the main process supplies paths and approval digests. */
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !value.includes('\0')
const name = value => text(value) && /^(?:@vora|@dsh-plugins)\/[a-z][a-z0-9-]{0,100}$/u.test(value)
/** @returns {boolean} Whether a module of the engine's inventory is an extension; those written for 0.1.13 and earlier are in the second scope. */
export const isExtension = name
const builtinEntry = value => text(value) && /^include:[a-z0-9][a-z0-9._-]{0,100}$/u.test(value) && !value.includes('..')
const toggleTarget = value => name(value) || builtinEntry(value)
const field = key => /^[a-zA-Z][\w-]{0,100}$/u.test(key) && !['constructor','prototype'].includes(key)
const hash = value => text(value) && /^[a-f0-9]{64}$/u.test(value)
const record = value => value != null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))
const shape = fields => value => record(value) && Object.keys(fields).length === Object.keys(value).length &&
  Object.entries(fields).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]))
const config = value => record(value) && Object.keys(value).length < 128 &&
  Object.entries(value).every(([key, item]) => field(key) && (item === null || typeof item === 'boolean' ||
    Number.isSafeInteger(item) || (typeof item === 'string' && item.length <= 20000))) && JSON.stringify(value).length <= 120000
const directory = path => text(path) && /^(?:\/|[a-z]:[\\/])/iu.test(path)
const example = '@vora/example'
const digest = 'a'.repeat(64)

export const pluginOperations = Object.freeze({
  'plugins/catalog': shape({}),
  'plugins/toggle': shape({ name: toggleTarget, enabled: value => typeof value === 'boolean' }),
  'plugins/remove': shape({ name }),
  'plugins/inspect': shape({ path: directory }),
  'plugins/install': shape({ path: directory, digest: hash }),
  'plugins/config': shape({ plugin: value => text(value) && field(value), revision: hash, config }),
  'plugins/context': shape({
    channel: value => value === '/dsh-assistant',
    method: value => ['context/preview','context/usage'].includes(value),
    payload: value => record(value) && Object.keys(value).every(key => ['model','date'].includes(key) && text(value[key])),
  }),
})
export const pluginExamples = {
  'plugins/catalog': {},
  'plugins/toggle': { name: example, enabled: true },
  'plugins/remove': { name: example },
  'plugins/inspect': { path: '/local' },
  'plugins/install': { path: '/local', digest },
  'plugins/config': { plugin: 'example', revision: digest, config: { enabled: true } },
  'plugins/context': { channel: '/dsh-assistant', method: 'context/preview', payload: {} },
}
