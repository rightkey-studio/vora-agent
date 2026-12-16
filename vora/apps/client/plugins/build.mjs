/** Reuse the original Hub grouping while sharing the settings card implementation with Preferences. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** @param {Function} checkSource Independent renderer guard for the Vora Hub fragment. */
export function pluginsClientPlugin(checkSource) {
  return { name: 'vora-plugins', setup(build) {
    build.onResolve({ filter: /^vora-plugins:groups$/ }, () => ({ namespace: 'vora-plugins', path: 'groups' }))
    build.onLoad({ namespace: 'vora-plugins', filter: /^groups$/ }, () => {
      const source = readFileSync(resolve(import.meta.dirname, '../../../packages/dsh-hub/dsh/client.source.js'), 'utf8')
      const start = source.indexOf('var PLUGIN_GROUPS = [')
      const end = source.indexOf(']', source.indexOf('\n    ]', start))
      if (start < 0 || end < start) throw Error('Vora Hub plugin grouping changed')
      const contents = 'export ' + source.slice(start, end + 1)
      checkSource('apps/client/plugins/groups.js', contents)
      return { contents }
    })
  } }
}
