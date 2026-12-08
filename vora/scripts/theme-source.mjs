import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

// dsh-theme's client source imports its fonts and brand images, which the build inlines (build-clients.mjs): fonts and
// the WebP avatar as data URLs, the SVG wordmark as text. Checks that read the source load them the same way; call this
// before importing anything from dsh-theme.
const DATA_URL_TYPES = { woff2: 'font/woff2', ttf: 'font/ttf', webp: 'image/webp' }

export function loadThemeAssets() {
  registerHooks({
    load(url, context, nextLoad) {
      const extension = /\.(woff2|ttf|webp|svg)$/.exec(url)?.[1]
      if (extension === undefined) return nextLoad(url, context)
      const bytes = readFileSync(new URL(url))
      const value = extension === 'svg' ? bytes.toString('utf8') : `data:${DATA_URL_TYPES[extension]};base64,${bytes.toString('base64')}`
      return { format: 'module', source: `export default ${JSON.stringify(value)}`, shortCircuit: true }
    },
  })
}
