/** One thing of the cloud library as a square picture, or its glyph when it has none. */
import React, { useEffect, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { MATERIAL, carry } from './carry.mjs'
import { Picture } from './Picture.jsx'

/** What the button on a tile does, in words. */
export const useLabel = (t, use, tile) => use.drags ? t.putOn : use.has(tile) ? t.unuse : t.use

/** Makes a tile something to drag onto the open canvas. */
export const dragged = (use, tile) => use?.drags && {
  draggable: true,
  onDragStart(event) {
    carry.take(tile)
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData(MATERIAL, tile.key)
    const face = event.currentTarget.querySelector('.canvas-face')
    event.dataTransfer.setDragImage(face, face.clientWidth / 2, face.clientHeight / 2)
  },
  onDragEnd: carry.drop,
}

const GLYPHS = { audio: 'music', text: 'text', subject: 'user', video: 'play' }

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
    {drawn ? <Picture key={asset.file} asset={asset} size={size} fallback={glyph} style={view ? { objectViewBox: view } : undefined}
      onLoadedMetadata={({ currentTarget: { duration } }) => { if (duration < Infinity) setMeasured(duration * 1000) }} /> : glyph}
    {(type === 'video' || type === 'audio') && <small aria-hidden="true">{type === 'video' && !durationMs && <Icon name="play" size={10} />}{durationMs ? clock(durationMs) : null}</small>}
    {type === 'image' && files > 1 && <small aria-hidden="true"><Icon name="layers" size={11} />{files}</small>}
  </span>
}
