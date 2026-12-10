import fs from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { assertIsolatedEnvironment } from './isolated-environment.mjs'
import { STUB_MODEL, STUB_PROVIDER, createPartnerModelStub } from './partner-model-stub.mjs'

// A Host for the partner chat on the caller's isolated copy: DSH_HOME and
// DSH_PLUGINS_HOME must both name a copy, never the user's real data. The
// Profile carries dsh-assistant, dsh-theme and dsh-workbench (a product page
// with a companion window over Vora); every model call goes to the partner
// model stub, so no provider or credential is involved. Test partners are
// created on first start (names start with hx-test-), with Vora as the default
// partner, two registered projects and one shared skill.
//
// Under Node it is a Web Host on the runtime named by DSH_RUNTIME_ROOT. Run
// by an official Desktop application in Electron's Node mode it boots that
// application's own runtime and Desktop profile, as the application does,
// without patches; the copy must then keep its plugin data under DSH_HOME/plugins.
//
//   DSH_PORT=19431 node scripts/preview-partners.mjs
//   ELECTRON_RUN_AS_NODE=1 "<App>.app/Contents/MacOS/<App>" scripts/preview-partners.mjs
//
// `--withhold <service>` keeps one Host service from the Assistant (Cordis
// `isolate`), to see the partners on a DSH without an interface the engine needs.
// `--codex ready|signed-out|missing` points the Assistant at the scripted
// Codex app-server (codex-app-server-stub.mjs), signed in or out, or at no
// Codex at all; without it the user's own Codex is looked for, as in the app.
const { dshHome, pluginsHome } = assertIsolatedEnvironment()
const option = name => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null)
const withhold = option('--withhold')
if (process.argv.includes('--withhold') && !/^[A-Za-z][\w.-]*$/.test(withhold ?? '')) throw Error('--withhold names one Host service')
const codexMode = option('--codex')
if (process.argv.includes('--codex') && !['ready', 'signed-out', 'missing'].includes(codexMode)) throw Error('--codex is ready, signed-out or missing')
function stubCodex() {
  const program = join(dshHome, 'codex-stub/codex')
  fs.mkdirSync(dirname(program), { recursive: true })
  fs.writeFileSync(program, `#!/bin/sh\nexec "${process.execPath}" "${join(import.meta.dirname, 'codex-app-server-stub.mjs')}" "$@"\n`, { mode: 0o755 })
  return { searchPath: false, appLocations: [program], env: { CODEX_STUB_MODE: codexMode, CODEX_STUB_LOG: join(dshHome, 'codex-stub/stub.log') } }
}
const codex = codexMode === null ? null : codexMode === 'missing' ? { searchPath: false, appLocations: [] } : stubCodex()
const assistant = { ...(withhold ? { isolate: { [withhold]: true } } : {}), ...(codex ? { config: { codex } } : {}) }
const patches = Object.keys(assistant).length ? [{ id: 'dsh-assistant', ...assistant }] : []
// Shared agent skills come from the copy as well, never the user's ~/.agents.
process.env.DSH_AGENTS_HOME = join(dshHome, 'agents')
const port = Number(process.env.DSH_PORT || 19431)
const repository = resolve(import.meta.dirname, '..')
const PLUGINS = ['@dsh-plugins/dsh-theme', '@dsh-plugins/dsh-assistant', '@dsh-plugins/dsh-workbench']
fs.mkdirSync(pluginsHome, { recursive: true })
fs.mkdirSync(dshHome, { recursive: true })
fs.writeFileSync(join(dshHome, 'settings.yaml'), `agent-default-model:\n  provider: ${STUB_PROVIDER}\n  model: ${STUB_MODEL}\n`)
process.chdir(dshHome)

