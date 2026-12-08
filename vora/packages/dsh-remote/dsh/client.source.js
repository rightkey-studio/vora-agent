import { QRCodeSVG } from 'qrcode.react'
import { Dialog } from 'radix-ui'
import React, { useCallback, useEffect, useRef, useState } from 'react'

const h = React.createElement

const errors = {
  SERVICE_NOT_CONFIGURED: '请在设置中填写官方连接服务地址。',
  SERVICE_UNAVAILABLE: '暂时无法连接服务，正在重试。',
  SERVICE_KEY_CHANGED: '服务身份发生变化，已停止连接。',
  SERVICE_CHANGED: '服务身份与已保存的记录不同，已停止连接。',
  WRONG_TARGET: '连接服务地址不一致，请检查配置。',
  CONFIGURATION_ERROR: '连接服务配置有误，请检查服务地址。',
  DEVICE_LIMIT: '已达到四台设备上限，请先取消一台设备的配对。',
  INVITATION_CANCELED: '二维码已取消，请重新连接手机。',
  INVITATION_EXPIRED: '二维码已过期，请重新生成。',
  REVOCATION_PENDING: '本机已撤销授权，正在等待云端同步。',
  HOST_STATE_ROLLBACK: '检测到较旧的电脑授权记录，已停止远程连接。',
  PAIRING_INVALID: '配对码无效或已过期，请检查板子上的配对码。',
  PAIRING_UNAVAILABLE: '连接服务尚未启用板子配对。',
  RATE_LIMITED: '尝试次数过多，请稍后再试。',
  REMOTE_DISABLED: '手机连接插件已停用。',
  DEVICE_REVOKED: '这台设备已被撤销授权。',
}

function errorText(code) {
  if (!code) return ''
  if (errors[code]) return errors[code]
  if (/timeout|abort/i.test(code)) return '请求超时，请重试。'
  return '连接未完成，请重试。'
}

function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0')
}

function formatCheck(value) {
  if (!value) return ''
  return value.length > 4 ? value.slice(0, 4) + '-' + value.slice(4) : value
}

function statusInfo(state, error) {
  if (!state) return { tone: 'muted', label: '正在读取连接状态…' }
  if (!state.configured) return { tone: 'muted', label: '连接服务未配置' }
  if (error === 'SERVICE_UNAVAILABLE') return { tone: 'warn', label: errorText(error) }
  if (error) return { tone: 'danger', label: errorText(error) }
  if (state.state === 'online') return { tone: 'ok', label: '服务已连接' }
  if (state.state === 'connecting') return { tone: 'warn', label: '正在连接服务…' }
  if (state.state === 'disabled') return { tone: 'muted', label: '连接已停用' }
  return { tone: 'warn', label: '服务离线，正在重试' }
}

function dotTone(state, error) {
  if (error === 'SERVICE_UNAVAILABLE') return 'warn'
  if (error) return 'danger'
  if (!state?.configured) return 'muted'
  if (state.error && state.error !== 'REVOCATION_PENDING') return 'danger'
  if (state.invitation?.state === 'pending') return 'warn'
  if (state.state === 'online') return 'ok'
  if (state.state === 'connecting') return 'warn'
  return 'muted'
}

function Svg({ size = 16, children, ...rest }) {
  return h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
    focusable: 'false',
    ...rest,
  }, children)
}

function PhoneIcon({ size = 16 }) {
  return h(Svg, { size }, h('path', {
    d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
  }))
}

function PhoneDeviceIcon({ size = 15 }) {
  return h(Svg, { size },
    h('rect', { x: 7, y: 2, width: 10, height: 20, rx: 2.5 }),
    h('path', { d: 'M11 18h2' }))
}

function ChipIcon({ size = 15 }) {
  return h(Svg, { size },
    h('rect', { x: 4, y: 4, width: 16, height: 16, rx: 2 }),
    h('rect', { x: 9, y: 9, width: 6, height: 6, rx: 1 }),
    h('path', { d: 'M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3' }))
}

function CloseIcon({ size = 16 }) {
  return h(Svg, { size }, h('path', { d: 'M18 6 6 18M6 6l12 12' }))
}

function ChevronIcon({ size = 14, className }) {
  return h(Svg, { size, className }, h('path', { d: 'm9 18 6-6-6-6' }))
}

function LockIcon({ size = 11 }) {
  return h(Svg, { size },
    h('rect', { x: 3, y: 11, width: 18, height: 10, rx: 2 }),
    h('path', { d: 'M7 11V7a5 5 0 0 1 10 0v4' }))
}

function CheckIcon({ size = 15 }) {
  return h(Svg, { size }, h('path', { d: 'M20 6 9 17l-5-5' }))
}

function AlertIcon({ size = 13 }) {
  return h(Svg, { size },
    h('circle', { cx: 12, cy: 12, r: 9 }),
    h('path', { d: 'M12 8v4M12 16h.01' }))
}

