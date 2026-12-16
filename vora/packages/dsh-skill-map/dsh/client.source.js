// @dsh-plugins/dsh-skill-map: the 技能地图 page in the Assistant app surface.
import { createSkillMapApp } from './ui/app.js'
import { AppIcon } from './ui/icons.js'
import { createCall } from './ui/model.js'
import { SKILL_MAP_CSS } from './ui/styles.js'

const CSS_ID = '@dsh-plugins/dsh-skill-map/client.css'

function ensureCss() {
  if (document.querySelector(`style[data-plugin-css="${CSS_ID}"]`)) return
  const tag = document.createElement('style')
  tag.dataset.plugin = '@dsh-plugins/dsh-skill-map'
  tag.dataset.pluginCss = CSS_ID
  tag.textContent = SKILL_MAP_CSS
  document.head.appendChild(tag)
}

function removeCss() {
  document.querySelector(`style[data-plugin-css="${CSS_ID}"]`)?.remove()
}

export function apply(ctx) {
  ctx.inject(['assistantApps', 'connection'], (scope) => {
    ensureCss()
    const component = createSkillMapApp({ call: createCall(scope.connection.rpc) })
    const unregister = scope.assistantApps.register({ id: 'dsh-skill-map', label: '技能地图', order: 40, icon: (h) => h(AppIcon), component, companionConversation: true })
    scope.effect(() => () => {
      unregister()
      removeCss()
    }, 'dsh-skill-map: browser lifecycle')
  })
}

export const inject = []
