import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Slider } from 'radix-ui'
import { Menu } from 'radix-ui/internal'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowExpand01Icon, ArrowRight01Icon, BubbleChatIcon, MoreHorizontalIcon, PodcastIcon, RefreshIcon, Tick02Icon, UserCircleIcon, VolumeMute01Icon } from '@hugeicons/core-free-icons'
import { SKINS, skinOf } from '../visual/skins.js'
import { CallButton } from './controls.js'
import { useCollisionPadding } from './safe-area.js'
import { FloatSurface, Tip, TipProvider, useFloatClass, useFloatContainer } from './tooltip.js'
import { phaseLabel, voiceBusy, voiceLevel, voicePhase } from './voice-phase.js'

const h = React.createElement
const MIN_SCALE = .5, MAX_SCALE = 2
const icon = value => h(HugeiconsIcon, { icon: value, size: 15, 'aria-hidden': true, className: 'dsh-call-menu-icon' })

export function clampCharacterScale(value) {
  return Math.round(Math.max(MIN_SCALE, Math.min(MAX_SCALE, value)) * 100) / 100
}

// The microphones of this machine, kept between openings of the menu: it opens with
// the last list at once and reads again behind it. One read serves everyone who asks
// while it is on its way.
const devices = { list: null, error: '', reading: null, listeners: new Set() }
function readDevices(client) {
  devices.reading ??= client.inputDevices()
    .then(list => { devices.list = list; devices.error = '' }, () => { devices.error = '读不到这台电脑的麦克风' })
    .finally(() => { devices.reading = null; for (const listener of devices.listeners) listener() })
}
const watchDevices = listener => { devices.listeners.add(listener); return () => devices.listeners.delete(listener) }
const deviceList = () => devices.list, deviceError = () => devices.error

// One highlight for all the rows of a menu. It slides to the row under the pointer
// (the nearest one over a gap or a separator) and to the focused row with the
// keyboard, and rests on the row whose submenu is open.
function useRowHighlight() {
  const bar = useRef(null)
  const move = row => {
    const node = bar.current
    if (!node) return
    if (!row) { node.dataset.on = 'false'; return }
    const place = () => { node.style.transform = `translateY(${row.offsetTop}px)`; node.style.height = row.offsetHeight + 'px' }
    // The first placement has nowhere to slide from: it lands before the transition is back.
    if (node.dataset.on === 'true') place()
    else { node.style.transition = 'none'; place(); node.getBoundingClientRect(); node.style.transition = '' }
    node.dataset.on = 'true'
  }
  // Submenus are portaled, so every row inside a list is its own.
  const rows = list => [...list.querySelectorAll('[data-row]:not([data-disabled])')]
  return {
    bar,
    list: {
      onPointerMove: event => {
        let nearest = null, distance = Infinity
        for (const row of rows(event.currentTarget)) {
          const box = row.getBoundingClientRect(), gap = Math.max(box.top - event.clientY, event.clientY - box.bottom, 0)
          if (gap < distance) { nearest = row; distance = gap }
        }
        move(nearest)
      },
      onPointerLeave: event => move(event.currentTarget.querySelector('[data-row][data-state=open]')),
      onFocus: event => move(event.target.closest('[data-row]')),
    },
  }
}

// The portal mounts its child through a ref and waits on it for the closing animation.
const MenuList = React.forwardRef(function MenuList({ Content, className = '', children, ...props }, ref) {
  const highlight = useRowHighlight(), collisionPadding = useCollisionPadding(), surface = useFloatClass('dsh-call-menu ' + className)
  return h(Content, { ref, ...surface, collisionPadding, ...highlight.list, ...props },
    h('div', { ref: highlight.bar, className: 'dsh-call-menu-highlight', 'aria-hidden': true }), children)
})

// Menus float where their surface floats things: the page, or the scene they belong to.
function MenuPortal({ children }) {
  return h(Menu.Portal, { container: useFloatContainer() }, children)
}

const row = { 'data-row': '', className: 'dsh-call-menu-row' }

// A submenu that keeps its own open state; `onOpen` runs each time it opens.
function SubMenu({ onOpen, children }) {
  const [open, setOpen] = useState(false)
  return h(Menu.Sub, { open, onOpenChange: next => { setOpen(next); if (next) onOpen?.() } }, children)
}
const mark = () => h(Menu.ItemIndicator, { className: 'dsh-call-menu-mark' }, icon(Tick02Icon))

