import fs from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { assertIsolatedEnvironment } from './isolated-environment.mjs'

// An official Web Host on the caller's isolated DSH_HOME/DSH_PLUGINS_HOME
// with a model stub instead of any provider: no request leaves the machine.
// The stub records every request with the partner named in its system prompt
// and answers from per-partner scripts, else with an echo. The partner
// runtime is attached the way the Vora Host attaches it (apps/host/service.mjs),
// with `capabilities` as the built-in Apps get it. `withhold` names Host
// services the partner runtime does not see, as on a DSH without them (Cordis
// isolation, as a Loader entry's `isolate` does it). `codex` says where the runtime looks for Codex: nowhere by
// default, so no check meets the user's own Codex; a check of the Codex
// engine names the scripted app-server (codex-app-server-stub.mjs). `antigravity` does the same for `agy`, `opencode` for OpenCode, `pi` for Pi.

export const STUB_PROVIDER = 'hx-stub'
export const STUB_MODEL = 'hx-stub-model'
export const flat = message => (message.content ?? []).map(block => block.text ?? (block.type === 'tool-result' ? flat({ content: block.content }) : '')).join('')
export const textChunks = text => [{ type: 'block-start', index: 0, blockType: 'text' }, { type: 'text-delta', index: 0, text }, { type: 'block-end', index: 0, block: { type: 'text', text } }, { type: 'usage', usage: { inputTokens: 10, outputTokens: 2 } }, { type: 'finish', reason: { kind: 'stop' } }]
// The time-context readings among a step's or a request's messages (the partner clock, KB-226).
export const clockReadings = messages => messages.filter(message => message.source?.kind === 'plugin' && message.source.plugin === 'time-context').map(flat)
// The calendar date of `when` in `timeZone`, as a reading prints it.
export const dateIn = (timeZone, when = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(when)
export const callChunks = (id, name, args) => [{ type: 'block-start', index: 0, blockType: 'tool-call' }, { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: JSON.stringify(args) }, { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: JSON.stringify(args) } }, { type: 'finish', reason: { kind: 'tool-calls' } }]

export const NO_CODEX = Object.freeze({ searchPath: false, appLocations: [] })
export const NO_ANTIGRAVITY = Object.freeze({ env: { PATH: '' }, locations: [], appLocations: [] })
export const NO_OPENCODE = Object.freeze({ env: { PATH: '' }, locations: [] })

export const NO_PI = Object.freeze({ env: { PATH: '' }, locations: [] })

