import React, { useEffect, useSyncExternalStore } from 'react'
import { Dialog } from 'radix-ui'

export const inject = ['slots', 'connection']
const h = React.createElement
const permissions = [
  { kind: 'accessibility', title: '辅助功能', purpose: '读取和操作应用暴露的无障碍控件。' },
  { kind: 'screen_recording', title: '屏幕录制', purpose: '截取授权应用窗口，交给 DSH 已配置的视觉模型分析。' },
]
const CSS = `
.dsh-agent-desktop-permissions{color:var(--dsw-alias-label-primary);font:13px/1.5 var(--dsw-font-family,system-ui)}
.dsh-agent-desktop-permissions p{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-agent-desktop-permission-row{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:44px;padding:8px 0;border-top:1px solid color-mix(in srgb,var(--dsw-alias-border-l1,rgba(127,127,127,.22)) 72%,transparent)}
.dsh-agent-desktop-permission-row strong{display:block;font-size:13px;font-weight:500}.dsh-agent-desktop-permission-row p{margin-top:2px}
.dsh-agent-desktop-permissions [role=alert]{color:var(--dsw-alias-state-error-primary,#c44)}
.dsh-agent-desktop-permission-dialog h2{margin:0 0 10px;font-size:16px;font-weight:600}.dsh-agent-desktop-permission-dialog p{margin:6px 0}
.dsh-agent-desktop-dialog-button{height:32px;font:inherit;font-size:13px;font-weight:500;color:inherit;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.32));border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:none;padding:0 24px;cursor:pointer;flex:none;transition:background-color 150ms,box-shadow 80ms cubic-bezier(.16,1,.3,1)}.dsh-agent-desktop-dialog-button:active:not(:disabled){box-shadow:inset 0 0 0 1px var(--dsw-alias-bg-layer-2,#fff)}
.dsh-agent-desktop-dialog-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.dsh-agent-desktop-dialog-button:disabled{opacity:.4;cursor:default}.dsh-agent-desktop-dialog-button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#3b76f6);outline-offset:2px}
.dsh-agent-desktop-dialog-button[data-variant=primary]{border-color:transparent;background:var(--sdsh-primary-fill,var(--dsw-alias-button-primary-fill));color:var(--sdsh-on-primary,var(--dsw-alias-label-primary-inverted))}.dsh-agent-desktop-dialog-button[data-variant=primary]:hover:not(:disabled){background:var(--sdsh-primary-hover,var(--dsw-alias-button-primary-hover))}
.dsh-agent-desktop-permission-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
.dsh-agent-desktop-permission-backdrop{position:fixed;inset:0;background:var(--sdsh-scrim,var(--dsw-alias-bg-mask-1,rgba(0,0,0,.4)));-webkit-backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));z-index:2147483100;animation:dsh-agent-desktop-fade 250ms cubic-bezier(.16,1,.3,1)}
.dsh-agent-desktop-permission-dialog{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483101;width:min(500px,calc(100vw - 40px));max-height:calc(100vh - 40px);overflow:auto;box-sizing:border-box;padding:20px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));border-radius:12px;background:var(--dsw-alias-bg-layer-1,#fff);box-shadow:var(--sdsh-float-shadow,var(--dsw-elevation-prominent,0 12px 32px rgba(0,0,0,.18)));animation:dsh-agent-desktop-pop 250ms cubic-bezier(.16,1,.3,1)}
@keyframes dsh-agent-desktop-fade{from{opacity:0}}@keyframes dsh-agent-desktop-pop{from{opacity:0;transform:translate(-50%,-50%) translateY(8px) scale(.96)}}
@media (prefers-reduced-motion:reduce){.dsh-agent-desktop-permission-backdrop,.dsh-agent-desktop-permission-dialog{animation:none}.dsh-agent-desktop-dialog-button{transition:none}}
`

export class DesktopPermissionRemote {
  constructor(rpc) {
    this.rpc = rpc; this.listeners = new Set(); this.disposed = false; this.polling = false
    this.state = { supported: true, visible: false, permissions: null, required: [], busy: false, error: '' }
  }
  subscribe = listener => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  snapshot = () => this.state
  update(patch) {
    if (this.disposed) return
    const state = { ...this.state, ...patch }
    if (JSON.stringify(state) === JSON.stringify(this.state)) return
    this.state = state; for (const listener of this.listeners) listener()
  }
  async poll() {
    if (this.disposed || this.polling || this.state.busy) return
    this.polling = true
    try { const state = await this.rpc('state', {}); this.update({ ...state, error: state.error || this.state.error }) }
    catch { /* A reconnect can restore the guide; only user actions display errors. */ }
    finally { this.polling = false }
  }
  async perform(endpoint, payload = {}) {
    if (this.disposed || this.state.busy) return
    this.update({ busy: true, error: '' })
    try { this.update(await this.rpc(endpoint, payload)) }
    catch (error) { this.update({ error: error.message }) }
    finally { this.update({ busy: false }) }
  }
  dispose() { this.disposed = true; this.listeners.clear() }
}