function DeviceMenu({ state, client }) {
  const list = useSyncExternalStore(watchDevices, deviceList, deviceList), error = useSyncExternalStore(watchDevices, deviceError, deviceError)
  const [failure, setFailure] = useState('')
  const run = action => { setFailure(''); action().catch(problem => setFailure(problem.message)) }
  const level = state.phase === 'active' && !state.micOff ? Math.min(1, (state.localLevel || 0) * 5) : 0
  return h(SubMenu, { onOpen: () => readDevices(client) },
    h(Menu.SubTrigger, row, icon(PodcastIcon), h('span', { className: 'dsh-call-menu-name' }, '输入设备'), icon(ArrowRight01Icon)),
    h(MenuPortal, null, h(MenuList, { Content: Menu.SubContent, className: 'dsh-call-menu-devices', sideOffset: 6, alignOffset: -5 },
      h(Menu.RadioGroup, { className: 'dsh-call-menu-group', value: state.microphoneId || '', onValueChange: deviceId => run(() => client.selectMicrophone(deviceId)) },
        h(Menu.RadioItem, { ...row, value: '', onSelect: event => event.preventDefault() }, h('span', { className: 'dsh-call-menu-name' }, '系统默认'), mark()),
        list
          ? list.map((device, index) => h(Menu.RadioItem, { ...row, key: device.deviceId, value: device.deviceId, onSelect: event => event.preventDefault() }, h('span', { className: 'dsh-call-menu-name' }, device.label || `麦克风 ${index + 1}`), mark()))
          : !error && [0, 1].map(index => h('div', { key: index, className: 'dsh-call-menu-skeleton', 'aria-hidden': true }))),
      h('div', { className: 'dsh-call-menu-meter', role: 'meter', 'aria-label': '输入音量', 'aria-valuemin': 0, 'aria-valuemax': 1, 'aria-valuenow': Number(level.toFixed(2)) }, h('span', { style: { transform: `scaleX(${level})` } })),
      (failure || error || state.inputWarning) && h('p', { className: 'dsh-call-menu-note', role: failure || error ? 'alert' : 'status' }, failure || error || state.inputWarning),
      state.phase === 'active' && h(Menu.Item, { ...row, onSelect: event => { event.preventDefault(); run(() => client.resumeAudio()) } }, icon(RefreshIcon), h('span', { className: 'dsh-call-menu-name' }, '重新连接')))))
}

function LookMenu({ model, onModel, assetBase }) {
  return h(SubMenu, null,
    h(Menu.SubTrigger, row, icon(UserCircleIcon), h('span', { className: 'dsh-call-menu-name' }, '人物形象'), icon(ArrowRight01Icon)),
    h(MenuPortal, null, h(MenuList, { Content: Menu.SubContent, sideOffset: 6, alignOffset: -5 },
      h(Menu.RadioGroup, { className: 'dsh-call-menu-group', value: skinOf(model).id, onValueChange: onModel },
        SKINS.map(entry => h(Menu.RadioItem, { ...row, key: entry.id, value: entry.id, onSelect: event => event.preventDefault() },
          h('img', { className: 'dsh-call-menu-look', alt: '', src: assetBase + entry.preview }),
          h('span', { className: 'dsh-call-menu-name' }, entry.name), mark()))))))
}

// `minScale` and `maxScale` are the surface's own range; the floating assistant's is the default.
function ScaleRow({ scale, onScale, minScale = MIN_SCALE, maxScale = MAX_SCALE }) {
  const clamp = value => Math.round(Math.max(minScale, Math.min(maxScale, value)) * 100) / 100
  const percent = Math.round(clamp(scale) * 100)
  return h('div', { className: 'dsh-call-menu-row dsh-call-menu-scale' }, icon(ArrowExpand01Icon), h('span', { className: 'dsh-call-menu-name' }, '人物大小'),
    h(Slider.Root, { className: 'dsh-call-slider', min: minScale * 100, max: maxScale * 100, step: 5, value: [percent], onValueChange: ([value]) => onScale(clamp(value / 100)) },
      h(Slider.Track, { className: 'dsh-call-slider-track' }, h(Slider.Range, { className: 'dsh-call-slider-range' })),
      h(Slider.Thumb, { className: 'dsh-call-slider-thumb', 'aria-label': '人物大小', 'aria-valuetext': percent + '%' })),
    h('span', { className: 'dsh-call-menu-value' }, percent + '%'))
}