export async function startPartnerHost({ workingDirectory, plugins = [], withhold = [], codex = NO_CODEX, antigravity = NO_ANTIGRAVITY, opencode = NO_OPENCODE, pi = NO_PI } = {}) {
  const { dshHome, pluginsHome } = assertIsolatedEnvironment()
  const { requireDSH, runtimeRoot } = await import('./dsh-runtime.mjs')
  const load = name => import(pathToFileURL(requireDSH.resolve(name)))
  const boot = await load('@deepseek-ai/dsh-app-boot')
  const { LlmAdapter } = await load('@deepseek-ai/dsh-llm')
  const bootFile = fs.readdirSync(join(runtimeRoot, 'lib')).find(name => /^profile-boot-.*\.js$/.test(name) && /export \{ runProfile \}/.test(fs.readFileSync(join(runtimeRoot, 'lib', name), 'utf8')))
  const { runProfile } = await import(pathToFileURL(join(runtimeRoot, 'lib', bootFile)))
  const anchor = join(runtimeRoot, 'package.json')
  const profile = join(dshHome, 'profiles/web')
  if (!fs.existsSync(join(profile, 'package.json'))) {
    boot.initProfile(profile, ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    fs.writeFileSync(join(profile, 'cordis.patch.yml'), JSON.stringify([{ id: 'webserver', config: { host: '127.0.0.1', port: 0 } }]))
  }
  // Every session without a route of its own answers from the stub too.
  fs.writeFileSync(join(dshHome, 'settings.yaml'), `agent-default-model:\n  provider: ${STUB_PROVIDER}\n  model: ${STUB_MODEL}\n`)
  if (workingDirectory) process.chdir(workingDirectory)
  const app = await runProfile({ environment: boot.loadLayeredEnv('dsh', process.cwd()), profile: 'web', resolvedProfile: { profile: boot.loadProfileDirectory('dsh', profile, anchor), installAnchor: anchor }, patchFiles: [], args: ['--no-open'] })
  const ctx = app.ctx
  const requests = []
  const steps = []
  const scripts = new Map()
  class Stub extends LlmAdapter {
    // The one model the stub source lists, so the model picker can choose it.
    listModels(provider) { return Promise.resolve([{ provider, id: STUB_MODEL, name: '桩模型' }]) }
    resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model, context: { contextWindow: 200000 } }) }
    async *stream(options) {
      const system = options.messages.filter(message => message.role === 'system').map(flat).join('\n')
      const partner = /你的名字是「([^」]+)」/.exec(system)?.[1] ?? null
      const record = { partner, system, input: options.messages.map(flat).join('\n'), messages: options.messages, signal: options.signal }
      requests.push(record)
      const next = (partner ? scripts.get(partner) : scripts.get(null))?.shift()
      // The user's own words: DSH and plugins append context snapshots (the clock, runtime context) after them.
      const last = options.messages.findLast(message => message.role === 'user' && message.source?.form !== 'snapshot')
      for (const chunk of next ? await next(record) : textChunks(`收到：${last ? flat(last).slice(-40) : ''}`)) yield chunk
    }
  }
  await ctx.plugin({ inject: ['llm'], apply(scope) { scope.llm.registerAdapter([STUB_PROVIDER], new Stub()) } })
  // What each model step took in: the batch agent/pre-step lets in, which
  // DSH appends to the Session right after the step starts. It is read from
  // those events rather than from a pre-step listener of the harness: the
  // listeners an Agent composes (the partner's clock, the global-memory
  // filter) are added later and wrap every earlier one, so an early listener
  // sees the batch before they act on it (KB-226).
  const entering = new Map()
  ctx.on('session/event', (session, event) => {
    if (event.type === 'step/start') entering.set(session.id, steps.push({ agentId: session.id, messages: [] }) - 1)
    else if (event.type === 'user/message' && entering.has(session.id)) steps[entering.get(session.id)].messages.push(event.data)
    else if (!['system/message', 'agent/inbox/spliced'].includes(event.type)) entering.delete(session.id)
  })
  const { createPartnersHost } = await import('../packages/runtime-adapter/partners-host.mjs')
  const { createAppCapabilities } = await import('../apps/host/app-capabilities.mjs')
  const scope = withhold.reduce((parent, service) => parent.isolate(service, `hx-withheld:${service}`), ctx)
  const partners = createPartnersHost({ ctx: scope, root: join(pluginsHome, 'assistant'), codex, antigravity, opencode, pi })
  const capabilities = createAppCapabilities(partners)
  for (const plugin of plugins) await ctx.plugin(plugin)
  return {
    app, ctx, requests, steps, scripts, partners, capabilities, ...partners,
    nextEvent(partnerId, match, ms = 30_000) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { stop(); reject(Error('timed out waiting for a partner event')) }, ms)
        const stop = partners.conductor.subscribe(partnerId, event => { if (match(event)) { clearTimeout(timer); stop(); resolve(event) } })
      })
    },
    async waitFor(predicate, label, ms = 30_000) {
      const started = Date.now()
      while (!predicate()) {
        if (Date.now() - started > ms) throw Error(`timed out waiting for ${label}`)
        await new Promise(resolve => setTimeout(resolve, 10))
      }
    },
    // Ends the Host process the way DSH shuts down, with the given exit code.
    async stop(code = process.exitCode ?? 0) {
      await partners.close()
      return app.shutdown.shutdown(code)
    },
  }
}
