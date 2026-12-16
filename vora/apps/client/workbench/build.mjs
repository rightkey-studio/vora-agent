/** Compile only Vora's existing workbench views. Registration and transport belong to the independent shell. */
import { readFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { WORKBENCH_CSS } from '../../../packages/dsh-workbench/dsh/ui/styles.js'
import { adaptTokens } from '../news/build.mjs'

const root = resolve(import.meta.dirname, '../../..')
const ui = join(root, 'packages/dsh-workbench/dsh/ui')
const namespace = 'vora-workbench'

/**
 * @param {Function} checkSource Renderer dependency and source guard.
 * @returns {object} esbuild plugin limited to the workbench UI and calendar select.
 */
export function workbenchClientPlugin(checkSource) {
  return {
    name: namespace,
    setup(build) {
      build.onResolve({ filter: /^vora-workbench:(app|sync|style)$/ }, ({ path }) => {
        const entry = path.split(':')[1]
        return { namespace, path: join(ui, entry === 'style' ? 'styles.js' : entry + '.js') }
      })
      build.onResolve({ filter: /^\.\/Select\.js$/ }, args => {
        if (args.importer.replaceAll('\\', '/').includes('/react-day-picker/dist/esm/components/')) {
          return { namespace, path: join(ui, 'day-picker-select.js') }
        }
      })
      build.onResolve({ namespace, filter: /^\.\// }, args => {
        const path = resolve(args.resolveDir, args.path)
        if (dirname(path) !== ui) throw Error('Unexpected workbench UI dependency')
        return { namespace, path }
      })
      build.onLoad({ namespace, filter: /.*/ }, async ({ path }) => {
        const file = relative(root, path).split(sep).join('/')
        const style = path === join(ui, 'styles.js')
        let contents = style ? adaptTokens(file, WORKBENCH_CSS) : await readFile(path, 'utf8')
        contents = contents.replaceAll('dshp-workbench', 'vora-workbench-root')
          .replaceAll('data-dshp-ui-effect', 'data-vora-ui-effect')
        // The upstream adapter comments describe the forbidden native element literally.
        contents = contents.replace(/^(\s*\/\/[^\n]*)<select>/gmu, '$1native selector')
        if (style) contents = contents.replace('--wb-mono:ui-monospace', '--wb-mono:var(--vora-font-mono),ui-monospace')
        checkSource(file, contents)
        return { loader: style ? 'css' : 'js', contents, resolveDir: ui }
      })
    },
  }
}
