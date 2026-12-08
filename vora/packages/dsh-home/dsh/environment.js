import { execFile } from 'node:child_process'
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isIP } from 'node:net'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { readHomeConfig, resolveAddress, resolveSettings } from './home.js'

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const LINKS = {
  install_utm: 'https://mac.getutm.app/',
  install_ha: 'https://www.home-assistant.io/installation/macos/',
  install_xiaomi: 'https://github.com/XiaoMi/ha_xiaomi_home/blob/main/doc/README_zh.md',
  automation: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation',
}

export function runNative(file, args, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    execFile(file, args, { signal, timeout: 15000, maxBuffer: 256 * 1024, encoding: 'utf8' }, (error, stdout) => {
      if (error) reject(error)
      else resolve(stdout)
    })
  })
}

export function parseVMs(output) {
  return output.split(/\r?\n/).flatMap(line => {
    const match = line.match(/^([0-9a-f-]{36})\s+(\S+)\s+(.+)$/i)
    return match && UUID.test(match[1]) ? [{ id: match[1], state: match[2].toLowerCase(), name: match[3].trim() }] : []
  })
}

export function canManageLocal(config, baseUrl) {
  const host = new URL(baseUrl).hostname.toLowerCase()
  if (host === 'homeassistant.local') return true
  return Boolean(config.localVmId) && (host === 'localhost' || host === '[::1]' || host.endsWith('.local')
    || (isIP(host) === 4 && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)))
}

const result = (status, message, nextAction, extra = {}) => ({ status, message, ...(nextAction ? { nextAction: { tool: 'home_setup', action: nextAction } } : {}), ...extra })

export class HomeEnvironment {
  constructor({ config = readHomeConfig, fetch: request = globalThis.fetch, run = runNative, exists = path => access(path), platform = process.platform, pollMs = 1500, bootMs = 120000 } = {}) {
    Object.assign(this, { config, fetch: request, run, exists, platform, pollMs, bootMs })
    this.lifetime = new AbortController()
    this.recovering = false
  }

  dispose() { this.lifetime.abort() }
  signal(caller) { return AbortSignal.any([this.lifetime.signal, ...(caller ? [caller] : [])]) }

  async settings() {
    const config = await this.config()
    if (config.localVmId && !UUID.test(config.localVmId)) throw new Error('本机 HA 虚拟机标识须为 UTM 返回的 UUID；使用 home_setup 查询')
    if (config.autoStart !== undefined && typeof config.autoStart !== 'boolean') throw new Error('自动启动设置必须为布尔值')
    return { config, baseUrl: resolveAddress(config.baseUrl) }
  }

