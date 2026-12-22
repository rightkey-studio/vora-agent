import { createElement as h, useEffect, useState } from 'react'
import { UserIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

const initial = (name) => Array.from(String(name ?? '').trim())[0]?.toUpperCase() ?? '?'

// The picture as last fully decoded (U-113). A renewed signature of the same picture keeps the old one on screen
// until the new address has loaded; only an account with no picture, or one that never loads, has none.
function usePicture(src) {
  const [shown, setShown] = useState({ src: null, failed: false })
  useEffect(() => {
    if (!src) { setShown({ src: null, failed: false }); return undefined }
    let live = true
    const image = new Image()
    image.src = src
    image.decode().then(
      () => { if (live) setShown({ src, failed: false }) },
      () => { if (live) setShown((now) => (now.src ? now : { src: null, failed: true })) })
    return () => { live = false }
  }, [src])
  return { src: shown.src, waiting: Boolean(src) && shown.src === null && !shown.failed }
}

// An account's own picture ({ name, avatar }), for the Vora account and the DeepSeek account alike; while it loads, a
// breathing disc of the same shape. Without one `fallback` is the face when the caller has a better one, else the initial, and a guest, who has no identity to show,
// gets a neutral figure instead of the first character of「未登录」(Cindy).
export function Avatar({ account, fallback }) {
  const picture = usePicture(account?.avatar ?? null)
  const face = picture.src
    ? h('img', { className: 'vora-account-picture', src: picture.src, alt: '', draggable: false })
    : picture.waiting ? null : fallback ? fallback : account ? initial(account.name) : h(HugeiconsIcon, { icon: UserIcon, size: 15, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true })
  return h('span', { className: 'vora-account-avatar', 'data-waiting': picture.waiting ? '' : undefined, 'data-picture': picture.src ? '' : undefined, 'aria-hidden': 'true' }, face)
}
