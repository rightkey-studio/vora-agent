import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ModelBridge } from '../packages/dsh-news/dsh/model.js'
import { NewsStore } from '../packages/dsh-news/dsh/store.js'
import { effectiveSettings } from '../packages/dsh-news/dsh/config.js'
import { inTask } from '../packages/dsh-news/dsh/runtime.js'
import { rules } from '../packages/dsh-news/dsh/editorial/prompts.js'
import { chatJson } from '../packages/dsh-news/dsh/providers/llm.js'
import { z } from 'zod'
const seen = [],
  registrations = new Map(),
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'news-model-')))
const store = new NewsStore(join(dir, 'news.sqlite'))
let responseStatus = 200
const server = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  seen.push({ url: req.url, key: req.headers.authorization, body: JSON.parse(body) })
  if (responseStatus !== 200) {
    res.writeHead(responseStatus, { 'content-type': 'application/json' })
    res.end(
      JSON.stringify({
        error: { message: 'fixture refusal ' + responseStatus, type: 'invalid_request_error' },
      }),
    )
    return
  }
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  for (const [delta, finish_reason] of [
    [{ role: 'assistant', content: '{"ok":true}' }, null],
    [{}, 'stop'],
  ])
    res.write(
      'data: ' +
        JSON.stringify({
          id: 'test',
          object: 'chat.completion.chunk',
          created: 1,
          model: 'fixture-model',
          choices: [{ index: 0, delta, finish_reason }],
        }) +
        '\n\n',
    )
  res.end('data: [DONE]\n\n')
})
await new Promise((resolve, reject) => {
  server.once('error', reject)
  server.listen(0, '127.0.0.1', resolve)
})
const port = server.address().port
const ctx = {
  llm: {
    registerAdapter(providers, adapter) {
      for (const p of providers) {
        assert.ok(!registrations.has(p))
        registrations.set(p, adapter)
      }
      return () => providers.forEach((p) => registrations.delete(p))
    },
    resolveModelInfo(provider, model) {
      return registrations.get(provider).resolveModel(provider, model)
    },
    async prepareCall(config, signal) {
      const prepared = await registrations
        .get(config.provider)
        .prepareCall(config.provider, config.model, signal)
      return { config, stream: (options) => prepared.stream(options) }
    },
  },
}
const bridge = new ModelBridge(ctx)
const settings = effectiveSettings({
  modelMode: 'custom',
  baseUrl: `http://127.0.0.1:${port}/first/v1`,
  customModel: 'fixture-model',
  apiKey: 'fixture-key-a',
  egressProxyUrl: '',
})
const controller = new AbortController()
try {
  await inTask({ store, settings, rules: rules(), model: bridge, signal: controller.signal }, async () => {
    const original = await bridge.resolve('score')
    const changed = await bridge.customRoute({
      ...settings,
      baseUrl: `http://127.0.0.1:${port}/second/v1`,
      apiKey: 'fixture-key-b',
    })
    assert.notEqual(changed.provider, bridge.route(original).provider)
    const prepared = await bridge.prepare(original, { maxTokens: 1024 }, controller.signal)
    assert.equal(prepared.config.maxTokens, 1024, 'plain text routes retain the stage output budget')
    const result = await chatJson({
      model: original,
      purpose: 'test',
      subject: 'frozen',
      system: 'Return JSON.',
      user: 'test',
      schema: z.object({ ok: z.boolean() }),
      maxTokens: 1024,
    })
    assert.equal(result.data.ok, true)
    assert.equal(seen.length, 1)
    assert.equal(seen[0].url, '/first/v1/chat/completions')
    assert.equal(seen[0].key, 'Bearer fixture-key-a')
    assert.equal(seen[0].body.model, 'fixture-model')
    const before = seen.length
    await chatJson({
      model: original,
      purpose: 'test',
      subject: 'frozen',
      system: 'Return JSON.',
      user: 'test',
      schema: z.object({ ok: z.boolean() }),
      maxTokens: 1024,
    })
    assert.equal(seen.length, before, 'saved response does not reach HTTP again')
    assert.doesNotMatch(JSON.stringify(store.all('SELECT request,response FROM receipts')), /fixture-key/)
    const reasoning = 'reasoning-fixture'
    bridge.routes.set(reasoning, {
      provider: bridge.route(original).provider,
      model: 'fixture-model',
      reasoningEffort: 'high',
      limits: { defaultMaxTokens: 16384 },
      vision: false,
    })
    const high = await bridge.prepare(reasoning, { maxTokens: 1024 }, controller.signal)
    assert.equal(high.config.maxTokens, 16384)
    assert.equal(high.config.reasoningEffort, 'high')
    for (const [status, retryable] of [
      [401, false],
      [429, true],
    ]) {
      responseStatus = status
      await assert.rejects(
        chatJson({
          model: original,
          purpose: 'refusal',
          subject: String(status),
          system: 'Return JSON.',
          user: 'test',
          schema: z.object({ ok: z.boolean() }),
        }),
        (error) => error.status === status && error.retryable === retryable,
      )
      const receipt = store.one(
        'SELECT status,response FROM receipts WHERE purpose=? AND subject=?',
        'refusal',
        String(status),
      )
      assert.equal(receipt.status, 'rejected')
      assert.ok(JSON.parse(receipt.response).finish.failure)
    }
    responseStatus = 200
    settings.baseUrl = `http://127.0.0.1:${port}/second/v1`
    settings.apiKey = 'fixture-key-b'
    const next = await bridge.resolve('score')
    await chatJson({
      model: next,
      purpose: 'test',
      subject: 'new-settings',
      system: 'Return JSON.',
      user: 'test',
      schema: z.object({ ok: z.boolean() }),
    })
    assert.equal(seen.at(-1).url, '/second/v1/chat/completions')
    assert.equal(seen.at(-1).key, 'Bearer fixture-key-b')
  })
  console.log(
    'news model checks passed: official adapter HTTP, frozen endpoint/key across config changes, plain-text output, reasoning output budget, secret-free receipts and response replay without HTTP',
  )
} finally {
  bridge.close()
  assert.equal(registrations.size, 0)
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  store.close()
  rmSync(dir, { recursive: true, force: true })
}
