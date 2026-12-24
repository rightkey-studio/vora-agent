/** One thing at a time over the whole window, growing out of the place it was opened from. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog as Modal } from 'radix-ui'
import { Icon } from '../icons/index.jsx'
import { Button, Tooltip } from './index.jsx'
import { still } from './motion.mjs'
import './viewer.css'

const STEPS = { ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1, ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1 }

/**
 * A picture at its own size, or as large as the window lets it be.
 * @param {object} props
 * @param {number[]} [props.size] Its width and height when they are known, so it is in place before it is read.
 */
export function ViewerPicture({ src, name, size, onError }) {
  const [own, setOwn] = useState(size)
  return <img className="vora-viewer-image" data-viewed="" src={src} alt={name} draggable={false} onError={onError}
    onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setOwn([naturalWidth, naturalHeight])}
    style={own?.[1] ? { '--width': own[0] + 'px', '--ratio': own[0] / own[1] } : undefined} />
}

/**
 * @param {object} props
 * @param {{ key: string, name: string }[]} props.items What the arrows go through.
 * @param {string} props.at Key of the item shown.
 * @param {(key: string) => void} props.go
 * @param {(key: string) => Element | null} props.origin Where an item is drawn on the page.
 * @param {() => void} props.close
 * @param {React.ReactNode} [props.action] What can be done with the file.
 * @param {React.ReactNode} [props.side] What is known about the file, beside it.
 * @param {(item: object) => React.ReactNode} props.draw The item itself. The element marked `data-viewed` grows out of its origin.
 * @param {object} props.t `close`, `previous` and `next`.
 */
export function Viewer({ items, at, go, origin, close, action, side: about, draw, t }) {
  const index = items.findIndex(item => item.key === at)
  const item = items[index]
  const content = useRef(null)
  const leaving = useRef(false)
  const step = by => { const next = items[index + by]; if (next) go(next.key) }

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
  useEffect(() => { if (!item) close() }, [item])
  if (!item) return null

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
  const side = (by, icon, label, keys) => items[index + by] && <Tooltip label={label} keys={keys}><Button size="icon" className="vora-viewer-step" data-by={by} aria-label={label} onClick={() => step(by)}><Icon name={icon} size={18} /></Button></Tooltip>
  return <Modal.Root open onOpenChange={leave}><Modal.Portal>
    <Modal.Overlay className="vora-scrim vora-viewer-scrim" />
    <Modal.Content ref={content} className="vora-viewer" data-side={about ? '' : undefined} aria-describedby={undefined} onKeyDown={onKeyDown}
      onOpenAutoFocus={event => { event.preventDefault(); content.current.focus() }}>
      <header><Modal.Title>{item.name}</Modal.Title>
        {action}
        <Tooltip label={t.close} side="bottom" keys={['Esc']}><Button size="icon" variant="ghost" aria-label={t.close} onClick={leave}><Icon name="close" size={16} /></Button></Tooltip></header>
      <div key={item.key} className="vora-viewer-stage" onClick={event => { if (event.target === event.currentTarget) leave() }}>{draw(item)}</div>
      {about}
      {side(-1, 'chevronLeft', t.previous, ['←'])}
      {side(1, 'chevronRight', t.next, ['→'])}
    </Modal.Content>
  </Modal.Portal></Modal.Root>
}
