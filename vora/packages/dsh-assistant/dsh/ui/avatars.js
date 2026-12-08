import * as React from 'react'
import { EVA_PORTRAIT, GALLERY, avatarTone } from '../../core/partners/avatar-gallery.js'

const h = React.createElement

// Eva's portrait and the gallery faces come from the identity images the host shares (DESIGN.md §12).
const dataUrl = ({ mediaType, data }) => `data:${mediaType};base64,${data}`
const EVA_AVATAR = dataUrl(EVA_PORTRAIT)
const GALLERY_AVATARS = new Map(GALLERY.map(face => [`gallery:${face.id}`, dataUrl(face)]))
export { GALLERY }

// A partner without an avatar of its own.
function Placeholder() {
  return h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    h('rect', { x: 5, y: 8, width: 14, height: 11, rx: 3 }), h('path', { d: 'M12 4v4M9.5 13h.01M14.5 13h.01' }))
}

// Uploaded avatars are read from the Host once per page and value; `load`
// returns a data URL. A view keeps the placeholder until it arrives; `loaded`
// gives a view mounted later (each reply in a chat) the image on its first paint.
export function createAvatarCache(load) {
  const pending = new Map()
  const urls = new Map()
  const keyOf = partner => `${partner.id}:${partner.avatar}`
  return {
    loaded: partner => urls.get(keyOf(partner)) ?? null,
    url(partner) {
      const key = keyOf(partner)
      let request = pending.get(key)
      if (!request) {
        request = load(partner.id).then(value => {
          const url = `data:${value.mediaType};base64,${value.data}`
          urls.set(key, url)
          return url
        })
        request.catch(() => pending.delete(key))
        pending.set(key, request)
      }
      return request
    },
  }
}

export const AvatarCache = React.createContext(null)

function UploadedAvatar({ partner }) {
  const cache = React.useContext(AvatarCache)
  const [url, setUrl] = React.useState(() => cache?.loaded(partner) ?? null)
  React.useEffect(() => {
    let live = true
    setUrl(cache?.loaded(partner) ?? null)
    cache?.url(partner).then(value => { if (live) setUrl(value) }, () => {})
    return () => { live = false }
  }, [partner.id, partner.avatar])
  return url ? h('img', { src: url, alt: '', draggable: false }) : h(Placeholder)
}

export function PartnerAvatar({ partner, className = '' }) {
  const tone = avatarTone(partner)
  return h('span', { className: `dshp-assistant-avatar ${className}`.trim(), 'data-tone': tone, 'aria-hidden': true },
    tone === 'upload' ? h(UploadedAvatar, { partner })
      : tone === 'placeholder' ? h(Placeholder)
        : h('img', { src: tone === 'gallery' ? GALLERY_AVATARS.get(partner.avatar) : EVA_AVATAR, alt: '', draggable: false }))
}
