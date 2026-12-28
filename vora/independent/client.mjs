import { appearanceClientPlugin } from '../apps/client/appearance/build.mjs'
import { preferencesClientPlugin } from '../apps/client/preferences/build.mjs'
/** Compile a standalone renderer. No host package may supply React, page slots or styles. */
import { contentClientPlugin } from '../apps/client/content/build.mjs'
import { accountClientPlugin } from '../apps/client/account/build.mjs'
import { winAigcClientPlugin } from '../apps/client/win-aigc/build.mjs'
import { skillMapClientPlugin } from '../apps/client/skill-map/build.mjs'
import { build } from 'esbuild'
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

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

/** @param {string} directory Installation directory or in-memory check when omitted. */
export async function buildClient(directory) {
  const result = await build({
    plugins: [appearanceClientPlugin, preferencesClientPlugin, contentClientPlugin, accountClientPlugin, winAigcClientPlugin, skillMapClientPlugin].map(plugin => plugin(checkSource)),
    absWorkingDir: root, entryPoints: { app: 'apps/client/main.jsx', companion: 'apps/client/companion/page/main.jsx', 'companion-menu': 'apps/client/companion/menu/main.jsx' }, outdir: directory ?? 'output/client',
    outExtension: { '.js': '.mjs' }, format: 'esm', bundle: true, platform: 'browser',
    jsx: 'automatic', target: 'chrome140', minify: true, metafile: true, write: false,
    assetNames: 'assets/[hash]', legalComments: 'external',
    loader: { '.woff2': 'file', '.ttf': 'file', '.svg': 'file', '.png': 'file', '.webp': 'file', '.mp4': 'file' },
  })
  const pages = ['apps/client/index.html', 'apps/client/companion/page/companion.html', 'apps/client/companion/menu/companion-menu.html'].map(file => join(root, file))
  for (const page of pages) checkSource(basename(page), readFileSync(page, 'utf8'))
  for (const path of Object.keys(result.metafile.inputs)) {
    // Each virtual source is checked by its loader after adaptation.
    if (/^vora-(appearance|preferences|plugins|account|content|win-aigc|skill-map):/.test(path)) continue
    checkSource(path, /\.(?:[cm]?jsx?|css)$/.test(path) && !path.includes('node_modules/') ? readFileSync(join(root, path), 'utf8') : '')
  }
  if (!directory) return
  mkdirSync(join(directory, 'assets'), { recursive: true })
  for (const page of pages) copyFileSync(page, join(directory, basename(page)))
  for (const file of result.outputFiles) writeFileSync(file.path, file.contents)
  copyFileSync(join(root, 'NOTICE'), join(directory, 'NOTICE'))
  cpSync(join(root, 'packages/theme/live2d/packs'), join(directory, 'live2d'), { recursive: true })
  cpSync(join(root, 'packages/companion/art'), join(directory, 'companion'), { recursive: true })
  copyFileSync(join(root, 'apps/client/call/ringback.mp3'), join(directory, 'ringback.mp3'))
  cpSync(join(root, 'apps/client/voice/samples'), join(directory, 'voices'), { recursive: true })
  // An audio worklet is loaded by address.
  copyFileSync(join(root, 'apps/client/conversation/dictation-worklet.mjs'), join(directory, 'dictation-worklet.mjs'))
  copyFileSync(join(root, 'packages/theme/live2d/LICENSE'), join(directory, 'live2d-studio-LICENSE.txt'))
  for (const name of ['xterm', 'addon-fit']) {
    copyFileSync(join(root, 'node_modules/@xterm', name, 'LICENSE'), join(directory, name + '-LICENSE.txt'))
  }
  copyFileSync(join(root, 'node_modules/@dnd-kit/core/LICENSE'), join(directory, 'dnd-kit-LICENSE.txt'))
  copyFileSync(join(root, 'packages/icons/Hugeicons-LICENSE.md'), join(directory, 'Hugeicons-LICENSE.md'))
  copyFileSync(join(root, 'packages/ui/ReactBits-LICENSE.md'), join(directory, 'ReactBits-LICENSE.md'))
  copyFileSync(join(root, 'packages/moss-live/LICENSE'), join(directory, 'moss-live-LICENSE.txt'))
  copyFileSync(join(root, 'independent/Apache-2.0.txt'), join(directory, 'Apache-2.0.txt'))
  for (const name of ['GoogleSansFlex-OFL.txt', 'IBMPlexMono-OFL.txt']) {
    copyFileSync(join(root, 'packages/design-tokens/fonts', name), join(directory, 'assets', name))
  }
}
