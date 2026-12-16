import { PLUGINS_ROOT } from './paths.js'
import { constants } from 'node:fs'
import { open, lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseCatalog } from './catalog.js'
import { airConditionerArguments, airConditionerSnapshot, airConditionerAction, airConditionerMatches } from './climate.js'
import { stateEvidence, haError } from './ha-evidence.js'

export const CONFIG_FILE = join(PLUGINS_ROOT, 'config.json')
const normalize = value => value.trim().toLocaleLowerCase('zh-CN')
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function text(value, label, maximum = 160) {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum || /[\r\n\x00-\x1f]/.test(value)) throw new Error(`${label}无效`)
  return value.trim()
}

function entity(value, domain) {
  const id = text(value, `${domain} 实体`, 200)
  if (!new RegExp(`^${domain}\\.[a-z0-9_]+$`).test(id)) throw new Error(`需要 ${domain}. 开头的实体 ID`)
  return id
}

export function resolveSettings(section) {
  if (!object(section)) throw new Error('请在 Vora 设置中配置家庭控制')
  const baseUrl = resolveAddress(section.baseUrl)
  const accessToken = text(section.accessToken, 'Home Assistant 访问令牌', 4096)
  const catalog = parseCatalog(section.deviceCatalog)
  const mapped = kind => catalog.devices.filter(d => d.kind === kind).map(d => ({ name: d.name, entityId: d.entityId, aliases: d.aliases }))
  const lights = catalog ? mapped('light') : deviceMappings(section.lights, 'light', '灯具')
  const airConditioners = catalog ? mapped('air_conditioner') : deviceMappings(section.airConditioners, 'climate', '空调')
  if (!catalog && !lights.length && !airConditioners.length) throw new Error('请至少配置一个灯具或空调')
  const settings = { baseUrl, accessToken, lights, airConditioners, catalog,
    defaultLight: (catalog ? catalog.devices.find(d => d.id === catalog.defaults.light)?.name : section.defaultLight) || (lights.length === 1 ? lights[0].name : null),
    defaultAirConditioner: (catalog ? catalog.devices.find(d => d.id === catalog.defaults.air_conditioner)?.name : section.defaultAirConditioner) || (airConditioners.length === 1 ? airConditioners[0].name : null),
  }
  if (settings.defaultLight) findLight(settings, settings.defaultLight)
  if (settings.defaultAirConditioner) findAirConditioner(settings, settings.defaultAirConditioner)
  return settings
}

function deviceMappings(value, domain, label) {
  let rows
  try { rows = value === undefined || value === '' ? [] : JSON.parse(value) } catch { throw new Error(`${label}配置必须是 JSON 数组`) }
  if (!Array.isArray(rows) || rows.length > 32) throw new Error(`${label}配置须为最多 32 项的数组`)
  const labels = new Set(), ids = new Set()
  return rows.map(row => {
    if (!object(row) || Object.keys(row).some(key => !['name', 'entityId', 'aliases'].includes(key))) throw new Error(`${label}配置字段无效`)
    const name = text(row.name, `${label}名称`, 80)
    const entityId = entity(row.entityId, domain)
    const aliases = row.aliases ?? []
    if (!Array.isArray(aliases) || aliases.length > 12) throw new Error(`${label}别名必须是最多 12 项的数组`)
    const clean = aliases.map(value => text(value, `${label}别名`, 80))
    if (ids.has(entityId)) throw new Error(`${label}实体重复`)
    ids.add(entityId)
    for (const identifier of [name, entityId, ...clean]) {
      const key = normalize(identifier)
      if (labels.has(key)) throw new Error(`${label}名称、别名或实体重复，无法确定控制目标`)
      labels.add(key)
    }
    return { name, entityId, aliases: clean }
  })
}

export function resolveAddress(value) {
  let url
  try { url = new URL(value || 'http://homeassistant.local') } catch { throw new Error('Home Assistant 地址无效') }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Home Assistant 地址必须是无凭据、无路径的 HTTP(S) 来源地址')
  return url.origin
}

