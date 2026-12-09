// Vora Agent versions and the changelog, as the Hub serves them (vora/docs/dsh-plugin/updates.md).
//
//   GET  /dsh-plugins/hub/updates            { current, shell, plugins, entries, unseen, update }
//   POST /dsh-plugins/hub/updates {action:'seen', version}
//   POST /dsh-plugins/hub/updates {action:'check'}     checks the feed now, answers { update }
//
// `update` is the plugin updater's state (./plugin-updates.js).
//
// The current version is the larger of the installer's (VORA_AGENT_SHELL_VERSION, set by the
// Desktop) and the plugin set's (this package's version, stamped with the product version when
// the plugins are packed). `unseen` lists the entries released after the last version the user
// was shown, up to the current one; a first launch records the current version without showing
// anything, so a fresh install does not open with a changelog.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compareVersions, readChangelog } from './changelog.js'
import { PLUGINS_ROOT } from './paths.js'

const STATE_FILE = join(PLUGINS_ROOT, 'hub', 'updates.json')
const VERSION = /^\d+\.\d+\.\d+$/

function pluginSetVersion() {
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
}

export function versions(environment = process.env) {
  const plugins = pluginSetVersion()
  const shell = VERSION.test(environment.VORA_AGENT_SHELL_VERSION ?? '') ? environment.VORA_AGENT_SHELL_VERSION : null
  const current = shell !== null && compareVersions(shell, plugins) > 0 ? shell : plugins
  return { current, shell, plugins }
}

function readState(file) {
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'))
    return VERSION.test(state?.seen ?? '') ? state : {}
  } catch (error) {
    if (error?.code === 'ENOENT' || error instanceof SyntaxError) return {}
    throw error
  }
}

function writeState(file, state) {
  mkdirSync(join(file, '..'), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${process.pid}.tmp`
  writeFileSync(temporary, JSON.stringify(state) + '\n', { mode: 0o600 })
  renameSync(temporary, file)
}

/** What the Client shows: every entry up to the current version, and the ones not yet shown. */
export function updatesSummary({ environment = process.env, stateFile = STATE_FILE, changelogDir } = {}) {
  const { current, shell, plugins } = versions(environment)
  const entries = readChangelog(changelogDir).filter(entry => compareVersions(entry.version, current) <= 0)
  const { seen } = readState(stateFile)
  if (seen === undefined) writeState(stateFile, { seen: current })
  const unseen = seen === undefined ? [] : entries.filter(entry => compareVersions(entry.version, seen) > 0)
  return { current, shell, plugins, entries, unseen }
}

/** Record that the changelog up to `version` was shown; never moves the record backwards. */
export function markSeen(version, { environment = process.env, stateFile = STATE_FILE } = {}) {
  if (typeof version !== 'string' || !VERSION.test(version)) throw Error('invalid version')
  if (compareVersions(version, versions(environment).current) > 0) throw Error('version is newer than the running one')
  const { seen } = readState(stateFile)
  if (seen === undefined || compareVersions(version, seen) > 0) writeState(stateFile, { seen: version })
}

export function registerUpdatesRoute(ctx, { isTrustedRequest, readBody, updater }) {
  const reply = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  ctx.webServer.register({
    name: 'dsh-hub-updates',
    kind: 'exact',
    path: '/dsh-plugins/hub/updates',
    handler: async (req, res) => {
      try {
        if (req.method === 'GET') return reply(res, 200, { ...updatesSummary(), update: updater.snapshot() })
        if (req.method !== 'POST') return void res.writeHead(405).end()
        if (!isTrustedRequest(req)) return reply(res, 403, { error: 'forbidden: writes are loopback + same-origin only' })
        const body = JSON.parse(await readBody(req, 4 * 1024))
        if (body?.action === 'check') return reply(res, 200, { update: await updater.check() })
        if (body?.action !== 'seen') throw Error('unknown action: ' + String(body?.action ?? ''))
        markSeen(body.version)
        return reply(res, 200, { ok: true })
      } catch (error) {
        return reply(res, 400, { error: String(error?.message ?? error) })
      }
    },
  })
}
