// Package-local accessible UI primitives over Radix UI, U-113 DecodedImage,
// custom VideoPlayer (no browser controls), U-108 error components, and bottom Toast.
import * as React from 'react'
import { Select, Switch, Tooltip } from 'radix-ui'
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  PauseGlyph,
  PlayGlyph,
  SpinnerIcon,
  VolumeOffGlyph,
  VolumeOnGlyph,
} from './icons.js'

const h = React.createElement
const { useEffect, useMemo, useRef, useState } = React

export const PortalContainer = React.createContext(null)
export const usePortalContainer = () => React.useContext(PortalContainer)

// Busy buttons remain focusable via aria-disabled/aria-busy (KB-168: native disabled drops focus to body).
export const Button = React.forwardRef(function Button(
  { variant = 'secondary', size = 'md', busy = false, disabled = false, className = '', children, onClick, ...props },
  ref,
) {
  return h('button', {
    ref,
    type: 'button',
    ...props,
    className: `wa-button ${className}`.trim(),
    'data-variant': variant,
    'data-size': size,
    disabled: disabled && !busy,
    'aria-disabled': busy || undefined,
    'aria-busy': busy || undefined,
    onClick: busy ? undefined : onClick,
  },
  h('span', { className: 'wa-button-label' }, children),
  busy ? h('span', { className: 'wa-button-spinner', 'aria-hidden': true }, h(SpinnerIcon, { className: 'wa-spin' })) : null)
})

// One line of visible text; its tooltip repeats it only while an ellipsis cuts it off (DESIGN.md §6.6).
export function ClippedText({ className, text }) {
  const container = usePortalContainer()
  const line = React.useRef(null)
  const [open, setOpen] = React.useState(false)
  return h(Tooltip.Root, { open, onOpenChange: next => setOpen(next && line.current.scrollWidth > line.current.clientWidth) },
    h(Tooltip.Trigger, { asChild: true }, h('span', { ref: line, className }, text)),
    h(Tooltip.Portal, { container },
      h(Tooltip.Content, { className: 'wa-tooltip', side: 'top', sideOffset: 6, collisionPadding: 8 }, text)))
}

// Focus given back by a closing dialog or menu comes from no other control. It shows no label: the pointer is elsewhere.
const onFocus = event => { if (!event.relatedTarget) event.preventDefault() }

// Icon-only button with required Radix Tooltip (DESIGN.md §6.6, U-029).
export const IconButton = React.forwardRef(function IconButton(
  { label, keys, children, className = '', size = 'md', busy = false, disabled = false, side = 'top', onClick, ...props },
  ref,
) {
  const container = usePortalContainer()
  return h(Tooltip.Root, null,
    h(Tooltip.Trigger, { asChild: true, onFocus }, h('button', {
      ref,
      type: 'button',
      className: `wa-icon-button ${className}`.trim(),
      'data-size': size,
      'aria-label': label,
      disabled: disabled && !busy,
      'aria-disabled': busy || undefined,
      'aria-busy': busy || undefined,
      onClick: busy ? undefined : onClick,
      ...props,
    }, busy ? h(SpinnerIcon, { className: 'wa-spin' }) : children)),
    h(Tooltip.Portal, { container },
      h(Tooltip.Content, { className: 'wa-tooltip', side, sideOffset: 6, collisionPadding: 8 },
        label,
        keys ? h('kbd', { className: 'wa-kbd' }, keys) : null)))
})

// Accessible Select over radix-ui Select (never the native selector, DESIGN.md §6.3, KB-187).
export function WinAigcSelect({
  label,
  value,
  options,
  onValueChange,
  disabled = false,
  placeholder = '请选择',
  className = '',
  align = 'start',
  side = 'bottom',
}) {
  const container = usePortalContainer()
  const current = options.find((opt) => opt.value === value)
  // Held until the list has left: Radix blocks the pointer, and so :hover, that long.
  const [list, setList] = useState(null)
  return h(Select.Root, { value: value ?? '', onValueChange, disabled },
    h(Select.Trigger, { className: `wa-select-trigger ${className}`.trim(), 'data-held': list ? '' : undefined, 'aria-label': label },
      h('span', { className: 'wa-select-value' },
        h(Select.Value, { placeholder }, current?.label ?? placeholder)),
      h(Select.Icon, { asChild: true }, h(ChevronDownIcon, { className: 'wa-chevron' }))),
    h(Select.Portal, { container },
      h(Select.Content, {
        ref: setList,
        className: 'wa-menu wa-select-content',
        position: 'popper',
        side,
        align,
        sideOffset: 6,
        collisionPadding: 12,
      },
      h(Select.Viewport, { className: 'wa-select-viewport' },
        options.map((opt) => h(Select.Item, {
          key: opt.value,
          value: opt.value,
          disabled: Boolean(opt.disabled),
          className: 'wa-menu-item wa-select-item',
        },
        h('span', { className: 'wa-menu-main' },
          h(Select.ItemText, null, opt.label),
          opt.note ? h('span', { className: 'wa-menu-note' }, opt.note) : null),
        h(Select.ItemIndicator, { className: 'wa-menu-check' }, h(CheckIcon))))))))
}

