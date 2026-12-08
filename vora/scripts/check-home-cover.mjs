import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSettingsStore } from '../packages/dsh-hub/dsh/settings.js'
import { HomeControl, resolveSettings } from '../packages/dsh-home/dsh/home.js'
import { DeviceManager } from '../packages/dsh-home/dsh/device-manager.js'
import { deviceAction, deviceSnapshot, coverMatcher } from '../packages/dsh-home/dsh/device-adapters.js'
import { discoverDevices, unmappedFeatures } from '../packages/dsh-home/dsh/catalog.js'

// HA cover 契约：CoverEntityFeature = OPEN 1 | CLOSE 2 | SET_POSITION 4 | STOP 8 | OPEN_TILT 16 | CLOSE_TILT 32 | STOP_TILT 64 | SET_TILT_POSITION 128。
const OPEN = 1, CLOSE = 2, SET_POSITION = 4, STOP = 8, OPEN_TILT = 16
const fullCurtain = OPEN | CLOSE | SET_POSITION | STOP
const openOnlyCurtain = OPEN
const CURTAIN = 'cover.living_curtain'

const root = await mkdtemp(join(tmpdir(), 'home-cover-')), file = join(root, 'config.json')
const states = [
  { entity_id: CURTAIN, state: 'open', attributes: { supported_features: fullCurtain, current_cover_position: 100, device_class: 'curtain' } },
  { entity_id: 'cover.no_features', state: 'closed', attributes: { current_cover_position: 0, device_class: 'curtain' } },
  { entity_id: 'sensor.curtain_battery', state: '71', attributes: { unit_of_measurement: '%' } },
  { entity_id: 'switch.curtain_motor_reverse', state: 'off', attributes: {} },
]
const registry = {
  devices: [
    { id: 'curtain', name: '客厅窗帘', model: 'zhiee.curtain.bjcl1', area_id: 'living', identifiers: [['xiaomi_home', 'curtain']] },
    { id: 'unknown', name: '未声明能力窗帘', model: 'zhiee.curtain.bjcl1', area_id: 'living', identifiers: [['xiaomi_home', 'unknown']] },
  ],
  entities: [
    { entity_id: CURTAIN, unique_id: 'curtain-cover', platform: 'xiaomi_home', device_id: 'curtain', entity_category: null, name: '窗帘' },
    { entity_id: 'sensor.curtain_battery', unique_id: 'curtain-battery', platform: 'xiaomi_home', device_id: 'curtain', entity_category: null, name: '电量' },
    { entity_id: 'switch.curtain_motor_reverse', unique_id: 'curtain-reverse', platform: 'xiaomi_home', device_id: 'curtain', entity_category: 'config', name: '电机反向' },
    { entity_id: 'cover.no_features', unique_id: 'no-features-cover', platform: 'xiaomi_home', device_id: 'unknown', entity_category: null, name: '窗帘' },
  ],
  areas: [{ area_id: 'living', name: '客厅' }], states,
}

