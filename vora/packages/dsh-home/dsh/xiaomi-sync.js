import { setTimeout as delay } from 'node:timers/promises'
import { diagnosticFailure } from './ha-evidence.js'

const fields = {
  config_options: ['integration_language', 'update_user_info', 'network_detect_config', 'update_devices', 'display_devices_changed_notify', 'update_lan_ctrl_config', 'action_debug', 'hide_non_standard_entities', 'display_binary_mode', 'cover_dead_zone_width', 'update_trans_rules'],
  homes_select: ['home_infos', 'devices_filter', 'ctrl_mode'],
  devices_filter: ['room_filter_mode', 'room_list', 'type_filter_mode', 'type_list', 'model_filter_mode', 'model_list', 'devices_filter_mode', 'device_list', 'statistics_logic'],
  config_confirm: ['confirm'],
}
const root = '/api/config/config_entries/options/flow'
export function optionInput(flow) {
  if (flow.type !== 'form' || !Array.isArray(flow.data_schema) || Object.values(flow.errors ?? {}).some(Boolean)) throw Error('小米更新流程需要人工处理或接口已变化')
  if (!['config_options', 'homes_select', 'devices_filter', 'config_confirm'].includes(flow.step_id)) throw Error('遇到未支持的配置步骤，需维护插件契约；未猜测提交')
  const values = {}
  for (const field of flow.data_schema) {
    if (typeof field.name !== 'string' || !/^[a-z][a-z0-9_]*$/.test(field.name) || ['constructor', 'prototype'].includes(field.name) || Object.hasOwn(values, field.name)) throw Error('配置字段契约无效')
    if (!fields[flow.step_id].includes(field.name)) throw Error('配置字段契约变化，未提交新增字段')
    if (Object.hasOwn(field, 'default')) values[field.name] = field.default
    else if (field.required && field.name !== 'confirm') throw Error('配置步骤缺少已有设置，停止以免覆盖')
  }
  if (flow.step_id === 'config_options') {
    if (!flow.data_schema.some(f => f.name === 'update_devices')) throw Error('Xiaomi Home 更新契约已变化')
    Object.assign(values, { update_devices: true, update_user_info: false, network_detect_config: false, update_lan_ctrl_config: false, update_trans_rules: false })
    for (const key of Object.keys(values)) if (!flow.data_schema.some(f => f.name === key)) delete values[key]
  }
  if (flow.step_id === 'homes_select') {
    if (!Array.isArray(values.home_infos) || !values.home_infos.length) throw Error('无法确定原家庭，请先选择家庭')
    // v0.4.7 defaults this switch to false even when a stored filter exists.
    if (!flow.data_schema.some(f => f.name === 'devices_filter')) throw Error('设备筛选契约已变化，未继续同步')
    values.devices_filter = true
  }
  if (flow.step_id === 'config_confirm') {
    if (!['devices_remove', 'devices_add'].every(key => /^(0|[1-9]\d*)$/.test(String(flow.description_placeholders?.[key] ?? '')))) throw Error('同步预览缺少有效差异，未保存')
    const removed = Number(flow.description_placeholders?.devices_remove), added = Number(flow.description_placeholders?.devices_add)
    if (!Number.isInteger(removed) || removed !== 0 || !Number.isInteger(added) || added < 0) throw Error('同步预览包含移除或无法核对差异，未保存；请检查设备与筛选条件')
    values.confirm = true
  }
  return values
}

export async function syncXiaomiDevices(home, { settings, signal }, entryId, transport) {
  const [entries] = await transport(settings, ['config_entries/get'], signal)
  const candidates = entries.filter(e => e.domain === 'xiaomi_home' && (!entryId || e.entry_id === entryId))
  if (candidates.length !== 1) return { status: 'selection_required', message: '请指定需要同步的 Xiaomi Home 集成', candidates: candidates.map(e => ({ entryId: e.entry_id, state: e.state })) }
  let flow, confirmed = false, preview, stage = 0
  try {
    flow = await home.request(settings, root, signal, { handler: candidates[0].entry_id })
    for (let i = 0; i < 20; i++) {
      signal.throwIfAborted()
      if (flow.type === 'create_entry') {
        if (!confirmed || !preview) throw Error('同步流程未提供可核对的差异预览')
        return { status: 'synced', added: preview.added, removed: 0, message: 'Xiaomi Home 已完成同步；重新发现设备，不代表插件已登记或实物执行成功' }
      }
      if (flow.type === 'abort') throw Error('Xiaomi Home 同步已中止，请检查授权与集成状态')
      if (!/^[a-zA-Z0-9_-]+$/.test(flow.flow_id ?? '')) throw Error('HA 返回无效更新流程')
      if (flow.type === 'show_progress' || flow.type === 'show_progress_done') { await delay(500, undefined, { signal }); flow = await home.request(settings, `${root}/${flow.flow_id}`, signal); continue }
      const input = optionInput(flow)
      if (flow.step_id !== Object.keys(fields)[stage]) throw Error('同步步骤次序变化，未提交或保存')
      stage++
      if (flow.step_id === 'config_confirm') { preview = { added: Number(flow.description_placeholders.devices_add) }; confirmed = true }
      flow = await home.request(settings, `${root}/${flow.flow_id}`, signal, input)
    }
    throw Error('小米同步步骤超出上限，停止自动提交')
  } catch (error) {
    if (confirmed) return { status: 'unconfirmed', message: '同步保存可能已提交，请重新发现设备核对；不要重放更新流程' }
    signal.throwIfAborted()
    if (['ha_unauthorized', 'ha_unreachable'].includes(error.code)) return { ...diagnosticFailure(error), saved: false }
    const identifier = value => typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_]{0,79}$/.test(value) ? value : 'unrecognized'
    const authorization = ['auth_config', 'oauth', 'oauth_error'].includes(flow?.step_id)
    return { status: authorization ? 'authorization_required' : /移除|原家庭/.test(error.message) ? 'attention_required' : 'adaptation_required', reason: authorization ? 'xiaomi_authorization_required' : 'sync_contract_or_flow_error', step: identifier(flow?.step_id), fields: (Array.isArray(flow?.data_schema) ? flow.data_schema : []).slice(0, 64).map(f => identifier(f?.name)), errors: Object.values(flow?.errors ?? {}).filter(Boolean).map(identifier), saved: false, nextAction: authorization || /移除|原家庭/.test(error.message) ? { tool: 'home_setup', action: 'open_xiaomi' } : { tool: 'skill', name: 'dsh-plugin-maintain' }, message: authorization ? '小米现有授权需要用户处理；未继续或重复授权。' : error.message + '；未保存。加载 dsh-plugin-maintain，附带当前步骤和字段排查，不重复提交相同失败流程。' }
  }
}
