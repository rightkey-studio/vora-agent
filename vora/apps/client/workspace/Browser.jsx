/** Each guest owns its navigation history while only the active one is attached to the window. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Input } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'

const request = (...args) => window.vora.request(...args)

/** @param {string} value Address entered in either address field.
 * @returns {string} Full address for desktop policy validation.
 */
export function webAddress(value) {
  const input = value.trim()
  if (/^[a-z]+:\/\//iu.test(input)) return input
  return (/^(?:localhost|127\.0\.0\.1|\[::1\])(?:[:/?#]|$)/iu.test(input) ? 'http://' : 'https://') + input
}

function bounds(element) {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: Math.round(x), y: Math.round(y), width: Math.floor(width), height: Math.floor(height) }
}

/** @param {object} props Project identity, visibility and localized controls. */
export function Browser({ workspaceId, t, initialURL = '', idPrefix = 'preview', visible = true, onTitle }) {
  const [address, setAddress] = useState(initialURL)
  const [page, setPage] = useState(() => initialURL ? { url: initialURL, id: crypto.randomUUID() } : null)
  const [loaded, setLoaded] = useState(null)
  const [error, setError] = useState(false)
  const area = useRef(null)
  const input = useRef(null)
  const title = useRef(onTitle)
  title.current = onTitle
  const field = name => visible ? idPrefix + '-' + name : undefined

  useEffect(() => {
    if (!page) {
      title.current?.('')
      return
    }
    const { id, url } = page
    let live = true
    title.current?.(URL.canParse(url) ? new URL(url).host : '')
    const unsubscribe = window.vora.subscribe(event => {
      if (event?.id !== id) return
      if (event.type === 'preview.url') setAddress(event.url)
      if (event.type === 'preview.title' && event.title) title.current?.(event.title)
    })
    request('desktop/previewWeb', { workspaceId, id, url, bounds: null }, id).then(() => {
      if (live) setLoaded(id)
    }, () => { if (live) { setPage(null); setError(true) } })
    return () => {
      live = false
      unsubscribe()
      void request('desktop/cancel', { id }).catch(() => { /* Bridge teardown also closes all guests. */ })
      void request('desktop/previewClose', { id }).catch(() => { /* The window owns any remaining guest. */ })
    }
  }, [page, workspaceId])

  useLayoutEffect(() => {
    if (!visible) return
    if (!page) { input.current?.focus(); return }
    if (loaded !== page.id) return
    const element = area.current
    let previous
    let live = true
    function place() {
      const covered = [...document.querySelectorAll('[role=dialog], [role=alertdialog], [role=menu], [role=listbox]')]
        .some(node => !node.contains(element) && node.getClientRects().length)
      const rect = covered ? null : bounds(element)
      const key = JSON.stringify(rect)
      if (previous === key) return
      previous = key
      request('desktop/previewBounds', { id: loaded, bounds: rect }).catch(() => {
        if (live && previous === key) setError(true)
      })
    }
    const resize = new ResizeObserver(place)
    resize.observe(element)
    const overlays = new MutationObserver(place)
    overlays.observe(document.body, { childList: true, subtree: true })
    place()
    return () => {
      live = false
      resize.disconnect()
      overlays.disconnect()
      void request('desktop/previewBounds', { id: loaded, bounds: null }).catch(() => { /* A closed guest is already detached. */ })
    }
  }, [visible, page, loaded])

  function navigate(action) {
    request('desktop/previewNavigate', { id: page.id, action }).catch(() => setError(true))
  }
  return <section className="workspace-browser">
    <form className="project-line" onSubmit={event => {
      event.preventDefault()
      setError(false)
      const url = webAddress(address)
      setAddress(url)
      setPage({ url, id: crypto.randomUUID() })
    }}>
      {[['back','chevronLeft'],['forward','chevronRight'],['reload','refresh']].map(([action, icon]) =>
        <Button key={action} id={field(action)} aria-label={t[action]} size="icon" variant="ghost" disabled={!page || loaded !== page.id} onClick={() => navigate(action)}>
          <Icon name={icon} size={16} />
        </Button>)}
      <Input ref={input} id={field('url')} value={address} onChange={event => setAddress(event.target.value)} placeholder={t.address} aria-label={t.address} />
      <Button id={field('go')} type="submit" disabled={!address.trim()}>{t.go}</Button>
    </form>
    <div className="workspace-guest" ref={area}>{error ? <p role="alert">{t.browserFailed}</p> : page && loaded !== page.id ? t.loading : null}</div>
  </section>
}