export async function readHomeConfig(file = CONFIG_FILE) {
  let handle, document
  try {
    const parent = await lstat(dirname(file))
    const windows = process.platform === 'win32'
    if (!parent.isDirectory() || parent.isSymbolicLink() || (!windows && ((parent.mode & 0o077) || parent.uid !== process.getuid()))) throw new Error('private directory required')
    if (windows && !(await lstat(file)).isFile()) throw new Error('regular file required')
    handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW)
    const info = await handle.stat()
    if (!info.isFile() || (!windows && ((info.mode & 0o077) || info.uid !== process.getuid()))) throw new Error('private file required')
    document = JSON.parse(await handle.readFile('utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw new Error('家庭控制配置不可读：需要本机私有目录和配置文件，请在 Vora 设置中检查设置')
  } finally { await handle?.close() }
  return object(document?.home) ? document.home : {}
}

export async function readSettings(file = CONFIG_FILE) { return resolveSettings(await readHomeConfig(file)) }

function findDevice(devices, requested, label, queryTool) {
  if (!requested) throw new Error(`未配置默认${label}，请指定名称或通过 ${queryTool} 查询后选择`)
  const key = normalize(text(requested, `${label}名称或实体`, 200))
  const found = devices.filter(device => [device.name, device.entityId, ...device.aliases].some(name => normalize(name) === key))
  if (found.length !== 1) throw new Error(`未找到唯一的已配置${label}，请使用 ${queryTool} 查询可用名称`)
  return found[0]
}

export function findLight(settings, requested = settings.defaultLight) {
  return findDevice(settings.lights, requested, '灯具', 'home_lights')
}

export function findAirConditioner(settings, requested = settings.defaultAirConditioner) {
  return findDevice(settings.airConditioners, requested, '空调', 'home_air_conditioners')
}

export function snapshot(light, state) {
  if (!object(state) || state.entity_id !== light.entityId || typeof state.state !== 'string') throw new Error('Home Assistant 返回的灯具状态无效')
  const attributes = state.attributes ?? {}
  const modes = Array.isArray(attributes.supported_color_modes) ? attributes.supported_color_modes.filter(value => typeof value === 'string') : []
  const brightness = attributes.brightness
  const min = attributes.min_color_temp_kelvin, max = attributes.max_color_temp_kelvin
  const supportedFeatures = Number.isSafeInteger(attributes.supported_features) ? attributes.supported_features : 0
  const rgb = attributes.rgb_color
  return {
    name: light.name, entityId: light.entityId, state: state.state,
    brightness: Number.isFinite(brightness) && brightness >= 0 && brightness <= 255 ? brightness : null,
    brightnessPercent: Number.isFinite(brightness) && brightness >= 0 && brightness <= 255 ? Math.round(brightness * 1000 / 255) / 10 : null,
    colorMode: typeof attributes.color_mode === 'string' ? attributes.color_mode : null,
    colorTempKelvin: Number.isFinite(attributes.color_temp_kelvin) ? attributes.color_temp_kelvin : null,
    rgbColor: Array.isArray(rgb) && rgb.length === 3 && rgb.every(value => Number.isFinite(value) && value >= 0 && value <= 255) ? rgb : null,
    effect: typeof attributes.effect === 'string' ? attributes.effect : null,
    capabilities: {
      brightness: modes.some(mode => ['brightness', 'color_temp', 'hs', 'xy', 'rgb', 'rgbw', 'rgbww', 'white'].includes(mode)),
      colorTemperature: modes.includes('color_temp') && Number.isInteger(min) && Number.isInteger(max) && min > 0 && max >= min ? { minKelvin: min, maxKelvin: max } : null,
      rgbColor: modes.some(mode => ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'].includes(mode)),
      effects: (supportedFeatures & 4) && Array.isArray(attributes.effect_list) ? attributes.effect_list.filter(value => typeof value === 'string') : [],
      transition: Boolean(supportedFeatures & 32),
    },
    ...stateEvidence(state),
  }
}

const CONTROL_KEYS = ['state', 'brightnessPercent', 'brightnessStepPercent', 'colorTempKelvin', 'colorTempStepKelvin', 'rgbColor', 'effect', 'transitionSeconds']

function integer(value, minimum, maximum, label) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) throw new Error(`${label}须为 ${minimum}–${maximum} 的整数`)
  return value
}

