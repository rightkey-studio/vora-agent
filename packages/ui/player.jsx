/** Media with the app's own controls. */
import React, { useRef, useState } from 'react'
import { Icon } from '../icons/index.jsx'
import { Button, Tooltip } from './index.jsx'
import { sole } from './sole.mjs'
import './player.css'

/** On a button that holds a video: it plays without sound while the pointer rests on it, and goes back to its first picture. */
export const hoverPlay = {
  onPointerEnter(event) { void event.currentTarget.querySelector('video')?.play().catch(() => { /* AbortError: the pointer left before it began. */ }) },
  onPointerLeave(event) { const video = event.currentTarget.querySelector('video'); if (video) { video.pause(); video.currentTime = .1 } },
}

/** @returns {string} `m:ss`; `0:00` while the length is unknown. */
export const clock = seconds => Number.isFinite(seconds) ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') : '0:00'

/**
 * Video or sound with the app's own controls: click or Space toggles, the bar seeks. Another one that begins pauses it.
 * @param {object} props `t` has `play`, `pause` and `seek`.
 * @param {string} props.name What a screen reader calls it.
 * @param {boolean} [props.sound] Nothing to look at: the bar alone.
 */
export function Player({ src, onError, name, t, autoPlay, sound }) {
  const video = useRef(null)
  const [state, setState] = useState({ playing: false, at: 0, length: 0 })
  const sync = () => setState({ playing: !video.current.paused, at: video.current.currentTime, length: video.current.duration })
  const toggle = () => { void (video.current.paused ? video.current.play() : video.current.pause()) }
  const seek = event => {
    const bar = event.currentTarget.getBoundingClientRect()
    video.current.currentTime = Math.min(1, Math.max(0, (event.clientX - bar.left) / bar.width)) * (video.current.duration || 0)
  }
  const step = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    video.current.currentTime += event.key === 'ArrowLeft' ? -5 : 5
  }
  return <div className="vora-player" data-sound={sound || undefined}>
    <video ref={video} src={src} onError={onError} aria-label={name} autoPlay={autoPlay} playsInline preload="metadata" onClick={toggle}
      onPlay={() => { sole(video.current); sync() }} onPause={sync} onTimeUpdate={sync} onLoadedMetadata={sync} />
    <div className="vora-player-bar">
      <Tooltip label={state.playing ? t.pause : t.play}><Button size="icon" variant="ghost" aria-label={state.playing ? t.pause : t.play} onClick={toggle}>
        <Icon name={state.playing ? 'pause' : 'play'} size={16} /></Button></Tooltip>
      <div className="vora-player-track" role="slider" tabIndex={0} aria-label={t.seek} aria-valuemin={0}
        aria-valuemax={Math.round(state.length || 0)} aria-valuenow={Math.round(state.at)} aria-valuetext={clock(state.at)}
        onPointerDown={seek} onKeyDown={step}>
        <span style={{ width: (state.length ? state.at / state.length * 100 : 0) + '%' }} />
      </div>
      <small>{clock(state.at)} / {clock(state.length)}</small>
    </div>
  </div>
}