// The rows of the menu every surface of the assistant opens: what the voice itself
// offers (mute, microphone, look, size), then the surface's own commands. `entries` are
// `{ id, label, icon, onSelect, danger, checked }`: one with `checked` is a switch, and
// the danger ones come last.
function MenuRows({ state, client, look, entries, assetBase, mute = true }) {
  const active = state.phase === 'active'
  const busy = voiceBusy(state)
  const plain = entries.filter(entry => !entry.danger), danger = entries.filter(entry => entry.danger)
  const command = entry => (entry.checked === undefined
    ? h(Menu.Item, { ...row, key: entry.id, 'data-danger': entry.danger || undefined, onSelect: entry.onSelect }, icon(entry.icon), h('span', { className: 'dsh-call-menu-name' }, entry.label))
    : h(Menu.CheckboxItem, { ...row, key: entry.id, checked: entry.checked, onCheckedChange: entry.onSelect, onSelect: event => event.preventDefault() }, icon(entry.icon), h('span', { className: 'dsh-call-menu-name' }, entry.label), mark()))
  return h(React.Fragment, null,
    mute && h(Menu.CheckboxItem, { ...row, checked: state.muted === true, disabled: !active || busy, onCheckedChange: () => client.mute(), onSelect: event => event.preventDefault() }, icon(VolumeMute01Icon), h('span', { className: 'dsh-call-menu-name' }, '静音播报'), mark()),
    h(DeviceMenu, { state, client }),
    h(LookMenu, { ...look, assetBase }),
    h(ScaleRow, look),
    plain.length > 0 && h(Menu.Separator, { className: 'dsh-call-menu-separator' }),
    plain.map(command),
    danger.length > 0 && h(Menu.Separator, { className: 'dsh-call-menu-separator' }),
    danger.map(command))
}

// The floating assistant's controls: a capsule with what is used all the time (listen,
// microphone) and one menu for the rest. `menuOpen` is
// controlled, so a right click on the character opens the same menu. The menu opens
// beside the character, `clearance` pixels from the capsule, so the character stays in
// view while its look and size are changed; where it opened it stays until it closes.
export function CallCapsule({ state, client, menuOpen, onMenuOpenChange, look, clearance = 10, entries = [], actions = null, assetBase = '/dsh-call-visual/assets/' }) {
  const opened = useRef(clearance), trigger = useRef(null)
  if (!menuOpen) opened.current = clearance
  const autoListen = state.autoListen === true
  const active = state.phase === 'active', started = state.phase !== 'idle'
  const listening = active && state.attention === 'listening'
  const busy = voiceBusy(state)
  const warm = useCallback(() => readDevices(client), [client])
  useEffect(() => { if (menuOpen) warm() }, [menuOpen, warm])
  // The menu hangs on the whole capsule, so it clears the capsule and the character on either side.
  return h(TipProvider, null, h(Menu.Root, { open: menuOpen, onOpenChange: onMenuOpenChange, modal: false },
    h(Menu.Anchor, { asChild: true }, h('div', { className: 'dsh-call-controls dsh-call-capsule', 'data-menu': menuOpen ? 'open' : 'closed', role: 'group', 'aria-label': '语音控制' },
      !autoListen && h(CallButton, { label: started ? active ? '结束通话' : '取消连接' : '开始通话', kind: started ? 'close' : 'voice', className: started ? 'dsh-call-end' : '', disabled: state.phase === 'stopping' || state.connectionUnavailable, onClick: () => started ? client.stop() : client.start('conversation') }),
      (autoListen || started) && h(React.Fragment, null,
        h(CallButton, { label: listening ? '进入连续对话' : active ? '回到聆听模式' : '重试本地聆听', title: listening ? state.micOff ? '聆听已暂停，打开麦克风后可唤醒' : '说唤醒词或点这里，进入连续对话' : undefined, kind: 'listen', pressed: listening, disabled: busy, onClick: () => active ? client.setAttention(listening ? 'conversation' : 'listening') : client.start('listening') }),
        h(CallButton, { label: state.micOff ? '启用麦克风' : '禁用麦克风输入', kind: state.micOff ? 'micOff' : 'mic', pressed: active && state.micOff, disabled: !active || busy, onClick: () => client.mic() })),
      actions,
      h(CallButton, { ref: trigger, label: '更多', tipOff: menuOpen, 'aria-haspopup': 'menu', 'aria-expanded': menuOpen, onPointerEnter: warm, onClick: () => onMenuOpenChange(!menuOpen) }, h(HugeiconsIcon, { icon: MoreHorizontalIcon, size: 14, 'aria-hidden': true })))),
      h(MenuPortal, null, h(MenuList, { Content: Menu.Content, side: 'right', align: 'end', sideOffset: opened.current, onCloseAutoFocus: event => event.preventDefault(),
        // The button that opened the menu closes it with its own click.
        onPointerDownOutside: event => { if (trigger.current?.contains(event.target)) event.preventDefault() } },
        h(MenuRows, { state, client, look, entries, assetBase })))))
}

