/** Resolve only Host-issued tickets. Keep the last decoded picture during a signature refresh for the same account. */
import { useEffect, useState } from 'react'

/**
 * @param {object | null} account Current Vora or DeepSeek identity with an optional picture ticket.
 * @returns {object} A decoded local picture or the loading state of the original avatar.
 */
export function usePicture(account) {
  const ticket = account?.avatar
  const owner = account?.id ?? account?.name
  const [shown, setShown] = useState(null)
  useEffect(() => {
    if (!ticket) {
      setShown(null)
      return
    }
    let live = true
    async function load() {
      const src = await window.vora.request('account/avatar', { ticket })
      if (!live || !src?.startsWith('data:image/png;base64,')) return null
      const image = new Image()
      image.src = src
      await image.decode()
      return src
    }
    load().catch(() => null).then(src => {
      if (live) setShown(previous => ({ owner, ticket, src: src ?? (previous?.owner === owner ? previous?.src : null) }))
    })
    return () => { live = false }
  }, [ticket, owner])
  const src = ticket && shown?.owner === owner ? shown?.src : null
  return { src, waiting: Boolean(ticket && !src && shown?.ticket !== ticket) }
}
