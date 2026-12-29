import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Resolve the directory containing the content native helper (`content-parse/`).
 * Order: explicit override / `VORA_CONTENT_NATIVE_DIR` -> packaged `process.resourcesPath/apps/content/native`
 * -> local `packages/app-content/native/`.
 * @param {string} [override] Optional explicit native directory.
 * @returns {string} Resolved native root directory.
 */
export function resolveNativeRoot(override) {
  const configured = override ?? process.env.VORA_CONTENT_NATIVE_DIR
  if (configured !== undefined && configured !== null && String(configured).trim()) {
    return resolve(String(configured).trim())
  }
  if (process.resourcesPath) {
    const packaged = join(process.resourcesPath, 'apps', 'content', 'native')
    if (existsSync(packaged)) return packaged
  }
  return fileURLToPath(new URL('./native/', import.meta.url)).replace(/([\\/])app\.asar(?=[\\/])/u, '$1app.asar.unpacked')
}
