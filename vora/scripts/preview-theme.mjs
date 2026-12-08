import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { runtimeBin } from './dsh-runtime.mjs'
import { prepareProfile } from './upgrade/prepare-profile.mjs'

// Isolated Web Host with the theme and its Hub settings card on the official shell; nothing reads or writes the user's DSH home.
// Assistant is left out: on a fresh 0.1.5 home it needs agentPresets.register, which that runtime does not provide.
const port = Number(process.env.DSH_PORT || 19411)
const home = realpathSync(mkdtempSync(join(tmpdir(), 'dsh-theme-web-')))
const plugins = join(home, 'plugins')
mkdirSync(plugins, { recursive: true })
writeFileSync(join(plugins, 'config.json'), '{}', { mode: 0o600 })
const profile = join(home, 'profiles/web')
mkdirSync(profile, { recursive: true })
await prepareProfile({ directory: profile, repository: resolve(import.meta.dirname, '..'), bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@dsh-plugins/dsh-hub', '@dsh-plugins/dsh-theme'] })
const child = spawn(process.execPath, [runtimeBin, '--profile', 'web', '--no-open', '--host', '127.0.0.1', '--port', String(port)], {
  env: { ...process.env, DSH_HOME: home, DSH_PLUGINS_HOME: plugins }, stdio: 'inherit',
})
const stop = () => { if (child.exitCode === null) child.kill('SIGTERM') }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
child.on('exit', code => { rmSync(home, { recursive: true, force: true }); process.exitCode = code ?? 0 })
