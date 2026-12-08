import fs from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { assertOfficialProfile, desktopRuntime, desktopRuntimeOf } from './runtime.mjs'
export const repository = dirname(dirname(dirname(fileURLToPath(import.meta.url))))
export const pluginNames = fs.readdirSync(join(repository, 'packages')).filter(name => name.startsWith('dsh-')).map(name => '@dsh-plugins/' + name)
// `version` is the DSH release the application must ship; null takes any (the upgrade gate).
async function fixtureRuntime(app, home, { version } = {}) {
  const runtime = desktopRuntime(app, { version })
  // Desktop hands its Host the application's release as the client version.
  process.env.DSH_CLIENT_VERSION = desktopRuntimeOf(app).version
  process.env.DSH_HOME = home
  process.env.DSH_PLUGINS_HOME = join(home, 'plugins')
  const boot = await import(pathToFileURL(join(runtime, 'node_modules/@deepseek-ai/dsh-app-boot/lib/index.js')))
  return { runtime, boot, anchor: join(runtime, 'node_modules/@deepseek-ai/dsh/package.json'), profile: join(home, 'profiles/desktop') }
}
// `entries` are profile patches over the plugins' own, e.g. a Cordis `isolate` that withholds a service from one plugin.
export async function startFixture(app, home, port = 19389, options = {}) {
  const selectedPlugins = options.plugins || pluginNames
  home = fs.realpathSync(home)
  const { boot, profile } = await fixtureRuntime(app, home, options)
  boot.initProfile(profile, ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
  const metadata = JSON.parse(fs.readFileSync(join(profile, 'package.json')))
  metadata.dependencies = Object.fromEntries(selectedPlugins.map(name => [name, 'link:' + join(repository, 'packages', name.split('/')[1])]))
  metadata.dsh.profile.bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', ...selectedPlugins]
  boot.writeProfileManifest(profile, metadata)
  fs.mkdirSync(join(profile, 'node_modules/@dsh-plugins'), { recursive: true })
  for (const name of selectedPlugins) fs.symlinkSync(join(repository, 'packages', name.split('/')[1]), join(profile, 'node_modules', name))
  assertOfficialProfile(profile, repository)
  fs.mkdirSync(join(home, 'plugins'), { recursive: true })
  fs.writeFileSync(join(home, 'plugins/config.json'), JSON.stringify({ 'dsh-call': { autoListen: false }, 'dsh-news': { collectOnStartup: false }, 'assistant': { backgroundMaintenance: false, autoRecall: false }, ...options.config }), { mode: 0o600 })
  fs.writeFileSync(join(profile, 'cordis.patch.yml'), JSON.stringify([{ id: 'webserver', config: { host: '127.0.0.1', port } }, ...options.entries ?? []]))
  return await restartFixture(app, home, options)
}
// Boots the Host again on a home that startFixture prepared, as an application relaunch does.
export async function restartFixture(app, home, options = {}) {
  home = fs.realpathSync(home)
  const { runtime, boot, anchor, profile } = await fixtureRuntime(app, home, options)
  const { runProfile } = await import(pathToFileURL(join(runtime, 'node_modules/@deepseek-ai/dsh/lib/profile-boot.js')))
  const application = await runProfile({ environment: boot.loadLayeredEnv('dsh'), profile: 'desktop', resolvedProfile: { profile: boot.loadProfileDirectory('dsh', profile, anchor), installAnchor: anchor }, patchFiles: [], args: ['--no-open'] })
  return { ...application, home, profile, runtime }
}
