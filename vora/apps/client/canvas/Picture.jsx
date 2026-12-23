/** A cloud file as a still picture. */
import React, { useEffect, useState } from 'react'
import { pictureSource } from '../../../packages/client-api/canvas.mjs'
import { recover } from './recover.mjs'

/**
 * @param {object} props
 * @param {object} props.asset File identity from a canvas operation.
 * @param {256 | 512 | 1024 | 2048 | 4096} [props.size] Width to draw; the file itself without one.
 * @param {React.ReactNode} [props.fallback] Drawn while the file cannot be read, and for good when it is gone.
 */
export function Picture({ asset, size, fallback = null, ...rest }) {
  const src = pictureSource(asset, size)
  // `failures` counts the draws that failed; `waiting` holds the fallback until the file can be read again.
  const [{ failures, waiting }, setState] = useState({ failures: 0, waiting: false })
  useEffect(() => {
    if (!waiting) return
    const stop = new AbortController()
    void recover(src, failures, { signal: stop.signal }).then(ready => { if (ready) setState({ failures, waiting: false }) })
    return () => stop.abort()
  }, [src, failures, waiting])
  if (waiting) return fallback
  const common = { draggable: false, onError: () => setState({ failures: failures + 1, waiting: true }), ...rest }
  // Vora signs no thumbnail for a video, so its first frame stands for it.
  return asset.video ? <video {...common} src={src + '#t=0.1'} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" />
    : <img {...common} src={src} alt="" loading="lazy" />
}
