// 各引擎自己的快速模型，都用最低思考强度，一次请求一个回答。
import { mkdirSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AntigravityEngine } from '../../../packages/partners/core/antigravity/engine.js'
import { CODEX_CHAT_CONFIG, CodexEngine } from '../../../packages/partners/core/codex/engine.js'
import { findCodex } from '../../../packages/partners/core/codex/discovery.js'
import { OpencodeEngine } from '../../../packages/partners/core/opencode/engine.js'

const LIMIT_MS = 75_000
const RATE = /429|rate.?limit|too many requests|RESOURCE_EXHAUSTED/i
export const MODELS = {
  terra: { engine: 'codex', model: 'gpt-6.1-terra' }, luna: { engine: 'codex', model: 'gpt-6-luna' }, sol: { engine: 'codex', model: 'gpt-6.2-sol' },
  hydrogen: { engine: 'antigravity', provider: 'antigravity', model: 'gemini-4-hydrogen', reasoningEffort: 'low' },
  helium: { engine: 'antigravity', provider: 'antigravity', model: 'gemini-helium' },
  // DSH 走应用里登录的 DeepSeek 账号，要先临时启动一个 DSH 并让它听 EVAL_DSH_SOCKET；思考默认关掉（EVAL_EFFORT=off）。
  ds: { engine: 'dsh', provider: 'deepseek-account', model: 'deepseek-flash' },
}

async function codex(model) {
  const engine = new CodexEngine({ binaryPath: findCodex().path, ownConfig: () => false })
  // 和应用里只聊天的快速会话同一套配置（engine.js 的 chatOnly）：不带用户自己的插件、MCP 服务和钩子。
  const isolation = await engine.isolationConfig({ workingDir: tmpdir(), chatOnly: true })
  const chat = { cwd: tmpdir(), model, ephemeral: true, approvalPolicy: 'never', sandbox: 'read-only', baseInstructions: '你在和一位用户聊天。你是谁、怎样说话、能用哪些工具，都按开发者消息来。用用户的语言回答。', config: { ...CODEX_CHAT_CONFIG, ...isolation, 'features.goals': false } }
  return async (system, prompt, seen) => {
    const { thread } = await engine.host.request('thread/start', { ...chat, developerInstructions: system }, { timeoutMs: 60_000 })
    let text = ''
    let stop
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('超时')), LIMIT_MS)
        stop = engine.host.subscribeThread(thread.id, {
          notify: (method, params) => {
            if (method === 'error' && RATE.test(JSON.stringify(params.error))) seen.throttled = true
            if (method === 'error' && params.willRetry === false) seen.failure = params.error?.message
            if (method === 'item/completed' && params.item?.type === 'agentMessage') text = params.item.text
            if (method === 'turn/completed') { clearTimeout(timer); resolve() }
          },
          request: () => Promise.reject(new Error('没有可问的')), disconnected: () => reject(new Error('进程退出')),
        })
        engine.host.request('turn/start', { threadId: thread.id, input: [{ type: 'text', text: prompt, text_elements: [] }], effort: 'low' }, { timeoutMs: 60_000 }).catch(reject)
      })
      return text
    } finally {
      stop?.()
      engine.host.request('thread/unsubscribe', { threadId: thread.id }, { timeoutMs: 10_000 }).catch(() => {})
    }
  }
}

const dsh = (system, prompt) => new Promise((resolve, reject) => {
  const call = request({ socketPath: process.env.EVAL_DSH_SOCKET, path: '/', method: 'POST' }, async response => {
    let body = ''
    for await (const chunk of response) body += chunk
    const { text, error } = JSON.parse(body)
    if (error) reject(Object.assign(new Error(`${error.status ?? ''} ${error.message}`), { code: error.code }))
    else resolve(text)
  })
  call.on('error', reject)
  call.end(JSON.stringify({ system, prompt, effort: process.env.EVAL_EFFORT ?? 'off' }))
})

/** 打开一个快速模型；返回 `(system, prompt) => { text, ms, throttled, failure }`，从不抛错。 */
export async function open(key) {
  const { engine: id, provider, model, reasoningEffort } = MODELS[key]
  let reply
  if (id === 'codex') reply = await codex(model)
  else if (id === 'dsh') reply = dsh
  else {
    const dataDir = join(tmpdir(), `vora-group-eval-${id}-${process.pid}`)
    mkdirSync(dataDir, { recursive: true, mode: 0o700 })
    const home = process.env.HOME
    const engine = id === 'antigravity' ? new AntigravityEngine({ binaryPath: join(home, '.local/bin/agy'), dataDir }) : new OpencodeEngine({ binaryPath: join(home, '.opencode/bin/opencode'), dataDir })
    reply = (system, prompt) => engine.completeText({ route: { engine: id, provider, model, ...(reasoningEffort ? { reasoningEffort } : {}) }, system, prompt, signal: AbortSignal.timeout(LIMIT_MS) })
  }
  return async (system, prompt) => {
    const at = Date.now()
    const seen = { text: '', throttled: false, failure: null }
    try { seen.text = await reply(system, prompt, seen) } catch (error) {
      seen.failure = `${error?.code ?? ''} ${error?.message ?? error}`.trim()
      if (RATE.test(seen.failure)) seen.throttled = true
    }
    return { ...seen, ms: Date.now() - at }
  }
}