// Accessible Switch over radix-ui Switch (DESIGN.md §6.5).
export function ToggleSwitch({ checked, onCheckedChange, disabled = false, label, id }) {
  return h(Switch.Root, {
    id,
    className: 'wa-switch',
    checked: Boolean(checked),
    onCheckedChange,
    disabled,
    'aria-label': label,
  }, h(Switch.Thumb, { className: 'wa-switch-thumb' }))
}

// U-108 Panel-level error alert (error-soft surface, what happened + optional next step + action).
export function PanelAlert({ message, detail, actionLabel, onAction, onDismiss, busy = false }) {
  return h('div', { className: 'wa-panel-alert', role: 'alert' },
    h('span', { className: 'wa-panel-alert-icon', 'aria-hidden': true }, h(AlertIcon)),
    h('div', { className: 'wa-panel-alert-body' },
      h('div', { className: 'wa-panel-alert-title' }, message),
      detail ? h('div', { className: 'wa-panel-alert-detail' }, detail) : null),
    actionLabel && onAction
      ? h(Button, { variant: 'secondary', size: 'sm', busy, onClick: onAction }, actionLabel)
      : null,
    onDismiss
      ? h(IconButton, { label: '关闭提示', size: 'xs', onClick: onDismiss }, h(CloseIcon, { size: 14 }))
      : null)
}

// U-108 Field-level error bubble anchored outside the top-right edge of the input.
export function FieldErrorBubble({ id, message }) {
  if (!message) return null
  return h('div', { id, className: 'wa-field-bubble', role: 'alert' }, message)
}

// U-113 Decoded image: shows a breathing surface until decoded, then fades in smoothly.
// Keeps the previous image visible when src refreshes instead of flashing empty.
export function DecodedImage({ src, alt, className = '', draggable = false, onError }) {
  const [loadedSrc, setLoadedSrc] = useState('')
  const [failedSrc, setFailedSrc] = useState('')
  const imgRef = useRef(null)

  useEffect(() => {
    const node = imgRef.current
    if (node && node.complete && node.naturalWidth > 0) {
      setLoadedSrc(src)
    }
  }, [src])

  const ready = loadedSrc === src && src !== ''
  const failed = failedSrc === src && src !== ''

  return h('div', { className: `wa-img-wrap ${className}`.trim(), 'data-ready': ready ? 'true' : 'false' },
    !ready && !failed ? h('div', { className: 'wa-img-skeleton', 'aria-hidden': true }) : null,
    failed
      ? h('div', { className: 'wa-img-fallback', role: 'img', 'aria-label': alt || '图片暂不可用' }, '图片暂不可用')
      : h('img', {
        ref: imgRef,
        src,
        alt: alt || '',
        draggable,
        decoding: 'async',
        className: 'wa-img',
        onLoad: () => { setFailedSrc(''); setLoadedSrc(src) },
        onError: (e) => { setFailedSrc(src); onError?.(e) },
      }))
}

// Shared mute preference across video previews and viewer (U-110).
let sharedMuted = false
const muteListeners = new Set()
export function getSharedMuted() { return sharedMuted }
export function setSharedMuted(next) {
  sharedMuted = Boolean(next)
  for (const fn of muteListeners) fn(sharedMuted)
}

