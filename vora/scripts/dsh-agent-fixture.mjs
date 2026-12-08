import { pathToFileURL } from 'node:url'
import { requireDSH } from './dsh-runtime.mjs'
const load = name => import(pathToFileURL(requireDSH.resolve(name)))
const { Context } = await load('@deepseek-ai/cordis')
const { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } = await load('@deepseek-ai/dsh-agent-loop-testkit')
const contexts = new Set()
export async function createSessionInbox(id, meta = {}) {
  const context = new Context()
  contexts.add(context)
  await mountAgentLoopTestDependencies(context)
  const harness = await mountAgentLoopTestHarness(context)
  const nativeAgent = await harness.create(id, {}, meta)
  const inbox = new Proxy(nativeAgent.inbox, {
    get(target, key) {
      if (key === 'claim') return (targetQueue, turn) => harness.claim(nativeAgent, targetQueue, turn)
      const value = Reflect.get(target, key)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
  return { session: nativeAgent.session, inbox, nativeAgent, context, harness }
}
export async function disposeAgentFixtures() {
  for (const context of contexts) await context.fiber.dispose()
  contexts.clear()
}
process.once('beforeExit', disposeAgentFixtures)
