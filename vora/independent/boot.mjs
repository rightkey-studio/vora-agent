import fs from 'node:fs'
import { beginExtensionStart, reconcileBaseLayers } from './extension-policy.mjs'
import { join, isAbsolute } from 'node:path'

const installAnchor = join(import.meta.dirname, 'profile/package.json')
// Engine components that send conversations to DeepSeek: with a request to its API, and with a thumb up or down. Vora sends neither.
const uploads = ['session-log-deepseek', 'session-telemetry-otel']
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'))

/** Start one independent desktop Host per process. The install tree stays immutable. */
export async function start({ home, port = 0 }) {
  if (!isAbsolute(home) || (process.env.DSH_HOME && process.env.DSH_HOME !== home)) throw Error('Unexpected DSH_HOME')
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid port')
  process.env.DSH_HOME = home
  process.env.DSH_PLUGINS_HOME ??= join(home, 'plugins')
  const manifest = read(installAnchor)
  const engine = read(join(import.meta.dirname, 'node_modules/@deepseek-ai/dsh/package.json'))
  if (engine.version !== manifest.dependencies[engine.name]) throw Error('Incompatible DSH version')
  process.env.DSH_CLIENT_VERSION = engine.version
  const boot = await import('@deepseek-ai/dsh-app-boot')
  const { runProfile } = await import('./node_modules/@deepseek-ai/dsh/lib/profile-boot.js')
  const dir = join(home, 'profiles/vora-desktop')
  fs.mkdirSync(dir, { recursive: true })
  const file = join(dir, 'package.json')
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify({ name: 'vora-desktop', private: true, dependencies: {}, dsh: manifest.dsh }), { flag: 'wx' })
  }
  reconcileBaseLayers(dir, manifest)
  const { expected, finish } = beginExtensionStart(dir, manifest)
  const profile = boot.loadProfileDirectory('dsh', dir, installAnchor)
  if (profile.skippedBundles.length) throw Error('Cannot load bundles: ' + JSON.stringify(profile.skippedBundles))
  const active = profile.layers.map(layer => layer.packageName)
  if (JSON.stringify(active) !== JSON.stringify(expected)) throw Error('Unexpected desktop bundles')
  const patch = join(dir, 'vora-listener.patch.yml')
  fs.writeFileSync(patch, JSON.stringify([{ id: 'webserver', config: { host: '127.0.0.1', port } }, ...uploads.map(id => ({ id, disabled: true }))]))
  const app = await runProfile({ environment: boot.loadLayeredEnv('dsh', home), profile: 'desktop',
    resolvedProfile: { profile, installAnchor }, patchFiles: [patch], args: ['--no-open'] })
  if (finish) {
    await app.ctx.loader.await()
    const { entries } = await app.ctx.get('pluginInventory').list()
    finish(entries)
  }
  return app
}
