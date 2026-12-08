import assert from 'node:assert/strict'
import { optionInput, syncXiaomiDevices } from '../packages/dsh-home/dsh/xiaomi-sync.js'
import { haRegistry } from '../packages/dsh-home/dsh/ha-registry.js'
import { selectDevice } from '../packages/dsh-home/dsh/catalog.js'

const field = (name, value) => ({ name, required: true, default: value })
const form = (step_id, fields) => ({ type: 'form', flow_id: 'test-flow', step_id, errors: { base: '' }, data_schema: fields })
const init = form('config_options', [field('update_devices', false), field('update_user_info', true)])
const homes = form('homes_select', [field('home_infos', ['existing-home']), field('devices_filter', false), field('ctrl_mode', 'auto')])
const filters = form('devices_filter', [field('room_list', ['room']), field('room_filter_mode', 'exclude'), field('device_list', ['old-device']), field('devices_filter_mode', 'include'), field('statistics_logic', 'or')])
const confirm = { ...form('config_confirm', [field('confirm', false)]), description_placeholders: { devices_add: '1', devices_remove: '0' } }
assert.deepEqual(optionInput(init), { update_devices: true, update_user_info: false })
assert.deepEqual(optionInput(homes), { home_infos: ['existing-home'], devices_filter: true, ctrl_mode: 'auto' })
assert.deepEqual(optionInput(filters).device_list, ['old-device'])
assert.equal(optionInput(filters).room_filter_mode, 'exclude')
assert.throws(() => optionInput({ ...filters, errors: { base: 'auth_error' } }), /人工处理/)
assert.throws(() => optionInput({ ...homes, data_schema: [field('home_infos', ['existing-home'])] }), /契约/)
assert.throws(() => optionInput({ ...filters, data_schema: [{ name: 'new_required', required: true }] }), /契约/)
assert.throws(() => optionInput({ ...confirm, description_placeholders: { devices_add: '1', devices_remove: '1' } }), /移除/)
const transport = async () => [[{ domain: 'xiaomi_home', entry_id: 'entry' }]]
const signal = new AbortController().signal
let posts = [], queue = [init, homes, filters, confirm, { type: 'create_entry' }]
const home = { request: async (_settings, _path, s, body) => { s.throwIfAborted(); posts.push(body); return queue.shift() } }
assert.equal((await syncXiaomiDevices(home, { settings: {}, signal }, undefined, transport)).status, 'synced')
assert.equal(posts.length, 5)
assert.deepEqual(posts[2].home_infos, ['existing-home']); assert.equal(posts[2].devices_filter, true)
assert.deepEqual(posts[3].device_list, ['old-device']); assert.equal(posts[4].confirm, true)
queue = [init, homes, filters, confirm]; posts = []
home.request = async (_settings, _path, _s, body) => { posts.push(body); if (queue.length) return queue.shift(); throw Error('partial response after confirmation') }
assert.equal((await syncXiaomiDevices(home, { settings: {}, signal }, undefined, transport)).status, 'unconfirmed')
assert.equal(posts.length, 5)
for (const value of [form('new_step', []), form('config_options', [field('update_devices', false), field('dangerous_new_option', true)]), homes]) {
  posts = []; home.request = async (_s, _p, _a, body) => { posts.push(body); return value }
  const result = await syncXiaomiDevices(home, { settings: {}, signal }, undefined, transport)
  assert.equal(result.status, 'adaptation_required'); assert.equal(result.saved, false); assert.equal(result.nextAction.name, 'dsh-plugin-maintain'); assert.equal(posts.length, 1)
}
home.request = async () => form('auth_config', [field('oauth_redirect_url', 'https://private-url.invalid')])
const auth = await syncXiaomiDevices(home, { settings: {}, signal }, undefined, transport)
assert.equal(auth.status, 'authorization_required'); assert.ok(!JSON.stringify(auth).includes('private-url'))
const realOptions = form('config_options', [field('integration_language', 'zh-Hans'), field('update_user_info', false), field('network_detect_config', false), field('update_devices', false), field('display_devices_changed_notify', ['add', 'del', 'offline']), field('update_lan_ctrl_config', false), field('action_debug', false), field('hide_non_standard_entities', false), field('display_binary_mode', ['bool']), { ...field('cover_dead_zone_width', 0), required: false }, field('update_trans_rules', false)])
assert.deepEqual(optionInput(realOptions), { ...Object.fromEntries(realOptions.data_schema.map(f => [f.name, f.default])), update_devices: true })
for (const code of ['ha_unauthorized', 'ha_unreachable']) {
  home.request = async () => { throw Object.assign(Error('private fixture'), { code }) }
  const failure = await syncXiaomiDevices(home, { settings: {}, signal }, undefined, transport)
  assert.equal(failure.nextAction.action, 'status'); assert.equal(failure.reason, code); assert.equal(failure.saved, false)
}
const aborted = new AbortController(); aborted.abort(); posts = []
home.request = async (_a, _b, s) => { s.throwIfAborted(); posts.push('bad') }
await assert.rejects(syncXiaomiDevices(home, { settings: {}, signal: aborted.signal }, undefined, transport))
assert.equal(posts.length, 0)
assert.equal((await syncXiaomiDevices(home, { settings: {}, signal }, undefined, async () => [[{ domain: 'xiaomi_home', entry_id: 'a' }, { domain: 'xiaomi_home', entry_id: 'b' }]])).status, 'selection_required')
assert.throws(() => selectDevice([{ id: 'a', name: '空调', aliases: [], kind: 'air_conditioner' }, { id: 'b', name: '空调', aliases: [], kind: 'air_conditioner' }], '空调'), /唯一|多个|明确/)

class Socket extends EventTarget {
  constructor() { super(); this.closed = false; queueMicrotask(() => this.reply({ type: 'auth_required' })) }
  reply(value) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(value) })) }
  send(raw) { const message = JSON.parse(raw); if (message.type === 'auth') queueMicrotask(() => this.reply({ type: 'auth_invalid' })) }
  close() { this.closed = true }
}
await assert.rejects(haRegistry({ baseUrl: 'http://127.0.0.1', accessToken: 'private-fixture' }, ['config/device_registry/list'], signal, Socket), /未授权/)
class PartialSocket extends Socket {
  send(raw) { const m = JSON.parse(raw); queueMicrotask(() => m.type === 'auth' ? this.reply({ type: 'auth_ok' }) : (m.id === 1 ? this.reply({ type: 'result', id: m.id, success: true, result: [] }) : this.dispatchEvent(new Event('close')))) }
}
await assert.rejects(haRegistry({ baseUrl: 'http://127.0.0.1', accessToken: 'private-fixture' }, ['first', 'second'], signal, PartialSocket), /提前关闭/)
console.log('home sync passed: original homes/filters, empty HA errors, additive preview, contract drift, ambiguous rooms/entries, partial save without replay, cancellation and WebSocket auth/partial responses')
