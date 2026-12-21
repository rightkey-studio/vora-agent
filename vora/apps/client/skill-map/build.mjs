/** Compile the built-in 技能地图 page. Registration and transport belong to the independent shell. */
import { adaptTextSizes } from '../product/build.mjs'
import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { SKILL_MAP_CSS } from '../../../packages/app-skill-map/ui/styles.js'

const root = resolve(import.meta.dirname, '../../..')
const ui = join(root, 'packages/app-skill-map/ui')
const namespace = 'vora-skill-map'

function insideUi(target) {
  const rel = relative(ui, target)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * @param {Function} checkSource Renderer dependency and source guard.
 * @returns {object} esbuild plugin limited to the 技能地图 UI directory tree.
 */
export function skillMapClientPlugin(checkSource) {
  return {
    name: namespace,
    setup(build) {
      build.onResolve({ filter: /^vora-skill-map:(app|model|style)$/ }, ({ path }) => {
        const entry = path.split(':')[1]
        return { namespace, path: join(ui, entry === 'style' ? 'styles.js' : entry + '.js') }
      })
      build.onResolve({ namespace, filter: /^\.\.?\// }, args => {
        const path = resolve(args.resolveDir, args.path)
        if (!insideUi(path)) throw Error('Unexpected 技能地图 UI dependency: ' + args.path)
        return { namespace, path }
      })
      build.onLoad({ namespace, filter: /.*/ }, async ({ path }) => {
        const file = relative(root, path).split(sep).join('/')
        const style = path === join(ui, 'styles.js')
        const contents = style ? adaptTextSizes(SKILL_MAP_CSS) : await readFile(path, 'utf8')
        checkSource(file, contents)
        return { loader: style ? 'css' : 'js', contents, resolveDir: dirname(path) }
      })
    },
  }
}
