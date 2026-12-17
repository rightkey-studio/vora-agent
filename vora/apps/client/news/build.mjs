/** Build the existing Vora news pages directly. The old shell registration is not a renderer entry. */
import { readFile } from 'node:fs/promises'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { newsCss } from '../../../packages/dsh-news/client/build.mjs'

const root = resolve(import.meta.dirname, '../../..')
const client = join(root, 'packages/dsh-news/client')
const aliases = {
  'alias-bg-base': 'stage', 'alias-bg-layer-1': 'surface', 'alias-bg-layer-2': 'control', 'alias-bg-mask-1': 'scrim',
  'alias-bg-skeleton': 'control', 'alias-border-l1': 'border-l1', 'alias-border-l2': 'border-l2',
  'alias-button-primary-fill': 'primary', 'alias-button-primary-hover': 'primary-hover',
  'alias-interactive-bg-active': 'selected', 'alias-interactive-bg-hover': 'selected',
  'alias-label-primary': 'ink', 'alias-label-primary-inverted': 'on-primary', 'alias-label-secondary': 'muted',
  'alias-label-tertiary': 'faint', 'alias-link': 'accent-text', 'alias-state-business-primary': 'accent',
  'alias-state-error-primary': 'error', 'alias-state-success-primary': 'success', 'alias-state-warn-primary': 'warning',
  'alias-tooltip-bg': 'primary', 'elevation-panel': 'shadow', 'font-family': 'font', 'mask-blur': 'blur-thin',
  'menu-backdrop-filter': 'blur-panel', 'specific-menu': 'glass-panel', 'bar-filter': 'blur-thin', 'bar-surface': 'glass-bar',
  'float-filter': 'blur-panel', 'float-shadow': 'shadow', 'float-surface': 'glass-panel', 'inset-surface': 'control',
  'on-primary': 'on-primary', 'panel-surface': 'surface', 'primary-fill': 'primary', 'primary-hover': 'primary-hover',
  'primary-pressed': 'primary-pressed', 'radius-action': 'radius-input', scrim: 'scrim', 'scrim-filter': 'blur-thin',
  'font-mono': 'font-mono', 'radius-sm': 'radius-sm', 'segment-track': 'control', 'frame-leading-clearance': 'frame-leading-clearance',
}

/** @returns {string} Source referencing only Vora variables and the independent news container. */
export function adaptNews(file, text) {
  if (file === 'entry.tsx') {
    const start = text.indexOf('export function apply(')
    if (start < 0 || !text.includes('function NewsApp(')) throw Error('News page entry changed')
    text = text.slice(0, start).replace('import css from "./app.css"', 'import "./app.css"') + '\nexport { NewsApp, connect }\n'
  }
  return adaptTokens(file, text.replaceAll('dsh-news-root', 'vora-news-root'))
}

/** @returns {string} Product source with legacy shell variables mapped to Vora tokens. */
export function adaptTokens(file, text) {
  return text.replace(/--(?:dsw|sdsh|dsh)-([\w-]+)/gu, (_, token) => {
      if (!Object.hasOwn(aliases, token)) throw Error('Unknown product token in ' + file + ': ' + token)
      return '--vora-' + aliases[token]
    })
}

/** @returns {object} esbuild plugin scoped to the Vora news client and its Tailwind compiler. */
export function newsClientPlugin(checkSource) {
  const namespace = 'vora-news'
  return {
    name: namespace,
    setup(build) {
      build.onResolve({ filter: /^vora-news:entry$/ }, () => ({ namespace, path: join(client, 'entry.tsx') }))
      build.onResolve({ namespace, filter: /.*/ }, async args => {
        const result = await build.resolve(args.path, { kind: args.kind, resolveDir: args.resolveDir })
        if (!result.path.startsWith(client + sep)) return result
        return { namespace, path: result.path }
      })
      build.onLoad({ namespace, filter: /.*/ }, async ({ path }) => {
        const file = relative(client, path).split(sep).join('/')
        const loader = extname(path).slice(1)
        const source = file === 'app.css' ? await newsCss() : await readFile(path, 'utf8')
        const contents = adaptNews(file, source)
        checkSource(relative(root, path).split(sep).join('/'), contents)
        return { contents, loader, resolveDir: dirname(path) }
      })
    },
  }
}
