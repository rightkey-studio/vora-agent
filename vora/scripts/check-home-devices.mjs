import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSettingsStore } from '../packages/dsh-hub/dsh/settings.js'
import { HomeControl, resolveSettings } from '../packages/dsh-home/dsh/home.js'
import { DeviceManager } from '../packages/dsh-home/dsh/device-manager.js'
import { discoverDevices, parseCatalog } from '../packages/dsh-home/dsh/catalog.js'
import { deviceAction, deviceSnapshot } from '../packages/dsh-home/dsh/device-adapters.js'
import { optionInput, syncXiaomiDevices } from '../packages/dsh-home/dsh/xiaomi-sync.js'

const root = await mkdtemp(join(tmpdir(), 'home-devices-')), file = join(root, 'config.json')
const states = [
  { entity_id: 'light.desk', state: 'on', attributes: { supported_color_modes: ['brightness'], brightness: 51 } },
  { entity_id: 'climate.ac', state: 'off', attributes: { hvac_modes: ['cool', 'off'], supported_features: 385, temperature: 20, min_temp: 16, max_temp: 30 } },
  { entity_id: 'fan.purifier', state: 'off', attributes: { supported_features: 57, percentage: 25, percentage_step: 25, preset_modes: ['自动', '睡眠'], preset_mode: '自动' } },
  { entity_id: 'sensor.pm', state: '8', attributes: { unit_of_measurement: 'µg/m³' } },
  { entity_id: 'climate.heater', state: 'off', attributes: { supported_features: 401, hvac_modes: ['heat', 'off'], temperature: 22, min_temp: 16, max_temp: 35, preset_modes: ['低', '高'], preset_mode: '低' } },
  { entity_id: 'number.delay', state: '2', attributes: { min: 0, max: 8, step: 0.5 } },
  { entity_id: 'select.mode', state: '自动', attributes: { options: ['自动', '手动'] } },
]
const registry = {
  devices: ['lamp', 'ac', 'purifier', 'heater'].map((id, i) => ({ id, name: ['灯', '空调', '净化器', '加热器'][i], model: ['light', 'ac', 'airp.test', 'heater'][i], area_id: 'living', identifiers: [['xiaomi_home', id]] })),
  entities: states.map((s, i) => ({ entity_id: s.entity_id, unique_id: 'stable-' + i, platform: 'xiaomi_home', device_id: ['lamp', 'ac', 'purifier', 'purifier', 'heater', 'purifier', 'purifier'][i], entity_category: i >= 5 ? 'config' : null })),
  areas: [{ area_id: 'living', name: '客厅' }], states,
}
let posts = [], mode = 'normal'
const store = createSettingsStore(file)
const home = new HomeControl({ settings: async () => resolveSettings(store.read('home').value), pollMs: 1, verifyMs: 12, fetch: async (url, options) => {
  options.signal.throwIfAborted()
  const path = new URL(url).pathname
  if (path === '/api/config') return Response.json({ unit_system: { temperature: '°C' } })
  if (path.startsWith('/api/states/')) return Response.json(states.find(s => s.entity_id === path.slice(12)))
  const body = JSON.parse(options.body); posts.push({ path, body })
  assert.ok(!/sensor|button|notify/.test(path))
  const state = states.find(s => s.entity_id === body.entity_id), service = path.split('/').at(-1)
  if (mode === 'normal') {
    if (service === 'turn_on') state.state = 'on'
    if (service === 'turn_off') state.state = 'off'
    if (service === 'set_percentage') { state.attributes.percentage = body.percentage; state.attributes.preset_mode = null; state.state = body.percentage ? 'on' : 'off' }
    if (service === 'set_preset_mode') state.attributes.preset_mode = body.preset_mode
    if (service === 'set_value') state.state = String(body.value)
    if (service === 'select_option') state.state = body.option
  }
  return Response.json([])
} })
const manager = new DeviceManager(home, store, { registry: async () => structuredClone(registry), stateFile: join(root, 'operations.json') })
try {
  await writeFile(file, JSON.stringify({ home: { accessToken: 'private-device-test', lights: JSON.stringify([{ name: '灯', entityId: 'light.desk' }]), airConditioners: JSON.stringify([{ name: '客厅空调', entityId: 'climate.ac', aliases: ['客厅'] }]), defaultAirConditioner: '客厅空调' }, music: { untouched: true } }), { mode: 0o600 })
  let result = await manager.list({})
  assert.equal(result.devices.length, 2); assert.equal(result.candidates.length, 2)
  assert.ok(!JSON.stringify(result).includes('private-device-test'))
  const purifier = result.candidates.find(d => d.kind === 'air_purifier'), heater = result.candidates.find(d => d.kind === 'heater')
  assert.equal(purifier.entities, undefined, 'summary omits entity snapshots')
  assert.deepEqual(result, JSON.parse(JSON.stringify(result)), 'legacy devices without room must also return lossless JSON')
  const purifierFull = await manager.list({ device: purifier.id, detail: 'full' })
  assert.equal(purifierFull.candidates[0].entities.find(e => e.domain === 'sensor').snapshot.value, '8')
  assert.ok(JSON.stringify(purifier).length < JSON.stringify(purifierFull.candidates[0]).length)
  await assert.rejects(manager.list({ detail: 'full' }), /唯一设备/)
  await assert.rejects(manager.list({ limit: 51 }), /分页/)
  const firstPage = await manager.list({ limit: 1 }); const secondPage = await manager.list({ limit: 1, offset: firstPage.nextOffset })
  assert.equal(firstPage.devices.length + firstPage.candidates.length, 1)
  assert.notEqual(firstPage.devices[0].id, secondPage.devices[0].id)
  await manager.manage({ action: 'register', device: purifier.id, revision: result.revision })
  await assert.rejects(manager.manage({ action: 'register', device: heater.id, revision: result.revision }), /变化/)
  result = await manager.list({})
  await manager.manage({ action: 'register', device: heater.id, revision: result.revision })
  await manager.manage({ action: 'register', device: purifier.id })
  const settings = resolveSettings(store.read('home').value)
  assert.equal(settings.catalog.devices.length, 4)
  assert.equal(settings.defaultAirConditioner, '客厅空调')
  assert.equal((await home.listAirConditioners({})).airConditioners.length, 1, 'heater never becomes default AC')
  assert.equal(JSON.parse(await readFile(file, 'utf8')).music.untouched, true)
  assert.equal(store.read('home').value.lights, undefined, 'legacy config is migrated into one catalog')
  const count = posts.length
  await assert.rejects(manager.control({ device: heater.id, purpose: 'verification', changes: { state: 'on' } }), /不允许/)
  await assert.rejects(manager.control({ device: purifier.id, feature: 'sensor.pm', changes: { value: 0 } }), /只允许查询/)
  await assert.rejects(manager.control({ device: purifier.id, changes: { percentage: 150 } }), /风速/)
  await assert.rejects(manager.control({ device: purifier.id, changes: { percentage: 50, presetMode: '睡眠' } }), /分开/)
  assert.equal(posts.length, count)
  assert.equal((await manager.control({ device: purifier.id, purpose: 'verification', changes: { state: 'on', percentage: 50 } })).status, 'confirmed')
  assert.deepEqual(posts.slice(-2).map(p => p.path), ['/api/services/fan/turn_on', '/api/services/fan/set_percentage'])
  assert.equal((await manager.control({ device: purifier.id, changes: { percentage: 50 } })).status, 'unchanged')
  assert.equal((await manager.control({ device: purifier.id, changes: { presetMode: '睡眠' } })).status, 'confirmed')
  assert.equal((await manager.control({ device: purifier.id, feature: 'number.delay', changes: { value: 2.5 } })).status, 'confirmed')
  await assert.rejects(manager.control({ device: purifier.id, feature: 'number.delay', changes: { value: 2.2 } }), /步长/)
  assert.equal((await manager.control({ device: purifier.id, feature: 'select.mode', changes: { value: '手动' } })).status, 'confirmed')
  mode = 'no-feedback'
  assert.equal((await manager.control({ device: purifier.id, changes: { state: 'off' } })).status, 'unconfirmed')
  mode = 'normal'
  registry.entities.find(e => e.entity_id === 'fan.purifier').entity_id = 'fan.renamed'
  states[2].entity_id = 'fan.renamed'
  await assert.rejects(manager.control({ device: purifier.id, changes: { state: 'off' } }), /身份已变化/)
  await manager.manage({ action: 'update', device: purifier.id })
  assert.equal((await manager.control({ device: purifier.id, changes: { state: 'off' } })).status, 'confirmed')
  registry.entities = registry.entities.filter(e => e.device_id !== 'heater')
  const offline = await manager.list({ device: heater.id })
  assert.equal(offline.devices[0].discovered, false)
  await assert.rejects(manager.manage({ action: 'update', device: heater.id }), /保留登记/)
  assert.equal(parseCatalog(store.read('home').value.deviceCatalog).devices.length, 4)
  const abort = new AbortController(); abort.abort(); const beforeAbort = posts.length
  await assert.rejects(manager.control({ device: purifier.id, changes: { state: 'on' } }, abort.signal))
  assert.equal(posts.length, beforeAbort)
  const actualRegistry = manager.registry
  manager.registry = async (...args) => { const value = await actualRegistry(...args); store.update('home', undefined, v => ({ ...v, autoStart: !v.autoStart })); return value }
  const beforeConflict = posts.length
  await assert.rejects(manager.control({ device: purifier.id, changes: { state: 'on' } }), /控制准备期间变化/)
  assert.equal(posts.length, beforeConflict, 'configuration changes cannot redirect a prepared control to another HA endpoint')
  manager.registry = actualRegistry
  const old = store.read('home'); store.update('music', undefined, v => ({ ...v, fresh: true })); store.update('home', old.revision, v => ({ ...v, autoStart: false }))
  assert.equal(JSON.parse(await readFile(file, 'utf8')).music.fresh, true)
  await assert.rejects(async () => store.update('home', old.revision, v => v), /变化/)
  const input = { type: 'form', step_id: 'config_confirm', data_schema: [{ name: 'confirm', required: true, default: false }], description_placeholders: { devices_add: '2', devices_remove: '0' } }
  assert.equal(optionInput(input).confirm, true)
  assert.throws(() => optionInput({ ...input, description_placeholders: { devices_add: 2, devices_remove: 1 } }), /移除/)
  assert.throws(() => optionInput({ ...input, step_id: 'new_unknown' }), /未支持/)
  const syncPosts = []
  const syncHome = { request: async (_s, path, _signal, body) => { syncPosts.push(body); if (syncPosts.length === 1) return { ...input, flow_id: 'flow', description_placeholders: { devices_add: 1, devices_remove: 1 } }; throw Error('must not reach confirm') } }
  assert.equal((await syncXiaomiDevices(syncHome, { settings: {}, signal: new AbortController().signal }, undefined, async () => [[{ domain: 'xiaomi_home', entry_id: 'entry' }]])).status, 'attention_required')
  assert.equal(syncPosts.length, 1)
  const heaterState = deviceSnapshot('climate', { name: '加热器', entityId: 'climate.heater' }, states[4], { temperatureUnit: '°C' })
  assert.equal(deviceAction('climate', { hvacMode: 'heat', presetMode: '高' }, heaterState).steps.at(-1).service, 'set_preset_mode')
  assert.equal(discoverDevices(registry).find(d => d.kind === 'air_purifier').entityId, 'fan.renamed')
  console.log('home devices passed: registry identity, legacy migration/defaults, sensors, fan/climate/number/select capabilities, room isolation, conflicts, cancellation, partial feedback, entity rename, offline retention and additive-only sync')
} finally { home.dispose(); await rm(root, { recursive: true, force: true }) }
