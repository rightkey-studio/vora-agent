import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { PauseIcon, PlayIcon, VolumeHighIcon, VolumeMute02Icon } from '@hugeicons/core-free-icons'

const h = React.createElement
const { useEffect, useRef, useState } = React
const icon = (value, size = 18) => h(HugeiconsIcon, { icon: value, size, strokeWidth: 1.5, 'aria-hidden': true })
export const clock = seconds => {
  const whole = Math.max(0, Math.floor(seconds || 0))
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
}
// One sound choice for every video on the page: unmuting one keeps the next one audible.
let muted = false

// 内容运营's one video player (no browser controls): a click on the picture or Space plays and pauses, the bar along
// the bottom scrubs, and the bar and buttons step aside while the video plays untouched.
export const VideoStage = React.forwardRef(function VideoStage({ src, poster, title, onRatio, onError, autoPlay = true }, forwarded) {
  const video = useRef(null), track = useRef(null), idle = useRef(null)
  const [playing, setPlaying] = useState(false), [time, setTime] = useState(0), [duration, setDuration] = useState(0), [quiet, setQuiet] = useState(muted), [still, setStill] = useState(false)
  React.useImperativeHandle(forwarded, () => video.current)
  useEffect(() => () => clearTimeout(idle.current), [])
  const wake = () => { setStill(false); clearTimeout(idle.current); idle.current = setTimeout(() => setStill(true), 2000) }
  const toggle = () => { const node = video.current; if (!node) return; if (node.paused) void node.play().catch(() => {}); else node.pause() }
  const seek = event => {
    const node = video.current, bar = track.current?.getBoundingClientRect()
    if (!node || !bar?.width || !Number.isFinite(node.duration)) return
    node.currentTime = Math.min(1, Math.max(0, (event.clientX - bar.left) / bar.width)) * node.duration
    setTime(node.currentTime)
  }
  const progress = duration ? Math.min(1, time / duration) : 0
  return h('div', { className: 'org-video', 'data-playing': playing || undefined, 'data-still': (playing && still) || undefined, onPointerMove: wake, onPointerLeave: () => setStill(true),
    onKeyDown: event => { if (event.key === ' ' && !event.target.closest('input, textarea')) { event.preventDefault(); toggle() } } },
    h('video', { ref: video, src, poster, playsInline: true, preload: 'metadata', autoPlay, muted: quiet, 'aria-label': title, onClick: toggle,
      onPlay: () => { setPlaying(true); wake() }, onPause: () => setPlaying(false),
      onTimeUpdate: event => setTime(event.currentTarget.currentTime),
      onLoadedMetadata: event => { const node = event.currentTarget; setDuration(node.duration); if (node.videoWidth && node.videoHeight) onRatio?.(node.videoWidth / node.videoHeight) },
      onError }),
    playing ? null : h('button', { type: 'button', className: 'org-video-big', 'aria-label': '播放', onClick: toggle }, icon(PlayIcon, 22)),
    h('div', { className: 'org-video-bar' },
      h('button', { type: 'button', className: 'org-video-button', 'aria-label': playing ? '暂停' : '播放', onClick: toggle }, icon(playing ? PauseIcon : PlayIcon)),
      h('span', { className: 'org-video-time' }, clock(time) + ' / ' + clock(duration)),
      h('div', { ref: track, className: 'org-video-track', role: 'slider', 'aria-label': '播放进度', 'aria-valuemin': 0, 'aria-valuemax': Math.round(duration), 'aria-valuenow': Math.round(time), 'aria-valuetext': clock(time),
        onPointerDown: event => { event.currentTarget.setPointerCapture?.(event.pointerId); seek(event) },
        onPointerMove: event => { if (event.currentTarget.hasPointerCapture?.(event.pointerId)) seek(event) } },
        h('i', { style: { transform: `scaleX(${progress})` } })),
      h('button', { type: 'button', className: 'org-video-button', 'aria-label': quiet ? '打开声音' : '静音', onClick: () => { muted = !quiet; setQuiet(!quiet) } }, icon(quiet ? VolumeMute02Icon : VolumeHighIcon))))
})

export const VIDEO_CSS = `
.org-video{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--org-media-bg);color:var(--org-media-text)}
.org-video video{display:block;width:100%;height:100%;object-fit:contain;cursor:pointer}
.org-video-big{position:absolute;left:50%;top:50%;width:56px;height:56px;min-height:0;margin:-28px 0 0 -28px;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:var(--org-media-overlay);color:var(--org-media-text)!important;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:background-color var(--org-fast)}
.org-video-big:hover{background:rgb(0 0 0 / 65%)}
.org-video-bar{position:absolute;left:12px;right:12px;bottom:12px;display:flex;align-items:center;gap:8px;height:36px;padding:0 6px;border-radius:999px;background:var(--org-media-overlay);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:opacity var(--org-base) var(--org-ease-out)}
.org-video[data-still] .org-video-bar{opacity:0}
.org-video[data-still]{cursor:none}
.org-video-button{flex:none;width:28px;height:28px;min-height:0;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:transparent;color:var(--org-media-text)!important}
.org-video-button:hover{background:rgb(255 255 255 / 16%)}
.org-video-time{flex:none;font-size:12px;font-variant-numeric:tabular-nums;opacity:.85}
.org-video-track{position:relative;flex:1;height:20px;cursor:pointer;touch-action:none}
.org-video-track::before,.org-video-track i{content:'';position:absolute;left:0;right:0;top:50%;height:3px;margin-top:-1.5px;border-radius:2px}
.org-video-track::before{background:rgb(255 255 255 / 25%)}
.org-video-track i{display:block;background:var(--org-media-text);transform-origin:left}
@media(prefers-reduced-motion:reduce){.org-video-bar{transition:none}}
`