  async probe(config, baseUrl, signal) {
    signal.throwIfAborted()
    const token = config.accessToken
    if (token !== undefined && (typeof token !== 'string' || token.length > 4096 || /[\r\n\x00-\x1f]/.test(token))) return result('configuration_required', '访问令牌格式无效，请在HiEva 设置的家庭控制中重新保存。不要把令牌发送到聊天。', 'open_authorization')
    let response
    try {
      response = await this.fetch(baseUrl + '/api/config', { headers: token ? { Authorization: `Bearer ${token}` } : {}, redirect: 'manual', signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) })
    } catch {
      signal.throwIfAborted()
      return result('unreachable', 'Home Assistant 地址不可达，尚不能判断是虚拟机停止、网络问题还是服务尚未启动。', 'status')
    }
    try {
      if (response.status === 401 || response.status === 403) return result(token ? 'ha_authorization_required' : 'ha_token_required', token ? 'Home Assistant 已响应，但 DSH 访问令牌失效或权限不足；无需重启 UTM，也不代表小米账号失效。' : 'Home Assistant 已响应，但 DSH 尚未保存访问令牌。', 'open_authorization')
      if (!response.ok) return result('ha_error', `Home Assistant 地址返回 HTTP ${response.status}，请核对服务和端口；不自动跟随重定向或重启虚拟机。`, 'open_ha')
      let data
      try { data = await response.json() } catch { return result('invalid_response', '该地址未返回有效的 Home Assistant 配置，请核对地址与端口。', 'open_ha') }
      if (typeof data?.version !== 'string' || !Array.isArray(data.components)) return result('invalid_response', '该地址没有返回 Home Assistant 配置契约，请核对地址与端口。', 'open_ha')
      return result('ready', 'Home Assistant 服务及 DSH 访问授权正常。', null, { version: data.version, xiaomiLoaded: data.components.includes('xiaomi_home') })
    } finally { if (!response.bodyUsed) await response.body?.cancel().catch(() => {}) }
  }

  async inventory(signal) {
    if (this.platform !== 'darwin') return result('unsupported_platform', '本机虚拟机管理目前支持 macOS；远程 Home Assistant 仍可使用。', 'install_ha')
    let executable
    for (const app of ['/Applications/UTM.app', join(homedir(), 'Applications/UTM.app')]) {
      const path = join(app, 'Contents/MacOS/utmctl')
      try { await this.exists(path); executable = path; break } catch {}
    }
    signal.throwIfAborted()
    if (!executable) return result('utm_missing', '未发现 UTM。先按安装向导安装 UTM，再创建或导入 Home Assistant OS 虚拟机。', 'install_utm')
    try {
      const machines = parseVMs(await this.run(executable, ['list', '--hide'], signal))
      return { status: 'available', executable, machines }
    } catch (error) {
      signal.throwIfAborted()
      const denied = /-1743|not authorized|not permitted|permission|拒绝|不允许/i.test(`${error.code} ${error.message} ${error.stderr}`)
      return result(denied ? 'macos_authorization_required' : 'utm_unavailable', denied ? 'macOS 尚未允许实际 DSH 启动宿主控制 UTM，请在系统自动化权限中授权；插件不能绕过系统授权。' : 'UTM 命令未完成。请检查 UTM 是否有待处理弹窗，再查询状态；未确认虚拟机是否启动。', denied ? 'open_macos_permissions' : 'status')
    }
  }

  select(inventory, config) {
    if (inventory.status !== 'available') return inventory
    const matches = inventory.machines.filter(vm => config.localVmId ? vm.id.toLowerCase() === config.localVmId.toLowerCase() : /^(home[ -]?assistant(?:[ -]?os)?|haos)$/i.test(vm.name))
    if (matches.length !== 1) return result(matches.length ? 'vm_selection_required' : 'vm_missing', matches.length ? '存在多个 Home Assistant 虚拟机，请在家庭控制设置中保存目标 UUID；不会猜测启动。' : config.localVmId ? '已配置的虚拟机不存在，请核对 UUID。' : '没有找到名称为 Home Assistant 或 HAOS 的虚拟机。已有虚拟机可填入 UUID，否则按向导安装。', inventory.machines.length ? 'guide' : 'install_ha', { machines: inventory.machines })
    return { status: 'selected', executable: inventory.executable, vm: matches[0] }
  }

  async ensure(caller, { explicit = false } = {}) {
    const signal = this.signal(caller), { config, baseUrl } = await this.settings()
    const initial = await this.probe(config, baseUrl, signal)
    if (initial.status !== 'unreachable') return initial
    if (!canManageLocal(config, baseUrl)) return result('remote_unreachable', '此地址没有绑定本机 HA 虚拟机。请检查远端服务或网络；不会启动本机 UTM。', 'status', { baseUrl })
    if (!explicit && config.autoStart === false) return result('auto_start_disabled', 'Home Assistant 不可达，自动启动已关闭；可调用 home_setup 的 start 明确启动。', 'start')
    if (this.recovering) return result('starting', '已有一次环境恢复正在进行，请等待原工具结果；不要重复提交设备控制指令。', 'status')
    this.recovering = true
    try {
      const recoverySignal = AbortSignal.any([signal, AbortSignal.timeout(this.bootMs)])
      try {
        const selected = this.select(await this.inventory(recoverySignal), config)
        if (selected.status !== 'selected') return selected
        const { vm, executable } = selected
        if (!['stopped', 'suspended', 'started', 'starting', 'resuming'].includes(vm.state)) return result('vm_state_unknown', `虚拟机状态为 ${vm.state}，未自动操作。请在 UTM 中检查。`, 'status', { vm })
        let started = false
        if (['stopped', 'suspended'].includes(vm.state)) {
          try { await this.run(executable, ['start', '--hide', vm.id], recoverySignal); started = true }
          catch {
            recoverySignal.throwIfAborted()
            return result('start_unconfirmed', 'UTM 启动命令没有确认完成，请查询状态；不重复启动或声称服务已恢复。', 'status', { vm })
          }
        }
        while (true) {
          const latest = await this.settings()
          if (latest.baseUrl !== baseUrl || latest.config.localVmId !== config.localVmId || (!explicit && latest.config.autoStart === false)) return result('configuration_changed', '恢复期间家庭控制设置发生变化，已停止等待，未执行设备控制指令。', 'status')
          const state = await this.probe(latest.config, baseUrl, recoverySignal)
          if (state.status !== 'unreachable' && !(state.status === 'ha_error' && /HTTP 50[234]/.test(state.message))) return { ...state, vm, started, recovered: true }
          await delay(this.pollMs, undefined, { signal: recoverySignal })
        }
      } catch {
        signal.throwIfAborted()
        if (!recoverySignal.aborted) return result('recovery_failed', '环境恢复未完成，请检查家庭控制设置及 UTM 状态；未执行设备控制指令。', 'status')
        return result('startup_timeout', '已等待 Home Assistant 启动，但地址仍不可用；未执行设备控制指令。请检查 UTM 控制台、实际地址和端口。已运行的虚拟机不会被强制重启。', 'status', { baseUrl })
      }
    } finally { this.recovering = false }
  }

  async inspect(caller) {
    const signal = this.signal(caller), { config, baseUrl } = await this.settings()
    const state = await this.probe(config, baseUrl, signal)
    const local = canManageLocal(config, baseUrl)
    const selected = local ? this.select(await this.inventory(signal), config) : null
    // 仅公开诊断字段，绝不投影配置原文、令牌、原生 stderr 或 HA 原始配置。
    const info = { ...state, baseUrl, autoStart: config.autoStart !== false, local: selected ? { status: selected.status, ...(selected.message ? { message: selected.message } : {}), ...(selected.nextAction ? { nextAction: selected.nextAction } : {}), ...(selected.vm ? { vm: selected.vm } : {}), ...(selected.machines ? { machines: selected.machines } : {}) } : null }
    if (state.status === 'unreachable') {
      info.nextAction = selected?.nextAction ?? { tool: 'home_setup', action: selected?.status === 'selected' && ['stopped', 'suspended'].includes(selected.vm.state) ? 'start' : 'open_ha' }
    }
    if (state.status === 'ready') {
      try {
        const settings = resolveSettings(config)
        info.lightsConfigured = settings.lights.length > 0
        info.airConditionersConfigured = settings.airConditioners.length > 0
      } catch {
        info.lightsConfigured = false; info.airConditionersConfigured = false
        info.configurationHint = '在 HiEva 设置 → 家庭控制配置灯具或空调的名称、实体映射和默认目标；令牌只在设置中输入。'
      }
      if (!state.xiaomiLoaded) info.xiaomiHint = 'Xiaomi Home 当前未加载；在 HA 集成页检查是否未安装、配置失败或需要重新认证，不能仅凭此确定账号失效。'
    }
    return info
  }

  async setup(args, caller) {
    if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).some(key => key !== 'action')) throw new Error('家庭环境工具仅接受 action')
    const action = args.action ?? 'status', signal = this.signal(caller)
    if (action === 'status') return this.inspect(signal)
    if (action === 'start') return this.ensure(signal, { explicit: true })
    if (action === 'guide') return {
      status: 'guide', platform: this.platform, architecture: process.arch,
      steps: [
        { step: '安装 UTM', action: 'install_utm', url: LINKS.install_utm, instruction: '从官方网站下载 macOS 版，放入 Applications；首次打开由用户处理系统提示。已有 UTM 不重复安装。' },
        { step: '安装 Home Assistant OS', action: 'install_ha', url: LINKS.install_ha, instruction: '按官方指南选择与 Mac 芯片架构匹配的镜像。UTM 创建 Linux 虚拟机并使用 HAOS 磁盘；建议 2 核、至少 2GB 内存、至少 32GB 磁盘，启用网络。命名 Home Assistant，或在插件设置保存 UUID。不要覆盖已有虚拟机磁盘。' },
        { step: '启动和配置 HA', action: 'start', instruction: '工具启动已有虚拟机并等待真实 HTTP 服务。首次在 HA 页面创建本地账号；地址和端口以实际服务为准。' },
        { step: '接入小米', action: 'install_xiaomi', url: LINKS.install_xiaomi, instruction: '按小米官方指南安装 Xiaomi Home，在 HA 设置 → 设备与服务添加集成。用户登录或扫码授权，选择正确地区、家庭和设备，完成原向导。' },
        { step: '授权 DSH', action: 'open_authorization', instruction: '在 HA 用户资料 → 安全创建长期访问令牌，直接保存到 DSH 设置 → HiEva → 家庭控制。不要粘贴到聊天。此授权与小米账号授权独立。' },
        { step: '配置并验收', action: 'status', instruction: '保存 HA 地址及灯具/空调名称、实体映射和默认目标。灯具使用 home_lights / home_set_light，空调使用 home_air_conditioners / home_set_air_conditioner；先查询再执行并回读。授权页打开或虚拟机 started 均不代表控制成功。' },
      ],
    }
    const { baseUrl } = await this.settings()
    const urls = { ...LINKS, open_ha: baseUrl, open_authorization: baseUrl + '/profile/security', open_xiaomi: baseUrl + '/config/integrations', open_macos_permissions: LINKS.automation }
    if (!Object.hasOwn(urls, action) || action === 'automation') throw new Error('未知家庭环境操作')
    if (this.platform !== 'darwin') return result('manual_open', '请在浏览器打开返回的入口。', null, { url: urls[action] })
    await this.run('/usr/bin/open', [urls[action]], signal).catch(() => { signal.throwIfAborted(); throw new Error('未能打开设置入口，请手动打开工具返回的官方地址') })
    return result('opened', action === 'open_authorization' || action === 'open_xiaomi' || action === 'open_macos_permissions' ? '已打开授权或设置入口，仍需用户完成登录、扫码或系统许可；完成后重新检查，不能宣称已经授权。' : '已打开对应安装或设置入口；请按 guide 流程继续，打开网页不代表安装完成。', null, { url: urls[action], requiresUserAction: true })
  }
}