function argumentsFor(args, control) {
  if (!object(args) || Object.keys(args).some(key => !['device', ...(control ? CONTROL_KEYS : [])].includes(key))) throw new Error('家庭控制工具参数无效')
  if (args.device !== undefined) text(args.device, '灯具名称', 200)
  if (!control) return
  if (!CONTROL_KEYS.some(key => key !== 'transitionSeconds' && args[key] !== undefined)) throw new Error('至少指定开关、亮度、色温、颜色或模式之一')
  if (args.state !== undefined && !['on', 'off', 'toggle'].includes(args.state)) throw new Error('灯具目标状态只能是 on、off 或 toggle')
  if (args.brightnessPercent !== undefined && !['min', 'max'].includes(args.brightnessPercent)) integer(args.brightnessPercent, 0, 100, '亮度百分比')
  if (args.brightnessStepPercent !== undefined) integer(args.brightnessStepPercent, -100, 100, '亮度变化')
  if (args.colorTempKelvin !== undefined && !['warmest', 'coolest'].includes(args.colorTempKelvin)) integer(args.colorTempKelvin, 1, 100000, '色温')
  if (args.colorTempStepKelvin !== undefined) integer(args.colorTempStepKelvin, -100000, 100000, '色温变化')
  if (args.effect !== undefined) text(args.effect, '模式', 200)
  if (args.transitionSeconds !== undefined) integer(args.transitionSeconds, 0, 10, '渐变秒数')
  if (args.rgbColor !== undefined && (!Array.isArray(args.rgbColor) || args.rgbColor.length !== 3 || !args.rgbColor.every(value => Number.isInteger(value) && value >= 0 && value <= 255) || Math.max(...args.rgbColor) === 0)) throw new Error('RGB 颜色须为三个 0–255 整数且不能全零；关灯请使用 off')
  if (args.brightnessPercent !== undefined && args.brightnessStepPercent !== undefined) throw new Error('绝对亮度与相对亮度不能同时指定')
  if (args.colorTempKelvin !== undefined && args.colorTempStepKelvin !== undefined) throw new Error('绝对色温与相对色温不能同时指定')
  if (args.rgbColor !== undefined && (args.colorTempKelvin !== undefined || args.colorTempStepKelvin !== undefined)) throw new Error('RGB 颜色与白光色温不能同时指定')
  if (args.effect !== undefined && ['brightnessPercent', 'brightnessStepPercent', 'colorTempKelvin', 'colorTempStepKelvin', 'rgbColor'].some(key => args[key] !== undefined)) throw new Error('预设模式会设置自己的灯光参数，请先选择模式，再单独调整亮度或颜色')
}

