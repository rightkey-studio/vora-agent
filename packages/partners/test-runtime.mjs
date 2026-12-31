/** A whole partner runtime for tests, on an engine whose turns the test drives. */
import { scriptedEngine } from '../../scripts/partner-scripted-engine.mjs'
import { createPartnerRpc, createPartnersRuntime } from './index.mjs'

const NOWHERE = { env: { PATH: '' }, locations: [], appLocations: [] }

/**
 * What the partners say is `script.speak(name, input, use)`: the words, after what it did with the tools. `script.judge` answers who takes a message.
 * @param {{ after(run: () => unknown): void }} t @param {string} root @param {object} script
 */
export function openRuntime(t, root, script) {
  const engine = Object.assign(scriptedEngine({ steer: true }), { id: 'dsh' })
  engine.auxiliaryDefault = { provider: 'hx-source', model: 'hx-model-b' }
  engine.reply = request => script.judge(request)
  const { start } = engine
  engine.start = async spec => {
    const handle = await start(spec)
    if (!spec.chatOnly) return handle
    const { send } = handle
    handle.send = input => {
      send(input)
      const use = (name, args) => spec.tools().find(tool => tool.name === name).execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: input.inputs }) })
      void Promise.resolve(script.speak(spec.title, input, use)).then(text => {
        if (!handle.running) return
        if (text) handle.emit({ type: 'message', role: 'assistant', clientId: `v${Math.random()}`, content: { text } })
        handle.finish()
      })
    }
    return handle
  }
  const warnings = []
  const logger = { debug() {}, info() {}, warn: (what, error) => warnings.push(`${what}: ${error?.message}`), error: (what, error) => warnings.push(`${what}: ${error?.message}`) }
  const partners = createPartnersRuntime({ root, dshEngine: engine, defaultRoute: { engine: 'dsh', provider: 'hx-source', model: 'hx-model-b' }, logger, codex: { searchPath: false, appLocations: [] }, antigravity: NOWHERE, opencode: NOWHERE, pi: NOWHERE })
  t.after(() => partners.close())
  const rpc = createPartnerRpc(partners)
  return { partners, rpc, engine, warnings, workers: () => engine.handles.filter(handle => !handle.spec.chatOnly && handle.sent.length) }
}
