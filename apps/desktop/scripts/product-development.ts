/**
 * Vora Agent's preinstalled plugins in the unpackaged development app. VORA-PATCH(dev-plugins)
 *
 * A packaged build ships the plugins in its runtime package set; the development project links the
 * workspace instead, so each plugin is linked from `vora/packages` beside dsh. The links resolve to
 * the sources, whose own dependencies resolve through `vora/node_modules`: an edit to a plugin's Web
 * Client shows after `npm run build:clients` and a reload, an edit to its Host code after the app
 * restarts.
 */

import { existsSync, mkdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { PRODUCT_PREINSTALLED_BUNDLES } from '../src/product-brand.ts'

const PRODUCT_WORKSPACE = resolve(import.meta.dirname, '..', '..', '..', 'vora')

/** Link every preinstalled plugin into a freshly prepared development project. */
export function linkProductPlugins(projectDir: string): void {
  if (!existsSync(join(PRODUCT_WORKSPACE, 'node_modules'))) {
    throw new Error('desktop development: the plugin workspace has no dependencies; run npm ci --prefix vora && npm run build:clients --prefix vora')
  }
  for (const name of PRODUCT_PREINSTALLED_BUNDLES) {
    const source = join(PRODUCT_WORKSPACE, 'packages', name.split('/')[1]!)
    if (!existsSync(join(source, 'package.json'))) throw new Error(`desktop development: ${name} is missing from ${PRODUCT_WORKSPACE}`)
    const destination = join(projectDir, 'node_modules', ...name.split('/'))
    rmSync(destination, { recursive: true, force: true })
    mkdirSync(dirname(destination), { recursive: true })
    symlinkSync(realpathSync(source), destination, process.platform === 'win32' ? 'junction' : 'dir')
  }
}