// coverMotion：false 表示一次回读即稳定；true 先回报过渡态再落定；'stuck' 表示始终不落定。
let posts = [], coverMotion = false, coverFrames = 0, coverTarget = null
const coverPosts = () => posts.filter(p => p.body.entity_id === CURTAIN)
const store = createSettingsStore(file)
const home = new HomeControl({ settings: async () => resolveSettings(store.read('home').value), pollMs: 1, verifyMs: 1, fetch: async (url, options) => {
  options.signal.throwIfAborted()
  const path = new URL(url).pathname
  if (path === '/api/config') return Response.json({ unit_system: { temperature: '°C' } })
  if (path.startsWith('/api/states/')) {
    const state = states.find(s => s.entity_id === path.slice(12))
    // 行程中先回报过渡态，若本次回读发生在行程中间则继续保持过渡，否则落定到目标；落定后 mock 不再改动实体。
    if (state?.entity_id === CURTAIN && coverTarget) {
      const target = coverTarget, transition = coverMotion === 'stuck' || coverFrames > 0
      coverFrames--
      state.state = transition ? (target === 'open' ? 'opening' : 'closing') : target
      state.attributes.current_cover_position = target === 'open' ? 100 : 0
    }
    return state ? Response.json(state) : Response.json({ message: 'not found' }, { status: 404 })
  }
  const body = JSON.parse(options.body); posts.push({ path, body })
  const state = states.find(s => s.entity_id === body.entity_id), service = path.split('/').at(-1)
  if (body.entity_id !== CURTAIN) return Response.json([])
  coverTarget = service === 'open_cover' ? 'open' : 'closed'
  coverFrames = coverMotion === false ? 0 : 2
  return Response.json([])
} })
const manager = new DeviceManager(home, store, { registry: async () => structuredClone(registry), stateFile: join(root, 'operations.json') })
const servicePaths = () => posts.map(p => p.path.split('/').at(-1))
try {
  await writeFile(file, JSON.stringify({ home: { accessToken: 'private-cover-test' } }), { mode: 0o600 })

  // 发现层：cover 必须成为主实体，配置类附属实体不能抢占主控制。
  const discovered = discoverDevices(structuredClone(registry)).find(d => d.haDeviceId === 'curtain')
  assert.equal(discovered.entityId, CURTAIN, 'cover must be the primary entity, not the config-category switch')
  assert.equal(discovered.kind, 'curtain')
  assert.equal(discovered.name, '客厅窗帘')
  assert.ok(!discovered.unsupportedDomains.includes('cover'), 'cover must be an adapted domain')
  assert.deepEqual(discovered.primaryCandidates, [CURTAIN])
  assert.ok(discovered.bindings.some(b => b.entityId === 'switch.curtain_motor_reverse'), 'auxiliary entities stay bindable')
  // 未适配能力位保留为缺口：SET_POSITION 与倾角位必须回报，开合与停止位可控制。
  assert.equal(unmappedFeatures('cover', fullCurtain), SET_POSITION, 'set_position stays an unmapped gap')
  assert.equal(unmappedFeatures('cover', OPEN | CLOSE | OPEN_TILT), OPEN_TILT)
  assert.equal(unmappedFeatures('cover', OPEN | CLOSE), 0)
  const gaps = discovered.capabilityGaps.filter(g => g.domain === 'cover')
  assert.equal(gaps.length, 1, 'only the set_position bit remains a gap')
  assert.equal(gaps[0].entityId, CURTAIN)
  assert.equal(gaps[0].reason, 'unsupported_feature')
  assert.equal(gaps[0].unmappedFeatures, SET_POSITION)
  assert.equal(gaps[0].supportedFeatures, fullCurtain)
  // supported_features 缺失时不得假定开合可用，必须回报为能力缺口。
  const unknown = discoverDevices(structuredClone(registry)).find(d => d.haDeviceId === 'unknown')
  const unknownGaps = unknown.capabilityGaps.filter(g => g.domain === 'cover')
  assert.equal(unknownGaps.length, 1, 'a cover without supported_features must be reported, not assumed supported')
  assert.equal(unknownGaps[0].supportedFeatures, null)

  let result = await manager.list({})
  assert.ok(!JSON.stringify(result).includes('private-cover-test'), 'the HA token never leaks into tool output')
  assert.equal(result.candidates.length, 2)
  for (const candidate of result.candidates) { await manager.manage({ action: 'register', device: candidate.id, revision: result.revision }); result = await manager.list({}) }
  const listed = await manager.list({ device: CURTAIN, detail: 'full' })
  const curtain = listed.devices.find(d => d.entityId === CURTAIN)
  assert.equal(curtain.kind, 'curtain')
  const primary = curtain.entities.find(e => e.entityId === CURTAIN).snapshot
  assert.equal(primary.state, 'open')
  assert.equal(primary.position, 100, 'position is reported even though it is not controllable')
  assert.equal(primary.deviceClass, 'curtain')
  // 摘要视图必须逐字回报窗帘状态，供语音与工具回执直接引用。
  const summary = (await manager.list({ device: CURTAIN })).devices[0]
  assert.equal(summary.kind, 'curtain')
  assert.equal(summary.state.state, 'open')
  assert.equal(summary.state.position, 100)

  // 适配层契约：只接受 open/closed，位置与停止必须被拒绝。
  const before = deviceSnapshot('cover', { name: '客厅窗帘', entityId: CURTAIN }, states[0], {})
  assert.deepEqual(before.capabilities, { open: true, close: true, stop: true, position: true })
  assert.equal(before.deviceClass, 'curtain')
  assert.throws(() => deviceAction('cover', { state: 'open', position: 50 }, before), /只支持打开或关闭/)
  assert.throws(() => deviceAction('cover', { position: 50 }, before), /只支持打开或关闭/)
  assert.throws(() => deviceAction('cover', { state: 'stop' }, before), /只支持打开或关闭/)
  const limited = deviceSnapshot('cover', { name: '只能开', entityId: 'cover.limited' }, { entity_id: 'cover.limited', state: 'closed', attributes: { supported_features: openOnlyCurtain } }, {})
  assert.throws(() => deviceAction('cover', { state: 'closed' }, limited), /未声明支持关闭/)
  assert.deepEqual(deviceAction('cover', { state: 'open' }, limited).steps, [{ service: 'open_cover', data: {}, expected: { state: 'open' } }])

  // 关闭窗帘：单个 close_cover，不触碰电机反向开关。
  const closedResult = await manager.control({ device: curtain.id, changes: { state: 'closed' } })
  assert.equal(closedResult.status, 'confirmed')
  assert.deepEqual(servicePaths().slice(-1), ['close_cover'])
  assert.equal(closedResult.device.state, 'closed')
  assert.equal(closedResult.device.position, 0, 'the settled position is reported')
  assert.equal(posts.filter(p => p.body.entity_id === 'switch.curtain_motor_reverse').length, 0, 'the motor-reverse switch is never written')

  // 幂等：已是目标状态时返回 unchanged，不重复发送。
  const beforeRepeat = posts.length
  const repeat = await manager.control({ device: curtain.id, changes: { state: 'closed' } })
  assert.equal(repeat.status, 'unchanged')
  assert.equal(posts.length, beforeRepeat, 'unchanged curtain must not be re-sent')

  // 过渡态：先回报 opening，落定后才确认，且只发送一次。
  coverMotion = true
  const coverBefore = coverPosts().length
  const opening = await manager.control({ device: curtain.id, changes: { state: 'open' } })
  assert.equal(opening.status, 'confirmed', 'a settling cover is confirmed after the transition')
  assert.equal(opening.device.state, 'open')
  assert.equal(coverPosts().length - coverBefore, 1, 'the open command is sent exactly once')
  assert.deepEqual(servicePaths().slice(-1), ['open_cover'])

  // 取消：中止信号在写入前生效时不产生任何请求。
  const abort = new AbortController(); abort.abort()
  const beforeAbort = posts.length
  await assert.rejects(manager.control({ device: curtain.id, changes: { state: 'closed' } }, abort.signal))
  assert.equal(posts.length, beforeAbort, 'a cancelled curtain command never reaches HA')

  // 行程未落定：始终 opening 时不得声称成功，也不允许自动重发。
  coverMotion = 'stuck'
  coverTarget = null; states[0].state = 'closed'; states[0].attributes.current_cover_position = 0
  const stuckBefore = coverPosts().length
  const stuck = await manager.control({ device: curtain.id, changes: { state: 'open' } })
  assert.equal(stuck.status, 'unconfirmed')
  assert.match(stuck.message, /不要自动重发|不要.*宣称成功/)
  assert.equal(coverPosts().length, stuckBefore + 1, 'an unconfirmed curtain is not retried')
  coverMotion = false

  // 核验契约：过渡态与未知状态都不是完成；停在目标稳定态才是完成，且已停在目标位必须算达成。
  const settled = coverMatcher({ state: 'open' })
  assert.equal(settled({ state: 'opening' }), false, 'the transition state is not completion')
  assert.equal(settled({ state: 'closed' }), false, 'the opposite settled state is not completion')
  assert.equal(settled({ state: 'unavailable' }), false, 'an unavailable entity is not a settled target')
  assert.equal(settled({ state: 'open' }), true, 'the target settled state is completion')
  assert.equal(coverMatcher({ state: 'closed' })({ state: 'closed' }), true, 'already at the target must count as reached')

  // 回归：未适配能力的窗帘不提供开合，能力缺口已在上方断言。
  assert.equal(unknownGaps[0].unmappedFeatures, 0)

  console.log('home cover passed: cover-domain discovery, config-entity exclusion, open/close only, unmapped feature gaps, unverified capability gap, idempotence, transition settle, partial feedback, cancellation, motor-reverse isolation, isolated HA mock only')
} finally { home.dispose(); await rm(root, { recursive: true, force: true }) }
