import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSettingsStore } from '../packages/dsh-hub/dsh/settings.js'
import { DeviceManager } from '../packages/dsh-home/dsh/device-manager.js'
import { HomeControl, resolveSettings } from '../packages/dsh-home/dsh/home.js'
import { deviceAction, deviceSnapshot } from '../packages/dsh-home/dsh/device-adapters.js'
import { optionInput } from '../packages/dsh-home/dsh/xiaomi-sync.js'

const root = await mkdtemp(join(tmpdir(), 'home-boundaries-')), file = join(root, 'settings.json')
const states = [
  { entity_id: 'vacuum.unknown', state: 'docked', attributes: { supported_features: 512 } },
  { entity_id: 'fan.direction', state: 'off', attributes: { supported_features: 63, percentage: 25, preset_mode: 'auto', preset_modes: ['auto', 'sleep'], oscillating: false } },
]
const registry = {
  devices: states.map((s, i) => ({ id: String(i), name: i ? 'Fan' : 'New device', identifiers: [['xiaomi_home', String(i)]] })),
  entities: states.map((s, i) => ({ device_id: String(i), entity_id: s.entity_id, unique_id: s.entity_id, platform: 'xiaomi_home' })),
  areas: [], states,
}
let writes = 0
const store = createSettingsStore(file)
const home = new HomeControl({ settings: () => resolveSettings(store.read('home').value), pollMs: 1, verifyMs: 10, fetch: async (url, options) => {
  const path = new URL(url).pathname
  if (path === '/api/config') return Response.json({ unit_system: { temperature: '°C' } })
  if (path.startsWith('/api/states/')) return Response.json(states.find(s => s.entity_id === path.slice(12)))
  writes++; throw Error('no physical writes expected')
} })
const manager = new DeviceManager(home, store, { registry: async () => structuredClone(registry), stateFile: join(root, 'operations.json') })
try {
  const credential = 'fixture-' + 'x'.repeat(512)
  await writeFile(file, JSON.stringify({ home: { accessToken: credential }, other: { preserved: true } }))
  const found = await manager.list({})
  assert.equal(found.candidates.length, 2, 'unsupported-only devices must remain discoverable')
  assert.ok(!JSON.stringify(found).includes(credential))
  assert.deepEqual(found, JSON.parse(JSON.stringify(found)), 'discovery must satisfy DSH lossless JSON output')
  const unsupported = found.candidates.find(d => d.entityId === 'vacuum.unknown')
  assert.equal(unsupported.bindings, undefined)
  assert.equal((await manager.list({ device: unsupported.id, detail: 'full' })).candidates[0].bindings.length, 0)
  assert.equal(unsupported.capabilityGaps[0].reason, 'unsupported_entity_domain')
  assert.equal(unsupported.capabilityGaps[0].nextSkill, 'dsh-plugin-maintain')
  const unchangedRevision = store.read('home').revision
  const gap = await manager.manage({ action: 'register', device: unsupported.id, revision: found.revision })
  assert.equal(gap.status, 'adaptation_required')
  assert.equal(store.read('home').revision, unchangedRevision)
  const fan = found.candidates.find(d => d.entityId === 'fan.direction')
  assert.equal(fan.capabilityGaps[0].unmappedFeatures, 4, 'declared fan direction must be reported as an adapter gap')
  await manager.manage({ action: 'register', device: fan.id, revision: found.revision })
  assert.equal((await manager.list({ device: fan.id })).devices[0].capabilityGaps[0].unmappedFeatures, 4)
  const count = (await manager.list({})).devices.length
  await manager.manage({ action: 'register', device: fan.id, revision: store.read('home').revision })
  assert.equal((await manager.list({})).devices.length, count)
  const result = await manager.control({ device: fan.id, changes: { state: 'off' } })
  assert.equal(result.status, 'unchanged', 'already-off fan is an acknowledged no-op')
  assert.equal(writes, 0)
  assert.deepEqual(result, JSON.parse(JSON.stringify(result)))
  states[1].state = 'on'
  assert.equal((await manager.control({ device: fan.id, changes: { state: 'on' } })).status, 'unchanged')
  assert.equal(writes, 0, 'already-on request must not be dispatched')
  const snapshot = deviceSnapshot('fan', { name: 'Fan', entityId: states[1].entity_id }, states[1])
  const plan = deviceAction('fan', { state: 'on', oscillating: true }, snapshot)
  assert.deepEqual(plan.steps.map(s => s.service), ['oscillate'])
  assert.deepEqual(plan.expected, { state: 'on', oscillating: true }, 'combined verification must retain power requirement')
  assert.deepEqual(deviceAction('fan', { presetMode: 'sleep', oscillating: true }, { ...snapshot, state: 'off' }).steps.map(s => s.service), ['turn_on', 'set_preset_mode', 'oscillate'])
  assert.equal(store.read('other').value.preserved, true)
  for (const invalid of [null, '', undefined, -1, 0.1, '00']) {
    assert.throws(() => optionInput({ type: 'form', step_id: 'config_confirm', data_schema: [], description_placeholders: { devices_add: '1', devices_remove: invalid } }), /差异|移除/)
  }
  console.log('home autonomy boundaries passed: unknown device discovery, explicit adapter gaps, long credentials, lossless results, idempotent registration/power, cumulative verification and malformed sync preview')
} finally { home.dispose(); await rm(root, { recursive: true, force: true }) }