function LinkIcon({ size = 20 }) {
  return h(Svg, { size },
    h('path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }),
    h('path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }))
}

function useRemoteStatus(rpc, active) {
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  const [freshFor, setFreshFor] = useState(false)
  const alive = useRef(true)
  const activeRef = useRef(active)
  const epoch = useRef(0)
  const refreshSeq = useRef(0)
  if (activeRef.current !== active) {
    activeRef.current = active
    epoch.current += 1
  }
  const refresh = useCallback(async () => {
    const seq = ++refreshSeq.current
    const currentEpoch = epoch.current
    try {
      const value = await rpc('status', {})
      if (alive.current && seq === refreshSeq.current && currentEpoch === epoch.current) {
        setState(value)
        setError('')
        setFreshFor(activeRef.current)
      }
    } catch (e) {
      if (alive.current && seq === refreshSeq.current && currentEpoch === epoch.current) setError(e.message)
    }
  }, [rpc])
  useEffect(() => {
    alive.current = true
    void refresh()
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') void refresh()
    }, active ? 1000 : 15000)
    return () => {
      alive.current = false
      clearInterval(timer)
    }
  }, [active, refresh])
  return { state, error, refresh, fresh: freshFor === active }
}

// 连接手机 is one entry of the app's navigation (Assistant's 更多 unless the user brings it out), not a control of the
// sidebar foot. The entry only asks for the dialog; the dialog lives in the shell overlay, mounted for the whole app,
// which also keeps the connection status that the entry's dot shows.
function createStore(initial) {
  let value = initial
  const listeners = new Set()
  return {
    get: () => value,
    set(next) { if (next === value) return; value = next; listeners.forEach(listener => listener()) },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  }
}

const dialogOpen = createStore(false)
const entryTone = createStore('muted')

function NavIcon() {
  const tone = React.useSyncExternalStore(entryTone.subscribe, entryTone.get, entryTone.get)
  return h('span', { className: 'dshr-nav-icon' },
    h(PhoneIcon, { size: 16 }),
    h('span', { className: 'dshr-entry-dot dshr-dot-' + tone, 'aria-hidden': 'true' }))
}

function RemoteDialog({ rpc }) {
  const open = React.useSyncExternalStore(dialogOpen.subscribe, dialogOpen.get, dialogOpen.get)
  const { state, error, refresh, fresh } = useRemoteStatus(rpc, open)
  const tone = dotTone(state, error)
  useEffect(() => { entryTone.set(tone) }, [tone])
  useEffect(() => () => dialogOpen.set(false), [])
  return h(Dialog.Root, { open, onOpenChange: dialogOpen.set },
    h(Dialog.Portal, null,
      h(Dialog.Overlay, { className: 'dshr-overlay' }),
      h(Dialog.Content, {
        className: 'dshr-dialog',
        onPointerDownOutside: event => event.preventDefault(),
        // The panel takes focus itself, which never draws a ring; Radix would focus its first control. The menu row
        // that opened it is gone by the time it closes, so focus is left where the close put it.
        onOpenAutoFocus: event => { event.preventDefault(); event.currentTarget.focus() },
        onCloseAutoFocus: event => event.preventDefault(),
      }, h(RemotePanel, { rpc, state, statusError: error, refresh, fresh }))))
}

function StatusRow({ status }) {
  return h('div', { className: 'dshr-status dshr-status-' + status.tone, role: 'status', 'aria-live': 'polite' },
    h('span', { className: 'dshr-status-dot dshr-dot-' + status.tone }),
    h('span', { className: 'dshr-status-label' }, status.label),
    h('span', { className: 'dshr-status-right' }, '最多 4 台设备'))
}

function LoadingBlock() {
  return h('div', { className: 'dshr-loading' },
    h('span', { className: 'dshr-spinner' }),
    h('p', null, '正在读取连接状态…'))
}

function ErrorBlock({ message, onRetry }) {
  return h('div', { className: 'dshr-setup' },
    h('div', { className: 'dshr-setup-icon' }, h(AlertIcon, { size: 20 })),
    h('h3', null, '无法读取连接状态'),
    h('p', null, message || '连接服务暂时不可用，请稍后重试。'),
    h('button', { type: 'button', className: 'dshr-secondary', onClick: onRetry }, '重试'))
}

function SetupBlock({ onRefresh }) {
  return h('div', { className: 'dshr-setup' },
    h('div', { className: 'dshr-setup-icon' }, h(LinkIcon, { size: 20 })),
    h('h3', null, '还没有配置连接服务'),
    h('p', null, '在「设置 → 插件 → 插件配置」中填写官方连接服务地址，保存后会自动生效。'),
    h('button', { type: 'button', className: 'dshr-secondary', onClick: onRefresh }, '重新检测'))
}

function QrSection({ invitation, busy, paired, full, blocked, pending, online, onIssue, onRefresh, expired, remaining, progress }) {
  const head = h('div', { className: 'dshr-section-head' },
    h('h3', { className: 'dshr-section-title' }, '扫码连接'),
    h('span', { className: 'dshr-section-hint' }, '仅允许自己的手机扫描'))
  if (paired?.kind === 'phone') {
    return h('section', { className: 'dshr-section' }, head,
      h('div', { className: 'dshr-paired', role: 'status' },
        h('div', { className: 'dshr-paired-icon' }, h(CheckIcon, { size: 20 })),
        h('h4', null, '手机已连接'),
        h('p', null, '设备已加入下方列表，现在可以使用这台电脑的助手能力。'),
        h('button', {
          type: 'button',
          className: 'dshr-secondary',
          disabled: full || !!busy,
          onClick: onIssue,
        }, full ? '已达到 4 台设备上限' : '继续连接其他设备')))
  }
  let content
  if ((pending || busy === 'invite') && !invitation) {
    content = h('div', { className: 'dshr-qr-card dshr-qr-loading' },
      h('span', { className: 'dshr-spinner' }),
      h('p', null, pending ? '正在读取连接状态…' : '正在生成二维码…'))
  } else if (blocked) {
    content = h('div', { className: 'dshr-qr-card dshr-qr-notice' },
      h('p', null, '连接服务已停止，二维码不可用。'),
      h('p', { className: 'dshr-muted' }, '请在设置中检查官方连接服务地址后重试。'),
      h('button', { type: 'button', className: 'dshr-secondary', onClick: onRefresh }, '重新检测'))
  } else if (full) {
    content = h('div', { className: 'dshr-qr-card dshr-qr-notice' },
      h('p', null, '已达到 4 台设备上限。'),
      h('p', { className: 'dshr-muted' }, '先在下方取消一台设备，再连接新手机。'))
  } else if (invitation) {
    const qr = h('div', { className: 'dshr-qr-wrap' + (expired ? ' dshr-qr-wrap-expired' : '') },
      h('div', { className: 'dshr-qr-frame', role: 'img', 'aria-label': '连接手机的二维码' },
        h(QRCodeSVG, { value: invitation.url, size: 176, level: 'M', marginSize: 4, bgColor: '#ffffff', fgColor: '#0f1115' })),
      expired && h('span', { className: 'dshr-qr-expired' }, '二维码已过期'))
    content = h('div', { className: 'dshr-qr-card' }, qr,
      expired
        ? h('div', { className: 'dshr-qr-action' },
            h('button', { type: 'button', className: 'dshr-primary', disabled: !!busy, onClick: onIssue }, '重新生成二维码'))
        : h('div', { className: 'dshr-qr-meta' },
            h('span', { className: 'dshr-qr-time' }, formatClock(remaining)),
            h('span', null, '后过期'),
            h('div', { className: 'dshr-progress' }, h('i', { style: { width: Math.round(progress * 100) + '%' } })),
            h('button', { type: 'button', className: 'dshr-link-btn', disabled: !!busy, onClick: onIssue }, '重新生成')))
  } else {
    content = h('div', { className: 'dshr-qr-card dshr-qr-empty' },
      h('p', null, online ? '二维码尚未生成。' : '等待服务连接后生成二维码。'),
      h('button', { type: 'button', className: 'dshr-secondary', disabled: !!busy, onClick: onIssue }, busy === 'invite' ? '正在生成…' : '重新生成'))
  }
  return h('section', { className: 'dshr-section' }, head, content,
    invitation && !expired && !full && !blocked && h('div', { className: 'dshr-steps' },
      h('span', null, h('b', null, '1'), '打开 Eva App'),
      h('span', { className: 'dshr-step-sep' }),
      h('span', null, h('b', null, '2'), '扫描二维码'),
      h('span', { className: 'dshr-step-sep' }),
      h('span', null, h('b', null, '3'), '在手机上确认')))
}

function DeviceSection({ devices, busy, confirmRevoke, onAskRevoke, onCancelRevoke, onRevoke }) {
  return h('section', { className: 'dshr-section' },
    h('div', { className: 'dshr-section-head' },
      h('h3', { className: 'dshr-section-title' }, '已连接设备'),
      h('span', { className: 'dshr-section-hint' }, devices.length + ' 台')),
    devices.length === 0
      ? h('div', { className: 'dshr-device-empty' },
          h(PhoneDeviceIcon, { size: 20 }),
          h('p', null, '还没有已连接设备。扫码成功后，手机会显示在这里。'))
      : h('div', { className: 'dshr-devices' },
          devices.map(device => {
            const name = device.deviceType === 'ai-passport' ? 'AI Passport' : '手机'
            const id = String(device.id).slice(0, 6).toUpperCase()
            return h('div', { className: 'dshr-device-group', key: device.id },
              h('div', { className: 'dshr-device' },
                h('div', { className: 'dshr-device-icon' },
                  device.deviceType === 'ai-passport' ? h(ChipIcon, { size: 15 }) : h(PhoneDeviceIcon, { size: 15 })),
                h('div', { className: 'dshr-device-copy' },
                  h('div', { className: 'dshr-device-name' }, name,
                    h('span', { className: 'dshr-pill dshr-pill-' + (device.online ? 'online' : 'offline') },
                      device.online ? '在线' : '离线')),
                  h('div', { className: 'dshr-device-id' }, id)),
                h('button', {
                  type: 'button',
                  className: 'dshr-link-btn dshr-link-danger',
                  disabled: !!busy,
                  'aria-label': '取消与 ' + name + ' ' + id + ' 的配对',
                  onClick: () => onAskRevoke(device.id),
                }, '取消配对')),
              confirmRevoke === device.id && h('div', { className: 'dshr-device-confirm', role: 'group', 'aria-label': '确认取消配对' },
                h('span', null, '取消后需要重新扫码。'),
                h('button', { type: 'button', className: 'dshr-link-btn', disabled: !!busy, onClick: onCancelRevoke }, '保留'),
                h('button', {
                  type: 'button',
                  className: 'dshr-link-btn dshr-link-danger',
                  disabled: !!busy,
                  'aria-label': '确认取消与 ' + name + ' ' + id + ' 的配对',
                  onClick: () => onRevoke(device.id),
                }, busy === 'revoke:' + device.id ? '正在取消…' : '确认取消')))
          })))
}

function CheckCard({ board, expired, remaining, boardState, onReset }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest' }) }, [boardState, expired])
  if (boardState === 'canceled' || boardState === 'revoked' || expired) {
    return h('div', { className: 'dshr-check-warn', role: 'status', ref },
      boardState === 'canceled' || boardState === 'revoked'
        ? '配对已取消，请在板子上重新开始。'
        : '配对已过期，请在板子上重新开始。',
      h('button', { type: 'button', className: 'dshr-link-btn', onClick: onReset }, '重新输入'))
  }
  return h('div', { className: 'dshr-check-card', ref, role: 'status' },
    h('div', { className: 'dshr-check-label' }, '核对校验码'),
    h('div', { className: 'dshr-check-code' }, formatCheck(board.check)),
    h('div', { className: 'dshr-check-host' }, '电脑名称：' + (board.hostName || '这台电脑')),
    h('p', { className: 'dshr-check-note' }, '与板子显示一致后，在板子上按 OK 确认。'),
    h('div', { className: 'dshr-check-time' }, formatClock(remaining) + ' 后过期'))
}

function PassportSection({ open, onToggle, code, onCode, codeValid, busy, pairedBoard, boardExpired, boardRemaining, boardState, paired, onSubmit, onReset }) {
  const panelRef = useRef(null)
  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open])
  return h('section', { className: 'dshr-section dshr-passport-section' },
    h('button', {
      type: 'button',
      className: 'dshr-accordion',
      'aria-label': '连接 AI Passport',
      'aria-expanded': open,
      onClick: onToggle,
    },
      h(ChipIcon, { size: 15 }),
      h('span', null, '连接 AI Passport'),
      h('span', { className: 'dshr-accordion-sub' }, '配对码'),
      h(ChevronIcon, { className: 'dshr-chevron' + (open ? ' dshr-chevron-open' : '') })),
    open && h('div', { className: 'dshr-passport', ref: panelRef },
      paired?.kind === 'passport'
        ? h('div', { className: 'dshr-paired dshr-paired-compact', role: 'status' },
            h('div', { className: 'dshr-paired-icon' }, h(CheckIcon, { size: 18 })),
            h('h4', null, 'AI Passport 已连接'),
            h('p', null, '板子已经加入上方设备列表。'),
            h('button', { type: 'button', className: 'dshr-link-btn', onClick: onReset }, '继续配对'))
        : h(React.Fragment, null,
            h('p', { className: 'dshr-help' }, '在板子上选择「连接电脑」，输入屏幕上的 8 位配对码。'),
            h('form', { className: 'dshr-code-form', onSubmit },
              h('label', { className: 'dshr-code-label', htmlFor: 'dshr-code' }, '配对码'),
              h('input', {
                id: 'dshr-code',
                className: 'dshr-code',
                value: code,
                onChange: event => onCode(event.target.value),
                placeholder: 'ABCD-2345',
                maxLength: 9,
                autoComplete: 'off',
                autoCapitalize: 'characters',
                spellCheck: false,
                disabled: busy === 'pair',
              }),
              h('button', { type: 'submit', className: 'dshr-secondary dshr-full', disabled: !codeValid || !!busy },
                busy === 'pair' ? '正在连接…' : '连接板子')),
            pairedBoard && h(CheckCard, {
              board: pairedBoard,
              expired: boardExpired,
              remaining: boardRemaining,
              boardState,
              onReset,
            }))))
}

