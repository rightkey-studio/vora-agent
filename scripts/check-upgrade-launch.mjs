import assert from 'node:assert/strict'
import { delimiter, dirname, join } from 'node:path'
import { launchEnvironment } from './upgrade/launch.mjs'
const search = [join(process.cwd(), 'tool bin'), join(process.cwd(), 'other')]
const env = { no_proxy: 'localhost,127.0.0.1,::1', HTTP_PROXY: 'http://proxy.invalid', PATH: search.join(delimiter) }
const local = launchEnvironment(env, { home: { baseUrl: 'http://homeassistant.local' } })
assert.equal(local.no_proxy, 'localhost,127.0.0.1,::1,homeassistant.local')
assert.equal(local.NO_PROXY, local.no_proxy)
assert.deepEqual(local.PATH.split(delimiter), [dirname(process.execPath), ...search])
if (process.platform === 'win32') {
  const mixed = launchEnvironment({ Path: [...search, dirname(process.execPath).toUpperCase()].join(delimiter) })
  assert.equal(mixed.PATH, local.PATH)
  assert.equal(Object.hasOwn(mixed, 'Path'), false)
}
assert.equal(local.HTTP_PROXY, env.HTTP_PROXY)
assert.deepEqual(launchEnvironment(local, { home: { baseUrl: 'http://homeassistant.local' } }), local)
assert.equal(launchEnvironment(env, { home: { baseUrl: 'https://ha.example.com' } }).no_proxy, env.no_proxy, 'public services keep the configured proxy policy')
assert.equal(launchEnvironment(env, { home: { baseUrl: 'http://192.168.1.5:8123' } }).no_proxy.endsWith(',192.168.1.5'), true)
assert.throws(() => launchEnvironment(env, { home: { baseUrl: 'http://user:secret@homeassistant.local' } }))
assert.equal(env.no_proxy, 'localhost,127.0.0.1,::1', 'caller environment is immutable')
console.log('RC.2 launch: exact Node, explicit paths, preserved proxy and narrowly scoped local Home Assistant bypass passed')
