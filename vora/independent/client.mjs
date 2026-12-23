import { appearanceClientPlugin } from '../apps/client/appearance/build.mjs'
import { preferencesClientPlugin } from '../apps/client/preferences/build.mjs'
import { pluginsClientPlugin } from '../apps/client/plugins/build.mjs'
/** Compile a standalone renderer. No host package may supply React, page slots or styles. */
import { contentClientPlugin } from '../apps/client/content/build.mjs'
import { accountClientPlugin } from '../apps/client/account/build.mjs'
import { workbenchClientPlugin } from '../apps/client/workbench/build.mjs'
import { winAigcClientPlugin } from '../apps/client/win-aigc/build.mjs'
import { skillMapClientPlugin } from '../apps/client/skill-map/build.mjs'
import { canvasClientPlugin, canvasEnabled } from '../apps/client/canvas/build.mjs'
import { build } from 'esbuild'
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

/**
 * @param {string} file Renderer input relative to the Vora workspace.
 * @param {string} source First-party source text.
 */
export function checkSource(file, source) {
  const path = file.replaceAll('\\', '/')
  if (/^(?:\.\.\/|\/)|@deepseek-ai\/|(?:^|\/)dsh-[^/]+\/dsh\/client(?:\.source)?\.js/.test(path)) {
    throw Error('Forbidden renderer dependency: ' + file)
  }
  if (path.includes('node_modules/')) return
  if (/__ModuleLoader__|assistantApps\b|@deepseek-ai\/|--(?:dsw|dsh|sdsh)-|[.#](?:dsw|dsh)-|data-dsh-|<select\b|createElement\(['"]select['"]|role\s*[:=]\s*['"](?:combobox|listbox)['"]/.test(source)) {
    throw Error('Legacy UI dependency or hand-built select in ' + file)
  }
}

/**
 * @param {string} directory Installation directory or in-memory check when omitted.
 * @param {{ canvas?: boolean }} [options] Whether to include the 画布 mode, which is still in development.
 */
export async function buildClient(directory, { canvas = canvasEnabled() } = {}) {
  const result = await build({
    plugins: [appearanceClientPlugin, preferencesClientPlugin, pluginsClientPlugin, contentClientPlugin, accountClientPlugin, workbenchClientPlugin, winAigcClientPlugin, skillMapClientPlugin].map(plugin => plugin(checkSource)).concat(canvasClientPlugin(canvas)),
    absWorkingDir: root, entryPoints: { app: 'apps/client/main.jsx' }, outdir: directory ?? 'output/client',
    outExtension: { '.js': '.mjs' }, format: 'esm', bundle: true, platform: 'browser',
    jsx: 'automatic', target: 'chrome140', minify: true, metafile: true, write: false,
    assetNames: 'assets/[hash]', legalComments: 'external',
    loader: { '.woff2': 'file', '.ttf': 'file', '.svg': 'file', '.png': 'file', '.webp': 'file' },
  })
  const html = join(root, 'apps/client/index.html')
  checkSource('index.html', readFileSync(html, 'utf8'))
  for (const path of Object.keys(result.metafile.inputs)) {
    // Each virtual source is checked by its loader after adaptation.
    if (/^vora-(appearance|preferences|plugins|account|content|workbench|win-aigc|skill-map):/.test(path)) continue
    checkSource(path, /\.(?:[cm]?jsx?|css)$/.test(path) && !path.includes('node_modules/') ? readFileSync(join(root, path), 'utf8') : '')
  }
  if (!directory) return
  mkdirSync(join(directory, 'assets'), { recursive: true })
  // The desktop process reads this mark: without it no interface token is asked for and canvas operations are refused.
  rmSync(join(directory, 'canvas-mode'), { force: true })
  if (canvas) writeFileSync(join(directory, 'canvas-mode'), '')
  copyFileSync(html, join(directory, 'index.html'))
  for (const file of result.outputFiles) writeFileSync(file.path, file.contents)
  copyFileSync(join(root, 'NOTICE'), join(directory, 'NOTICE'))
  cpSync(join(root, 'packages/theme/live2d/packs'), join(directory, 'live2d'), { recursive: true })
  copyFileSync(join(root, 'packages/theme/live2d/LICENSE'), join(directory, 'live2d-studio-LICENSE.txt'))
  for (const name of ['xterm', 'addon-fit']) {
    copyFileSync(join(root, 'node_modules/@xterm', name, 'LICENSE'), join(directory, name + '-LICENSE.txt'))
  }
  copyFileSync(join(root, 'packages/icons/Hugeicons-LICENSE.md'), join(directory, 'Hugeicons-LICENSE.md'))
  copyFileSync(join(root, 'independent/Apache-2.0.txt'), join(directory, 'Apache-2.0.txt'))
  for (const name of ['GoogleSansFlex-OFL.txt', 'IBMPlexMono-OFL.txt']) {
    copyFileSync(join(root, 'packages/design-tokens/fonts', name), join(directory, 'assets', name))
  }
}
