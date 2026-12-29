/** A cloud file as a still picture. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { pictureSource } from '../../../packages/client-api/canvas.mjs'
import { still } from '../../../packages/ui/motion.mjs'
import { recover } from './recover.mjs'
import './picture.css'

// Developed once in this window, a picture comes back whole.
const developed = new Set()
// Longer than the animation, for a picture whose animation the browser never ran.
const DEVELOP_MS = 1200

/**
 * How far a picture is. It waits on a field of dots until all of it can be drawn, then develops out of them.
 * @param {string} src Address of the picture. A new address starts over.
 * @param {React.RefObject<HTMLImageElement | HTMLVideoElement>} drawn The element, when it is on the page.
 * @returns {['wait' | 'develop' | 'done', (element: HTMLImageElement | HTMLVideoElement) => Promise<void>, () => void]}
 *   The phase, what to call once the element has loaded, and what to call when the animation ends.
 */
function useDevelop(src, drawn) {
  const [state, setState] = useState({ src, phase: 'wait' })
  const phase = state.src === src ? state.phase : 'wait'
  const now = useRef(null)
  now.current = src
  useEffect(() => () => { now.current = null }, [])
  const done = () => setState({ src, phase: 'done' })
  // The browser still holds a picture that is drawn elsewhere on the page.
  useLayoutEffect(() => { if (drawn.current?.complete && drawn.current.naturalWidth) { developed.add(src); done() } }, [src])
  useEffect(() => {
    if (phase !== 'develop') return
    const timer = setTimeout(done, DEVELOP_MS)
    return () => clearTimeout(timer)
  }, [src, phase])
  async function loaded(element) {
    try { await element.decode?.() } catch { /* EncodingError: what the browser could load it draws undecoded. */ }
    if (now.current !== src) return
    const known = developed.has(src)
    developed.add(src)
    setState({ src, phase: known || still() ? 'done' : 'develop' })
  }
  return [phase, loaded, done]
}

/**
 * @param {object} props
 * @param {object} props.asset File identity from a canvas operation.
 * @param {256 | 512 | 1024 | 2048 | 4096} [props.size] Width to draw; the file itself without one.
 * @param {React.ReactNode} [props.fallback] Drawn while the file cannot be read, and for good when it is gone.
 * @param {boolean} [props.over] Laid over a smaller copy, which stays in sight until this one is there.
 */
export function Picture({ asset, size, ...rest }) {
  return <MediaPicture src={pictureSource(asset, size)} video={asset.video} onRetry={recover} {...rest} />
}

/** @param {object} props Local and cloud media share decoding and reveal. Only cloud files need signed-address recovery. */
export function MediaPicture({ src, video, onRetry, fallback = null, over = false, className, onLoad, onLoadedData, ...rest }) {
  // `failures` counts the draws that failed; `waiting` holds the fallback until the file can be read again.
  const [{ failures, waiting }, setState] = useState({ failures: 0, waiting: false })
  const drawn = useRef(null)
  const [phase, loaded, done] = useDevelop(src, drawn)
  useEffect(() => {
    if (!waiting || !onRetry) return
    const stop = new AbortController()
    void onRetry(src, failures, { signal: stop.signal }).then(ready => { if (ready) setState({ failures, waiting: false }) })
    return () => stop.abort()
  }, [src, failures, waiting, onRetry])
  if (waiting) return fallback
  const common = {
    ...rest, ref: drawn, className: 'canvas-picture' + (className ? ' ' + className : ''), draggable: false, 'data-phase': phase, 'data-over': over || undefined,
    onAnimationEnd: event => { if (event.animationName === 'canvas-develop') done() },
    onError: () => setState({ failures: failures + 1, waiting: true }),
  }
  // Vora signs no thumbnail for a video, so its first frame stands for it.
  return video ? <video {...common} src={src + '#t=0.1'} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true"
      onLoadedData={event => { void loaded(event.currentTarget); onLoadedData?.(event) }} />
    : <img {...common} src={src} alt="" loading="lazy" onLoad={event => { void loaded(event.currentTarget); onLoad?.(event) }} />
}
