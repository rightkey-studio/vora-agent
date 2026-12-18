import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

/**
 * Resolve the shared plugins/app data root (`DSH_PLUGINS_HOME` or `~/.dsh-plugins`).
 * Preserves the exact data root used by 0.1.7 / 0.1.8 so upgrade and rollback read the same files.
 * @param {string} [configured] Optional explicit root override; defaults to `process.env.DSH_PLUGINS_HOME`.
 * @returns {string} Canonical absolute directory path.
 */
export function resolvePluginsRoot(configured = process.env.DSH_PLUGINS_HOME) {
  if (configured !== undefined && (!configured.trim() || !isAbsolute(configured))) {
    throw new Error('DSH_PLUGINS_HOME must be an absolute directory')
  }
  return resolve(configured ?? join(homedir(), '.dsh-plugins'))
}
