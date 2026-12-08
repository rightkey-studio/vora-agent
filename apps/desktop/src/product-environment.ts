/**
 * Vora Agent process environment, applied before any module resolves Harness paths. VORA-PATCH(product-environment)
 *
 * The Desktop owns `$DSH_HOME/profiles/desktop` and its lock, so sharing the official
 * `~/.dsh` would make both applications fight over one profile. An explicit DSH_HOME
 * still wins, and the Host inherits the value through the launcher's DSH_* passthrough.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import electronUpdater from 'electron-updater'
import { DSH_HOME_ENV } from '@deepseek-ai/dsh-home-paths'
import { PRODUCT_HOME_DIRECTORY, PRODUCT_UPDATE_FEED_OVERRIDE_ENV } from './product-brand.ts'

if (!process.env[DSH_HOME_ENV]) process.env[DSH_HOME_ENV] = join(homedir(), PRODUCT_HOME_DIRECTORY)

/**
 * Point the updater at a test mirror when the override variable names one.
 * The packaged app-update.yml stays the only feed for ordinary launches.
 */
export function applyProductUpdateFeedOverride(): void {
  const url = process.env[PRODUCT_UPDATE_FEED_OVERRIDE_ENV]?.trim()
  if (!url) return
  electronUpdater.autoUpdater.setFeedURL({ provider: 'generic', url })
}
