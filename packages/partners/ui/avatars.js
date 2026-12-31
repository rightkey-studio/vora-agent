import * as React from 'react'
import { EVA_PORTRAIT, GALLERY, avatarTone, shownFace } from '../core/partners/avatar-gallery.js'

const h = React.createElement

// Vora's portrait and the gallery faces come from the identity images the host shares (DESIGN.md §12).
const dataUrl = ({ mediaType, data }) => `data:${mediaType};base64,${data}`
const EVA_AVATAR = dataUrl(EVA_PORTRAIT)
const GALLERY_AVATARS = new Map(GALLERY.map(face => [face.id, dataUrl(face)]))
export { GALLERY }

// A partner without an avatar of its own.
function Placeholder() {
  return h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    h('rect', { x: 5, y: 8, width: 14, height: 11, rx: 3 }), h('path', { d: 'M12 4v4M9.5 13h.01M14.5 13h.01' }))
}

// The local Codex wears OpenAI's mark, as ChatGPT and Codex do: it names Codex as a model source.
const OPENAI_MARK = 'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364l2.0201-1.1638a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6099-1.4997Z'

export function CodexMark() {
  return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true }, h('path', { d: OPENAI_MARK }))
}

// The local Antigravity wears Google Antigravity's arch, one colour like the other source marks.
const ANTIGRAVITY_MARK = 'M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z'

export function AntigravityMark() {
  return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true }, h('path', { d: ANTIGRAVITY_MARK }))
}

// OpenCode's own square, one colour like the other source marks: its inner block keeps the lighter tone it has.
export function OpencodeMark() {
  return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true },
    h('path', { d: 'M15.6 9.6v7.2H8.4V9.6z', opacity: 0.35 }),
    h('path', { d: 'M15.6 6H8.4v10.8h7.2zm3.6 14.4H4.8V2.4h14.4z', fillRule: 'evenodd' }))
}

// Pi's own mark (pi.dev/favicon.svg), one colour like the other source marks.
export function PiMark() {
  return h('svg', { width: 16, height: 16, viewBox: '-93 -93 746 746', fill: 'currentColor', 'aria-hidden': true },
    h('path', { d: 'M420 280H280V140H0V0h420zm140 280H420V280h140zm-420 0H0V140h140v140h140v140H140z' }))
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
        : h('img', { src: tone === 'gallery' ? GALLERY_AVATARS.get(shownFace(partner.avatar).id) : EVA_AVATAR, alt: '', draggable: false }))
}
