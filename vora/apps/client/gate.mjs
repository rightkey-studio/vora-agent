/** Tells the shell when the login stage (packages/account) no longer covers the window. */
import { useEffect, useState } from 'react'
import { GATE_BOOT_ID, GATE_OPEN_ATTRIBUTE } from '../../packages/account/contract.js'

const clear = () => document.getElementById(GATE_BOOT_ID) === null && !document.documentElement.hasAttribute(GATE_OPEN_ATTRIBUTE)

/** @returns {boolean} False while the stage or its first-frame cover is on screen: a dialog opened or a field focused under it would be taken over. */
export function useGateClear() {
  const [isClear, setClear] = useState(clear)
  useEffect(() => {
    const observer = new MutationObserver(() => setClear(clear()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: [GATE_OPEN_ATTRIBUTE] })
    observer.observe(document.body, { childList: true })
    setClear(clear())
    return () => observer.disconnect()
  }, [])
  return isClear
}
