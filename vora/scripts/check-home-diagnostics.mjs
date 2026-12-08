import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { HomeControl } from '../packages/dsh-home/dsh/home.js'
import { DeviceManager } from '../packages/dsh-home/dsh/device-manager.js'
import { discoverDevices } from '../packages/dsh-home/dsh/catalog.js'
import { logEvidence } from '../packages/dsh-home/dsh/home-diagnostics.js'
import { managementTools, controlReceipt } from '../packages/dsh-home/dsh/managed-tools.js'
import { haError } from '../packages/dsh-home/dsh/ha-evidence.js'

const root = await mkdtemp(join(tmpdir(), 'home-diagnostics-'))
const data = {
  devices: ['heater', 'other'].map(id => ({ id, name: id, identifiers: [['xiaomi_home', id]], config_entries: ['entry'], model: 'heater' })),
  entities: ['heater', 'other'].map(id => ({ entity_id: 'climate.' + id, device_id: id, platform: 'xiaomi_home', unique_id: id, config_entry_id: 'entry' })),
  areas: [], states: ['heater', 'other'].map(id => ({ entity_id: 'climate.' + id, state: 'unavailable', last_changed: '2020-01-01T00:00:00Z', last_updated: '2020-01-01T00:00:00Z', last_reported: '2020-01-01T00:00:00Z', attributes: { hvac_modes: ['heat', 'off'], supported_features: 400, preset_modes: ['低', '高'] } })),
}
let revision = '1', entry = { domain: 'xiaomi_home', entry_id: 'entry', state: 'loaded' }, reloads = 0, mode = 'success', time = Date.now(), errorCode, stateReads = 0
const candidates = discoverDevices(data)
const config = { baseUrl: 'http://configured.test:8081', accessToken: 'secret-fixture', deviceCatalog: JSON.stringify({ version: 1, revision: 0, devices: candidates, defaults: { heater: candidates[0].id } }) }
const store = { read: () => ({ value: config, revision }) }
const home = new HomeControl({ fetch: async (url, options) => {
  assert.equal(new URL(url).origin, config.baseUrl, 'never guess the HA origin or port')
  const path = new URL(url).pathname
  if (path === '/api/config') return Response.json({ unit_system: { temperature: '°C' } })
  if (path.startsWith('/api/states/')) return Response.json(data.states.find(s => s.entity_id === path.slice(12)))
  assert.equal(path, '/api/config/config_entries/entry/entry/reload', 'only the verified Xiaomi entry can be reloaded; never a device service')
  assert.equal(options.method, 'POST'); assert.deepEqual(JSON.parse(options.body), {})
  reloads++
  if (mode === 'forbidden') return new Response('', { status: 403 })
  if (mode === 'restart') return Response.json({ require_restart: true })
  if (mode === 'success' || mode === 'lost-response') data.states[0].state = 'off'
  if (mode === 'lost-response' || mode === 'timeout') throw Error('connection lost')
  if (mode === 'cancel') controller.abort()
  return Response.json({ require_restart: false })
}, pollMs: 1, verifyMs: 5, environment: { ensure() { throw Error('diagnosis must not start UTM') }, dispose() {} } })
const options = { registry: async () => { stateReads++; if (errorCode) throw haError(errorCode, 'private diagnostic error'); return structuredClone(data) }, transport: async (_s, types) => types[0] === 'config_entries/get' ? [[entry]] : [[{ name: 'custom_components.xiaomi_home.miot.miot_mips', message: ['mips disconnect secret-fixture; try reconnect'], timestamp: time / 1000 - 1000, count: 2 }]], stateFile: join(root, 'ops.json'), diagnostics: { pollMs: 1, verifyMs: 8, cooldownMs: 60000, now: () => time } }
// A real clock is used by the poll deadline; the separate logical clock advances between incidents.
options.diagnostics.now = () => time + performance.now()
let manager = new DeviceManager(home, store, options), controller = new AbortController()
const call = (action, device = 'climate.heater') => manager.manage({ action, device })
const reset = async () => { await rm(options.stateFile + '.recovery', { force: true }); mode = 'success'; errorCode = undefined; entry.state = 'loaded'; entry.disabled_by = null; data.entities[0].disabled_by = null; data.states[0].state = 'unavailable'; data.states[1].state = 'off'; revision = '1' }
try {
  let result = await call('diagnose')
  assert.equal(result.status, 'degraded'); assert.equal(result.physicalOnline, 'unknown'); assert.equal(result.primary.rawState, 'unavailable'); assert.equal(result.recoveryAllowed, true)
  assert.equal(result.logs.events[0].recent, false)
  assert.equal(result.continuousRefresh, 'not_verified')
  data.entities.push({entity_id:'button.toggle',device_id:'heater',platform:'xiaomi_home',config_entry_id:'entry'})
  data.states.push({entity_id:'button.toggle',state:'unknown',attributes:{}})
  const withButton = await call('diagnose'); assert.equal(withButton.entitySummary.unknownActionHistory,1); assert.equal(withButton.entities.find(e=>e.entityId==='button.toggle').available,null)
  data.entities.pop(); data.states.pop()
  assert.ok(!JSON.stringify(result).includes('secret-fixture'))
  assert.equal(reloads, 0)
  // The shared control boundary returns evidence and a next step without trying a write.
  home.environment = null
  result = await manager.control({ device: 'climate.heater', changes: { state: 'on' } })
  assert.equal(result.status, 'blocked'); assert.equal(result.commandSent, false); assert.equal(result.nextAction.action, 'diagnose'); assert.equal(controlReceipt(result).device.rawState, 'unavailable'); assert.equal(reloads, 0)
  result = await call('recover')
  assert.equal(result.status, 'recovered'); assert.equal(result.diagnosis.primary.rawState, 'off'); assert.equal(reloads, 1)
  assert.equal((await call('recover')).status, 'unchanged'); assert.equal(reloads, 1)
  data.states[0].state = 'unavailable'
  assert.equal((await call('recover')).status, 'blocked'); assert.equal(reloads, 1)
  time += 100000
  assert.equal((await call('recover')).status, 'recovered'); assert.equal(reloads, 2, 'a new incident after proven recovery may recover again')
  await reset(); mode = 'lost-response'
  result = await call('recover'); assert.equal(result.status, 'recovered'); assert.equal(result.acknowledgement, 'unknown')
  await reset(); mode = 'timeout'
  result = await call('recover'); assert.equal(result.status, 'unconfirmed')
  const count = reloads
  manager = new DeviceManager(home, store, options); time += 100000
  assert.equal((await call('recover')).status, 'blocked'); assert.equal(reloads, count, 'restart and elapsed cooldown cannot replay an unconfirmed reload')
  assert.equal((await call('diagnose', 'climate.other')).status, 'healthy')
  assert.equal((await call('recover')).status, 'blocked', 'another healthy entity does not prove the failed target recovered')
  data.states[0].state = 'off'; assert.equal((await call('diagnose')).recovery.status, 'recovered')
  data.states[0].state = 'unavailable'; mode = 'success'; assert.equal((await call('recover')).status, 'recovered')
  for (const [key, status] of [['ha_unauthorized', 'authorization_required'], ['ha_unreachable', 'diagnostic_unavailable']]) {
    await reset(); errorCode = key; result = await call('recover'); assert.equal(result.reloadSent, false); assert.equal(result.diagnosis.status, status)
  }
  await reset(); data.entities[0].disabled_by = 'user'; result = await call('recover'); assert.equal(result.reloadSent, false); assert.equal(result.diagnosis.reason, 'disabled')
  await reset(); entry.state = 'setup_error'; assert.equal((await call('recover')).reloadSent, false)
  await reset(); data.devices[0].config_entries = ['other-entry']; assert.equal((await call('recover')).diagnosis.reason, 'integration_binding_unverified'); data.devices[0].config_entries = ['entry']
  await reset(); data.entities[0].unique_id = 'replacement'; assert.equal((await call('recover')).diagnosis.reason, 'entity_identity_changed'); data.entities[0].unique_id = 'heater'
  await reset(); data.states[0].state = 'unexpected'; assert.equal((await call('recover')).diagnosis.reason, 'state_contract_mismatch')
  await reset(); mode = 'forbidden'; assert.equal((await call('recover')).status, 'authorization_required')
  await reset(); mode = 'restart'; assert.equal((await call('recover')).status, 'attention_required')
  await reset(); mode = 'cancel'; controller = new AbortController(); result = await manager.manage({ action: 'recover', device: 'climate.heater' }, controller.signal); assert.equal(result.status, 'unconfirmed')
  const cancelledCount = reloads; manager = new DeviceManager(home, store, options); assert.equal((await call('recover')).reloadSent, false); assert.equal(reloads, cancelledCount)
  await reset(); controller = new AbortController(); controller.abort(); await assert.rejects(manager.manage({ action: 'recover', device: 'climate.heater' }, controller.signal)); assert.equal(reloads, cancelledCount)
  await reset(); const inspect = manager.diagnostics.inspect.bind(manager.diagnostics)
  manager.diagnostics.inspect = async (...args) => { const value = await inspect(...args); revision = '2'; return value }
  await assert.rejects(call('recover'), /配置已变化/); assert.equal(reloads, cancelledCount)
  manager.diagnostics.inspect = inspect
  await reset(); await writeFile(options.stateFile + '.recovery', 'broken')
  await assert.rejects(call('recover'), /恢复记录不可读/); assert.equal(reloads, cancelledCount)
  assert.deepEqual(logEvidence([{ name: 'other', message: 'mips disconnect' }]), [])
  assert.ok(stateReads > 10)
  const tool = managementTools(manager).find(t => t.name === 'home_manage_devices'); assert.ok(tool.parameters.properties.action.enum.includes('diagnose')); assert.ok(tool.parameters.properties.action.enum.includes('recover'))
  console.log('home diagnostics passed: HA evidence versus physical state, no device writes, scoped recovery, healthy/cooldown/new incident, lost HTTP response, persistent unknown outcomes, foreign healthy entity, authorization, disabled/missing binding, wrong state contract, cancellation, config races and unreadable journal')
} finally { home.dispose(); await rm(root, { recursive: true, force: true }) }
