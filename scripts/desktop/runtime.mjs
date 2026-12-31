import fs from 'node:fs'
import { join, isAbsolute } from 'node:path'

// The Desktop release the plugins are verified on; checks run on it alone.
export const desktopVersion = '0.2.1-rc.3'

// The signed runtime of an official Desktop application and the DSH version
// it ships. Electron supplies the archive filesystem: ordinary Node cannot
// resolve this runtime.
export function desktopRuntimeOf(app) {
  if (!isAbsolute(app) || !app.endsWith('.app')) throw Error('An absolute official desktop .app path is required')
  if (!process.versions.electron) throw Error('Use the official application\'s Electron runtime (ELECTRON_RUN_AS_NODE=1)')
  const runtime = join(app, 'Contents/Resources/app.asar/dsh')
  const { version } = JSON.parse(fs.readFileSync(join(runtime, 'node_modules/@deepseek-ai/dsh/package.json')))
  return { runtime, version }
}

// The runtime of the verified release; `version: null` accepts whatever the
// application ships, for the upgrade gate that judges a new release.
export function desktopRuntime(app, { version = desktopVersion } = {}) {
  const shipped = desktopRuntimeOf(app)
  if (version !== null && shipped.version !== version) throw Error(`Use the official Electron runtime for DSH ${version}; the application ships ${shipped.version}`)
  return shipped.runtime
}

// The plugins run on the official packages exactly as the application ships
// them: a Desktop profile carries no `runtime-overrides` directory and no
// dependency that resolves outside the application or this repository.
export function assertOfficialProfile(profile, repository) {
  if (fs.existsSync(join(profile, 'runtime-overrides'))) throw Error(`Desktop profile has runtime overrides: ${join(profile, 'runtime-overrides')}`)
  const dependencies = JSON.parse(fs.readFileSync(join(profile, 'package.json'), 'utf8')).dependencies ?? {}
  for (const [name, spec] of Object.entries(dependencies)) {
    if (!/^@(?:vora|dsh-plugins)\//u.test(name)) throw Error(`Desktop profile overrides an official package: ${name}`)
    if (spec !== 'link:' + join(repository, 'packages', name.split('/')[1])) throw Error(`Desktop profile links ${name} outside the repository: ${spec}`)
  }
}
