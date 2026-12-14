import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { HomeControl, resolveSettings, findAirConditioner } from '../packages/dsh-home/dsh/home.js'
import { airConditionerSnapshot, airConditionerAction, airConditionerMatches } from '../packages/dsh-home/dsh/climate.js'
import { createTools } from '../packages/dsh-home/dsh/index.js'

const devices = [
  { name: '客厅空调', entityId: 'climate.living', aliases: ['客厅', '客厅空调伴侣'] },
  { name: '卧室空调', entityId: 'climate.bedroom', aliases: ['卧室'] },
]
const attrs = { hvac_modes: ['auto', 'cool', 'dry', 'heat', 'fan_only', 'off'], supported_features: 425, temperature: 27, min_temp: 16, max_temp: 30, target_temp_step: 1, fan_modes: ['自动', '低', '中', '高'], fan_mode: '中', swing_modes: ['off', 'vertical'], swing_mode: 'off', current_temperature: null, hvac_action: 'idle', private: 'do-not-project' }
const states = new Map(devices.map(d => [d.entityId, { entity_id: d.entityId, state: 'off', attributes: { ...attrs }, last_updated: '2026-09-14T00:00:00Z' }]))
let mode = 'normal', posts = [], reads = 0, readsSincePost = 0, unit = '°C'
const server = createServer(async (req, res) => {
  const reply = (status, value) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value))
  assert.equal(req.headers.authorization, 'Bearer private-climate-test')
  if (mode === 'unauthorized') return reply(401, { error: 'private-climate-test' })
  if (mode === 'redirect') return res.writeHead(302, { location: 'http://invalid.example' }).end()
  if (mode === 'malformed') return res.writeHead(200).end('private-climate-test')
  if (req.method === 'GET' && req.url === '/api/config') return reply(200, { unit_system: { temperature: unit } })
  if (req.method === 'GET' && req.url.startsWith('/api/states/')) {
    reads++
    const value = states.get(req.url.slice('/api/states/'.length))
    if (!value) return reply(404, {})
    if (mode === 'transient' && ++readsSincePost > 1) value.attributes.temperature = 26
    return reply(200, mode === 'wrong-entity' ? { ...value, entity_id: 'climate.unconfigured' } : value)
  }
  if (req.method === 'POST') {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const body = JSON.parse(raw)
    posts.push({ path: req.url, body })
    readsSincePost = 0
    const fields = { turn_on: null, turn_off: null, set_hvac_mode: 'hvac_mode', set_temperature: 'temperature', set_fan_mode: 'fan_mode', set_swing_mode: 'swing_mode' }
    const service = req.url.slice('/api/services/climate/'.length)
    assert.ok(req.url.startsWith('/api/services/climate/') && Object.hasOwn(fields, service), 'never toggle, switch or arbitrary service')
    assert.deepEqual(Object.keys(body), ['entity_id', ...(fields[service] ? [fields[service]] : [])])
    assert.ok(states.has(body.entity_id), 'only mapped devices may be controlled')
    if (mode === 'slow') await delay(70)
    if (mode === 'failed-post' || mode === 'fail-temperature' && service === 'set_temperature') return reply(500, { error: 'private-climate-test' })
    if (mode !== 'no-feedback') {
      const target = states.get(body.entity_id)
      if (service === 'turn_on') target.state = 'cool'
      if (service === 'turn_off') target.state = 'off'
      if (service === 'set_hvac_mode') { target.state = body.hvac_mode; target.attributes.fan_mode = '自动' }
      if (service === 'set_temperature' && mode !== 'partial-feedback') target.attributes.temperature = body.temperature
      if (service === 'set_fan_mode') {
        target.attributes.fan_mode = body.fan_mode
        if (mode === 'fan-resets-temperature') target.attributes.temperature = 26
      }
      if (service === 'set_swing_mode') target.attributes.swing_mode = body.swing_mode
    }
    return reply(200, [])
  }
  reply(404, {})
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const config = { baseUrl: `http://127.0.0.1:${server.address().port}`, accessToken: 'private-climate-test', airConditioners: JSON.stringify(devices), defaultAirConditioner: '客厅' }
const create = extra => new HomeControl({ settings: () => resolveSettings(config), pollMs: 3, verifyMs: 300, timeoutMs: 3000, ...extra })
let home = create()
try {
  const settings = resolveSettings(config)
  assert.equal(findAirConditioner(settings).entityId, 'climate.living')
  assert.equal(findAirConditioner(settings, '卧室').entityId, 'climate.bedroom')
  assert.deepEqual((await home.list({})).lights, [], 'AC-only configuration does not need a fake light')
  assert.equal((await home.listAirConditioners({})).airConditioners.length, 2)
  assert.ok(!JSON.stringify(await home.listAirConditioners({})).includes('private'))
  assert.equal((await home.listAirConditioners({ device: '卧室' })).airConditioners.length, 1)
  assert.equal(resolveSettings({ ...config, airConditioners: JSON.stringify([devices[1]]), defaultAirConditioner: '' }).defaultAirConditioner, '卧室空调')
  const noDefault = resolveSettings({ ...config, defaultAirConditioner: '' })
  assert.throws(() => findAirConditioner(noDefault), /默认/)
  assert.equal(findAirConditioner(noDefault, '卧室').name, '卧室空调')
  for (const patch of [
    { airConditioners: '{}' }, { airConditioners: 'invalid' }, { defaultAirConditioner: 'missing' },
    { airConditioners: JSON.stringify([{ ...devices[0], entityId: 'switch.living' }]) },
    { airConditioners: JSON.stringify([devices[0], { ...devices[1], aliases: ['客厅'] }]) },
    { airConditioners: JSON.stringify([devices[0], { ...devices[1], aliases: ['climate.living'] }]) },
    { airConditioners: JSON.stringify([{ ...devices[0], command: 'untrusted' }]) },
  ]) assert.throws(() => resolveSettings({ ...config, ...patch }))
  for (const args of [{}, null, [], { state: 'toggle' }, { state: true }, { state: 'on', device: '' }, { state: 'on', device: '空调' }, { state: 'on', device: 'climate.unconfigured' }, { state: 'on', temperature: '26' }, { state: 'on', service: 'switch.turn_off' }]) await assert.rejects(home.setAirConditioner(args))
  assert.equal(posts.length, 0)
  const tool = createTools(home).find(t => t.name === 'home_set_air_conditioner')
  assert.deepEqual(tool.parameters.required, [])
  assert.equal(tool.isConcurrencySafe(), false)
  const on = await tool.execute({ state: 'on' }, { signal: new AbortController().signal })
  assert.equal(on.status, 'confirmed')
  assert.equal(on.airConditioner.hvacMode, 'cool')
  assert.equal(on.airConditioner.targetTemperature, 27)
  assert.equal(on.airConditioner.state, 'on', 'idle compressor is still powered on')
  assert.equal(states.get('climate.bedroom').state, 'off', 'default cannot control the other room')
  assert.equal((await home.setAirConditioner({ state: 'on' })).status, 'unchanged')
  assert.equal(posts.length, 1)
  assert.equal((await home.setAirConditioner({ state: 'on', device: '卧室' })).status, 'confirmed')
  assert.equal((await home.setAirConditioner({ state: 'off', device: 'climate.bedroom' })).status, 'confirmed')
  assert.equal(states.get('climate.living').state, 'cool')
  assert.equal((await home.setAirConditioner({ state: 'off' })).status, 'confirmed')

  const living = states.get('climate.living')
  const snapshot = () => airConditionerSnapshot(devices[0], living, { temperatureUnit: unit })
  assert.deepEqual(snapshot().capabilities.temperature, { min: 16, max: 30, step: 1, unit: '°C' })
  assert.deepEqual(snapshot().capabilities.fanModes, ['自动', '低', '中', '高'])
  const invalidCount = posts.length
  for (const args of [
    { temperature: 15 }, { temperature: 31 }, { temperature: 26.5 }, { temperature: NaN }, { temperature: Infinity },
    { temperature: 26, temperatureStep: 1 }, { temperatureStep: 1 }, { temperatureStep: '1' },
    { hvacMode: 'invalid' }, { hvacMode: 'off' }, { hvacMode: 'heat_cool' },
    { fanMode: 'high' }, { swingMode: 'horizontal' }, { state: 'off', temperature: 20 },
    { state: 'off', fanMode: '低' }, { hvacMode: 'cool', temperature: 26, swingMode: 'invalid' },
  ]) await assert.rejects(home.setAirConditioner(args))
  assert.equal(posts.length, invalidCount, 'whole plan validates before the first hardware write')
  const bedroomBefore = structuredClone(states.get('climate.bedroom'))
  const combined = { hvacMode: 'cool', temperature: 26, fanMode: '高', swingMode: 'vertical' }
  const combo = await home.setAirConditioner(combined)
  assert.equal(combo.status, 'confirmed')
  assert.deepEqual(combo.requested, { state: 'on', hvacMode: 'cool', targetTemperature: 26, fanMode: '高', swingMode: 'vertical' })
  assert.equal(airConditionerMatches(combo.airConditioner, combo.requested), true)
  assert.deepEqual(posts.slice(-4).map(p => p.path.split('/').at(-1)), ['set_hvac_mode', 'set_temperature', 'set_fan_mode', 'set_swing_mode'])
  assert.deepEqual(posts.at(-4).body, { entity_id: 'climate.living', hvac_mode: 'cool' }, 'do not rely on set_temperature to apply hvac_mode')
  assert.deepEqual(states.get('climate.bedroom'), bedroomBefore)
  const comboCount = posts.length
  assert.equal((await home.setAirConditioner(combined)).status, 'unchanged')
  assert.equal(posts.length, comboCount)
  for (const hvacMode of ['heat', 'auto', 'dry', 'fan_only', 'cool']) assert.equal((await home.setAirConditioner({ hvacMode })).airConditioner.hvacMode, hvacMode)
  for (const fanMode of ['低', '中', '高', '自动']) assert.equal((await home.setAirConditioner({ fanMode })).airConditioner.fanMode, fanMode)
  for (const swingMode of ['off', 'vertical']) assert.equal((await home.setAirConditioner({ swingMode })).airConditioner.swingMode, swingMode)
  assert.equal((await home.setAirConditioner({ temperature: 16 })).airConditioner.targetTemperature, 16)
  assert.equal((await home.setAirConditioner({ temperature: 30 })).airConditioner.targetTemperature, 30)
  assert.equal((await home.setAirConditioner({ temperatureStep: -1 })).airConditioner.targetTemperature, 29)
  assert.equal((await home.setAirConditioner({ temperatureStep: -100 })).airConditioner.targetTemperature, 16)
  assert.equal((await home.setAirConditioner({ temperatureStep: 100 })).airConditioner.targetTemperature, 30)
  for (const [feature, args] of [[1, { temperature: 26 }], [8, { fanMode: '高' }], [32, { swingMode: 'off' }]]) {
    living.attributes.supported_features = 425 & ~feature
    await assert.rejects(home.setAirConditioner({ hvacMode: 'heat', ...args }))
  }
  living.attributes.supported_features = 425
  living.attributes.hvac_modes = ['cool', 'off']
  await assert.rejects(home.setAirConditioner({ hvacMode: 'heat' }), /不支持/)
  living.attributes.hvac_modes = [...attrs.hvac_modes]
  living.attributes.target_temp_step = 0.5
  assert.equal((await home.setAirConditioner({ temperature: 26.5 })).airConditioner.targetTemperature, 26.5)
  living.attributes.target_temp_step = 1
  unit = 'unknown'
  assert.equal((await home.listAirConditioners({})).airConditioners[0].temperatureUnit, null)
  await assert.rejects(home.setAirConditioner({ temperature: 26 }), /单位/)
  unit = '°F'; living.attributes.min_temp = 60; living.attributes.max_temp = 86
  assert.equal((await home.setAirConditioner({ temperature: 72 })).airConditioner.temperatureUnit, '°F')
  unit = '°C'; living.attributes.min_temp = 16; living.attributes.max_temp = 30; living.attributes.temperature = 26
  mode = 'partial-feedback'
  const partialCount = posts.length
  const partial = await home.setAirConditioner({ hvacMode: 'heat', temperature: 28, fanMode: '高', swingMode: 'off' })
  assert.equal(partial.status, 'unconfirmed')
  assert.equal(posts.length, partialCount + 2, 'stop after unconfirmed temperature; no fan or swing calls')
  mode = 'transient'
  const transient = await home.setAirConditioner({ temperature: 28 })
  assert.equal(transient.status, 'unconfirmed', 'a single matching snapshot followed by a revert is not confirmation')
  mode = 'fan-resets-temperature'
  const resetCount = posts.length
  const reset = await home.setAirConditioner({ temperature: 28, fanMode: '高', swingMode: 'off' })
  assert.equal(reset.status, 'unconfirmed')
  assert.equal(posts.length, resetCount + 2, 'check all prior requested fields after each step, stop before swing')
  mode = 'fail-temperature'
  const failCount = posts.length
  assert.equal((await home.setAirConditioner({ hvacMode: 'cool', temperature: 27, fanMode: '低' })).status, 'unconfirmed')
  assert.equal(posts.length, failCount + 2, 'network failure never continues remaining writes')
  mode = 'normal'
  assert.equal((await home.setAirConditioner(combined)).status, 'confirmed')
  mode = 'slow'
  const multiCount = posts.length, multiCancel = new AbortController()
  const multi = home.setAirConditioner({ hvacMode: 'heat', temperature: 28, fanMode: '低' }, multiCancel.signal)
  while (posts.length === multiCount) await delay(1)
  multiCancel.abort()
  assert.equal((await multi).status, 'unconfirmed')
  await delay(80)
  assert.equal(posts.length, multiCount + 1, 'cancel cannot dispatch a late second step')
  mode = 'normal'
  assert.equal((await home.setAirConditioner(combined)).status, 'confirmed')
  living.state = 'off'

  const count = posts.length
  for (const state of ['unavailable', 'unknown', 'unexpected']) {
    living.state = state
    assert.equal((await home.setAirConditioner({ state: 'on' })).status, 'blocked')
  }
  living.state = 'off'; living.attributes.supported_features = 41
  await assert.rejects(home.setAirConditioner({ state: 'on' }), /未声明/)
  assert.equal(posts.length, count)
  living.attributes.supported_features = 425
  assert.equal(airConditionerSnapshot(devices[0], { ...living, state: 'fan_only' }).state, 'on')
  assert.equal(airConditionerSnapshot(devices[0], { ...living, state: 'on' }).state, 'unknown', 'climate does not use switch state on')
  for (const failure of ['unauthorized', 'redirect', 'malformed', 'wrong-entity']) {
    mode = failure
    await assert.rejects(home.listAirConditioners({}), e => !e.message.includes('private-climate-test'))
    await assert.rejects(home.setAirConditioner({ state: 'on' }))
  }
  assert.equal(posts.length, count)
  mode = 'no-feedback'
  assert.equal((await home.setAirConditioner({ state: 'on' })).status, 'unconfirmed')
  assert.equal(posts.length, count + 1, 'unknown delivery never retried')
  mode = 'failed-post'
  assert.equal((await home.setAirConditioner({ state: 'on' })).status, 'unconfirmed')
  mode = 'normal'
  assert.equal((await home.setAirConditioner({ state: 'on' })).status, 'confirmed', 'failure releases write admission')

  mode = 'slow'
  const controller = new AbortController(), countSlow = posts.length
  const pending = home.setAirConditioner({ state: 'off' }, controller.signal)
  while (posts.length === countSlow) await delay(1)
  await assert.rejects(home.setAirConditioner({ state: 'on', device: '卧室' }), /上一条/)
  await assert.rejects(home.set({ state: 'on' }), /上一条/, 'light and climate share the control lock')
  controller.abort()
  assert.equal((await pending).status, 'unconfirmed')
  await delay(80)
  mode = 'normal'
  assert.equal((await home.listAirConditioners({ device: '客厅' })).airConditioners[0].state, 'off')
  const canceled = new AbortController(); canceled.abort()
  const countCanceled = posts.length
  await assert.rejects(home.setAirConditioner({ state: 'on' }, canceled.signal))
  assert.equal(posts.length, countCanceled)
  home.dispose()
  await assert.rejects(home.listAirConditioners({}))
  await assert.rejects(home.setAirConditioner({ state: 'on' }))
  home = create()
  assert.equal((await home.setAirConditioner({ state: 'on' })).status, 'confirmed')
  config.defaultAirConditioner = '卧室'
  assert.equal((await home.setAirConditioner({ state: 'off' })).airConditioner.name, '卧室空调', 'mapping is reloaded')
  assert.equal(reads > 0, true)

  const environment = { ensure: async () => ({ status: 'ha_authorization_required' }), dispose() {} }
  const blocked = create({ environment })
  const blockedCount = posts.length
  assert.equal((await blocked.setAirConditioner({ state: 'on' })).status, 'ha_authorization_required')
  assert.equal(posts.length, blockedCount)
  blocked.dispose()
  console.log('home-climate: AC-only/legacy settings, exact rooms/defaults, mode/temperature/fan/swing combinations, cumulative stable readback, partial failures, capability checks, no socket writes, readback, failures, no retries, cancellation, cross-device lock and recovery passed')
} finally {
  home.dispose()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
}
