/** Tells the shell when the login stage (packages/account), and after it the first-run page (setup), no longer cover the window. */
import { useEffect, useState } from 'react'
import { GATE_BOOT_ID, GATE_OPEN_ATTRIBUTE } from '../../packages/account/contract.js'

/** On <html> while the first-run page is up. */
export const SETUP_ATTRIBUTE = 'data-setup'
const has = name => document.documentElement.hasAttribute(name)
const admitted = () => document.getElementById(GATE_BOOT_ID) === null && !has(GATE_OPEN_ATTRIBUTE)
const clear = () => admitted() && !has(SETUP_ATTRIBUTE)

function useWatched(read) {
  // The stage marks itself while the first render is committed, so an answer from within that render would be wrong.
  const [value, setValue] = useState(false)
  useEffect(() => {
    const observer = new MutationObserver(() => setValue(read()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: [GATE_OPEN_ATTRIBUTE, SETUP_ATTRIBUTE] })
    observer.observe(document.body, { childList: true })
    setValue(read())
    return () => observer.disconnect()
  }, [read])
  return value
}

/** @returns {boolean} False while either page or the first-frame cover is on screen: a dialog opened or a field focused under it would be taken over. */
export const useGateClear = () => useWatched(clear)

/** @returns {boolean} Whether the login stage has gone. */
export const useAdmitted = () => useWatched(admitted)
