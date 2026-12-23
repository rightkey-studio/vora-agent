/** A cloud file as a still picture. */
import React, { useState } from 'react'
import { pictureSource } from '../../../packages/client-api/canvas.mjs'

/**
 * @param {object} props
 * @param {object} props.asset File identity from a canvas operation.
 * @param {256 | 512 | 1024 | 2048 | 4096} [props.size] Width to draw; the file itself without one.
 * @param {React.ReactNode} [props.fallback] Drawn when the file is gone or cannot be read.
 */
export function Picture({ asset, size, fallback = null, ...rest }) {
  const [failed, setFailed] = useState(false)
  if (failed) return fallback
  const common = { src: pictureSource(asset, size), draggable: false, onError: () => setFailed(true), ...rest }
  // Vora signs no thumbnail for a video, so its first frame stands for it.
  return asset.video ? <video {...common} src={common.src + '#t=0.1'} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" />
    : <img {...common} alt="" loading="lazy" />
}
