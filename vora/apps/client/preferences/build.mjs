/** Build only the Vora Hub controls and entry renderer. The old shell registration and network clients stay out. */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { adaptTokens } from '../product/build.mjs'

const base = 'packages/dsh-hub/dsh/'
const directory = resolve(import.meta.dirname, '../../..', base)

function between(source, from, until) {
  const start = source.indexOf(from)
  const end = source.indexOf(until, start + 1)
  if (start < 0 || end <= start) throw Error('Hub source changed at ' + from)
  return source.slice(start, end)
}

function controls(source) {
  return [
    between(source, 'import { ContextPanel', 'import { Switch as HostSwitch'),
    between(source, 'import {\n  AiChipIcon', 'import { setPluginEnabled'),
    between(source, 'var h = react.createElement', 'var PLUGIN_GROUPS'),
    between(source, 'var PLUGIN_TITLES', 'var cssTagId'),
    between(source, 'function supportsTextSecurity', 'function apply(ctx)'),
    between(source, 'function Switch(props)', 'function AudioPreview(props)'),
    between(source, 'function SearchableSelect(props)', 'if (!field.preview) return select'),
    'return select }',
    between(source, "if (field.type === 'textarea')", 'function usePluginHub()'),
    'export { PluginCard, zh, en, SETTINGS_CSS, PANEL_UI, Switch }',
  ].join('\n')
}

function changes(source) {
  return [
    "import { createElement as h } from 'react'",
    between(source, 'export const UPDATES_CSS', 'export async function loadUpdates'),
    between(source, 'export function compareVersions', 'const desktop ='),
    between(source, 'function Body({ text })', 'function VersionMenu('),
  ].join('\n')
}

/** @returns {object} Compile source sections with shared Vora tokens and the independent renderer checks. */
export function preferencesClientPlugin(checkSource) {
  const namespace = 'vora-preferences'
  return { name: namespace, setup(build) {
    build.onResolve({ filter: /^vora-preferences:(controls|changes)$/ }, ({ path }) => ({
      path: path.endsWith(':controls') ? 'controls.js' : 'updates-client.js', namespace,
    }))
    build.onResolve({ filter: /^\.\/context-panel\.js$/, namespace }, () => ({ path: 'context-panel.js', namespace }))
    build.onLoad({ filter: /.*/, namespace }, ({ path }) => {
      const file = path === 'controls.js' ? 'client.source.js' : path
      const source = readFileSync(join(directory, file), 'utf8')
      const text = path === 'controls.js' ? controls(source) : path === 'updates-client.js' ? changes(source) : source
      const contents = adaptTokens(file, text
        .replaceAll('--dsw-alias-interactive-bg-hover-accent', '--vora-selected')
        .replaceAll('--dsw-static-neutral-bluish-00', '--vora-on-primary')
        .replaceAll('--dsw-alias-state-warn-label', '--vora-warning'))
      checkSource(base + path, contents)
      return { contents, loader: 'js', resolveDir: directory }
    })
  } }
}