function RemotePanel({ rpc, state, statusError, refresh, fresh }) {
  const [invitation, setInvitation] = useState(null)
  const [pairedBoard, setPairedBoard] = useState(null)
  const [paired, setPaired] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [passportOpen, setPassportOpen] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const alive = useRef(true)
  const issued = useRef(false)
  const pendingIssue = useRef(false)
  const pendingPair = useRef(false)
  const invitationRef = useRef(null)
  const boardRef = useRef(null)

  useEffect(() => () => {
    alive.current = false
    if (invitationRef.current || boardRef.current || pendingIssue.current || pendingPair.current) void rpc('cancel', {}).catch(() => {})
  }, [rpc])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => { invitationRef.current = invitation }, [invitation])
  useEffect(() => { boardRef.current = pairedBoard }, [pairedBoard])

  const activeDevices = (state?.devices ?? []).filter(device => device.state !== 'revoked')
  const full = activeDevices.length >= 4
  const connectionError = statusError || (state?.error && state.error !== 'REVOCATION_PENDING' ? state.error : '')
  const blocked = state?.state === 'disabled' || ['SERVICE_KEY_CHANGED', 'SERVICE_CHANGED', 'HOST_STATE_ROLLBACK', 'CONFIGURATION_ERROR', 'WRONG_TARGET', 'REMOTE_DISABLED'].includes(connectionError)
  const actionError = error && !(blocked && error === connectionError) ? error : ''
  const status = statusInfo(state, connectionError)
  const remaining = invitation ? Math.max(0, invitation.expiresAt - now) : 0
  const expired = !!invitation && remaining <= 0
  const total = invitation ? Math.max(1, invitation.expiresAt - invitation.issuedAt) : 300000
  const progress = invitation ? Math.max(0, Math.min(1, remaining / total)) : 0
  const boardRemaining = pairedBoard ? Math.max(0, pairedBoard.expiresAt - now) : 0
  const boardExpired = !!pairedBoard && boardRemaining <= 0
  const boardState = pairedBoard && state?.invitation?.id === pairedBoard.invitationId ? state.invitation.state : null
  const rawCode = code.replace(/-/g, '')
  const codeValid = /^[0-9A-HJKMNP-TV-Z]{8}$/.test(rawCode)

  const issue = useCallback(async () => {
    issued.current = true
    pendingIssue.current = true
    setBusy('invite')
    setError('')
    setInvitation(null)
    setPairedBoard(null)
    setPaired(null)
    setConfirmRevoke('')
    try {
      const value = await rpc('invite', {})
      if (alive.current) {
        const at = Date.now()
        setNow(at)
        setInvitation({ ...value, issuedAt: at })
      }
    } catch (e) {
      if (alive.current) setError(e.message)
    } finally {
      pendingIssue.current = false
      if (alive.current) setBusy('')
    }
  }, [rpc])

  const revoke = useCallback(async grantId => {
    setBusy('revoke:' + grantId)
    setError('')
    try {
      await rpc('revoke', { grantId })
      if (alive.current) {
        setConfirmRevoke('')
        await refresh()
      }
    } catch (e) {
      if (alive.current) setError(e.message)
    } finally {
      if (alive.current) setBusy('')
    }
  }, [refresh, rpc])

  const pairBoard = useCallback(async event => {
    event.preventDefault()
    if (!codeValid || busy) return
    pendingPair.current = true
    setBusy('pair')
    setError('')
    setPairedBoard(null)
    setPaired(null)
    setInvitation(null)
    try {
      const value = await rpc('pair-code', { code: rawCode })
      if (alive.current) {
        const at = Date.now()
        setNow(at)
        setPairedBoard({ ...value, issuedAt: at })
        setPassportOpen(true)
      }
    } catch (e) {
      if (alive.current) setError(e.message)
    } finally {
      pendingPair.current = false
      if (alive.current) setBusy('')
    }
  }, [busy, codeValid, rawCode, rpc])

  const updateCode = value => {
    const raw = value.toUpperCase().replace(/[^0-9A-HJKMNP-TV-Z]/g, '').slice(0, 8)
    setCode(raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw)
    if (error) setError('')
  }

  const resetPassport = () => {
    setPairedBoard(null)
    setPaired(null)
    setCode('')
    setError('')
    setPassportOpen(true)
  }

  useEffect(() => {
    if (!fresh || !state?.configured || issued.current || paired || full) return
    issued.current = true
    void issue()
  }, [fresh, full, issue, paired, state?.configured])

  useEffect(() => {
    const current = state?.invitation
    if (!current) return
    if (invitation && current.id === invitation.invitationId) {
      if (current.state === 'completed') {
        setInvitation(null)
        setPaired({ kind: 'phone' })
        setConfirmRevoke('')
      } else if ((current.state === 'canceled' || current.state === 'revoked') && invitation.expiresAt > Date.now()) {
        setInvitation(null)
        setError('INVITATION_CANCELED')
      }
    }
    if (pairedBoard && current.id === pairedBoard.invitationId && current.state === 'completed') {
      setPairedBoard(null)
      setPaired({ kind: 'passport' })
      setPassportOpen(true)
    }
  }, [invitation, pairedBoard, state?.invitation])

  let body
  if (!state) {
    body = h(React.Fragment, null,
      h(StatusRow, { status }),
      actionError && h('div', { className: 'dshr-alert', role: 'alert' }, h(AlertIcon, { size: 13 }), h('span', null, errorText(actionError))),
      statusError ? h(ErrorBlock, { message: errorText(statusError), onRetry: refresh }) : h(LoadingBlock))
  } else if (!state.configured) {
    body = h(React.Fragment, null,
      h(StatusRow, { status }),
      h(SetupBlock, { onRefresh: refresh }))
  } else {
    body = h(React.Fragment, null,
      h(StatusRow, { status }),
      state.pendingRevocations > 0 && h('div', { className: 'dshr-notice', role: 'status' },
        h(AlertIcon, { size: 12 }),
        h('span', null, '本机已停止访问，云端撤销等待同步。')),
      actionError && h('div', { className: 'dshr-alert', role: 'alert' },
        h(AlertIcon, { size: 13 }),
        h('span', null, errorText(actionError))),
      h(QrSection, {
        invitation,
        busy,
        paired,
        full,
        blocked,
        pending: !fresh,
        online: state.state === 'online',
        onIssue: issue,
        onRefresh: refresh,
        expired,
        remaining,
        progress,
      }),
      h(DeviceSection, {
        devices: activeDevices,
        busy,
        confirmRevoke,
        onAskRevoke: setConfirmRevoke,
        onCancelRevoke: () => setConfirmRevoke(''),
        onRevoke: revoke,
      }),
      h(PassportSection, {
        open: passportOpen,
        onToggle: () => setPassportOpen(value => !value),
        code,
        onCode: updateCode,
        codeValid,
        busy,
        pairedBoard,
        boardExpired,
        boardRemaining,
        boardState,
        paired,
        onSubmit: pairBoard,
        onReset: resetPassport,
      }))
  }

  return h('div', { className: 'dshr-content' },
    h('header', { className: 'dshr-head' },
      h('div', { className: 'dshr-head-icon' }, h(PhoneIcon, { size: 18 })),
      h('div', { className: 'dshr-head-copy' },
        h(Dialog.Title, { className: 'dshr-title' }, '连接手机'),
        h(Dialog.Description, { className: 'dshr-subtitle' }, '用 Eva App 扫码，把这台电脑连接到手机')),
      h(Dialog.Close, { asChild: true },
        h('button', { type: 'button', className: 'dshr-close', 'aria-label': '关闭' }, h(CloseIcon, { size: 16 })))),
    h('div', { className: 'dshr-body' }, body),
    h('footer', { className: 'dshr-foot' },
      h('span', { className: 'dshr-privacy' }, h(LockIcon, { size: 11 }), '配对后可随时取消'),
      h(Dialog.Close, { asChild: true },
        h('button', { type: 'button', className: 'dshr-primary' }, '完成'))))
}