export function lightAction(args, before) {
  argumentsFor(args, true)
  const caps = before.capabilities, data = {}, expected = {}
  const state = args.brightnessPercent === 0 ? 'off' : args.state === 'toggle' ? (before.state === 'on' ? 'off' : 'on') : args.state ?? 'on'
  if ((args.state === 'off' || args.state === 'toggle') && CONTROL_KEYS.some(key => !['state', 'transitionSeconds'].includes(key) && args[key] !== undefined)) throw new Error('关灯或切换开关不能同时调整灯光参数')
  if (args.brightnessPercent === 0 && CONTROL_KEYS.some(key => !['state', 'brightnessPercent', 'transitionSeconds'].includes(key) && args[key] !== undefined)) throw new Error('0% 表示关灯，不能同时调整其他灯光参数')
  expected.state = state
  if (args.transitionSeconds !== undefined) {
    if (!caps.transition) throw new Error('这盏灯未声明支持渐变')
    data.transition = args.transitionSeconds
  }
  if (state === 'off') return { service: 'turn_off', data, expected }
  if (args.brightnessPercent !== undefined || args.brightnessStepPercent !== undefined) {
    if (!caps.brightness) throw new Error('这盏灯不支持调节亮度')
    let value = args.brightnessPercent
    if (args.brightnessStepPercent !== undefined) {
      if (before.state !== 'on' || before.brightnessPercent === null) throw new Error('当前亮度未知，请指定目标亮度')
      value = Math.max(1, Math.min(100, Math.round(before.brightnessPercent + args.brightnessStepPercent)))
    }
    if (value === 'min') value = 1
    if (value === 'max') value = 100
    data.brightness_pct = value
    expected.brightness = Math.round(value * 255 / 100)
  }
  if (args.colorTempKelvin !== undefined || args.colorTempStepKelvin !== undefined) {
    const range = caps.colorTemperature
    if (!range) throw new Error('这盏灯不支持白光色温调节')
    let value = args.colorTempKelvin
    if (args.colorTempStepKelvin !== undefined) {
      if (before.colorMode !== 'color_temp' || before.colorTempKelvin === null) throw new Error('当前色温未知，请指定目标色温')
      value = Math.max(range.minKelvin, Math.min(range.maxKelvin, before.colorTempKelvin + args.colorTempStepKelvin))
    }
    if (value === 'warmest') value = range.minKelvin
    if (value === 'coolest') value = range.maxKelvin
    integer(value, range.minKelvin, range.maxKelvin, '该灯色温')
    data.color_temp_kelvin = value; expected.colorTempKelvin = value
  }
  if (args.rgbColor !== undefined) {
    if (!caps.rgbColor) throw new Error('这盏灯不支持 RGB 彩色；暖黄或冷白请使用色温')
    data.rgb_color = args.rgbColor; expected.rgbColor = args.rgbColor
  }
  if (args.effect !== undefined) {
    if (!caps.effects.includes(args.effect)) throw new Error('不支持该模式，请先通过 home_lights 读取可选模式')
    data.effect = args.effect; expected.effect = args.effect
  }
  return { service: 'turn_on', data, expected }
}

function colorMatches(a, b) {
  if (!Array.isArray(a) || Math.max(...a) <= 0) return false
  const scaleA = Math.max(...a), scaleB = Math.max(...b)
  return a.every((value, index) => Math.abs(value * 255 / scaleA - b[index] * 255 / scaleB) <= 5)
}

export function matchesExpected(actual, expected, tolerateRounding = true) {
  if (actual.state !== expected.state) return false
  if (expected.brightness !== undefined && (!Number.isFinite(actual.brightness) || Math.abs(actual.brightness - expected.brightness) > (tolerateRounding ? 2 : 0))) return false
  if (expected.colorTempKelvin !== undefined && (actual.colorMode !== 'color_temp' || !Number.isFinite(actual.colorTempKelvin) || Math.abs(actual.colorTempKelvin - expected.colorTempKelvin) > (tolerateRounding ? 50 : 0))) return false
  if (expected.rgbColor !== undefined && (!['rgb', 'rgbw', 'rgbww', 'hs', 'xy'].includes(actual.colorMode) || !colorMatches(actual.rgbColor, expected.rgbColor))) return false
  if (expected.effect !== undefined && actual.effect !== expected.effect) return false
  return true
}

export class HomeControl {
  constructor({ settings = readSettings, environment = null, fetch: request = globalThis.fetch, pollMs = 500, verifyMs = 12000, readyMs = 20000, timeoutMs = environment ? 150000 : 20000 } = {}) {
    this.settings = settings
    this.fetch = request
    this.environment = environment
    this.pollMs = pollMs
    this.verifyMs = verifyMs
    this.readyMs = readyMs
    this.timeoutMs = timeoutMs
    this.lifetime = new AbortController()
    this.busy = false
  }

  dispose() { this.lifetime.abort(); this.environment?.dispose() }

