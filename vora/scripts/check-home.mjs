import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, writeFile, chmod, symlink, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { HomeControl, resolveSettings, readSettings, findLight, snapshot, lightAction, matchesExpected } from '../packages/dsh-home/dsh/home.js'
import { createTools, apply } from '../packages/dsh-home/dsh/index.js'

const directory = await mkdtemp(join(tmpdir(), 'dsh-home-check-'))
const attributes = () => ({ brightness: 128, supported_color_modes: ['color_temp'], color_mode: 'color_temp', min_color_temp_kelvin: 2700, max_color_temp_kelvin: 6500, color_temp_kelvin: 4000, supported_features: 4, effect_list: ['电脑模式', '温馨模式'], effect: '电脑模式', rgb_color: [255, 206, 166], secret: 'never-project' })
let lamp = 'off', attrs = attributes(), mode = 'normal', posts = [], reads = 0
const server = createServer(async (req, res) => {
  assert.equal(req.headers.authorization, 'Bearer private-ha-test-token')
  const reply = (code, data) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(data))
  if (mode === 'unauthorized') return reply(401, { error: 'private-ha-test-token' })
  if (mode === 'redirect') return res.writeHead(302, { location: '/stolen-token' }).end()
  if (mode === 'malformed') return res.writeHead(200).end('private-ha-test-token')
  if (req.method === 'GET' && req.url === '/api/states/light.desk') {
    reads++
    return reply(200, { entity_id: mode === 'wrong-entity' ? 'light.other' : 'light.desk', state: lamp, attributes: attrs, last_updated: '2026-09-11T00:00:00Z' })
  }
  if (req.method === 'POST' && ['/api/services/light/turn_on', '/api/services/light/turn_off'].includes(req.url)) {
    let body = ''
    for await (const chunk of req) body += chunk
    const data = JSON.parse(body)
    posts.push({ path: req.url, data })
    assert.equal(data.entity_id, 'light.desk')
    assert.ok(!('message' in data), 'standard entity service has no speaker text command')
    if (mode === 'slow') await delay(80)
    if (mode === 'failed-post') return reply(500, { error: 'private-ha-test-token' })
    if (mode !== 'no-feedback') {
      lamp = req.url.endsWith('turn_on') ? 'on' : 'off'
      if (mode !== 'partial-feedback') {
        if (data.brightness !== undefined) attrs.brightness = data.brightness
        if (data.brightness_pct !== undefined) attrs.brightness = Math.round(data.brightness_pct * 255 / 100)
        if (data.color_temp_kelvin !== undefined) { attrs.color_temp_kelvin = data.color_temp_kelvin; attrs.color_mode = 'color_temp' }
        if (data.rgb_color !== undefined) { attrs.rgb_color = data.rgb_color; attrs.color_mode = 'rgb' }
        if (data.effect !== undefined) attrs.effect = data.effect
      }
    }
    return reply(200, [])
  }
  return reply(404, {})
})
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
const section = {
  baseUrl: `http://127.0.0.1:${server.address().port}`, accessToken: 'private-ha-test-token', defaultLight: '台灯',
  lights: JSON.stringify([{ name: '书桌灯', entityId: 'light.desk', aliases: ['台灯'] }]),
}
const settings = () => resolveSettings(section)
const create = () => new HomeControl({ settings, pollMs: 5, verifyMs: 25, timeoutMs: 1000 })
let home = create()
try {
  for (const baseUrl of ['file:///tmp', 'http://user:secret@localhost', 'http://localhost/api', 'http://localhost/?token=secret']) assert.throws(() => resolveSettings({ ...section, baseUrl }), /地址/)
  for (const patch of [{ lights: '[]' }, { lights: '{}' }, { lights: 'secret broken json' }, { accessToken: '' }, { defaultLight: 'missing' }]) assert.throws(() => resolveSettings({ ...section, ...patch }))
  assert.throws(() => resolveSettings({ ...section, lights: JSON.stringify([{ name: '灯', entityId: 'light.a' }, { name: '灯', entityId: 'light.b' }]) }), /重复/)
  assert.throws(() => resolveSettings({ ...section, lights: JSON.stringify([{ name: '灯', entityId: 'light.a' }, { name: '台灯', entityId: 'light.a' }]) }), /重复/)
  assert.throws(() => findLight(settings(), '书桌'), /唯一/)
  assert.equal(findLight(settings()).entityId, 'light.desk')

  const config = join(directory, 'config.json')
  await chmod(directory, 0o700)
  await writeFile(config, JSON.stringify({ home: section }), { mode: 0o600 })
  assert.equal((await readSettings(config)).accessToken, section.accessToken)
  await symlink(config, join(directory, 'link.json'))
  await assert.rejects(readSettings(join(directory, 'link.json')), /不可读/)
  await chmod(config, 0o644)
  await assert.rejects(readSettings(config), /不可读/)
  await chmod(config, 0o600)
  await chmod(directory, 0o755)
  await assert.rejects(readSettings(config), /不可读/)
  await chmod(directory, 0o700)

  const list = await home.list({})
  assert.equal(list.defaultLight, '书桌灯')
  assert.equal(list.lights[0].brightnessPercent, 50.2)
  assert.ok(!JSON.stringify(list).includes('never-project'))
  assert.equal(list.lights[0].capabilities.rgbColor, false, 'derived RGB does not imply RGB support')
  assert.deepEqual(list.lights[0].capabilities.colorTemperature, { minKelvin: 2700, maxKelvin: 6500 })
  const invalid = [{}, { transitionSeconds: 1 }, { state: 'broken' }, { state: 'on', device: '' }, { state: 'on', command: '打开加热器' }, { state: 'on', device: '所有灯' }, { brightnessPercent: -1 }, { brightnessPercent: 101 }, { brightnessPercent: NaN }, { brightnessPercent: 2.5 }, { brightnessPercent: '50' }, { brightnessPercent: 20, brightnessStepPercent: 10 }, { state: 'off', brightnessPercent: 20 }, { state: 'toggle', colorTempKelvin: 3000 }, { brightnessPercent: 0, colorTempKelvin: 3000 }, { colorTempKelvin: 2600 }, { colorTempKelvin: 6600 }, { colorTempKelvin: 'hot' }, { colorTempKelvin: 3000, colorTempStepKelvin: 100 }, { colorTempKelvin: 3000, rgbColor: [255, 0, 0] }, { rgbColor: [255, 0] }, { rgbColor: [0, 0, 0] }, { rgbColor: [255, 0, 0] }, { transitionSeconds: 2, state: 'on' }, { effect: '未知模式' }, { effect: '电脑模式', brightnessPercent: 20 }, { brightnessStepPercent: 10 }]
  for (const args of invalid) await assert.rejects(home.set(args), `reject ${JSON.stringify(args)}`)
  assert.equal(posts.length, 0, 'bad and unsupported parameters never reach hardware')
  assert.equal((await home.set({ state: 'on' })).status, 'confirmed')
  assert.equal((await home.set({ state: 'on', device: '台灯' })).status, 'unchanged')
  assert.equal(posts.length, 1)
  assert.equal((await home.set({ state: 'off', device: 'light.desk' })).status, 'confirmed')
  assert.equal((await home.set({ state: 'toggle' })).status, 'confirmed')
  assert.equal(lamp, 'on')

  const countBeforeAdjust = posts.length
  const combined = await home.set({ brightnessPercent: 20, colorTempKelvin: 'warmest' })
  assert.equal(combined.status, 'confirmed', 'already-on lights still receive parameter changes')
  assert.equal(combined.light.brightnessPercent, 20)
  assert.equal(combined.light.colorTempKelvin, 2700)
  assert.deepEqual(posts.at(-1).data, { entity_id: 'light.desk', brightness_pct: 20, color_temp_kelvin: 2700 })
  assert.equal((await home.set({ brightnessPercent: 20, colorTempKelvin: 'warmest' })).status, 'unchanged')
  assert.equal(posts.length, countBeforeAdjust + 1)
  assert.equal((await home.set({ brightnessPercent: 'min' })).light.brightness, 3)
  assert.equal(posts.at(-1).data.brightness_pct, 1, 'minimum uses the lowest whole-percent control level')
  assert.equal((await home.set({ brightnessPercent: 'max', colorTempKelvin: 'coolest' })).light.colorTempKelvin, 6500)
  assert.equal((await home.set({ brightnessStepPercent: -10, colorTempStepKelvin: -200 })).light.colorTempKelvin, 6300)
  assert.equal(attrs.brightness, 230)
  assert.equal((await home.set({ brightnessStepPercent: 100, colorTempStepKelvin: 1000 })).light.colorTempKelvin, 6500)
  assert.equal(attrs.brightness, 255)
  assert.equal((await home.set({ brightnessStepPercent: -100, colorTempStepKelvin: -10000 })).light.colorTempKelvin, 2700)
  assert.equal(attrs.brightness, 3, 'relative dimming leaves the light on')
  assert.equal((await home.set({ effect: '温馨模式' })).light.effect, '温馨模式')
  assert.equal((await home.set({ brightnessPercent: 0 })).light.state, 'off')

  attrs.supported_color_modes = ['rgb', 'color_temp']; attrs.supported_features = 36
  const rgb = await home.set({ rgbColor: [255, 0, 0], brightnessPercent: 40, transitionSeconds: 2 })
  assert.equal(rgb.status, 'confirmed')
  assert.deepEqual(rgb.light.rgbColor, [255, 0, 0])
  assert.equal(posts.at(-1).data.transition, 2)
  await assert.rejects(home.set({ colorTempStepKelvin: -200 }), /色温未知/)
  assert.equal((await home.set({ colorTempKelvin: 4000 })).status, 'confirmed', 'explicit white temperature changes out of RGB mode')
  const before = (await home.list({})).lights[0]
  assert.equal(matchesExpected({ ...before, brightness: undefined }, { state: 'on', brightness: 102 }), false)
  assert.equal(matchesExpected({ ...before, brightness: 100 }, { state: 'on', brightness: 102 }), true)
  assert.equal(matchesExpected({ ...before, brightness: 99 }, { state: 'on', brightness: 102 }), false)
  assert.equal(matchesExpected({ ...before, colorMode: 'rgb' }, { state: 'on', colorTempKelvin: 4000 }), false)
  assert.equal(matchesExpected({ ...before, colorMode: 'rgb', rgbColor: [128, 0, 0] }, { state: 'on', rgbColor: [255, 0, 0] }), true)
  assert.equal(matchesExpected({ ...before, colorMode: 'rgb', rgbColor: [0, 255, 0] }, { state: 'on', rgbColor: [255, 0, 0] }), false)
  const onOff = snapshot(findLight(settings()), { entity_id: 'light.desk', state: 'on', attributes: { supported_color_modes: ['onoff'] } })
  assert.throws(() => lightAction({ brightnessPercent: 10 }, onOff), /不支持/)
  assert.throws(() => lightAction({ colorTempKelvin: 'warmest' }, onOff), /不支持/)
  assert.throws(() => lightAction({ effect: '电脑模式' }, onOff), /不支持/)
  assert.equal(lightAction({ state: 'off' }, onOff).service, 'turn_off')

  mode = 'partial-feedback'
  const partialCount = posts.length
  assert.equal((await home.set({ brightnessPercent: 80, colorTempKelvin: 6000 })).status, 'unconfirmed', 'on-only feedback cannot confirm brightness or temperature')
  assert.equal(posts.length, partialCount + 1, 'partial feedback is never retried')
  mode = 'normal'
  lamp = 'unavailable'
  const beforeOffline = posts.length
  assert.equal((await home.set({ state: 'on' })).reason, 'ha_entity_unavailable')
  assert.equal(posts.length, beforeOffline)
  lamp = 'off'
  for (const failure of ['unauthorized', 'redirect', 'malformed', 'wrong-entity']) {
    mode = failure
    await assert.rejects(home.list({}), error => !error.message.includes('private-ha-test-token'))
    await assert.rejects(home.set({ state: 'on' }))
  }
  mode = 'no-feedback'
  const beforeUnconfirmed = posts.length
  assert.equal((await home.set({ state: 'on' })).status, 'unconfirmed')
  assert.equal(posts.length, beforeUnconfirmed + 1, 'no repeat command when feedback is absent')
  mode = 'failed-post'
  assert.equal((await home.set({ state: 'on' })).status, 'unconfirmed')
  mode = 'normal'
  assert.equal((await home.set({ state: 'on' })).status, 'confirmed', 'failure does not hold control lock')

  lamp = 'off'; mode = 'slow'
  const count = posts.length
  const controller = new AbortController()
  const pending = home.set({ state: 'on' }, controller.signal)
  while (posts.length === count) await delay(1)
  await assert.rejects(home.set({ state: 'off' }), /上一条/)
  controller.abort()
  assert.equal((await pending).status, 'unconfirmed', 'cancellation after submission cannot promise rollback')
  await delay(100)
  mode = 'normal'
  assert.equal((await home.list({})).lights[0].state, 'on', 'readback observes a late device result')
  const aborted = new AbortController(); aborted.abort()
  const countBeforeCancel = posts.length
  await assert.rejects(home.set({ state: 'off' }, aborted.signal))
  assert.equal(posts.length, countBeforeCancel)
  section.defaultLight = 'missing'
  await assert.rejects(home.list({}), /唯一/, 'configuration is reloaded for every call')
  section.defaultLight = '台灯'
  home.dispose()
  await assert.rejects(home.list({}))
  await assert.rejects(home.set({ state: 'off' }))

  home = create()
  const tools = createTools(home)
  assert.ok(!JSON.stringify(tools).includes(section.accessToken))
  assert.equal(tools[1].isConcurrencySafe(), false)
  assert.equal((await tools[1].execute({ brightnessPercent: 35, colorTempKelvin: 'warmest' }, { signal: new AbortController().signal })).status, 'confirmed')
  const registered = new Map(), disposers = []
  const ctx = {
    tools: { register(tool) { assert.ok(!registered.has(tool.name)); registered.set(tool.name, tool); return () => registered.delete(tool.name) } },
    effect(fn) { disposers.push(fn()) },
  }
  apply(ctx)
  assert.deepEqual([...registered.keys()], ['home_lights', 'home_set_light', 'home_air_conditioners', 'home_set_air_conditioner', 'home_setup'])
  disposers.pop()()
  assert.equal(registered.size, 0)
  apply(ctx)
  assert.equal(registered.size, 5)
  disposers.pop()()
  assert.ok(reads > 0)
  console.log('home: standard light controls, live capabilities, extrema/relative changes, all-parameter readback, invalid input, credentials, failure recovery, cancellation and lifecycle passed')
} finally {
  home.dispose()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
  await rm(directory, { recursive: true, force: true })
}
