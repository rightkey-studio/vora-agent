import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Resolve the user's plugins data root (`DSH_PLUGINS_HOME` or `~/.dsh-plugins`).
 * Throws when `DSH_PLUGINS_HOME` is explicitly set to an empty or relative path.
 * @param {string} [override] Optional explicit root directory.
 * @returns {string} Resolved absolute directory path.
 */
export function resolvePluginsRoot(override) {
  const configured = override ?? process.env.DSH_PLUGINS_HOME
  if (configured !== undefined && (!String(configured).trim() || !isAbsolute(String(configured)))) {
    throw new Error('DSH_PLUGINS_HOME must be an absolute directory')
  }
  return resolve(configured ?? join(homedir(), '.dsh-plugins'))
}

export const PLUGINS_ROOT = resolvePluginsRoot()

/**
 * Resolve the directory containing content native helpers (`binaries/` and `content-parse/`).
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
