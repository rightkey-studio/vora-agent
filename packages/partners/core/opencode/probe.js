// The state of the user's OpenCode as the settings row shows it.

import { firstScriptLocation, opencodeInstallCommand, OPENCODE_MINIMUM_VERSION } from './cli.js'
import { programVersion, versionAtLeast } from '../engine/program-cli.js'
import { usageMeters } from './service.js'

/**
 * Never throws:
 * - `missing`: no `opencode`, with the install `command` and whether startOpencodeInstall can run it (`installable`);
 * - `outdated`: older than OPENCODE_MINIMUM_VERSION, with the same: the script replaces only what it installed itself;
 * - `signed-out`: nothing connected in it and no free model;
 * - `connected`: it has models. `account` says whether the user's OpenCode account is among what is connected, `names`
 *   what is, and `usage` the account's plan meters (null without an account, or when OpenCode did not say);
 * - `unavailable`: found but did not answer, with its reason.
 * @param {{ located: { found: boolean, path?: string }, env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, service: import('./service.js').OpencodeService | null, locations?: readonly string[] }} options -
 *   without a `service` (the user disconnected it) only the program itself is asked.
 */
export async function probeOpencode({ located, env = process.env, platform = process.platform, service, locations }) {
  const command = opencodeInstallCommand(platform)
  if (!located.found) return { state: 'missing', command, installable: platform !== 'win32' }
  const { path } = located
  const { version, message } = await programVersion(path, { env })
  if (!version) return { state: 'unavailable', path, version, message }
  if (!versionAtLeast(version, OPENCODE_MINIMUM_VERSION)) return { state: 'outdated', path, version, minimum: OPENCODE_MINIMUM_VERSION, command, installable: platform !== 'win32' && path === firstScriptLocation({ platform, locations }) }
  if (!service) return { state: 'connected', path, version, account: false, names: [], usage: null }
  try {
    const { models } = await service.models()
    const { account, names } = await service.connections()
    if (!models.length) return { state: 'signed-out', path, version, account: false }
    const limits = account ? await service.usage().catch(() => null) : null
    return { state: 'connected', path, version, account, names, usage: limits && usageMeters(limits) }
  } catch (error) {
    return { state: 'unavailable', path, version, message: `OpenCode 没有响应：${error.message}` }
  }
}
