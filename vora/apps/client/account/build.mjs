/** Compile the Vora login, launcher and task examples without their old shell registration. */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dir = resolve(import.meta.dirname, '../../../packages/dsh-vora/dsh')
const source = file => readFileSync(join(dir, file + '.js'), 'utf8')
function between(text, from, to) {
  const start = text.indexOf(from)
  const end = text.indexOf(to, start + 1)
  if (start < 0 || end < 0) throw Error('Vora account component changed at ' + from)
  return text.slice(start, end)
}

function account() {
  const client = source('client.source')
  const hero = source('hero-start')
  return [
    between(client, 'import { Checkbox', 'import { Button'),
    "import { Button, Tooltip as ShellTooltip } from '../../ui/index.jsx'",
    between(client, 'import { CreditIris', 'import { createDeepSeekAccount'),
    "import { createCall, createSessionStore } from './session-store.js'",
    "import { BOOT_MIN_MS, BOOT_TITLE, BRAND_INNER, STAGE_CSS } from 'vora-account:stage'",
    "import { STYLES } from 'vora-account:styles'",
    between(client, 'const LEGAL', 'export function apply(ctx)')
      .replace('  useEffect(() => settings.bind(openSettings), [settings, openSettings])', '')
      .replace("const trigger = h('button', {", "const trigger = h('button', { id: 'settings',")
      .replace("onClick: store.requestSignIn", "onClick: () => { close(); store.requestSignIn() }")
      .replace('function AccountRow({ store })', 'function AccountRow({ store, close })')
      .replace("h(ShortcutKeys, { keys: item.shortcut })", "h('kbd', null, item.shortcut.join(''))")
      .replace("if (phase === 'gone') return null", "useEffect(() => { if (phase !== 'closing') return; const timer = setTimeout(() => setPhase('gone'), 600); return () => clearTimeout(timer) }, [phase])\n  if (phase === 'gone') return null"),
    between(hero, 'import {\n  Clock01Icon', 'import { HugeiconsIcon').replace('Cancel01Icon, ', ''),
    between(hero, 'const HIDE_KEY', 'const icon ='),
    between(hero, 'function ModelWays', 'function HeroStart'),
    between(hero, 'export const MODEL_WAY_GLYPHS', '\n\n'),
    'export { AccountLauncher, AccountRow, Gate, Suggestions, hiddenPreference, ModelWays, createCall, createSessionStore, ensureStyles }',
  ].join('\n')
}

function modelSources() {
  const model = source('model-sources')
  const account = source('deepseek-account')
  const wallet = account.indexOf('export function formatWallet')
  if (wallet < 0) throw Error('DeepSeek wallet formatter changed')
  return [
    between(model, 'import { createElement', 'export function registerModelSources')
      .replace("import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'", "import { Tooltip } from '../../ui/index.jsx'")
      .replace("import { formatWallet } from './deepseek-account.js'", '')
      .replace('account: { name: profile?.name', 'account: { id: profile?.id || profile?.contact || profile?.avatarUrl, name: profile?.name')
      .replace("const open = url => window.open(url, '_blank', 'noopener')", 'const open = account.open')
      .replace('open(state.links.usageUrl)', "open('usage')")
      .replace('open(state.links.topUpUrl)', "open('top-up')"),
    account.slice(wallet),
    'export { DeepSeekRow, VoraRow, SourcesList }',
  ].join('\n')
}

function codexSource() {
  const file = join(dir, '../../dsh-assistant/dsh/ui/codex-source.js')
  return readFileSync(file, 'utf8')
    .replace("from './avatars.js'", "from '../../dsh-assistant/dsh/ui/avatars.js'")
    .replace("window.open(CHATGPT_DOWNLOAD, '_blank', 'noopener')", "call('desktop/codex/download', {})")
}

function antigravitySource() {
  return readFileSync(join(dir, '../../dsh-assistant/dsh/ui/antigravity-source.js'), 'utf8')
    .replace("from './avatars.js'", "from '../../dsh-assistant/dsh/ui/avatars.js'")
    .replace("from './codex-source.js'", "from 'vora-account:codex'")
}

function avatar() {
  const component = source('avatar')
  return component.replace(between(component, '// The picture', 'export function Avatar'), "import { usePicture } from 'vora-account:picture'\n")
    .replace('usePicture(account?.avatar ?? null)', 'usePicture(account)')
}

const aliases = {
  'bg-base': 'stage', 'bg-layer-1': 'surface', 'bg-layer-2': 'control', 'bg-layer-3': 'control',
  'border-l1': 'line', 'border-l2': 'line', 'border-l3': 'line-strong', 'button-primary-fill': 'primary',
  'button-primary-fill-hover': 'primary-hover', 'interactive-bg-hover': 'selected', 'label-primary': 'ink',
  'label-primary-inverted': 'on-primary', 'label-secondary': 'muted', 'label-tertiary': 'faint', link: 'accent-text',
  'state-business-primary': 'accent', 'state-error-primary': 'error', 'state-success-primary': 'success', 'state-warning-primary': 'warning',
}

/** @param {Function} checkSource Independent renderer policy applied to extracted source. */
export function accountClientPlugin(checkSource) {
  const namespace = 'vora-account'
  return { name: namespace, setup(build) {
    build.onResolve({ namespace, filter: /^\.\/avatar\.js$/ }, () => ({ path: 'avatar', namespace }))
    build.onResolve({ filter: /^vora-account:picture$/ }, () => ({ path: join(import.meta.dirname, 'picture.mjs') }))
    build.onResolve({ filter: /^vora-account:(entry|stage|styles|models|codex|antigravity)$/ }, ({ path }) => ({ path: path.split(':')[1], namespace }))
    build.onLoad({ namespace, filter: /.*/ }, ({ path }) => {
      const contents = path === 'entry' ? account() : path === 'models' ? modelSources() : path === 'avatar' ? avatar() : path === 'codex' ? codexSource() : path === 'antigravity' ? antigravitySource() : source(path)
        .replaceAll('var(--dsh-composer-side-clearance,0px)', '0px')
        .replace(/--dsw-alias-([\w-]+)/gu, (key, name) => aliases[name] ? '--vora-' + aliases[name] : key)
      checkSource('apps/client/account/' + path + '.js', contents)
      return { contents, loader: 'js', resolveDir: dir }
    })
  } }
}
