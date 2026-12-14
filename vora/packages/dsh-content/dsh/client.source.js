import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Bookmark02Icon } from '@hugeicons/core-free-icons'
import { SocialLibraryView, SOCIAL_CSS } from './social-client.js'
import { CSS } from './styles.js'
import { PARSE_CSS } from './parse-styles.js'
import { VIDEO_CSS } from './video-stage.js'

const h = React.createElement
const CSS_ID = '@dsh-plugins/dsh-content/client.css'
export const inject = []

function icon(createElement) {
  return createElement(HugeiconsIcon, { icon: Bookmark02Icon, size: 16, 'aria-hidden': true })
}

export function apply(ctx) {
  ctx.inject(['assistantApps', 'connection'], scope => {
    const call = async (endpoint, payload, signal) => {
      const result = await scope.connection.rpc.call('/dsh-content', endpoint, payload, signal)
      if (result?.ok === true) return result.value
      const error = new Error(result?.error?.message || '内容运营请求失败')
      error.code = result?.error?.details?.domainCode || result?.error?.code
      error.details = result?.error?.details || {}
      throw error
    }
    function ContentApp({ active, floatSlot }) {
      return h('main', { className: 'dshp-content', 'data-dshp-content': true, 'data-dshp-ui-effect': 'glass', 'aria-label': '内容运营' },
        h(SocialLibraryView, { call, active, floatSlot }),
      )
    }
    scope.effect(() => {
      const style = document.createElement('style')
      style.dataset.pluginCss = CSS_ID
      style.textContent = CSS + SOCIAL_CSS + VIDEO_CSS + PARSE_CSS
      document.head.appendChild(style)
      return () => style.remove()
    })
    scope.effect(() => scope.assistantApps.register({ id: 'dsh-content', label: '内容运营', order: 20, icon, component: ContentApp, companionConversation: true }))
  })
}
