import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSettingsStore } from '../packages/dsh-hub/dsh/settings.js'
import { HomeControl, resolveSettings } from '../packages/dsh-home/dsh/home.js'
import { DeviceManager } from '../packages/dsh-home/dsh/device-manager.js'
import { deviceAction, deviceSnapshot } from '../packages/dsh-home/dsh/device-adapters.js'

// HA fan 契约：FanEntityFeature.OSCILLATE = 2，服务 oscillate 要求布尔 oscillating。
const SET_SPEED = 1, OSCILLATE = 2, PRESET_MODE = 8, TURN_OFF = 16, TURN_ON = 32
const oscillatingFan = SET_SPEED | OSCILLATE | PRESET_MODE | TURN_OFF | TURN_ON
const plainFan = SET_SPEED | TURN_OFF | TURN_ON

const root = await mkdtemp(join(tmpdir(), 'home-oscillation-')), file = join(root, 'config.json')
const states = [
  { entity_id: 'fan.swing', state: 'on', attributes: { supported_features: oscillatingFan, percentage: 50, percentage_step: 25, preset_modes: ['自动', '睡眠'], preset_mode: '自动', oscillating: false } },
  { entity_id: 'fan.static', state: 'on', attributes: { supported_features: plainFan, percentage: 25, percentage_step: 25, preset_modes: [], preset_mode: null } },
  { entity_id: 'fan.partial', state: 'on', attributes: { supported_features: oscillatingFan, percentage: 25, percentage_step: 25, preset_modes: [], preset_mode: null } },
]
const registry = {
  devices: ['swing', 'static', 'partial'].map((id, i) => ({ id, name: ['摇头扇', '普通扇', '部分回报扇'][i], model: 'airp.test', area_id: 'living', identifiers: [['xiaomi_home', id]] })),
  entities: states.map((s, i) => ({ entity_id: s.entity_id, unique_id: 'osc-' + i, platform: 'xiaomi_home', device_id: ['swing', 'static', 'partial'][i], entity_category: null })),
  areas: [{ area_id: 'living', name: '客厅' }], states,
}
let posts = [], mode = 'normal', dropOscillatingAttribute = false
const store = createSettingsStore(file)
const home = new HomeControl({ settings: async () => resolveSettings(store.read('home').value), pollMs: 1, verifyMs: 12, fetch: async (url, options) => {
  options.signal.throwIfAborted()
  const path = new URL(url).pathname
  if (path === '/api/config') return Response.json({ unit_system: { temperature: '°C' } })
  if (path.startsWith('/api/states/')) {
    const state = states.find(s => s.entity_id === path.slice(12))
    if (!state || !dropOscillatingAttribute || !('oscillating' in state.attributes)) return Response.json(state)
    const { oscillating, ...rest } = state.attributes
    return Response.json({ ...state, attributes: rest })
  }
  const body = JSON.parse(options.body); posts.push({ path, body })
  const state = states.find(s => s.entity_id === body.entity_id), service = path.split('/').at(-1)
  if (mode === 'accept') {
    if (service === 'turn_on') state.state = 'on'
    if (service === 'turn_off') state.state = 'off'
    if (service === 'oscillate') state.attributes.oscillating = body.oscillating
    if (service === 'set_percentage') { state.attributes.percentage = body.percentage; state.attributes.preset_mode = null }
  }
  return Response.json([])
} })
const manager = new DeviceManager(home, store, { registry: async () => structuredClone(registry), stateFile: join(root, 'operations.json') })
const servicePaths = () => posts.map(p => p.path.split('/').at(-1))
try {
  await writeFile(file, JSON.stringify({ home: { accessToken: 'private-oscillation-test' } }), { mode: 0o600 })
  let result = await manager.list({})
  assert.ok(!JSON.stringify(result).includes('private-oscillation-test'))
  for (const candidate of result.candidates) { await manager.manage({ action: 'register', device: candidate.id, revision: result.revision }); result = await manager.list({}) }
  let listed = await manager.list({})
  listed.devices = await Promise.all(listed.devices.map(async device => (await manager.list({ device: device.id, detail: 'full' })).devices[0]))
  const swing = listed.devices.find(d => d.entityId === 'fan.swing'), plain = listed.devices.find(d => d.entityId === 'fan.static'), partial = listed.devices.find(d => d.entityId === 'fan.partial')

  // 能力来自 supported_features 的 OSCILLATE 位；未声明能力的实体不得暴露该能力。
  assert.equal(swing.entities[0].snapshot.capabilities.oscillating, true)
  assert.equal(swing.entities[0].snapshot.oscillating, false)
  assert.equal(plain.entities[0].snapshot.capabilities.oscillating, false)
  assert.equal(plain.entities[0].snapshot.oscillating, null, 'no oscillating attribute means unknown, not false')
  assert.equal(partial.entities[0].snapshot.capabilities.oscillating, true)

  // 非法值与非布尔值在发送前被拒绝。
  const beforeInvalid = posts.length
  await assert.rejects(manager.control({ device: swing.id, feature: 'fan.swing', changes: { oscillating: 'yes' } }), /摇头/)
  await assert.rejects(manager.control({ device: swing.id, changes: { oscillating: 1 } }), /摇头/)
  assert.equal(posts.length, beforeInvalid, 'invalid oscillating values never reach HA')

  // 未声明能力必须拒绝，而不是静默忽略。
  await assert.rejects(manager.control({ device: plain.id, changes: { oscillating: true } }), /没有声明摇头能力/)
  assert.equal(posts.length, beforeInvalid, 'undeclared capability never reaches HA')

  // 关闭必须单独执行；摇头不能与关机合并。
  await assert.rejects(manager.control({ device: swing.id, changes: { state: 'off', oscillating: true } }), /分开|关闭/)

  // 正常写入：单个 oscillate 服务，不额外触发启停。
  mode = 'accept'
  const turnOnCount = () => servicePaths().filter(s => s === 'turn_on').length
  const beforeTurnOn = turnOnCount()
  const write = await manager.control({ device: swing.id, changes: { oscillating: true } })
  assert.equal(write.status, 'confirmed')
  assert.deepEqual(servicePaths().slice(-1), ['oscillate'])
  assert.deepEqual(posts.at(-1).body, { entity_id: 'fan.swing', oscillating: true })
  assert.equal(turnOnCount(), beforeTurnOn, 'oscillating an already-on fan must not re-issue turn_on')
  assert.equal(write.device.oscillating, true)

  // 幂等：已是目标值时返回 unchanged，不重复发送。
  const beforeRepeat = posts.length
  const repeat = await manager.control({ device: swing.id, changes: { oscillating: true } })
  assert.equal(repeat.status, 'unchanged')
  assert.equal(posts.length, beforeRepeat, 'unchanged oscillating must not be re-sent')

  // 恢复：写回原值。
  const restore = await manager.control({ device: swing.id, changes: { oscillating: false } })
  assert.equal(restore.status, 'confirmed')
  assert.equal(states[0].attributes.oscillating, false)

  // 部分回报：HA 接受了写入但没有回传 oscillating 属性时不得声称成功。
  dropOscillatingAttribute = true
  const partialResult = await manager.control({ device: partial.id, changes: { oscillating: true } })
  assert.equal(partialResult.status, 'unconfirmed')
  assert.match(partialResult.message, /不要自动重发|不要.*宣称成功/)
  assert.equal(posts.at(-1).body.oscillating, true, 'the write itself was sent once')
  const sentOnce = posts.filter(p => p.body.entity_id === 'fan.partial').length
  assert.equal(sentOnce, 1, 'partial feedback must not be retried')
  dropOscillatingAttribute = false

  // 取消：中止信号在写入前生效时不产生任何请求。
  const abort = new AbortController(); abort.abort()
  const beforeAbort = posts.length
  await assert.rejects(manager.control({ device: swing.id, changes: { oscillating: true } }, abort.signal))
  assert.equal(posts.length, beforeAbort, 'cancelled oscillating never reaches HA')

  // 与风速组合：两个服务按顺序发送，各自核验。
  const combined = await manager.control({ device: swing.id, changes: { oscillating: true, percentage: 75 } })
  assert.equal(combined.status, 'confirmed')
  assert.deepEqual(servicePaths().slice(-2), ['set_percentage', 'oscillate'])

  // 适配层契约：未声明能力时 planning 即失败，声明时产出单步 oscillate。
  const staticState = deviceSnapshot('fan', { name: '普通扇', entityId: 'fan.static' }, states[1], {})
  assert.equal(staticState.capabilities.oscillating, false)
  assert.throws(() => deviceAction('fan', { oscillating: true }, staticState), /没有声明摇头能力/)
  const swingState = deviceSnapshot('fan', { name: '摇头扇', entityId: 'fan.swing' }, states[0], {})
  assert.deepEqual(deviceAction('fan', { oscillating: true }, { ...swingState, oscillating: false }).steps, [{ service: 'oscillate', data: { oscillating: true }, expected: { oscillating: true } }])

  // 开关意图：state=on 配摇头必须开机，绝不能被解析成关机。
  const services = (current, changes) => deviceAction('fan', changes, { ...swingState, state: current }).steps.map(s => s.service)
  assert.deepEqual(services('off', { state: 'on', oscillating: true }), ['turn_on', 'oscillate'], 'power-on with oscillation must not produce turn_off')
  assert.deepEqual(services('on', { state: 'on', oscillating: true }), ['oscillate'], 'an already-on fan is not re-powered')
  assert.deepEqual(services('on', { state: 'off' }), ['turn_off'])
  assert.throws(() => services('on', { state: 'off', oscillating: true }), /关闭/, 'turning off stays a standalone request')
  // 单独摇头不隐式开机，也不隐式关机。
  assert.deepEqual(services('off', { oscillating: true }), ['oscillate'], 'oscillation alone never powers the fan on')
  assert.deepEqual(services('on', { oscillating: true }), ['oscillate'])
  assert.deepEqual(services('on', { oscillating: false }), ['oscillate'])
  // 与风速/预设组合时，摇头不改变既有的启停语义。
  assert.deepEqual(services('on', { percentage: 75, oscillating: true }), ['set_percentage', 'oscillate'])
  assert.deepEqual(services('off', { percentage: 75, oscillating: true }), ['turn_on', 'set_percentage', 'oscillate'])
  assert.deepEqual(services('on', { presetMode: '睡眠', oscillating: true }), ['set_preset_mode', 'oscillate'])
  // 没有摇头参数时行为不变：原关的风扇仅凭风速请求仍会被开机。
  assert.deepEqual(services('off', { percentage: 75 }), ['turn_on', 'set_percentage'])

  // 端到端：state=on 配摇头在真实控制链路上只发 turn_on，全程不得出现 turn_off。
  states[0].state = 'off'; states[0].attributes.oscillating = false
  const powerOnOnly = servicePaths().filter(s => s === 'turn_on').length
  const powered = await manager.control({ device: swing.id, changes: { state: 'on', oscillating: true } })
  assert.equal(powered.status, 'confirmed')
  assert.deepEqual(servicePaths().slice(-2), ['turn_on', 'oscillate'])
  assert.equal(servicePaths().filter(s => s === 'turn_on').length, powerOnOnly + 1, 'a powered-off fan is turned on exactly once')
  assert.equal(servicePaths().filter(s => s === 'turn_off').length, 0, 'a power-on request may never issue turn_off')
  // 端到端：单独摇头不得改变开关状态（原关仍是关）。
  states[0].state = 'off'
  const poweredBeforeOscillation = servicePaths().filter(s => s === 'turn_on').length
  const soloOscillation = await manager.control({ device: swing.id, changes: { oscillating: false } })
  assert.equal(soloOscillation.status, 'confirmed')
  assert.equal(servicePaths().filter(s => s === 'turn_on').length, poweredBeforeOscillation, 'oscillation alone never powers the fan on')
  assert.equal(states[0].state, 'off', 'oscillation alone leaves the fan off')
  assert.equal(states[0].attributes.oscillating, false)

  console.log('home oscillation passed: feature-bit discovery, invalid values, undeclared capability, power-on with oscillation, oscillation alone, speed/preset combinations, idempotence, partial feedback, cancellation, restore, isolated HA mock only')
} finally { home.dispose(); await rm(root, { recursive: true, force: true }) }
