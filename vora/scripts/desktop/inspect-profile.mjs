import fs from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { desktopRuntimeOf } from './runtime.mjs'

// Reads a Desktop profile and says whether it runs the
// plugins on the official packages alone (the switch runbook,
// docs/dsh-plugin/partners-switch.md): no runtime-overrides directory, no
// dependency that replaces an official package, every plugin link pointing at
// an existing directory, and every bundle accepted by this application's
// compatibility rule. Exit code 0 when clean, 1 otherwise.
//
//   ELECTRON_RUN_AS_NODE=1 "<App>/Contents/MacOS/<executable>" scripts/desktop/inspect-profile.mjs <App.app> [profile]
//
// The profile defaults to ~/.dsh/profiles/desktop. Quit the application first,
// so what is read is what the next launch loads. Nothing is written, except
// that the application's loader drops retired bundle names from the manifest,
// as the next launch would.
const [app, profile = join(homedir(), '.dsh/profiles/desktop')] = process.argv.slice(2)
if (!app || !isAbsolute(profile)) throw Error('用法：inspect-profile.mjs <App.app> [Profile 的绝对路径]')
const { runtime, version } = desktopRuntimeOf(app)
const manifest = JSON.parse(fs.readFileSync(join(profile, 'package.json'), 'utf8'))
const overridesDirectory = join(profile, 'runtime-overrides')
const dependencies = Object.entries(manifest.dependencies ?? {})
const target = spec => (spec.startsWith('link:') ? spec.slice(5) : null)
const plugins = dependencies.filter(([name]) => name.startsWith('@dsh-plugins/'))
const report = {
  application: version,
  profile,
  runtimeOverrides: fs.existsSync(overridesDirectory) ? fs.readdirSync(overridesDirectory).sort() : [],
  // Anything but this project's plugins replaces what the application ships (the old patches).
  officialReplaced: dependencies.filter(([name]) => !name.startsWith('@dsh-plugins/')).map(([name, spec]) => `${name} → ${spec}`),
  plugins: Object.fromEntries(plugins.map(([name, spec]) => [name, spec])),
  missingPluginDirectories: plugins.filter(([, spec]) => !target(spec) || !fs.existsSync(join(target(spec), 'package.json'))).map(([name]) => name),
  bundles: manifest.dsh?.profile?.bundles ?? [],
}
const boot = await import(pathToFileURL(join(runtime, 'node_modules/@deepseek-ai/dsh-app-boot/lib/index.js')))
report.skippedBundles = boot.loadProfileDirectory('dsh', profile, join(runtime, 'node_modules/@deepseek-ai/dsh/package.json')).skippedBundles
  .map(row => ({ bundle: row.packageName, reason: row.reason.slice(0, 300) }))
report.clean = report.runtimeOverrides.length === 0 && report.officialReplaced.length === 0 && report.missingPluginDirectories.length === 0 && report.skippedBundles.length === 0
console.log(JSON.stringify(report, null, 2))
process.exitCode = report.clean ? 0 : 1
