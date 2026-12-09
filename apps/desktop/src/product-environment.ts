/**
 * Vora Agent process environment, applied before any module resolves Harness paths. VORA-PATCH(product-environment)
 *
 * The Desktop owns `$DSH_HOME/profiles/desktop` and its lock, so sharing the official
 * `~/.dsh` would make both applications fight over one profile. An explicit DSH_HOME
 * still wins, and the Host inherits the value through the launcher's DSH_* passthrough.
 *
 * The Host also learns the installer's product version, the update feed in effect (a test mirror's when the
 * override names one) and where to stage plugin updates: the Hub reads plugins.json there, compares its
 * versions with these to decide which plugin updates this shell can take, and stages them for the next
 * launch (vora/docs/dsh-plugin/updates.md).
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import { app } from 'electron'
import electronUpdater from 'electron-updater'
import { DSH_HOME_ENV } from '@deepseek-ai/dsh-home-paths'
import {
  PRODUCT_FEED_URL_ENV, PRODUCT_HOME_DIRECTORY, PRODUCT_PLUGIN_STAGING_DIRECTORY, PRODUCT_PLUGIN_STAGING_ENV, PRODUCT_SHELL_VERSION_ENV,
  PRODUCT_UPDATE_FEED_OVERRIDE_ENV, PRODUCT_UPDATE_FEED_URL,
} from './product-brand.ts'

const home = process.env[DSH_HOME_ENV] || join(homedir(), PRODUCT_HOME_DIRECTORY)
process.env[DSH_HOME_ENV] = home
process.env[PRODUCT_SHELL_VERSION_ENV] = app.getVersion()
process.env[PRODUCT_FEED_URL_ENV] = process.env[PRODUCT_UPDATE_FEED_OVERRIDE_ENV]?.trim() || PRODUCT_UPDATE_FEED_URL
/** Where the Hub stages plugin updates and the next launch applies them (product-plugin-updates.ts). */
export const productPluginStaging = join(home, PRODUCT_PLUGIN_STAGING_DIRECTORY)
process.env[PRODUCT_PLUGIN_STAGING_ENV] = productPluginStaging

/**
 * Point the updater at a test mirror when the override variable names one.
 * The packaged app-update.yml stays the only feed for ordinary launches.
 */
export function applyProductUpdateFeedOverride(): void {
  const url = process.env[PRODUCT_UPDATE_FEED_OVERRIDE_ENV]?.trim()
  if (!url) return
  electronUpdater.autoUpdater.setFeedURL({ provider: 'generic', url })
}