async function webHost() {
  const { requireDSH, runtimeRoot } = await import('./dsh-runtime.mjs')
  const { prepareProfile } = await import('./upgrade/prepare-profile.mjs')
  const boot = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-app-boot')))
  const bootFile = fs.readdirSync(join(runtimeRoot, 'lib')).find(name => /^profile-boot-.*\.js$/.test(name) && /export \{ runProfile \}/.test(fs.readFileSync(join(runtimeRoot, 'lib', name), 'utf8')))
  const { runProfile } = await import(pathToFileURL(join(runtimeRoot, 'lib', bootFile)))
  const profile = join(dshHome, 'profiles/web')
  fs.mkdirSync(profile, { recursive: true })
  await prepareProfile({ directory: profile, repository, bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', ...PLUGINS] })
  fs.writeFileSync(join(profile, 'cordis.patch.yml'), JSON.stringify([{ id: 'webserver', config: { host: '127.0.0.1', port } }, ...patches]))
  const anchor = join(runtimeRoot, 'package.json')
  const app = await runProfile({ environment: boot.loadLayeredEnv('dsh', dshHome), profile: 'web', resolvedProfile: { profile: boot.loadProfileDirectory('dsh', profile, anchor), installAnchor: anchor }, patchFiles: [], args: ['--no-open'] })
  return { app, requireDSH }
}

async function desktopHost() {
  if (fs.realpathSync(pluginsHome) !== join(fs.realpathSync(dshHome), 'plugins')) throw Error('Desktop preview: DSH_PLUGINS_HOME must be DSH_HOME/plugins of the copy')
  const { startFixture } = await import('./desktop/fixture.mjs')
  const { desktopRuntime } = await import('./desktop/runtime.mjs')
  const application = process.execPath.slice(0, process.execPath.indexOf('.app/') + 4)
  const runtime = desktopRuntime(application)
  const app = await startFixture(application, dshHome, port, { plugins: PLUGINS, entries: patches })
  return { app, requireDSH: createRequire(join(runtime, 'node_modules/@deepseek-ai/dsh/package.json')) }
}

const { app, requireDSH } = process.versions.electron ? await desktopHost() : await webHost()
const { LlmAdapter } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-llm')))
const { ctx } = app

const stub = createPartnerModelStub(LlmAdapter)
await ctx.plugin({
  inject: ['llm', 'tools', 'approval'],
  apply(scope) {
    scope.llm.registerAdapter([STUB_PROVIDER], stub.adapter)
    const tool = (name, description, execute) => scope.tools.register({
      name, description, parameters: { type: 'object', properties: {}, additionalProperties: true },
      output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
      execute,
    })
    tool('hx_lookup', '查一条测试资料', async args => ({ topic: args.topic ?? '', found: '桩资料：没有更多内容。' }))
    tool('hx_needs_approval', '需要用户批准的测试动作', async (args, exec) => ({
      outcome: await scope.approval.request({ agent: exec.agent, toolName: 'hx_needs_approval', callId: exec.callId, reason: `hx 测试审批：${args.action ?? '测试动作'}`, signal: exec.signal }),
    }))
  },
})

await new Promise(resolve => setTimeout(resolve, 500))
const { registry } = ctx.get('assistantPartners')
// The default partner holds the name the settings must refuse in any spelling.
if (!registry.getDefault()) registry.create({ name: 'Vora', kind: 'default' })
for (const name of ['hx-test-甲', 'hx-test-乙']) {
  if (!registry.list({ includeHidden: true }).some(partner => partner.name === name)) registry.create({ name })
}
// What the settings link and switch: two registered projects and a shared skill, all inside the isolated copy.
for (const [name, title] of [['hx-project-a', 'hx-项目甲'], ['hx-project-b', 'hx-项目乙']]) {
  const directory = join(dshHome, 'projects', name)
  fs.mkdirSync(directory, { recursive: true })
  if (!fs.existsSync(join(directory, 'README.md'))) fs.writeFileSync(join(directory, 'README.md'), `${title} 的说明：这是隔离环境里的测试项目。\n`)
  await ctx.workspaceRegistry.create(directory, title)
}
const sharedSkill = join(dshHome, 'skills/hx-shared-skill')
fs.mkdirSync(sharedSkill, { recursive: true })
fs.writeFileSync(join(sharedSkill, 'SKILL.md'), '---\nname: hx-shared-skill\ndescription: hx 共享技能，用来验证技能开关。\n---\nhx-shared-skill 正文。\n')

console.log(`partner preview: ${ctx.connection.authenticatedUrl(`http://127.0.0.1:${port}/`)}`)
const stop = async () => { await (app.shutdown ? app.shutdown.shutdown(0) : app.stop?.()); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
