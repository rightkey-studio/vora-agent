// @dsh-plugins/dsh-workbench: the 工作台 page in the Assistant app surface.
// Reads and confirmations only; content is written by the main conversation.
import { createWorkbenchApp } from './ui/app.js'
import { AppIcon } from './ui/icons.js'
import { WORKBENCH_CSS } from './ui/styles.js'
import { createCall } from './ui/sync.js'

const CSS_ID = '@dsh-plugins/dsh-workbench/client.css'

function ensureCss() {
  if (document.querySelector(`style[data-plugin-css="${CSS_ID}"]`)) return
  const tag = document.createElement('style')
  tag.dataset.plugin = '@dsh-plugins/dsh-workbench'
  tag.dataset.pluginCss = CSS_ID
  tag.textContent = WORKBENCH_CSS
  document.head.appendChild(tag)
}

function removeCss() {
  document.querySelector(`style[data-plugin-css="${CSS_ID}"]`)?.remove()
}

export function apply(ctx) {
  ctx.inject(['assistantApps', 'connection'], (scope) => {
    ensureCss()
    const component = createWorkbenchApp({ call: createCall(scope.connection.rpc), watchChanges: scope.assistantApps.watchChanges })
    const unregister = scope.assistantApps.register({ id: 'dsh-workbench', label: '工作台', order: 10, icon: (h) => h(AppIcon), component, companionConversation: true })
    scope.effect(() => () => {
      unregister()
      removeCss()
    }, 'dsh-workbench: browser lifecycle')
  })
}

export const inject = []