// The two dock icons that show what is happening: the microphone fills with the level
// it hears, and the voice is four bars that move while the assistant speaks. A line
// crosses either when it is off.
const micIcon = () => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true },
  h('g', { className: 'dsh-call-rail-well' }, h('rect', { className: 'dsh-call-rail-level', x: 9, y: 3, width: 6, height: 11 })),
  h('rect', { x: 9, y: 3, width: 6, height: 11, rx: 3 }), h('path', { d: 'M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21' }),
  h('path', { className: 'dsh-call-rail-slash', d: 'M4 4l16 16' }))
const voiceIcon = () => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true },
  ...['M6 8v8', 'M10 5v14', 'M14 7v10', 'M18 9v6'].map(d => h('path', { key: d, className: 'dsh-call-rail-bar', d })),
  h('path', { className: 'dsh-call-rail-slash', d: 'M4 4l16 16' }))

const DockButton = React.forwardRef(function DockButton({ label, tipOff = false, off, pressed, children, ...props }, ref) {
  return h(Tip, { text: label, off: tipOff }, h('button', { ref, type: 'button', className: 'dsh-call-rail-button', 'aria-label': label, 'aria-pressed': pressed, 'data-off': off || undefined, ...props }, children))
})

// The immersive scene's controls, one row under the character: microphone, voice, what
// the assistant is doing (pressing it moves between waiting for the wake word and
// talking), the chat, and the same menu the floating capsule opens. `surface` is the
// scene's look and the element its menus and tips float in (tooltip.js FloatSurface).
export function CallDock({ surface = null, ...props }) {
  return h(FloatSurface.Provider, { value: surface }, h(Dock, props))
}

function Dock({ state, client, look, entries = [], chatOpen, onChat, chatId, assetBase = '/dsh-call-visual/assets/' }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const trigger = useRef(null)
  const phase = voicePhase(state), active = state.phase === 'active'
  const busy = voiceBusy(state)
  const warm = useCallback(() => readDevices(client), [client])
  useEffect(() => { if (menuOpen) warm() }, [menuOpen, warm])
  const turn = phase === 'off' ? ['开始通话', () => client.start('conversation')] : phase === 'standby' ? ['进入连续对话', () => client.setAttention('conversation')] : ['回到聆听模式', () => client.setAttention('listening')]
  return h(TipProvider, null, h('div', { className: 'dsh-call-rail', 'data-phase': phase, role: 'group', 'aria-label': '语音控制', style: { '--call-level': voiceLevel(state) } },
    h(DockButton, { label: state.micOff ? '启用麦克风' : '禁用麦克风输入', off: state.micOff, pressed: active && state.micOff, disabled: !active || busy, onClick: () => client.mic() }, micIcon()),
    h(DockButton, { label: state.muted ? '取消静音' : '静音助理声音', off: state.muted, pressed: active && state.muted, disabled: !active || busy, onClick: () => client.mute() }, voiceIcon()),
    h(Tip, { text: turn[0] }, h('button', { type: 'button', className: 'dsh-call-rail-state', 'aria-label': turn[0], disabled: busy, onClick: turn[1] },
      h('i', { className: 'dsh-call-rail-dot', 'aria-hidden': true }), h('span', { role: 'status' }, phaseLabel(state)))),
    h('i', { className: 'dsh-call-rail-rule', 'aria-hidden': true }),
    h(DockButton, { label: chatOpen ? '收起聊天' : '打开聊天', pressed: chatOpen, 'aria-expanded': chatOpen, 'aria-controls': chatOpen ? chatId : undefined, onClick: onChat }, h(HugeiconsIcon, { icon: BubbleChatIcon, size: 20, 'aria-hidden': true })),
    h(Menu.Root, { open: menuOpen, onOpenChange: setMenuOpen, modal: false },
      h(Menu.Anchor, { asChild: true }, h(DockButton, { ref: trigger, label: '更多', tipOff: menuOpen, pressed: menuOpen, 'aria-haspopup': 'menu', 'aria-expanded': menuOpen, onPointerEnter: warm, onClick: () => setMenuOpen(!menuOpen) }, h(HugeiconsIcon, { icon: MoreHorizontalIcon, size: 20, 'aria-hidden': true }))),
      // The menu opens away from the middle of the scene, where the character stands.
      h(MenuPortal, null, h(MenuList, { Content: Menu.Content, side: 'top', align: 'start', alignOffset: -6, sideOffset: 14, onCloseAutoFocus: event => event.preventDefault(),
        onPointerDownOutside: event => { if (trigger.current?.contains(event.target)) event.preventDefault() } },
        h(MenuRows, { state, client, look, entries, assetBase, mute: false }))))))
}
