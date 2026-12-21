/** Opt-in probe for a signed-in installation. Credentials are resolved only by the native provider. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { createService } from '../apps/host/service.mjs'

const [source, provider, credentialPath] = process.argv.slice(2)
assert(source && ['deepseek-account', 'codex'].includes(provider))
assert(!credentialPath || (provider === 'deepseek-account' && isAbsolute(credentialPath)))
const runtime = resolve(source)
const original = process.cwd()
const home = realpathSync.native(mkdtempSync(join(tmpdir(), 'vora-live-')))
const project = join(home, 'workspace')
mkdirSync(project)
process.chdir(project)
Object.assign(process.env, { DSH_HOME: home, DSH_PLUGINS_HOME: join(home, 'plugins'), DSH_VORA_PROVIDER: 'mock' })
mkdirSync(process.env.DSH_PLUGINS_HOME)
writeFileSync(join(home, 'plugins/config.json'), JSON.stringify({ assistant: { backgroundMaintenance: false, autoRecall: false } }))
if (credentialPath) {
  const dir = join(home, 'profiles/vora-desktop')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'cordis.patch.yml'), JSON.stringify([{ id: 'credentials', config: { path: credentialPath } }]))
}
const token = randomUUID().slice(0, 8)
const tool = 'vora_verify'
let calls = 0
async function exercise(ctx, request) {
  const dsh = provider === 'deepseek-account'
  if (dsh) {
    assert.equal((await ctx.deepseekAccount.getState()).status, 'credential-stored')
    await ctx.plugin({
      name: 'vora-live-check', inject: ['tools', 'approval'],
      apply(scope) {
        scope.tools.register({
          name: tool, description: 'Return the test marker after human confirmation. No parameters.',
          parameters: { type: 'object', properties: {}, additionalProperties: false },
          output: { schema: { type: 'object', additionalProperties: true }, render: (_, value) => [{ type: 'text', text: JSON.stringify(value) }] },
          async execute(_, exec) {
            const outcome = await scope.approval.request({ agent: exec.agent, callId: exec.callId,
              toolName: tool, reason: 'Vora verification', signal: exec.signal })
            assert.equal(outcome, 'allowed-once')
            assert.equal(++calls, 1)
            return { marker: token }
          },
        })
      },
    })
  }
  const engine = dsh ? 'dsh' : 'codex'
  const workspace = await ctx.workspaceRegistry.create(project)
  const createdProject = await request('projects/create', { name: 'provider-test', folders: [workspace.path] })
  const { id: chatId } = await request('tasks/draft', { engine, projectId: createdProject.id })
  const info = await request('partners/model', { chatId })
  const models = info.catalog.sources.find(row => row.id === provider)?.models ?? []
  console.log('CHECK', provider, models.length, 'models')
  const model = models.find(row => /flash|mini/i.test(row.id)) ?? models[0]
  assert(model)
  await request('partners/model/set', { chatId, engine, provider, model: model.id })
  const text = dsh ? 'Call vora_verify once and reply with only its marker. Do not call any other tool.'
    : 'Reply only with VORA_READY. Do not use tools or inspect files.'
  await request('partners/send', { chatId, clientId: randomUUID(), text })
  const limit = Date.now() + 90000
  const answered = new Set()
  while (Date.now() < limit) {
    const chat = await request('partners/chat', { chatId })
    for (const pending of chat.interactions) {
      assert(dsh && pending.kind === 'approval' && pending.toolName === tool && pending.reason === 'Vora verification')
      if (answered.has(pending.id)) continue
      answered.add(pending.id)
      await request('partners/respond', { chatId, interactionId: pending.id, answer: { decision: 'allow' } })
    }
    if (chat.messages.some(row => row.role === 'assistant' && row.content?.text?.includes(dsh ? token : 'VORA_READY'))) {
      assert(!dsh || (answered.size === 1 && calls === 1))
      console.log('CHECK', provider, 'reply verified, approved tools', calls)
      return
    }
    if (chat.messages.some(row => row.role === 'error')) throw Error('Model failed')
    await delay(250)
  }
  throw Error('Response timed out')
}
let code = 1
let app, service
try {
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  app = await start({ home })
  service = await createService({ ctx: app.ctx, home, runtime })
  await exercise(app.ctx, service.request)
  code = 0
} catch (error) {
  console.log('CHECK', provider, 'failed', error.code ?? error.name)
} finally {
  process.chdir(original)
  await service?.close()
  process.on('exit', () => rmSync(home, { recursive: true, force: true, maxRetries: 4 }))
  if (app) await app.shutdown.shutdown(code)
  process.exitCode = code
}
