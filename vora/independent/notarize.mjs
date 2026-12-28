/**
 * Apple notarization of the macOS installers: credentials, the disk image, and the checks on a finished package.
 *
 * electron-builder notarizes and staples the `.app`, but only warns and carries on when it finds no credentials, and
 * it leaves the DMG that holds the app without a ticket of its own.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const DESKTOP_MANIFEST = join(import.meta.dirname, '..', '..', 'apps', 'desktop', 'package.json')
const CREDENTIALS = ['APPLE_API_KEY', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER']

/**
 * Read the App Store Connect API key that notarization uses, under the names electron-builder reads.
 * @param {NodeJS.ProcessEnv} [env] `APPLE_API_KEY` is the path of the `.p8` file.
 * @returns {{ appleApiKey: string, appleApiKeyId: string, appleApiIssuer: string }}
 */
export function notaryCredentials(env = process.env) {
  const missing = CREDENTIALS.filter(name => !env[name])
  if (missing.length) throw new Error(`notarize: a signed macOS build requires ${missing.join(', ')}`)
  if (!existsSync(env.APPLE_API_KEY)) throw new Error('notarize: APPLE_API_KEY must be the path of an existing .p8 file')
  return { appleApiKey: env.APPLE_API_KEY, appleApiKeyId: env.APPLE_API_KEY_ID, appleApiIssuer: env.APPLE_API_ISSUER }
}

/**
 * Submit a signed DMG to Apple, wait for acceptance and staple its ticket. This changes the file, so it runs before
 * checksums and update metadata are written.
 * @param {string} file DMG path.
 * @param {NodeJS.ProcessEnv} [env] Environment with the notarization credentials.
 * @param {(options: object) => Promise<void>} [submit] Replacement for `@electron/notarize`.
 */
export async function notarizeDiskImage(file, env = process.env, submit) {
  const credentials = notaryCredentials(env)
  if (!submit) submit = (await import(pathToFileURL(createRequire(DESKTOP_MANIFEST).resolve('@electron/notarize')).href)).notarize
  await submit({ appPath: file, ...credentials })
}

function appleTool(command, args) {
  const { status, error, stdout, stderr } = spawnSync(command, args, { encoding: 'utf8' })
  if (error) throw error
  return { ok: status === 0, output: `${stdout}${stderr}`.trim() }
}

/**
 * Require that a Mac which has never seen this app would open it: a stapled ticket, and Gatekeeper naming the source
 * as notarized. The source line is read because `spctl` accepts everything on a Mac with Gatekeeper turned off.
 * @param {string} path A `.app` bundle or a `.dmg`.
 * @param {(command: string, args: string[]) => { ok: boolean, output: string }} [run] Command runner.
 */
export function verifyNotarized(path, run = appleTool) {
  const ticket = run('/usr/bin/xcrun', ['stapler', 'validate', path])
  if (!ticket.ok) throw new Error(`notarize: no stapled ticket on ${path}: ${ticket.output}`)
  const kind = path.endsWith('.dmg') ? ['--type', 'open', '--context', 'context:primary-signature'] : ['--type', 'execute']
  const verdict = run('/usr/sbin/spctl', ['--assess', ...kind, '-vv', path])
  if (!verdict.ok || !/^source=Notarized Developer ID$/mu.test(verdict.output)) {
    throw new Error(`notarize: Gatekeeper does not accept ${path}: ${verdict.output}`)
  }
}
