/** Naming a conversation after its first rounds, over the real store, conductor and RPC and a scripted engine. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { createPartnerRpc } from '../../partner-rpc.js'
import { PartnerRegistry } from '../partners/registry.js'
import { PartnerConductor } from './conductor.js'
import { ConversationTitles, firstWords, normalizeTitle } from './title.js'

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'titles-'))
  const registry = new PartnerRegistry(root)
  const engine = scriptedEngine()
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: error => { throw error } })
  const titles = new ConversationTitles({ registry, conductor })
  const rpc = createPartnerRpc({ registry, conductor, settings: {}, feed: {}, suggestions: {}, engines: {} })
  t.after(async () => { titles.close(); await conductor.close(); registry.close(); rmSync(root, { recursive: true, force: true }) })
  const task = () => registry.createTask({ kind: 'dialogue', route: { engine: engine.id } })
  async function round(chatId, text, { reply = '好的', outcome = 'completed' } = {}) {
    await rpc('partners/send', { chatId, clientId: text, text })
    await delay(20)
    const handle = engine.handles.at(-1)
    handle.emit({ type: 'message', clientId: `a:${text}`, role: 'assistant', content: { text: reply } })
    handle.finish(outcome)
    await delay(20)
  }
  return { registry, conductor, engine, rpc, task, round, title: id => registry.task(id).title }
}

test('the first words are one short line, and only a short single line is a title', () => {
  assert.equal(firstWords('  帮我看看\n第二行'), '帮我看看')
  assert.equal(firstWords('长'.repeat(50)), `${'长'.repeat(40)}…`)
  assert.equal(firstWords(' \n '), '')
  assert.equal(normalizeTitle('标题：「官网首屏改版」。'), '官网首屏改版')
  assert.equal(normalizeTitle('标题：官网首屏改版。'), '官网首屏改版')
  assert.equal(normalizeTitle('"Release checklist"'), 'Release checklist')
  for (const none of ['-', '—', '', '一\n二', '长'.repeat(25), undefined]) assert.equal(normalizeTitle(none), null)
})

test('a conversation carries its first words until the first round names it, and tells who shows it', async t => {
  const { conductor, engine, task, round, title } = setup(t)
  const { id } = task()
  const heard = []
  conductor.subscribe(id, event => { if (event.type === 'title') heard.push(event.title) })
  engine.reply = async () => { heard.push(title(id)); return '官网首屏改版' }
  await round(id, '帮我想想官网第一屏怎么改 <b>')
  assert.deepEqual(heard, ['帮我想想官网第一屏怎么改 <b>', '官网首屏改版'])
  assert.equal(title(id), '官网首屏改版')
  assert.match(engine.completions[0].prompt, /User: 帮我想想官网第一屏怎么改 &lt;b&gt;\nAssistant: 好的/)
  await round(id, '再来一版')
  assert.equal(engine.completions.length, 1, 'a named conversation is not named again')
})

test('a name the user gave stays, also one given while the model was answering', async t => {
  const { engine, rpc, task, round, title } = setup(t)
  const first = task().id
  let answer
  engine.reply = () => new Promise(resolve => { answer = resolve })
  await round(first, '第一件事')
  await rpc('tasks/rename', { sessionId: first, title: '我的名字' })
  answer('模型的名字')
  await delay(20)
  assert.equal(title(first), '我的名字')
  await round(first, '第二件事')
  assert.equal(engine.completions.length, 1)
})

test('a greeting, a failure and a stopped round leave the naming to the next one, up to the third', async t => {
  const { engine, task, round, title } = setup(t)
  const { id } = task()
  engine.reply = async () => '-'
  await round(id, '你好')
  assert.equal(title(id), '你好')
  engine.reply = async () => { throw new Error('offline') }
  await round(id, '在吗')
  await round(id, '算了', { outcome: 'interrupted' })
  assert.equal(engine.completions.length, 2)
  engine.reply = async () => '晚了'
  await round(id, '查一下日志')
  assert.equal(title(id), '你好', 'a conversation well under way keeps the name it is known by')
})

test('a partner\'s own chat is never named', async t => {
  const { registry, engine, round } = setup(t)
  const partner = registry.create({ name: '林舟' })
  await round(partner.id, '早')
  assert.equal(engine.completions.length, 0)
})
