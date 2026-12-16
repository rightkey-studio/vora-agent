/** Compile a standalone renderer. No host package may supply React, page slots or styles. */
import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
 */
export async function buildClient(directory) {
  const result = await build({
    absWorkingDir: root, entryPoints: { app: 'apps/client/main.jsx' }, outdir: directory ?? 'output/client',
    outExtension: { '.js': '.mjs' }, format: 'esm', bundle: true, platform: 'browser',
    jsx: 'automatic', target: 'chrome140', minify: true, metafile: true, write: false,
    assetNames: 'assets/[hash]', legalComments: 'external',
    loader: { '.woff2': 'file', '.ttf': 'file', '.svg': 'file', '.png': 'file', '.webp': 'file' },
  })
  const html = join(root, 'apps/client/index.html')
  checkSource('index.html', readFileSync(html, 'utf8'))
  for (const path of Object.keys(result.metafile.inputs)) {
    checkSource(path, /\.(?:[cm]?jsx?|css)$/.test(path) && !path.includes('node_modules/') ? readFileSync(join(root, path), 'utf8') : '')
  }
  if (!directory) return
  mkdirSync(join(directory, 'assets'), { recursive: true })
  copyFileSync(html, join(directory, 'index.html'))
  for (const file of result.outputFiles) writeFileSync(file.path, file.contents)
  copyFileSync(join(root, 'NOTICE'), join(directory, 'NOTICE'))
  copyFileSync(join(root, 'packages/icons/Hugeicons-LICENSE.md'), join(directory, 'Hugeicons-LICENSE.md'))
  copyFileSync(join(root, 'independent/Apache-2.0.txt'), join(directory, 'Apache-2.0.txt'))
  for (const name of ['GoogleSansFlex-OFL.txt', 'IBMPlexMono-OFL.txt']) {
    copyFileSync(join(root, 'packages/design-tokens/fonts', name), join(directory, 'assets', name))
  }
}