function DialogButton({ variant, ...props }) {
  return h('button', { type: 'button', ...props, className: 'dsh-agent-desktop-dialog-button', 'data-variant': variant })
}

export function PermissionRows({ client, state, Button = DialogButton, onlyRequired = false }) {
  if (!state.supported) return h('p', null, '应用控制权限仅适用于 macOS 宿主。')
  const rows = permissions.filter(row => !onlyRequired || state.required.includes(row.kind))
  const granted = state.permissions && rows.every(row => state.permissions[row.kind])
  return h('div', { className: 'dsh-agent-desktop-permissions' },
    h('p', null, granted ? `“${state.host || '实际启动 DSH 的宿主'}”的权限已核验。` : `请在系统设置中授权“${state.host || '实际启动 DSH 的宿主'}”。`),
    !granted && h('p', null, state.host === 'DeepSeek Harness'
      ? '若列表中没有该应用，点击 +，在“应用程序”中选择 DeepSeek Harness.app。'
      : '若列表中没有该宿主，点击 + 添加实际启动 DSH 的终端或宿主应用。'),
    !granted && h('p', null, '若系统单独列出 agent-desktop，也为该程序开启辅助功能权限。'),
    rows.map(row => h('div', { key: row.kind, className: 'dsh-agent-desktop-permission-row' },
      h('div', null, h('strong', null, row.title), h('p', null, row.purpose)),
      h(Button, { disabled: state.busy || state.requesting || state.permissions?.[row.kind] === true,
        onClick: () => client.perform('request', { kind: row.kind }) }, state.permissions?.[row.kind] ? '已授权' : '前往授权'))),
    h('p', null, granted ? '所需权限已开启，可使用应用控制。' : '按系统提示开启权限；如需重新打开宿主，重启后再检查。' + (onlyRequired ? '原操作未执行，请授权后重新发起。' : '被阻止的应用操作需在授权后重新发起。')),
    state.error && h('p', { role: 'alert' }, state.error))
}

