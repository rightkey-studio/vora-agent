/** One thing of the cloud library as a square picture, or its glyph when it has none. */
import React, { useEffect, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Picture } from './Picture.jsx'

const GLYPHS = { audio: 'music', text: 'text', subject: 'user', video: 'play' }
const shown = event => { event.currentTarget.dataset.shown = '' }

/** On a tile's button: its video plays without sound while the pointer rests on it, and goes back to its first picture. */
export const hoverPlay = {
  onPointerEnter(event) { void event.currentTarget.querySelector('video')?.play().catch(() => { /* AbortError: the pointer left before it began. */ }) },
  onPointerLeave(event) { const video = event.currentTarget.querySelector('video'); if (video) { video.pause(); video.currentTime = .1 } },
}

/** Reads the next page of a list as its end comes near. */
export function useReadOn(end, { tiles, more, failed }, pages) {
  useEffect(() => {
    if (!more || failed) return
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) void pages.more() }, { root: end.current.closest('.vora-scroll-view'), rootMargin: '600px' })
    watch.observe(end.current)
    return () => watch.disconnect()
  }, [more, failed, tiles])
}

/** @returns {string} `m:ss`. */
export const clock = ms => Math.floor(ms / 60_000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')

/**
 * @param {object} props
 * @param {import('./library.mjs').Tile} props.tile
 * @param {number} [props.size] Picture width to ask for.
 */
export function Face({ tile, size = 512 }) {
  const { type, asset, view, files } = tile
  // Vora does not know how long every video is; the file itself does.
  const [measured, setMeasured] = useState(null)
  const durationMs = tile.durationMs ?? measured
  const glyph = <i><Icon name={GLYPHS[type] ?? 'attachment'} size={22} /></i>
  const drawn = asset && type !== 'audio'
  return <span className="canvas-face" data-type={type}>
    {drawn ? <Picture key={asset.file} asset={asset} size={size} fallback={glyph} style={view ? { objectViewBox: view } : undefined} onLoad={shown} onLoadedData={shown}
      onLoadedMetadata={({ currentTarget: { duration } }) => { if (duration < Infinity) setMeasured(duration * 1000) }} /> : glyph}
    {(type === 'video' || type === 'audio') && <small aria-hidden="true">{type === 'video' && !durationMs && <Icon name="play" size={10} />}{durationMs ? clock(durationMs) : null}</small>}
    {type === 'image' && files > 1 && <small aria-hidden="true"><Icon name="layers" size={11} />{files}</small>}
  </span>
}
