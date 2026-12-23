/** One file at a time over the whole window, growing out of the tile it was opened from. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog as Modal } from 'radix-ui'
import { Button, ScrollArea, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { pictureSource } from '../../../packages/client-api/canvas.mjs'
import { Video } from '../workspace/Files.jsx'
import { Picture } from './Picture.jsx'

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced'
const STEPS = { ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1, ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1 }

function Words({ id, t }) {
  const [state, setState] = useState({ text: null, failed: false })
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let live = true
    window.vora.request('canvas/texts/read', { textId: id }).then(({ text }) => { if (live) setState({ text, failed: false }) }, () => { if (live) setState({ text: null, failed: true }) })
    return () => { live = false }
  }, [id, tries])
  if (state.failed) return <div className="canvas-viewer-words" role="alert"><p>{t.textFailed}</p><Button size="sm" onClick={() => { setState({ text: null, failed: false }); setTries(tries + 1) }}>{t.retry}</Button></div>
  return <ScrollArea className="canvas-viewer-words" aria-busy={state.text === null || undefined}><p>{state.text}</p></ScrollArea>
}

/** The tile's thumbnail holds the place until the large picture is there. */
function Still({ tile }) {
  const [ratio, setRatio] = useState(tile.ratio)
  const measure = ({ currentTarget: { naturalWidth, naturalHeight } }) => { if (!ratio && naturalHeight) setRatio(naturalWidth / naturalHeight) }
  return <div className="canvas-viewer-picture" data-viewed="" style={{ '--ratio': ratio ?? 1 }}>
    <Picture asset={tile.asset} size={512} onLoad={measure} />
    <Picture asset={tile.asset} size={2048} aria-label={tile.name} />
  </div>
}

function Content({ tile, t }) {
  const [failed, setFailed] = useState(false)
  if (tile.type === 'text') return <Words id={tile.source.id} t={t} />
  if (!tile.asset || failed) return <p role="alert">{t.fileFailed}</p>
  if (tile.type !== 'video' && tile.type !== 'audio') return <Still tile={tile} />
  return <div className="canvas-viewer-player" data-type={tile.type} data-viewed="">
    {tile.type === 'audio' && <Icon name="music" size={32} />}
    <Video src={pictureSource(tile.asset)} path={tile.name} t={t} autoPlay onError={() => setFailed(true)} /></div>
}

/**
 * @param {object} props
 * @param {import('./library.mjs').Tile[]} props.tiles What the arrows go through.
 * @param {string} props.at Key of the tile shown.
 * @param {(key: string) => void} props.go
 * @param {(key: string) => Element | null} props.origin Where a tile is drawn on the page.
 * @param {() => void} props.close
 * @param {React.ReactNode} [props.action] What can be done with the file.
 * @param {React.ReactNode} [props.side] What is known about the file, beside it.
 */
export function Viewer({ tiles, at, go, origin, close, action, side: about, t }) {
  const index = tiles.findIndex(tile => tile.key === at)
  const tile = tiles[index]
  const content = useRef(null)
  const leaving = useRef(false)
  const step = by => { const next = tiles[index + by]; if (next) go(next.key) }

  function grow(backwards) {
    const from = origin(at)?.getBoundingClientRect(), node = content.current?.querySelector('[data-viewed]'), to = node?.getBoundingClientRect()
    if (!from?.width || !to?.width || still()) return null
    const small = { translate: from.x + from.width / 2 - to.x - to.width / 2 + 'px ' + (from.y + from.height / 2 - to.y - to.height / 2) + 'px', scale: String(Math.max(from.width / to.width, from.height / to.height)), opacity: 0 }
    return node.animate(backwards ? [{}, small] : [small, {}], { duration: backwards ? 160 : 240, easing: 'cubic-bezier(.2,.8,.2,1)', fill: backwards ? 'forwards' : 'none' })
  }
  useLayoutEffect(() => { grow(false) }, [])
  function leave() {
    if (leaving.current) return
    leaving.current = true
    content.current.dataset.leaving = ''
    const back = grow(true)
    if (back) back.finished.then(close, close)
    else close()
  }
  useEffect(() => { if (!tile) close() }, [tile])
  if (!tile) return null

  function onKeyDown(event) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (event.code === 'Space' && event.target === content.current) {
      event.preventDefault()
      return content.current.querySelector('video')?.click()
    }
    const by = STEPS[event.code]
    if (!by) return
    event.preventDefault()
    step(by)
  }
  const side = (by, icon, label, keys) => tiles[index + by] && <Tooltip label={label} keys={keys}><Button size="icon" className="canvas-viewer-step" data-by={by} aria-label={label} onClick={() => step(by)}><Icon name={icon} size={18} /></Button></Tooltip>
  return <Modal.Root open onOpenChange={leave}><Modal.Portal>
    <Modal.Overlay className="vora-scrim canvas-viewer-scrim" />
    <Modal.Content ref={content} className="canvas-viewer" data-side={about ? '' : undefined} aria-describedby={undefined} onKeyDown={onKeyDown}
      onOpenAutoFocus={event => { event.preventDefault(); content.current.focus() }}>
      <header><Modal.Title>{tile.name}</Modal.Title>
        {action}
        <Tooltip label={t.close} side="bottom" keys={['Esc']}><Button size="icon" variant="ghost" aria-label={t.close} onClick={leave}><Icon name="close" size={16} /></Button></Tooltip></header>
      <div key={tile.key} className="canvas-viewer-stage" onClick={event => { if (event.target === event.currentTarget) leave() }}><Content tile={tile} t={t} /></div>
      {about}
      {side(-1, 'chevronLeft', t.previous, ['←'])}
      {side(1, 'chevronRight', t.next, ['→'])}
    </Modal.Content>
  </Modal.Portal></Modal.Root>
}
