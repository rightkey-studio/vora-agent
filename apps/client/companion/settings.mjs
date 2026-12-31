/** The desktop companion's settings as the desktop keeps them, for every place that shows or changes them. */
import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../../packages/client-api/index.mjs'

const request = (operation, payload = {}) => window.vora.request('desktop/companion/' + operation, payload).catch(error => { throw new ApiError(error.code) })

/**
 * @param {(message: string) => void} notify Tells the user what could not be read or saved.
 * @returns {[object | null, (key: string, value: unknown) => Promise<boolean>]} The settings, null until they are read, and how to change one, answering whether it was kept.
 */
export function useCompanion(notify) {
  const [view, setView] = useState(null)
  const sending = useRef(Promise.resolve())
  useEffect(() => {
    request('get').then(setView, error => notify(error.message))
    // Her own menu, the menu bar and the other places in this window change the same settings.
    return window.vora.subscribe(event => { if (event.type === 'desktop.companion') setView(event.view) })
  }, [])
  function set(key, value) {
    setView(old => ({ ...old, [key]: value }))
    const kept = sending.current.then(() => request('set', { [key]: value })).then(() => true, async error => {
      notify(error.message)
      await request('get').then(setView, () => {})
      return false
    })
    sending.current = kept
    return kept
  }
  return [view, set]
}
