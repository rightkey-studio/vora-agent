import assert from 'node:assert/strict'
import { discoverDevices, parseCatalog } from '../packages/dsh-home/dsh/catalog.js'

const registry = {
  devices: [{ id: 'device', identifiers: [['xiaomi_home', 'stable-device']], name: '净化器', model: 'xiaomi.airp.mp5', area_id: 'living' }],
  areas: [{ area_id: 'living', name: '客厅' }],
  entities: [
    { device_id: 'device', entity_id: 'fan.purifier', unique_id: 'stable-fan', platform: 'xiaomi_home', original_name: ' 空气净化器' },
    { device_id: 'device', entity_id: 'sensor.reboot', unique_id: 'stable-diagnostic', platform: 'xiaomi_home', original_name: '* 自定义属性 MCU重启原因\t', entity_category: 'diagnostic' },
  ],
  states: [{ entity_id: 'fan.purifier', state: 'off', attributes: { supported_features: 48 } }, { entity_id: 'sensor.reboot', state: '0', attributes: {} }],
}
const [device] = discoverDevices(registry)
assert.equal(device.bindings[1].name, '* 自定义属性 MCU重启原因')
assert.equal(device.bindings[1].key, 'stable-diagnostic')
const catalog = { version: 1, revision: 1, devices: [device], defaults: { air_purifier: device.id } }
assert.equal(parseCatalog(catalog).devices.length, 1)
registry.entities[1].original_name = '   \t\n'; const [empty] = discoverDevices(registry)
assert.equal(empty.bindings[1].name, 'sensor.reboot'); assert.equal(empty.id, device.id)
const invalid = structuredClone(catalog); invalid.devices[0].name = '用户\t名称'
assert.throws(() => parseCatalog(invalid), /设备身份/)
invalid.devices[0].name = '净化器'; invalid.devices[0].bindings.push(invalid.devices[0].bindings[0])
assert.throws(() => parseCatalog(invalid), /重复或格式无效/)
console.log('home registry labels passed: real trailing-tab diagnostic metadata, blank fallback, stable identities, strict user config and duplicate rejection')