const css = String.raw`.dshr-dialog,.dshr-dialog *{box-sizing:border-box}.dshr-nav-icon{position:relative;display:inline-flex;width:16px;height:16px}.dshr-entry-dot{position:absolute;top:-2px;right:-2px;width:6px;height:6px;border-radius:50%;corner-shape:round}.dshr-dot-ok{background:var(--dsw-alias-state-success-primary)}.dshr-dot-warn{background:var(--dsw-alias-state-warn-primary)}.dshr-dot-danger{background:var(--dsw-alias-state-error-primary)}.dshr-dot-muted{background:var(--dsw-alias-label-tertiary)}.dshr-overlay{position:fixed;inset:0;z-index:1100;background:var(--sdsh-scrim,var(--dsw-alias-bg-mask-1,rgba(0,0,0,.4)));-webkit-backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));animation:dshr-fade 250ms cubic-bezier(.16,1,.3,1)}.dshr-dialog{position:fixed;left:50%;top:50%;z-index:1101;transform:translate(-50%,-50%);display:flex;flex-direction:column;width:min(468px,calc(100vw - 32px));max-height:min(88vh,760px);border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:var(--sdsh-float-shadow,var(--dsw-elevation-prominent,0 12px 32px rgba(0,0,0,.18)));overflow:hidden;animation:dshr-pop 250ms cubic-bezier(.16,1,.3,1);--dshr-surface-2:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-layer-1))}.dshr-content{display:flex;flex-direction:column;flex:1;min-height:0}.dshr-head{display:flex;align-items:flex-start;gap:12px;flex:none;padding:20px 20px 14px}.dshr-head-icon{display:grid;place-items:center;width:38px;height:38px;flex:none;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dshr-surface-2);color:var(--dsw-alias-label-primary)}.dshr-head-copy{flex:1;min-width:0;padding-top:1px}.dshr-title{margin:0;font-size:16px;font-weight:600;line-height:1.35;letter-spacing:-.012em}.dshr-subtitle{margin:3px 0 0;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.5}.dshr-close{display:grid;place-items:center;width:30px;height:30px;margin:-2px -4px 0 0;flex:none;padding:0;border:0;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}.dshr-close:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshr-body{flex:1;min-height:0;overflow:auto;padding:0 20px 18px;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--dsh-scrollbar-thumb,var(--dsw-alias-scrollbar-bg-l2,#00000033)) transparent}.dshr-status{display:flex;align-items:center;gap:8px;min-height:34px;margin-bottom:16px;padding:7px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);font-size:12px;color:var(--dsw-alias-label-secondary)}.dshr-status-dot{width:7px;height:7px;flex:none;border-radius:50%}.dshr-status-label{flex:1;min-width:0;line-height:1.45;color:var(--dsw-alias-label-primary);font-weight:500}.dshr-status-danger .dshr-status-label{color:var(--dsw-alias-state-error-primary)}.dshr-status-warn .dshr-status-label{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-label-primary))}.dshr-status-right{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap}.dshr-notice{display:flex;align-items:flex-start;gap:6px;margin:-6px 0 14px;color:var(--dsw-alias-state-warn-label,var(--dsw-alias-label-secondary));font-size:10.5px;line-height:1.5}.dshr-notice svg{flex:none;margin-top:1px}.dshr-alert{display:flex;align-items:flex-start;gap:7px;margin-bottom:14px;padding:9px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,transparent);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,transparent);color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:1.5}.dshr-alert svg{flex:none;margin-top:1px}.dshr-section{margin-top:20px}.dshr-body>section:first-of-type{margin-top:0}.dshr-section-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 9px}.dshr-section-title{margin:0;font-size:12px;font-weight:600;letter-spacing:.01em}.dshr-section-hint{color:var(--dsw-alias-label-tertiary);font-size:10.5px}.dshr-setup{padding:28px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);text-align:center}.dshr-setup-icon{display:grid;place-items:center;width:44px;height:44px;margin:0 auto 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}.dshr-setup h3{margin:0 0 6px;font-size:13.5px;font-weight:600}.dshr-setup p{max-width:300px;margin:0 auto 14px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.dshr-loading{display:grid;place-items:center;gap:10px;padding:40px 0;color:var(--dsw-alias-label-secondary);font-size:12px}.dshr-loading p{margin:0}.dshr-spinner{display:inline-block;width:16px;height:16px;border:2px solid color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);border-top-color:var(--dsw-alias-label-primary);border-radius:50%;animation:dshr-spin .8s linear infinite}.dshr-qr-card{padding:16px 16px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);text-align:center}.dshr-qr-loading,.dshr-qr-empty{display:grid;place-items:center;gap:10px;min-height:196px}.dshr-qr-empty p{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.dshr-qr-empty .dshr-muted{color:var(--dsw-alias-label-tertiary);font-size:11px}.dshr-qr-wrap{position:relative;display:inline-grid;place-items:center}.dshr-qr-frame{display:grid;place-items:center;width:196px;height:196px;padding:10px;border-radius:8px;background:#fff;box-shadow:0 0 0 1px #0f11150e}.dshr-qr-frame svg{display:block;width:176px;height:176px}.dshr-qr-wrap-expired .dshr-qr-frame{opacity:.16;filter:grayscale(1)}.dshr-qr-expired{position:absolute;padding:5px 9px;border:1px solid #0f11150f;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:#fff;color:#18202b;font-size:11px;font-weight:500;white-space:nowrap;box-shadow:0 1px 4px #0000001f}.dshr-qr-meta{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:11px;color:var(--dsw-alias-label-secondary);font-size:11px}.dshr-qr-time{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;font-weight:500}.dshr-progress{width:120px;height:2px;overflow:hidden;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.dshr-progress i{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-label-primary);opacity:.72;transition:width .35s linear}.dshr-qr-action{display:flex;justify-content:center;margin-top:12px}.dshr-qr-notice{display:grid;place-items:center;gap:8px;min-height:0;padding:24px 16px}.dshr-qr-notice p{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.dshr-qr-notice .dshr-muted{color:var(--dsw-alias-label-tertiary);font-size:11px}.dshr-qr-notice .dshr-secondary{margin-top:2px}.dshr-link-btn{padding:3px 4px;border:0;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;font-weight:500;white-space:nowrap;text-decoration:underline;text-underline-offset:3px;text-decoration-color:color-mix(in srgb,var(--dsw-alias-label-primary) 28%,transparent);cursor:pointer}.dshr-link-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshr-link-btn:disabled{opacity:.45;cursor:default}.dshr-link-danger{color:var(--dsw-alias-label-secondary);font-weight:500;text-decoration:none}.dshr-link-danger:hover{background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary)}.dshr-steps{display:flex;align-items:center;justify-content:center;gap:7px;margin-top:11px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5;flex-wrap:wrap}.dshr-steps>span{display:inline-flex;align-items:center;white-space:nowrap}.dshr-steps b{display:inline-grid;place-items:center;width:15px;height:15px;margin-right:4px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary);font-size:9px;font-weight:600}.dshr-step-sep{width:3px;height:3px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}.dshr-paired{padding:22px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);text-align:center}.dshr-paired-compact{padding:16px;text-align:left}.dshr-paired-icon{display:grid;place-items:center;width:44px;height:44px;margin:0 auto 10px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-secondary,var(--dsw-alias-state-success-primary))}.dshr-paired-compact .dshr-paired-icon{margin:0 0 8px}.dshr-paired h4{margin:0 0 4px;font-size:14px;font-weight:600}.dshr-paired p{margin:0 0 14px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.dshr-paired-compact p{margin-bottom:10px}.dshr-devices{border:1px solid var(--dsw-alias-border-l1);border-radius:12px;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}.dshr-device-group+.dshr-device-group{border-top:1px solid var(--dsw-alias-border-l1)}.dshr-device{display:flex;align-items:center;gap:10px;min-height:54px;padding:9px 12px}.dshr-device-icon{display:grid;place-items:center;width:30px;height:30px;flex:none;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dshr-surface-2);color:var(--dsw-alias-label-secondary)}.dshr-device-copy{flex:1;min-width:0}.dshr-device-name{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-primary);font-size:12.5px;font-weight:500;line-height:1.4}.dshr-device-id{margin-top:1px;color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:.02em}.dshr-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:999px;font-size:9.5px;font-weight:500;line-height:1.4}.dshr-pill::before{content:"";width:4px;height:4px;border-radius:50%;background:currentColor}.dshr-pill-online{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);color:var(--dsw-alias-state-success-secondary,var(--dsw-alias-state-success-primary))}.dshr-pill-offline{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary)}.dshr-device-confirm{display:flex;align-items:center;gap:8px;padding:0 12px 10px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5;flex-wrap:wrap}.dshr-device-confirm span{flex:1;min-width:100px}.dshr-device-empty{padding:20px 16px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:1.6;text-align:center}.dshr-device-empty svg{margin-bottom:6px;opacity:.7}.dshr-device-empty p{margin:0}.dshr-passport-section{margin-top:14px}.dshr-accordion{display:flex;align-items:center;gap:9px;width:100%;min-height:44px;margin-top:14px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;text-align:left;cursor:pointer}.dshr-accordion:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshr-accordion-sub{color:var(--dsw-alias-label-tertiary);font-size:10.5px;font-weight:400}.dshr-chevron{margin-left:auto;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}.dshr-chevron-open{transform:rotate(90deg)}.dshr-passport{display:flex;flex-direction:column;gap:10px;padding-top:10px;scroll-margin-block:8px}.dshr-help{margin:0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.6}.dshr-code-form{display:flex;flex-direction:column;gap:8px}.dshr-code-label{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500}.dshr-code{box-sizing:border-box;appearance:none;width:100%;height:44px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:19px;letter-spacing:.16em;text-align:center}.dshr-code::placeholder{color:var(--dsw-alias-label-tertiary);letter-spacing:.08em}.dshr-code:disabled{opacity:.55}.dshr-code[aria-invalid=true]{border-color:var(--dsw-alias-state-error-primary)}.dshr-primary{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 24px;border:0;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:var(--sdsh-primary-fill,var(--dsw-alias-button-primary-fill));color:var(--sdsh-on-primary,var(--dsw-alias-label-primary-inverted));font:inherit;font-size:12px;font-weight:500;cursor:pointer}.dshr-primary:hover{background:var(--sdsh-primary-hover,var(--dsw-alias-button-primary-hover))}.dshr-primary,.dshr-secondary{font-size:13px;transition:background-color 150ms,box-shadow 80ms cubic-bezier(.16,1,.3,1)}.dshr-primary:active:not(:disabled){background:var(--sdsh-primary-pressed,var(--dsw-alias-button-primary-hover));box-shadow:inset 0 0 0 1px var(--dsw-alias-bg-layer-1)}.dshr-secondary:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active,var(--dsw-alias-interactive-bg-hover))}.dshr-primary:disabled{opacity:.45;cursor:default}.dshr-secondary{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 24px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer}.dshr-secondary:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshr-secondary:disabled{opacity:.45;cursor:default}.dshr-full{width:100%}.dshr-check-card{margin-top:2px;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);text-align:center;scroll-margin-block:6px}.dshr-check-label{color:var(--dsw-alias-label-secondary);font-size:10.5px}.dshr-check-code{margin:6px 0;color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:24px;font-weight:600;letter-spacing:.12em}.dshr-check-host{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:1.5;word-break:break-all}.dshr-check-note{margin:8px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.55}.dshr-check-time{margin-top:6px;color:var(--dsw-alias-label-tertiary);font-size:10.5px}.dshr-check-warn{padding:10px;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,transparent);color:var(--dsw-alias-state-warn-label,var(--dsw-alias-label-secondary));font-size:11px;line-height:1.55;scroll-margin-block:6px}.dshr-check-warn .dshr-link-btn{margin-left:6px;color:inherit}.dshr-foot{display:flex;align-items:center;gap:12px;flex:none;padding:12px 20px;border-top:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,transparent)}.dshr-privacy{display:flex;align-items:center;gap:5px;color:var(--dsw-alias-label-tertiary);font-size:10.5px}.dshr-foot .dshr-primary{margin-left:auto}.dshr-close:focus-visible,.dshr-primary:focus-visible,.dshr-secondary:focus-visible,.dshr-link-btn:focus-visible,.dshr-accordion:focus-visible,.dshr-code:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.dshr-code:focus-visible{outline-offset:1px}.dshr-dialog:focus-visible{outline:none}@keyframes dshr-fade{from{opacity:0}}@keyframes dshr-pop{from{opacity:0;transform:translate(-50%,-50%) translateY(8px) scale(.96)}}@keyframes dshr-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.dshr-overlay,.dshr-dialog,.dshr-spinner{animation:none}}@media (max-width:420px){.dshr-head{padding:16px 16px 12px}.dshr-body{padding:0 16px 16px}.dshr-foot{padding:10px 16px}.dshr-qr-frame{width:180px;height:180px}.dshr-qr-frame svg{width:160px;height:160px}.dshr-steps{font-size:10px;gap:5px}}@media (max-width:380px){.dshr-status-right{display:none}}`

export const inject = ['slots', 'connection']

export function apply(ctx) {
  const rpc = async (endpoint, payload) => {
    const result = await ctx.connection.rpc.call('/dsh-remote', endpoint, payload, AbortSignal.timeout(30000))
    if (!result.ok) throw Error(result.error?.code ?? 'SERVICE_UNAVAILABLE')
    return result.value
  }
  ctx.effect(() => {
    const style = document.createElement('style')
    style.dataset.plugin = 'dsh-remote'
    style.textContent = css
    document.head.append(style)
    return () => style.remove()
  })
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'dsh-remote', order: 900, label: '连接手机' },
    () => h(RemoteDialog, { rpc })))
  ctx.inject(['assistantApps'], scope => {
    scope.effect(() => scope.assistantApps.register({ id: 'dsh-remote', label: '连接手机', order: 90, icon: create => create(NavIcon), select: () => dialogOpen.set(true) }))
  })
}
