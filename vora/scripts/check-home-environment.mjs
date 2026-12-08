import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { HomeEnvironment, canManageLocal, parseVMs } from '../packages/dsh-home/dsh/environment.js'
import { HomeControl, resolveSettings } from '../packages/dsh-home/dsh/home.js'
import { createTools } from '../packages/dsh-home/dsh/index.js'

const id = '11111111-1111-1111-1111-111111111111', other = '22222222-2222-2222-2222-222222222222'
const secret = 'private-environment-test-token'
const valid = { accessToken: secret, defaultLight: '灯', lights: '[{"name":"灯","entityId":"light.desk"}]' }
const response = (status, value) => new Response(JSON.stringify(value), { status })
function fixture(patch = {}) {
  const state = { config: { ...valid }, online: false, code: 200, state: 'stopped', starts: 0, probes: 0, calls: [], machines: null, ...patch }
  const environment = new HomeEnvironment({
    platform: 'darwin', config: async () => state.config, pollMs: 2, bootMs: 90,
    exists: async () => { if (state.missing) throw new Error('missing') },
    fetch: async (_url, options) => {
      state.probes++; options.signal.throwIfAborted()
      assert.equal(options.redirect, 'manual')
      if (!state.online) throw new Error(secret)
      return response(state.code, state.payload ?? { version: 'test', components: ['xiaomi_home'], confidential: secret })
    },
    run: async (file, args, signal) => {
      signal.throwIfAborted(); state.calls.push([file, args])
      if (state.denied) throw new Error('Apple events not authorized -1743 ' + secret)
      if (args[0] === 'list') return 'UUID Status Name\n' + (state.machines ?? `${id} ${state.state} Home Assistant\n`)
      if (args[0] === 'start') {
        state.starts++; assert.deepEqual(args, ['start', '--hide', state.config.localVmId || id])
        if (state.failStart) throw new Error(secret)
        state.state = 'started'
        if (!state.stuck) state.online = true
      }
      return ''
    },
  })
  return { state, environment }
}
assert.equal(parseVMs(`bad data\n${id} stopped Home Assistant\n${other} suspended 工作站`).length, 2)
assert.equal(canManageLocal({}, 'http://homeassistant.local'), true)
for (const url of ['https://ha.example.com', 'http://192.168.1.8', 'http://10.evil.example']) assert.equal(canManageLocal({}, url), false)
assert.equal(canManageLocal({ localVmId: id }, 'https://ha.example.com'), false)
assert.equal(canManageLocal({ localVmId: id }, 'http://10.evil.example'), false)
assert.equal(canManageLocal({ localVmId: id }, 'http://192.168.1.8'), true)
{
  const { environment, state } = fixture()
  assert.equal((await environment.inspect()).nextAction.action, 'start')
  assert.equal(state.starts, 0, 'inspection provides recovery action without starting VM')
  state.missing = true
  assert.equal((await environment.inspect()).nextAction.action, 'install_utm')
  environment.dispose()
}

