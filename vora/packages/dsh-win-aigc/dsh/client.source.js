// @dsh-plugins/dsh-win-aigc Web Client entrypoint.
// Registers the 「本地生成」 app in Vora Agent's Assistant surface and cleanly disposes styles/handlers on unload.
import { createWinAigcApp } from './ui/app.js'
import { AppIcon } from './ui/icons.js'
import { createCall } from './ui/model.js'
import { WIN_AIGC_CSS } from './ui/styles.js'

const CSS_ID = '@dsh-plugins/dsh-win-aigc/client.css'

function ensureCss() {
  if (document.querySelector(`style[data-plugin-css="${CSS_ID}"]`)) return
  const tag = document.createElement('style')
  tag.dataset.plugin = '@dsh-plugins/dsh-win-aigc'
  tag.dataset.pluginCss = CSS_ID
  tag.textContent = WIN_AIGC_CSS
  document.head.appendChild(tag)
}

function removeCss() {
  document.querySelector(`style[data-plugin-css="${CSS_ID}"]`)?.remove()
}

export const inject = []

export function apply(ctx) {
  ctx.inject(['assistantApps', 'connection'], (scope) => {
    ensureCss()
    const component = createWinAigcApp({ call: createCall(scope.connection.rpc) })
    const unregister = scope.assistantApps.register({
      id: 'dsh-win-aigc',
      label: '本地生成',
      order: 35,
      icon: (h) => h(AppIcon),
      component,
      companionConversation: true,
    })
    scope.effect(() => () => {
      unregister()
      removeCss()
    }, 'dsh-win-aigc: browser lifecycle')
  })
}
