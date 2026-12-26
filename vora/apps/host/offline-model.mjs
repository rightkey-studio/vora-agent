// Loaded only by the isolated integration harness. Tool calls still use DSH's approval service.
import { appendFileSync } from 'node:fs'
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
      const last = messages.findLast(message => message.source?.form !== 'snapshot' && message.source?.form !== 'catalog')
      const input = last?.role === 'user' ? last.content.map(block => block.text ?? '').join('') : ''
      const question = input.includes('#提问')
      const mcp = input === '#MCP'
      const fixture = [
        ['#工作台', ['organizer_get_item', { itemId: 'DEMO-1' }]],
        ['#工具 ', [input.slice('#工具 '.length), { title: '周报' }]],
        ['#稍后 ', [input.slice('#稍后 '.length), { title: '周报' }]],
        ['#写入 ', ['write', { file_path: input.slice('#写入 '.length), content: 'offline-write' }]],
      ].find(([tag]) => input.includes(tag))?.[1]
      const action = fixture || question || mcp || input.includes('#审批')
      if (action) {
        const name = fixture ? fixture[0] : question ? 'ask_user_question' : mcp ? 'mcp__vora_fixture__marker' : tool
        const args = fixture ? fixture[1] : question
          ? { questions: [{ id: 'color', question: '请选择一个颜色', options: [{ label: '蓝色' }, { label: '绿色' }] }] }
          : input.includes('#审批超时') ? { timeout: true } : {}
        // Time for the test to change the session's tools under a step that has begun.
        if (input.startsWith('#稍后 ')) await delay(3000, null, { signal })
        const encoded = JSON.stringify(args)
        const id = randomUUID()
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: encoded }
        yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: encoded } }
      } else {
        if (input.includes('#慢')) await delay(30000, null, { signal })
        // What the test wants said, after the time it takes to write it.
        const wanted = input.startsWith('#说 ')
        if (wanted) await delay(1500, null, { signal })
        const text = wanted ? input.slice('#说 '.length) : 'offline-ok'
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text }
        yield { type: 'block-end', index: 0, block: { type: 'text', text } }
      }
      yield { type: 'usage', usage: { inputTokens: 20, outputTokens: 4 } }
      yield { type: 'finish', reason: { kind: action ? 'tool-calls' : 'stop' } }
    }
  }
  await ctx.plugin({
    name: 'vora-offline-model', inject: ['llm', 'tools', 'approval'],
    apply(scope) {
      scope.llm.registerAdapter([provider], new Offline())
      scope.tools.register({
        name: tool, description: 'Append a test marker only after explicit approval.',
        parameters: { type: 'object', properties: { timeout: { type: 'boolean' } }, additionalProperties: false },
        output: { schema: { type: 'object', additionalProperties: true }, render: (_, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        async execute(args, exec) {
          const signal = args.timeout ? AbortSignal.any([exec.signal, AbortSignal.timeout(1200)]) : exec.signal
          const outcome = await scope.approval.request({
            agent: exec.agent, toolName: tool, callId: exec.callId, reason: '测试审批：写入一份测试文件', signal,
          })
          if (outcome === 'allowed-once' && !signal.aborted) {
            appendFileSync(join(process.env.DSH_HOME, 'approval-test.log'), exec.callId + '\n')
          }
          return { outcome }
        },
      })
    },
  })
  return (registry, sessionId) => {
    const session = registry.session(sessionId)
    if (!session.engineSessionId) registry.setRoute(sessionId, { engine: 'dsh', preset: 'standard', provider, model })
    else if (session.engine === 'codex' && session.route.provider === 'codex' && process.env.CODEX_STUB_MODE === 'ready') return
    else if (session.route.provider !== provider) throw Error('Unexpected test session provider')
  }
}
