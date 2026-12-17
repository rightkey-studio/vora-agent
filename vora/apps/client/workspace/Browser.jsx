/** A native isolated guest occupies only this preview rectangle. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Input } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'

const request = (...args) => window.vora.request(...args)
function bounds(element) {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: Math.round(x), y: Math.round(y), width: Math.floor(width), height: Math.floor(height) }
}

/** @param {object} props Current project identity and localized controls. */
export function Browser({ workspaceId, t, initialURL = '', idPrefix = 'preview' }) {
  const [address, setAddress] = useState(initialURL)
  const [page, setPage] = useState(() => initialURL ? { url: initialURL, id: crypto.randomUUID() } : null)
  const [error, setError] = useState(false)
  const area = useRef(null)

  useEffect(() => {
    if (!page) return
    const { id, url } = page
    let live = true
    const element = area.current
    const unsubscribe = window.vora.subscribe(event => {
      if (event?.type === 'preview.url' && event.id === id) setAddress(event.url)
    })
    const observer = new ResizeObserver(() => {
      if (live) request('desktop/previewBounds', { id, bounds: bounds(element) }).catch(() => {
        if (live) setError(true)
      })
    })
    const onError = () => { if (live) { setPage(null); setError(true) } }
    request('desktop/previewWeb', { workspaceId, id, url, bounds: bounds(element) }, id).then(() => {
      if (live) observer.observe(element)
    }, onError)
    return () => {
      live = false
      unsubscribe()
      observer.disconnect()
      void request('desktop/cancel', { id }).catch(onError)
      void request('desktop/previewClose', { id }).catch(onError)
    }
  }, [page, workspaceId])

  function navigate(action) {
    request('desktop/previewNavigate', { id: page.id, action }).catch(() => setError(true))
  }
  return <section className="workspace-browser">
    <form className="project-line" onSubmit={event => {
      event.preventDefault()
      setError(false)
      setPage({ url: address.trim(), id: crypto.randomUUID() })
    }}>
      {[['back','chevronLeft'],['forward','chevronRight'],['reload','refresh']].map(([action, icon]) =>
        <Button key={action} id={idPrefix + '-' + action} aria-label={t[action]} size="icon" variant="ghost" disabled={!page} onClick={() => navigate(action)}>
          <Icon name={icon} size={16} />
        </Button>)}
      <Input id={idPrefix + '-url'} value={address} onChange={event => setAddress(event.target.value)} placeholder={t.address} aria-label={t.address} />
      <Button id={idPrefix + '-go'} type="submit" disabled={!address.trim()}>{t.go}</Button>
      {page && <Button id={idPrefix + '-close'} aria-label={t.stop} size="icon" variant="ghost" onClick={() => setPage(null)}><Icon name="close" size={16} /></Button>}
    </form>
    <div className="workspace-guest" ref={area}>{error ? <p role="alert">{t.browserFailed}</p> : !page && t.address}</div>
  </section>
}
