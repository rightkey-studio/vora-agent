import { appearanceClientPlugin } from '../apps/client/appearance/build.mjs'
/** Compile a standalone renderer. No host package may supply React, page slots or styles. */
import { contentClientPlugin } from '../apps/client/content/build.mjs'
import { accountClientPlugin } from '../apps/client/account/build.mjs'
import { SEASONS } from '../packages/theme/season/packs.mjs'
import { build } from 'esbuild'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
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

// What the canvas brings in: the board (React Flow and D3) and its text editor (Tiptap and ProseMirror).
const canvasPackage = /node_modules\/(@xyflow\/[^/]+|@tiptap\/[^/]+|(?:prosemirror|d3)-[^/]+|zustand|classcat|marked|linkifyjs|orderedmap|rope-sequence|w3c-keyname|fast-equals)\//u

/** @returns {string} The licence of every package the canvas put into the bundle. A Tiptap extension without its own file has the core's. */
function canvasLicenses(inputs) {
  const names = [...new Set(inputs.map(path => canvasPackage.exec(path)?.[1]).filter(Boolean))].sort()
  const read = name => {
    const folder = join(root, 'node_modules', name)
    const file = readdirSync(folder).find(entry => /^licen[cs]e/iu.test(entry))
    if (file) return readFileSync(join(folder, file), 'utf8').trim()
    if (name.startsWith('@tiptap/')) return read('@tiptap/core')
    throw Error('No licence file in ' + name)
  }
  return names.map(name => name + '\n\n' + read(name)).join('\n\n' + '-'.repeat(72) + '\n\n') + '\n'
}

/**
 * @param {string} [directory] Installation directory or in-memory check when omitted.
 * @returns {Promise<string[]>} Paths in this repository of the files whose code or styles the pages contain.
 */
export async function buildClient(directory) {
  const result = await build({
    plugins: [appearanceClientPlugin, contentClientPlugin, accountClientPlugin].map(plugin => plugin(checkSource)),
    absWorkingDir: root, entryPoints: { app: 'apps/client/main.jsx', startup: 'apps/client/startup.jsx', companion: 'apps/client/companion/page/main.jsx', 'companion-menu': 'apps/client/companion/menu/main.jsx' }, outdir: directory ?? 'output/client',
    outExtension: { '.js': '.mjs' }, format: 'esm', bundle: true, platform: 'browser',
    jsx: 'automatic', target: 'chrome140', minify: true, metafile: true, write: false,
    assetNames: 'assets/[hash]', legalComments: 'external',
    loader: { '.woff2': 'file', '.ttf': 'file', '.svg': 'file', '.png': 'file', '.webp': 'file', '.mp4': 'file' },
  })
  const pages = ['apps/client/index.html', 'apps/client/startup.html', 'apps/client/companion/page/companion.html', 'apps/client/companion/menu/companion-menu.html'].map(file => join(root, file))
  for (const page of pages) checkSource(basename(page), readFileSync(page, 'utf8'))
  for (const path of Object.keys(result.metafile.inputs)) {
    // Each virtual source is checked by its loader after adaptation.
    if (/^vora-(appearance|account|content):/.test(path)) continue
    checkSource(path, /\.(?:[cm]?jsx?|css)$/.test(path) && !path.includes('node_modules/') ? readFileSync(join(root, path), 'utf8') : '')
  }
  const contained = [...new Set(Object.values(result.metafile.outputs).flatMap(({ inputs }) => Object.keys(inputs).filter(path => inputs[path].bytesInOutput)))].sort()
  if (!directory) return contained
  mkdirSync(join(directory, 'assets'), { recursive: true })
  for (const page of pages) copyFileSync(page, join(directory, basename(page)))
  for (const file of result.outputFiles) writeFileSync(file.path, file.contents)
  copyFileSync(join(root, 'NOTICE'), join(directory, 'NOTICE'))
  cpSync(join(root, 'packages/theme/live2d/packs'), join(directory, 'live2d'), { recursive: true })
  cpSync(join(root, 'packages/companion/art'), join(directory, 'companion'), { recursive: true })
  for (const { id } of SEASONS) for (const part of ['desk', 'companion']) {
    const from = join(root, 'packages/theme/season/packs', id, part)
    if (existsSync(from)) cpSync(from, join(directory, 'seasons', id, part), { recursive: true })
  }
  copyFileSync(join(root, 'apps/client/call/ringback.mp3'), join(directory, 'ringback.mp3'))
  cpSync(join(root, 'apps/client/voice/samples'), join(directory, 'voices'), { recursive: true })
  // An audio worklet is loaded by address.
  copyFileSync(join(root, 'apps/client/conversation/dictation-worklet.mjs'), join(directory, 'dictation-worklet.mjs'))
  copyFileSync(join(root, 'packages/theme/live2d/LICENSE'), join(directory, 'live2d-studio-LICENSE.txt'))
  for (const name of ['xterm', 'addon-fit']) {
    copyFileSync(join(root, 'node_modules/@xterm', name, 'LICENSE'), join(directory, name + '-LICENSE.txt'))
  }
  copyFileSync(join(root, 'node_modules/@dnd-kit/core/LICENSE'), join(directory, 'dnd-kit-LICENSE.txt'))
  writeFileSync(join(directory, 'canvas-LICENSES.txt'), canvasLicenses(Object.keys(result.metafile.inputs)))
  copyFileSync(join(root, 'packages/icons/Hugeicons-LICENSE.md'), join(directory, 'Hugeicons-LICENSE.md'))
  copyFileSync(join(root, 'packages/ui/ReactBits-LICENSE.md'), join(directory, 'ReactBits-LICENSE.md'))
  copyFileSync(join(root, 'packages/moss-live/LICENSE'), join(directory, 'moss-live-LICENSE.txt'))
  copyFileSync(join(root, 'independent/Apache-2.0.txt'), join(directory, 'Apache-2.0.txt'))
  for (const name of ['GoogleSansFlex-OFL.txt', 'IBMPlexMono-OFL.txt']) {
    copyFileSync(join(root, 'packages/design-tokens/fonts', name), join(directory, 'assets', name))
  }
  return contained
}
