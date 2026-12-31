/** Pictures, videos and sound of a node. What is out of sight is not read, and a picture is only as sharp as it is large on screen. */
import React, { useEffect, useRef, useState } from 'react'
import { useStoreApi } from '@xyflow/react'
import { pictureSource } from '../../../../packages/client-api/canvas.mjs'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Player } from '../../../../packages/ui/player.jsx'
import { Picture } from '../Picture.jsx'
import { useBoard, usePart } from './context.jsx'
import { detailQueue, hasThumbnail, pictureDetail, THUMBNAIL_WIDTH, watchPicture } from './model/detail.mjs'
import { boardFrames } from './model/frames.mjs'

const HOVER_DELAY = 150
// Longer than the picture takes to come in over the one it replaces.
const HANDOVER = 600

/**
 * A stored file as the page's addresses name it.
 * @param {object} asset `{ kind, id, generation_id? }` of a node.
 */
export const fileOf = (asset, video = false) => ({ kind: asset.kind, id: asset.kind === 'generation' ? asset.generation_id : asset.id, file: asset.id, video })
const readable = asset => Boolean(asset?.id && (asset.kind === 'upload' || (asset.kind === 'generation' && asset.generation_id)))

// One observer per board and margin, however many nodes there are.
const sights = new WeakMap()
function watchSight(board, margin, element, seen) {
  if (!sights.has(board)) sights.set(board, new Map())
  const observers = sights.get(board)
  if (!observers.has(margin)) {
    const watched = new Map()
    observers.set(margin, { watched, observer: new IntersectionObserver(entries => { for (const entry of entries) watched.get(entry.target)?.(entry.isIntersecting) }, { root: board, rootMargin: margin }) })
  }
  const { watched, observer } = observers.get(margin)
  watched.set(element, seen)
  observer.observe(element)
  return () => { watched.delete(element); observer.unobserve(element) }
}

/** Mounts what it holds once it first comes near the screen, and keeps it from then on. */
export function Seen({ children }) {
  const marker = useRef(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (ready) return
    const frame = marker.current.parentElement
    return watchSight(frame.closest('.react-flow'), '12%', frame, near => { if (near) setReady(true) })
  }, [ready])
  return ready ? children : <span ref={marker} hidden />
}

function Missing() {
  const { say } = useBoard()
  return <span className="board-missing"><Icon name="alert" size={16} />{say('missing')}</span>
}

/** The picture made of a file on this computer. It holds the place of one just uploaded until the cloud's own can be drawn. */
const useLocal = asset => {
  const { uploads } = useBoard()
  return [usePart(uploads, state => state.previews[asset?.id]), () => { setTimeout(() => uploads.shown(asset.id), HANDOVER) }]
}

// Only the picture's own load tells its size; a thumbnail's is scaled.
export function NodePicture({ asset, width, height, gif, shownWidth, onSize }) {
  const [local, shown] = useLocal(asset)
  if (!readable(asset)) return <Missing />
  const file = fileOf(asset)
  const under = local && <img src={local} alt="" draggable={false} />
  const fallback = local ? null : <Missing />
  if (!hasThumbnail({ asset, width, gif })) return <>{under}<Picture asset={file} over={Boolean(local)} fallback={fallback} onLoad={event => { onSize?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight); if (local) shown() }} /></>
  return <>{under}<ScaledPicture key={file.kind + ':' + file.id + ':' + file.file} file={file} width={width} height={height || 0} shownWidth={shownWidth} over={Boolean(local)} fallback={fallback} onLoad={local ? shown : undefined} /></>
}

