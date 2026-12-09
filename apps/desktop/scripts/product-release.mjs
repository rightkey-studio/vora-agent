/**
 * Vora Agent release identity for packaging scripts. VORA-PATCH(product-version)
 *
 * The shell and its dsh runtime keep upstream's version; installers, the update
 * feed and app.getVersion() carry the product version from vora/release.json.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const release = JSON.parse(readFileSync(new URL('../../../vora/release.json', import.meta.url), 'utf8'))

/** Product version every Vora Agent build publishes. */
export const PRODUCT_VERSION = release.version

/** Upstream DeepSeek Harness tag and commit this release is based on. */
export const PRODUCT_UPSTREAM = release.upstream

/** Directory where vora/scripts/pack-plugins.mjs leaves the preinstalled plugin tarballs (a URL's pathname is /D:/… on Windows). */
export const PRODUCT_PLUGIN_TARBALLS = fileURLToPath(new URL('../../../vora/.build/plugin-tarballs/', import.meta.url))