for (const vmState of ['stopped', 'suspended']) {
  const { environment, state } = fixture({ state: vmState })
  assert.equal((await environment.ensure()).status, 'ready')
  assert.equal(state.starts, 1)
  assert.equal((await environment.ensure()).status, 'ready')
  assert.equal(state.starts, 1, 'healthy service is never restarted')
  const info = await environment.inspect()
  assert.equal(info.lightsConfigured, true)
  assert.equal(info.airConditionersConfigured, false)
  state.config = { ...valid, lights: '', defaultLight: '', airConditioners: JSON.stringify([{ name: '空调', entityId: 'climate.living' }]) }
  const climateInfo = await environment.inspect()
  assert.equal(climateInfo.lightsConfigured, false)
  assert.equal(climateInfo.airConditionersConfigured, true)
  state.config = { ...valid }
  assert.ok(!JSON.stringify(info).includes(secret))
  environment.dispose()
  await assert.rejects(environment.ensure())
}
for (const [patch, expected] of [
  [{ online: true, code: 401 }, 'ha_authorization_required'],
  [{ online: true, code: 403 }, 'ha_authorization_required'],
  [{ online: true, config: {} , code: 401 }, 'ha_token_required'],
  [{ online: true, code: 302 }, 'ha_error'],
  [{ online: true, code: 500 }, 'ha_error'],
  [{ online: true, payload: { token: secret } }, 'invalid_response'],
  [{ config: { ...valid, accessToken: 'bad\nheader' } }, 'configuration_required'],
  [{ missing: true }, 'utm_missing'],
  [{ denied: true }, 'macos_authorization_required'],
  [{ machines: `${id} stopped Linux` }, 'vm_missing'],
  [{ machines: `${id} stopped Home Assistant\n${other} stopped HAOS` }, 'vm_selection_required'],
  [{ state: 'stopping' }, 'vm_state_unknown'],
  [{ config: { ...valid, baseUrl: 'https://remote.example.com' } }, 'remote_unreachable'],
  [{ config: { ...valid, baseUrl: 'http://192.168.1.8' } }, 'remote_unreachable'],
  [{ config: { ...valid, autoStart: false } }, 'auto_start_disabled'],
]) {
  const { environment, state } = fixture(patch)
  const result = await environment.ensure()
  assert.equal(result.status, expected)
  assert.equal(state.starts, 0)
  assert.ok(!JSON.stringify(result).includes(secret))
  environment.dispose()
}
{
  const { environment, state } = fixture({ config: { ...valid, localVmId: other, autoStart: false }, machines: `${id} stopped Home Assistant\n${other} stopped 自定义名字` })
  assert.equal((await environment.setup({ action: 'start' })).status, 'ready')
  assert.equal(state.starts, 1)
  state.config.localVmId = '--delete-all'
  await assert.rejects(environment.setup({ action: 'start' }), /UUID/)
  environment.dispose()
}
for (const patch of [{ stuck: true }, { state: 'started', stuck: true }, { failStart: true }]) {
  const { environment, state } = fixture(patch)
  // Keep this isolated timeout test alive while AbortSignal's unref'ed timer expires.
  const hold = setInterval(() => {}, 10)
  try { assert.equal((await environment.ensure()).status, patch.failStart ? 'start_unconfirmed' : 'startup_timeout') }
  finally { clearInterval(hold); environment.dispose() }
  assert.equal(state.starts, patch.state === 'started' ? 0 : 1)
}
{
  const { environment, state } = fixture({ stuck: true })
  const abort = new AbortController()
  const first = environment.ensure(abort.signal)
  while (!state.starts) await delay(1)
  assert.equal((await environment.ensure()).status, 'starting')
  abort.abort()
  await assert.rejects(first)
  assert.equal(state.starts, 1)
  state.online = true
  assert.equal((await environment.ensure()).status, 'ready', 'cancel releases recovery admission')
  environment.dispose()
}
{
  const { environment, state } = fixture({ stuck: true })
  const first = environment.ensure()
  while (!state.starts) await delay(1)
  state.config = { ...state.config, baseUrl: 'https://changed.example.com' }
  assert.equal((await first).status, 'configuration_changed')
  environment.dispose()
}
{
  const { environment, state } = fixture({ online: true })
  const tools = createTools(new HomeControl({ environment }))
  assert.equal(tools.length, 5)
  assert.equal(tools[0].isConcurrencySafe(), false)
  const guide = await environment.setup({ action: 'guide' })
  assert.equal(guide.steps.length, 6)
  const opened = await environment.setup({ action: 'open_authorization' })
  assert.equal(opened.requiresUserAction, true)
  assert.equal(opened.nextAction, undefined, 'opening a page does not trigger an authorization polling loop')
  assert.deepEqual(state.calls.at(-1), ['/usr/bin/open', ['http://homeassistant.local/profile/security']])
  await assert.rejects(environment.setup({ action: 'delete' }))
  await assert.rejects(environment.setup({ action: 'open_ha', url: 'https://evil.example' }))
  environment.dispose()
}
// Exercise the actual control path: recovery -> fresh state -> one write -> readback.
{
  const { environment, state } = fixture()
  let lamp = 'off', posts = 0
  const home = new HomeControl({ environment, settings: async () => resolveSettings(state.config), fetch: async (_url, options) => {
    options.signal.throwIfAborted()
    assert.equal(state.online, true)
    if (options.method === 'POST') { posts++; lamp = 'on'; return response(200, []) }
    return response(200, { entity_id: 'light.desk', state: lamp, attributes: { supported_color_modes: ['onoff'] } })
  } })
  assert.equal((await home.set({ state: 'on' })).status, 'confirmed')
  assert.equal(state.starts, 1); assert.equal(posts, 1)
  assert.equal((await home.set({ state: 'on' })).status, 'unchanged')
  assert.equal(posts, 1)
  state.code = 401
  assert.equal((await home.set({ state: 'off' })).status, 'ha_authorization_required')
  assert.equal(posts, 1, 'invalid authorization never writes or starts UTM')
  home.dispose()
}
{
  const { environment, state } = fixture({ stuck: true })
  let writes = 0
  const home = new HomeControl({ environment, settings: async () => resolveSettings(state.config), fetch: async () => { writes++; throw new Error('must not control') } })
  const pending = home.set({ state: 'on' })
  while (!state.starts) await delay(1)
  home.dispose()
  await assert.rejects(pending)
  assert.equal(writes, 0, 'unload during startup never sends the deferred device command')
}
console.log('home environment: exact VM selection, one-shot recovery, auth separation, remote isolation, cancellation, lifecycle, setup SOP and resumed original control passed')