// The thumbnail stays underneath, and the last sharp copy until a better one can be drawn.
function ScaledPicture({ file, width, height, shownWidth, ...first }) {
  const marker = useRef(null)
  const kept = useRef(null)
  const store = useStoreApi()
  const [shown, setShown] = useState(null)
  const [pending, setPending] = useState(null)
  useEffect(() => {
    const frame = marker.current.parentElement
    setPending(null)
    const picture = watchPicture(detailQueue(store), (zoom, current) => {
      const wanted = pictureDetail(shownWidth * zoom * devicePixelRatio, width, current ?? THUMBNAIL_WIDTH, height)
      return wanted === THUMBNAIL_WIDTH ? null : wanted
    }, size => { kept.current = size; setShown(size) }, setPending, kept.current)
    const stop = watchSight(frame.closest('.react-flow'), '0px', frame, picture.visibility)
    return () => { stop(); picture.dispose() }
  }, [store, width, height, shownWidth])
  return <>
    <Picture asset={file} size={THUMBNAIL_WIDTH} {...first} />
    {shown !== null && <Sharp key={shown} file={file} size={shown} ready />}
    {pending && <Sharp key={pending.width} file={file} size={pending.width} onLoad={pending.loaded} onError={() => pending.lost(true)} />}
    <span ref={marker} hidden />
  </>
}
const Sharp = ({ file, size, ready, onLoad, onError }) => <img className="board-sharp" data-ready={ready || undefined} src={pictureSource(file, size)} alt="" draggable={false} decoding="async"
  onLoad={ready ? undefined : event => { event.currentTarget.decode().then(onLoad, onLoad) }} onError={ready ? undefined : onError} />

/** A video shows its first picture, shared by every node of the same file. It plays without sound while the pointer rests on it. */
export function NodeVideo({ asset, onSize }) {
  const marker = useRef(null)
  const wait = useRef(null)
  const [frame, setFrame] = useState(undefined)
  const [playing, setPlaying] = useState(false)
  const [local, shown] = useLocal(asset)
  const src = readable(asset) ? pictureSource(fileOf(asset, true)) : null
  useEffect(() => {
    if (!src) return
    let live = true
    const held = boardFrames(marker.current.closest('.react-flow')).acquire(src, src)
    held.frame.then(made => { if (live) { setFrame(made); if (made && local) shown(); if (made) onSize?.(made.width ?? made.image.width, made.height ?? made.image.height) } })
    return () => { live = false; held.release() }
  }, [src])
  useEffect(() => () => clearTimeout(wait.current), [])
  if (!src) return <Missing />
  return <span ref={marker} className="board-video" onPointerEnter={() => { wait.current = setTimeout(() => setPlaying(true), HOVER_DELAY) }}
    onPointerLeave={() => { clearTimeout(wait.current); setPlaying(false) }}>
    {frame === undefined ? local ? <img src={local} alt="" draggable={false} /> : <span className="canvas-field" /> : frame === null ? <Missing /> : frame.url ? <img src={frame.url} alt="" draggable={false} /> : <Drawn frame={frame} />}
    {playing && <Playing src={src} />}
    {!playing && frame && <span className="board-play"><Icon name="play" size={16} /></span>}
  </span>
}
function Drawn({ frame }) {
  const canvas = useRef(null)
  useEffect(() => { canvas.current.getContext('2d').drawImage(frame.image, 0, 0) }, [frame])
  return <canvas ref={canvas} width={frame.image.width} height={frame.image.height} />
}
function Playing({ src }) {
  const video = useRef(null)
  // A player left behind goes on reading its file until its address is taken away.
  useEffect(() => {
    const element = video.current
    void element.play().catch(() => { /* AbortError: the pointer left before it began. */ })
    return () => { element.pause(); element.removeAttribute('src'); element.load() }
  }, [])
  return <video ref={video} src={src} muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1} />
}

export function NodeSound({ asset, name }) {
  const { say } = useBoard()
  const [lost, setLost] = useState(false)
  if (lost || !readable(asset)) return <Missing />
  return <span className="board-sound nodrag"><Icon name="music" size={20} />
    <Player sound src={pictureSource(fileOf(asset, true))} name={name} t={{ play: say('play'), pause: say('pause'), seek: say('seek') }} onError={() => setLost(true)} /></span>
}
