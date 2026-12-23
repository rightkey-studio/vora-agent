/** One thing of the cloud library as a square picture, or its glyph when it has none. */
import React from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Picture } from './Picture.jsx'

const GLYPHS = { audio: 'music', text: 'text', subject: 'user', video: 'play' }
const shown = event => { event.currentTarget.dataset.shown = '' }

/** @returns {string} `m:ss`. */
export const clock = ms => Math.floor(ms / 60_000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')

/**
 * @param {object} props
 * @param {import('./library.mjs').Tile} props.tile
 * @param {number} [props.size] Picture width to ask for.
 */
export function Face({ tile, size = 512 }) {
  const { type, asset, durationMs } = tile
  const glyph = <i><Icon name={GLYPHS[type] ?? 'attachment'} size={22} /></i>
  const drawn = asset && type !== 'audio'
  return <span className="canvas-face" data-type={type}>
    {drawn ? <Picture key={asset.file} asset={asset} size={size} fallback={glyph} onLoad={shown} onLoadedData={shown} /> : glyph}
    {(type === 'video' || type === 'audio') && <small aria-hidden="true">{type === 'video' && !durationMs && <Icon name="play" size={10} />}{durationMs ? clock(durationMs) : null}</small>}
  </span>
}
