// Loaded only by the isolated integration harness. Tool calls still use DSH's approval service.
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const provider = 'vora-offline'
const model = 'vora-smoke'
const tool = 'vora_test_approval'

/** Bind a deterministic model to fresh test chats without changing the production model catalog. */
export async function installOfflineModel(ctx, runtime) {
  if (process.env.DSH_VORA_PROVIDER !== 'mock') throw Error('Isolated test account required')
  const anchor = join(runtime, 'node_modules/@deepseek-ai/dsh/package.json')
  const { LlmAdapter } = await import(pathToFileURL(createRequire(anchor).resolve('@deepseek-ai/dsh-llm')))
  class Offline extends LlmAdapter {
    async listModels() { return [await this.resolveModel(provider, model)] }
    async resolveModel(provider, id) { return { provider, id, name: id, context: { contextWindow: 200000 } } }
    async *stream({ messages, signal }) {
      const last = messages.findLast(message => message.source?.form !== 'snapshot')
      const input = last?.role === 'user' ? last.content.map(block => block.text ?? '').join('') : ''
      if (input.includes('#审批')) {
        const id = randomUUID()
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index: 0, id, name: tool, argumentsDelta: '{}' }
        yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name: tool, arguments: '{}' } }
      } else {
        if (input.includes('#慢')) await delay(30000, null, { signal })
        const text = 'offline-ok'
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text }
        yield { type: 'block-end', index: 0, block: { type: 'text', text } }
      }
      yield { type: 'usage', usage: { inputTokens: 20, outputTokens: 4 } }
      yield { type: 'finish', reason: { kind: input.includes('#审批') ? 'tool-calls' : 'stop' } }
    }
  }
  await ctx.plugin({
    name: 'vora-offline-model', inject: ['llm', 'tools', 'approval'],
    apply(scope) {
      scope.llm.registerAdapter([provider], new Offline())
      scope.tools.register({
        name: tool, description: 'Check an approval without changing files.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
        output: { schema: { type: 'object', additionalProperties: true }, render: (_, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        async execute(_, exec) {
          const outcome = await scope.approval.request({
            agent: exec.agent, toolName: tool, callId: exec.callId, reason: '测试审批', signal: exec.signal,
          })
          return { outcome }
        },
      })
    },
  })
  return (registry, sessionId) => {
    const session = registry.session(sessionId)
    if (!session.engineSessionId) registry.setRoute(sessionId, { engine: 'dsh', preset: 'standard', provider, model })
    else if (session.route.provider !== provider) throw Error('Unexpected test session provider')
  }
}
