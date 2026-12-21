/** Compile the built-in 本地生成 page. Registration and transport belong to the independent shell. */
import { adaptTextSizes } from '../product/build.mjs'
import { readFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { WIN_AIGC_CSS } from '../../../packages/app-win-aigc/ui/styles.js'

const root = resolve(import.meta.dirname, '../../..')
const ui = join(root, 'packages/app-win-aigc/ui')
const namespace = 'vora-win-aigc'

/**
 * @param {Function} checkSource Renderer dependency and source guard.
 * @returns {object} esbuild plugin limited to the 本地生成 UI directory.
 */
export function winAigcClientPlugin(checkSource) {
  return {
    name: namespace,
    setup(build) {
      build.onResolve({ filter: /^vora-win-aigc:(app|model|style)$/ }, ({ path }) => {
        const entry = path.split(':')[1]
        return { namespace, path: join(ui, entry === 'style' ? 'styles.js' : entry + '.js') }
      })
      build.onResolve({ namespace, filter: /^\.\// }, args => {
        const path = resolve(args.resolveDir, args.path)
        if (dirname(path) !== ui) throw Error('Unexpected 本地生成 UI dependency')
        return { namespace, path }
      })
      build.onLoad({ namespace, filter: /.*/ }, async ({ path }) => {
        const file = relative(root, path).split(sep).join('/')
        const style = path === join(ui, 'styles.js')
        const contents = style ? adaptTextSizes(WIN_AIGC_CSS) : await readFile(path, 'utf8')
        checkSource(file, contents)
        return { loader: style ? 'css' : 'js', contents, resolveDir: ui }
      })
    },
  }
}