  async prepare(signal) {
    let environment
    if (this.environment) {
      const result = await this.environment.ensure(signal)
      if (result.status !== 'ready') return { attention: result }
      environment = result
    }
    try { return { settings: await this.settings(), environment } }
    catch (error) {
      if (!this.environment) throw error
      return { attention: { status: 'configuration_required', message: '请在 Vora 设置 → 家庭控制完成设备名称、默认设备和实体映射；使用 home_setup 的 guide 查看安装与配置流程，不要在聊天中传递令牌。', nextAction: { tool: 'home_setup', action: 'guide' } } }
    }
  }

  signal(caller) {
    return AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(this.timeoutMs), ...(caller ? [caller] : [])])
  }

  async request(settings, path, signal, body) {
    signal.throwIfAborted()
    let response
    try {
      response = await this.fetch(settings.baseUrl + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Authorization: `Bearer ${settings.accessToken}`, 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      })
    } catch {
      signal.throwIfAborted()
      throw haError('ha_unreachable', '无法连接 Home Assistant 或请求超时')
    }
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 404 && path.startsWith('/api/states/')) throw haError('ha_entity_missing', `Home Assistant 实体不存在（HTTP 404）：${path.slice('/api/states/'.length)}`)
      throw haError(response.status === 401 || response.status === 403 ? 'ha_unauthorized' : 'ha_http_error', response.status === 401 || response.status === 403 ? 'Home Assistant 访问令牌无效或权限不足' : `Home Assistant 请求失败（HTTP ${response.status}）`)
    }
    try { return await response.json() } catch { throw new Error('Home Assistant 返回了无效响应') }
  }

  async readyState(settings, device, signal, environment, project = snapshot, context) {
    const deadline = Date.now() + (environment?.recovered ? this.readyMs : 0)
    while (true) {
      signal.throwIfAborted()
      try {
        const value = await this.state(settings, device, signal, project, context)
        if (!['unavailable', 'unknown'].includes(value.rawState) || Date.now() >= deadline) return value
      } catch (error) {
        if (error.code !== 'ha_entity_missing' || Date.now() >= deadline) throw error
      }
      await delay(Math.min(this.pollMs, Math.max(0, deadline - Date.now())), undefined, { signal })
    }
  }

  async listStates(settings, devices, signal, environment, project = snapshot, context) {
    return Promise.all(devices.map(async device => {
      try { return { ...await this.readyState(settings, device, signal, environment, project, context), aliases: device.aliases } }
      catch (error) {
        signal.throwIfAborted()
        if (error.code !== 'ha_entity_missing') throw error
        return { name: device.name, entityId: device.entityId, aliases: device.aliases, available: false, status: 'unavailable', reason: error.code, phase: 'entity_readiness', commandSent: false, message: `${device.name}的 HA 实体尚未出现，请检查集成加载与实体映射。` }
      }
    }))
  }

  async state(settings, device, signal, project = snapshot, context) {
    return project(device, await this.request(settings, `/api/states/${device.entityId}`, signal), context)
  }

  async list(args, caller) {
    argumentsFor(args, false)
    const signal = this.signal(caller), prepared = await this.prepare(signal)
    if (prepared.attention) return prepared.attention
    const { settings } = prepared
    signal.throwIfAborted()
    const lights = args.device === undefined ? settings.lights : [findLight(settings, args.device)]
    return {
      defaultLight: settings.defaultLight ? findLight(settings).name : null,
      lights: await this.listStates(settings, lights, signal, prepared.environment),
    }
  }

  async climateContext(settings, signal) {
    const config = await this.request(settings, '/api/config', signal)
    return { temperatureUnit: config?.unit_system?.temperature }
  }

  async listAirConditioners(args, caller) {
    airConditionerArguments(args, false)
    const signal = this.signal(caller), prepared = await this.prepare(signal)
    if (prepared.attention) return prepared.attention
    const { settings } = prepared
    signal.throwIfAborted()
    const devices = args.device === undefined ? settings.airConditioners : [findAirConditioner(settings, args.device)]
    const context = devices.length ? await this.climateContext(settings, signal) : undefined
    return {
      defaultAirConditioner: settings.defaultAirConditioner ? findAirConditioner(settings).name : null,
      airConditioners: await this.listStates(settings, devices, signal, prepared.environment, airConditionerSnapshot, context),
      ...(!devices.length ? { message: '尚未配置空调。先在 Xiaomi Home 集成选项中更新设备列表，将实际 climate 实体填入家庭控制的空调配置。插座通电不等于空调已开启。' } : {}),
    }
  }

  async set(args, caller) {
    argumentsFor(args, true)
    return this.control(args, caller, { label: '灯具', domain: 'light', key: 'light', find: findLight, project: snapshot, plan: lightAction, matches: matchesExpected })
  }

  async setAirConditioner(args, caller) {
    airConditionerArguments(args, true)
    return this.control(args, caller, { label: '空调', domain: 'climate', key: 'airConditioner', find: findAirConditioner, project: airConditionerSnapshot, plan: airConditionerAction, matches: airConditionerMatches, readContext: (settings, signal) => this.climateContext(settings, signal), stableReads: 2 })
  }

  async control(args, caller, { label, domain, key, find, project, plan, matches, prepare, readContext, onPrepared, stableReads = 1, verifyMs = this.verifyMs, available = before => ['on', 'off'].includes(before.state) }) {
    // 同一实例的写入串行准入，避免相对调整和状态核验被另一条控制覆盖。
    if (this.busy) throw new Error('正在执行上一条家庭设备指令，请等结果返回后再操作')
    this.busy = true
    let submitted = false, before, action, after
    try {
      const signal = this.signal(caller), prepared = await (prepare ? prepare(signal) : this.prepare(signal))
      if (prepared.attention) return prepared.attention
      const { settings } = prepared
      signal.throwIfAborted()
      const device = find(settings, args.device)
      const context = await readContext?.(settings, signal)
      before = await this.readyState(settings, device, signal, prepared.environment, project, context)
      if (!available(before)) return {
        status: 'blocked', reason: before.rawState === 'unavailable' ? 'ha_entity_unavailable' : 'ha_state_unknown', commandSent: false, [key]: before,
        message: 'HA 实体不可用或状态未知，未发送设备指令；这不证明实物离线。先诊断集成，再按回执恢复。',
        nextAction: { tool: 'home_manage_devices', action: 'diagnose', device: device.entityId },
      }
      action = plan(args, before)
      await onPrepared?.({ before, requested: action.expected })
      if (matches(before, action.expected, false, before)) return { status: 'unchanged', requested: action.expected, [key]: before, message: `${label}已经达到全部目标参数，未重复发送指令` }
      const steps = action.steps ?? [action]
      after = before
      for (const step of steps) {
        signal.throwIfAborted()
        submitted = true
        await this.request(settings, `/api/services/${domain}/${step.service}`, signal, { entity_id: device.entityId, ...step.data })
        const deadline = Date.now() + verifyMs
        let consecutive = 0
        do {
          after = await this.state(settings, device, signal, project, context)
          consecutive = matches(after, step.expected, true, before) ? consecutive + 1 : 0
          if (consecutive >= stableReads) break
          await delay(this.pollMs, undefined, { signal })
        } while (Date.now() < deadline)
        if (consecutive < stableReads) return { status: 'unconfirmed', requested: action.expected, [key]: after, message: '指令已发送，但尚未收到全部目标参数，后续动作已停止。请查询状态，不要自动重发或宣称成功' }
      }
      return { status: 'confirmed', requested: action.expected, before, [key]: after, message: 'Home Assistant 已回报全部目标参数。按实际回读值简短回答；这不是独立物理传感器确认' }
    } catch (error) {
      if (!submitted) throw error
      return { status: 'unconfirmed', requested: action?.expected, [key]: after ?? before, message: '指令可能已发送，执行或参数核验未完成。请查询状态，不要自动重发或宣称成功' }
    } finally { this.busy = false }
  }
}