function formatClock(seconds) {
  const whole = Math.max(0, Math.floor(seconds || 0))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

// Custom VideoPlayer without native browser controls (DESIGN.md §6, U-001).
export function VideoPlayer({ src, poster, title, autoPlay = true }) {
  const videoRef = useRef(null)
  const trackRef = useRef(null)
  const idleRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [muted, setMuted] = useState(sharedMuted)
  const [still, setStill] = useState(false)

  useEffect(() => {
    muteListeners.add(setMuted)
    return () => {
      muteListeners.delete(setMuted)
      clearTimeout(idleRef.current)
    }
  }, [])

  const wake = () => {
    setStill(false)
    clearTimeout(idleRef.current)
    idleRef.current = setTimeout(() => setStill(true), 2000)
  }

  const toggle = () => {
    const node = videoRef.current
    if (!node) return
    if (node.paused) void node.play?.().catch(() => {})
    else node.pause?.()
  }

  const seek = (event) => {
    const node = videoRef.current
    const bar = trackRef.current?.getBoundingClientRect()
    if (!node || !bar?.width || !Number.isFinite(node.duration) || node.duration <= 0) return
    const ratio = Math.min(1, Math.max(0, (event.clientX - bar.left) / bar.width))
    node.currentTime = ratio * node.duration
    setTime(node.currentTime)
  }

  const progress = duration > 0 ? Math.min(1, time / duration) : 0

  return h('div', {
    className: 'wa-video-player',
    'data-playing': playing ? 'true' : undefined,
    'data-still': playing && still ? 'true' : undefined,
    onPointerMove: wake,
    onPointerLeave: () => setStill(true),
  },
  h('video', {
    ref: videoRef,
    src,
    poster,
    playsInline: true,
    loop: true,
    preload: 'metadata',
    autoPlay,
    muted,
    'aria-label': title || '视频播放',
    onClick: toggle,
    onPlay: () => { setPlaying(true); wake() },
    onPause: () => setPlaying(false),
    onTimeUpdate: (e) => setTime(e.currentTarget.currentTime || 0),
    onLoadedMetadata: (e) => setDuration(e.currentTarget.duration || 0),
  }),
  !playing
    ? h('button', { type: 'button', className: 'wa-video-big-play', 'aria-label': '播放视频', onClick: toggle },
      h(PlayGlyph, { size: 22 }))
    : null,
  h('div', { className: 'wa-video-bar' },
    h('button', {
      type: 'button',
      className: 'wa-video-btn',
      'aria-label': playing ? '暂停' : '播放',
      onClick: toggle,
    }, playing ? h(PauseGlyph) : h(PlayGlyph)),
    h('span', { className: 'wa-video-time' }, `${formatClock(time)} / ${formatClock(duration)}`),
    h('div', {
      ref: trackRef,
      className: 'wa-video-track',
      role: 'slider',
      tabIndex: 0,
      'aria-label': '播放进度',
      'aria-valuemin': 0,
      'aria-valuemax': Math.round(duration),
      'aria-valuenow': Math.round(time),
      'aria-valuetext': formatClock(time),
      onPointerDown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); seek(e) },
      onPointerMove: (e) => { if (e.currentTarget.hasPointerCapture?.(e.pointerId)) seek(e) },
    }, h('i', { style: { transform: `scaleX(${progress})` } })),
    h('button', {
      type: 'button',
      className: 'wa-video-btn',
      'aria-label': muted ? '打开声音' : '静音',
      onClick: () => setSharedMuted(!muted),
    }, muted ? h(VolumeOffGlyph) : h(VolumeOnGlyph))))
}

// Bottom-centered Toast with hover pause & undo action (DESIGN.md §8.1).
export function useToast() {
  const [message, setMessage] = useState(null)
  return useMemo(() => ({
    message,
    show: (text, { stay = false, undo, undoLabel = '撤销', tone = 'neutral' } = {}) =>
      setMessage({ text, stay, undo, undoLabel, tone, key: Date.now() + Math.random() }),
    hide: () => setMessage(null),
  }), [message])
}

export function Toast({ toast }) {
  const { message } = toast
  const [paused, setPaused] = useState(false)
  const left = useRef(0)
  const started = useRef(0)
  const duration = message?.undo ? 8000 : 4000

  useEffect(() => { left.current = duration; setPaused(false) }, [message?.key])
  useEffect(() => {
    if (!message || message.stay || paused) return undefined
    started.current = performance.now()
    const timer = setTimeout(toast.hide, Math.max(0, left.current))
    return () => {
      clearTimeout(timer)
      left.current = Math.max(0, left.current - (performance.now() - started.current))
    }
  }, [message?.key, paused])

  if (!message) return null
  return h('div', {
    className: 'wa-toast',
    role: 'status',
    'data-tone': message.tone,
    'data-paused': paused ? 'true' : undefined,
    onPointerEnter: () => setPaused(true),
    onPointerLeave: () => setPaused(false),
  },
  h('span', { className: 'wa-toast-text' }, message.text),
  message.undo
    ? h('button', {
      type: 'button',
      className: 'wa-toast-action',
      onClick: () => { toast.hide(); message.undo() },
    }, message.undoLabel)
    : null,
  message.stay
    ? null
    : h('i', { key: message.key, className: 'wa-toast-timer', style: { animationDuration: `${duration}ms` } }))
}
