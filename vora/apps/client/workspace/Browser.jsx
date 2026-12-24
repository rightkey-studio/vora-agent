/** Each guest owns its navigation history while only the active one is attached to the window. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Input, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { useGeneral } from '../general/index.jsx'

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

/**
 * @param {object} props Visibility and localized controls.
 * @param {{ url?: string, file?: object, name?: string, shown?: string, visit?: number }} [props.page] What to open first: a web
 *   address, or the web page file an answer names. A new `visit` reads the file again.
 *   With `shown` alone the address waits in the field for the user.
 * @param {(url: string) => void} [props.onAddress] Told where the page is now.
 */
export function Browser({ t, notify, page: first, idPrefix = 'preview', visible = true, onTitle, onAddress }) {
  const { openLink, openPage } = useGeneral()
  const start = () => first?.url || first?.file ? { url: first.url, file: first.file, name: first.name, id: crypto.randomUUID() } : null
  const [address, setAddress] = useState(first?.shown ?? first?.url ?? '')
  const [page, setPage] = useState(start)
  const [loaded, setLoaded] = useState(null)
  const [error, setError] = useState(false)
  const area = useRef(null)
  const input = useRef(null)
  // What is open, by the address the field had when it was opened or that the page went to since.
  const opened = useRef({ address, file: first?.file })
  const told = useRef(null)
  told.current = { onTitle, onAddress, openLink, openPage }
  const field = name => visible ? idPrefix + '-' + name : undefined
  const visit = useRef(first?.visit)
  useEffect(() => {
    if (first?.visit === visit.current) return
    visit.current = first?.visit
    setAddress(first.shown)
    opened.current = { address: first.shown, file: first.file }
    setError(false)
    setPage(start())
  }, [first])

  useEffect(() => {
    if (!page) {
      told.current.onTitle?.('')
      return
    }
    const { id, url, file, name } = page
    let live = true
    told.current.onTitle?.(name ?? (URL.canParse(url) ? new URL(url).host : ''))
    const unsubscribe = window.vora.subscribe(event => {
      if (event?.id !== id) return
      if (event.type === 'preview.url') {
        setAddress(event.url)
        opened.current = { ...opened.current, address: event.url }
        told.current.onAddress?.(event.url)
      }
      if (event.type === 'preview.title' && event.title) told.current.onTitle?.(event.title)
      if (event.type === 'preview.open') event.held ? told.current.openPage({ type: 'browser', key: event.url, shown: event.url, name: new URL(event.url).host }) : told.current.openLink(event.url)
    })
    request('desktop/previewWeb', { id, bounds: null, ...(file ? { file } : { url }) }, id).then(() => {
      if (live) setLoaded(id)
    }, () => { if (live) { setPage(null); setError(true) } })
    return () => {
      live = false
      unsubscribe()
      void request('desktop/cancel', { id }).catch(() => { /* Bridge teardown also closes all guests. */ })
      void request('desktop/previewClose', { id }).catch(() => { /* The window owns any remaining guest. */ })
    }
  }, [page])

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
    request('desktop/previewNavigate', { id: page.id, action }).catch(() => action === 'outside' ? notify(t.failed) : setError(true))
  }
  return <section className="workspace-browser">
    <form className="project-line" onSubmit={event => {
      event.preventDefault()
      setError(false)
      const { file } = opened.current
      if (file && address === opened.current.address) return page ? navigate('reload') : setPage({ file, name: first?.name, id: crypto.randomUUID() })
      const url = webAddress(address)
      setAddress(url)
      opened.current = { address: url }
      setPage({ url, id: crypto.randomUUID() })
    }}>
      {[['back','chevronLeft'],['forward','chevronRight'],['reload','refresh']].map(([action, icon]) =>
        <Button key={action} id={field(action)} aria-label={t[action]} size="icon" variant="ghost" disabled={!page || loaded !== page.id} onClick={() => navigate(action)}>
          <Icon name={icon} size={16} />
        </Button>)}
      <Input ref={input} id={field('url')} value={address} onChange={event => setAddress(event.target.value)} placeholder={t.address} aria-label={t.address} />
      <Button id={field('go')} type="submit" disabled={!address.trim()}>{t.go}</Button>
      <Tooltip label={t.openOutside}><Button id={field('outside')} aria-label={t.openOutside} size="icon" variant="ghost" disabled={!page || loaded !== page.id} onClick={() => navigate('outside')}>
        <Icon name="openOutside" size={16} /></Button></Tooltip>
    </form>
    <div className="workspace-guest" ref={area}>{error ? <p role="alert">{t.browserFailed}</p> : page && loaded !== page.id ? t.loading : null}</div>
  </section>
}