export function apply(ctx) {
  const lifetime = new AbortController()
  const rpc = async (endpoint, payload) => {
    const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(endpoint === 'request' ? 125000 : 20000)])
    const result = await ctx.connection.rpc.call('/dsh-agent-desktop-permissions', endpoint, payload, signal)
    if (!result.ok) throw Error(result.error?.message || '无法连接应用控制权限服务')
    return result.value
  }
  const client = new DesktopPermissionRemote(rpc)
  function Overlay() {
    const state = useSyncExternalStore(client.subscribe, client.snapshot)
    const pending = state.control?.pending?.[0]
    if (pending && !state.visible) return h(Dialog.Root, { open: true, onOpenChange: open => { if (!open) client.perform('control/deny', { id: pending.id }) } },
      h(Dialog.Portal, null, h(Dialog.Overlay, { className: 'dsh-agent-desktop-permission-backdrop' }),
        h(Dialog.Content, { className: 'dsh-agent-desktop-permissions dsh-agent-desktop-permission-dialog', onPointerDownOutside: event => event.preventDefault() },
          h(Dialog.Title, null, `允许本会话操作“${pending.app}”？`),
          h(Dialog.Description, null, pending.purpose),
          h('p', null, `目标窗口：${pending.title || pending.app}`),
          pending.capabilities.includes('input') && h('p', null, '允许前台键鼠点击、输入、按键及拖动。操作会激活目标应用，请避免同时操作该窗口。'),
          pending.capabilities.includes('capture') && h('p', null, `允许截取窗口并发送给 DSH 模型 ${pending.provider?.provider}/${pending.provider?.model}。截图保存为 DSH 附件，不写入主会话消息。`),
          h('p', null, '授权仅供发起请求的会话使用，15 分钟后结束，可在 HiEva 设置的“桌面控制”中随时撤销。'),
          state.error && h('p', { role: 'alert' }, state.error),
          h('div', { className: 'dsh-agent-desktop-permission-footer' },
            h(DialogButton, { disabled: state.busy, onClick: () => client.perform('control/deny', { id: pending.id }) }, '拒绝'),
            h(DialogButton, { variant: 'primary', disabled: state.busy, onClick: () => client.perform('control/approve', { id: pending.id }) }, '允许本次任务')))))
    return h(Dialog.Root, { open: state.visible, onOpenChange: open => { if (!open) client.perform('dismiss') } },
      h(Dialog.Portal, null, h(Dialog.Overlay, { className: 'dsh-agent-desktop-permission-backdrop' }),
        h(Dialog.Content, { className: 'dsh-agent-desktop-permissions dsh-agent-desktop-permission-dialog', onPointerDownOutside: event => event.preventDefault() },
          h(Dialog.Title, null, '应用控制需要系统授权'),
          h(Dialog.Description, null, '分别开启当前操作需要的系统权限，再重新检查。'),
          h(PermissionRows, { client, state, onlyRequired: true }),
          h('div', { className: 'dsh-agent-desktop-permission-footer' },
            h(Dialog.Close, { asChild: true }, h(DialogButton, { disabled: state.busy }, '稍后')),
            h(DialogButton, { variant: 'primary', disabled: state.busy, onClick: () => client.perform('check') }, state.busy ? '处理中…' : '重新检查')))))
  }
  // Rendered inside the agent-desktop card of Super DSH as single-line rows; guidance sits behind each row's help.
  function PermissionPanel({ ui }) {
    const state = useSyncExternalStore(client.subscribe, client.snapshot)
    useEffect(() => { client.perform('check') }, [])
    const grants = state.control?.grants ?? []
    const host = state.host || '实际启动 DSH 的宿主'
    const granted = state.permissions && permissions.every(row => state.permissions[row.kind])
    const guide = [`在系统设置中为“${host}”开启下列权限。`, state.host === 'DeepSeek Harness' ? '列表中没有该应用时，点击 + 选择 DeepSeek Harness.app。' : '列表中没有该宿主时，点击 + 添加实际启动 DSH 的终端或宿主应用。', '系统单独列出 agent-desktop 时，也为它开启辅助功能。', '重新打开宿主后再检查；被阻止的应用操作需在授权后重新发起。'].join('\n')
    return h(React.Fragment, null,
      h(ui.Section, { title: '系统权限' },
        !state.supported ? h(ui.Row, { label: '应用控制', value: '仅支持 macOS 宿主' }) : h(React.Fragment, null,
          h(ui.Row, { label: '授权状态', help: guide, value: !state.permissions ? '未检查' : granted ? '已开启' : '待授权', tone: granted ? 'ok' : state.permissions ? 'warn' : undefined },
            h(ui.Button, { disabled: state.busy, onClick: () => client.perform('check') }, state.busy ? '检查中…' : '重新检查')),
          permissions.map(row => h(ui.Row, { key: row.kind, label: row.title, help: row.purpose, value: state.permissions?.[row.kind] ? '已授权' : undefined, tone: 'ok' },
            !state.permissions?.[row.kind] && h(ui.Button, { disabled: state.busy || state.requesting, onClick: () => client.perform('request', { kind: row.kind }) }, '前往授权'))))),
      h(ui.Section, { title: '会话授权', help: '授权仅供发起请求的会话使用，15 分钟后自动结束，可随时撤销。' },
        grants.length === 0 ? h(ui.Row, { label: '当前授权', value: '无' }) : grants.map(grant => h(ui.Row, {
          key: grant.id, label: grant.app,
          help: `${grant.purpose}\n${grant.capabilities.map(kind => kind === 'input' ? '前台键鼠' : '窗口截图分析').join('、')}`,
          value: `至 ${new Date(grant.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        }, h(ui.Button, { disabled: state.busy, onClick: () => client.perform('control/revoke', { id: grant.id }) }, '撤销')))),
      state.error && h('p', { className: 'dsh-agent-desktop-permissions', role: 'alert' }, state.error))
  }
  ctx.slots.inject('shell.overlay', function* () { yield ctx.slots.register({ name: 'shell.overlay', id: 'dsh-agent-desktop-permissions', order: 1100 }, Overlay) })
  ctx.slots.inject('dsh-plugins.panel', function* () { yield ctx.slots.register({ name: 'dsh-plugins.panel', key: 'agent-desktop' }, PermissionPanel) })
  ctx.effect(() => {
    const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style)
    client.poll()
    const timer = setInterval(() => client.poll(), 1000)
    return () => { clearInterval(timer); lifetime.abort(); client.dispose(); style.remove() }
  })
}
