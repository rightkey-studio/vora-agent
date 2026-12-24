/** Learning about the user from their conversations, over the real store, conductor and RPC and a scripted engine. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { createPartnerRpc } from '../../partner-rpc.js'
import { PartnerRegistry } from '../partners/registry.js'
import { withMemory } from './capabilities.js'
import { PartnerConductor } from './conductor.js'
import { ProfileStudy, studyChanges } from './profile-study.js'

const DAY = 24 * 60 * 60_000
const answer = (...changes) => JSON.stringify({ thinking: '', changes })

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'study-'))
  let now = 100 * DAY
  const registry = new PartnerRegistry(root, { now: () => now++ })
  const engine = scriptedEngine()
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: error => { throw error } })
  const study = new ProfileStudy({ registry, conductor })
  const rpc = createPartnerRpc({ registry, conductor, settings: {}, feed: {}, suggestions: {}, engines: {} })
  t.after(async () => { study.close(); await conductor.close(); registry.close(); rmSync(root, { recursive: true, force: true }) })
  const { id: chatId } = registry.createTask({ kind: 'dialogue', route: { engine: engine.id } })
  const write = (sessionId, ...words) => { for (const text of words) registry.appendMessage(sessionId, { role: 'user', source: 'user', content: { text } }) }
  async function round(text) {
    await rpc('partners/send', { chatId, clientId: text, text })
    await delay(20)
    engine.handles.at(-1).finish()
    await delay(20)
  }
  const learned = async () => (await rpc('partners/user', {})).learned.items.map(item => item.text)
  return { registry, engine, study, rpc, chatId, write, round, learned, pass: ms => { now += ms } }
}

test('only changes that rest on the messages they name are taken', () => {
  const add = (text, evidence, stated = false) => ({ action: 'add', text, evidence, stated })
  const kept = raw => studyChanges(raw, 5)?.map(change => change.text)
  assert.deepEqual(kept('```json\n' + answer(add('a', [1, 2]), add('b', [1]), add('c', [1, 1]), add('d', [1, 9]), add('e', [3], true), add('f', []), add(`key ${'x'.repeat(30)}`, [1, 2])) + '\n```'), ['a', 'e'])
  assert.deepEqual(studyChanges(answer({ action: 'erase', evidence: [1, 2] }, null), 5), [])
  assert.equal(studyChanges('nothing to change', 5), null)
})

test('a study waits for enough words, runs once a day, and reaches every model', async t => {
  const { registry, engine, chatId, write, round, learned, pass } = setup(t)
  engine.reply = async () => answer({ action: 'add', text: '用户先看结论，再看理由。', evidence: [1, 3] })
  await round('先说结论')
  assert.equal(engine.completions.length, 0)
  const quiet = registry.create({ name: '不记事的' })
  registry.update(quiet.id, { capabilities: withMemory(registry.capabilities(quiet.id), false) })
  write(quiet.canonicalSessionId, '这句不该被读到')
  write(chatId, '二', '三 <b>', '四', '五')
  await round('六')
  assert.equal(engine.completions.length, 1)
  const [{ prompt }] = engine.completions
  assert.match(prompt, /\[1\] 先说结论\n\[2\] 二\n\[3\] 三 &lt;b&gt;/)
  assert.doesNotMatch(prompt, /不该被读到/)
  assert.deepEqual(await learned(), ['用户先看结论，再看理由。'])
  assert.match(registry.user.text(), /从对话里了解到的[\s\S]*\n- 用户先看结论/)
  write(chatId, ...'abcdefg')
  await round('当天不再整理')
  assert.equal(engine.completions.length, 1)
  pass(DAY)
  await round('第二天')
  assert.equal(engine.completions.length, 2)
  assert.doesNotMatch(engine.completions[1].prompt, /先说结论/, 'what was read is not read again')
})

test('the user has the last word: a corrected line stays, a deleted one does not return, and off is off', async t => {
  const { registry, engine, rpc, chatId, write, round, learned, pass } = setup(t)
  const add = text => ({ action: 'add', text, evidence: [1, 2] })
  engine.reply = async () => answer(add('一'), add('二'), add('三'))
  write(chatId, ...'abcdef')
  await round('g')
  const [one, two, three] = registry.learned.read().items
  await rpc('partners/user/learned/set', { id: one.id, text: ' 我改过的\n一条 ' })
  await rpc('partners/user/learned/remove', { id: two.id })
  await assert.rejects(rpc('partners/user/learned/set', { id: three.id, text: '  ' }), { code: 'invalid-text' })
  await assert.rejects(rpc('partners/user/learned/set', { id: two.id, text: '还在吗' }), { code: 'not-found' })
  engine.reply = async () => answer({ action: 'update', id: one.id, text: '模型改的', evidence: [1, 2] }, { action: 'remove', id: one.id, evidence: [1] }, add('二'), { action: 'update', id: three.id, text: '三，更准', evidence: [1, 2] })
  pass(DAY)
  write(chatId, ...'abcdef')
  await round('h')
  assert.match(engine.completions[1].prompt, /\(fixed\): 我改过的 一条/)
  assert.match(engine.completions[1].prompt, /<dismissed>\n二\n/)
  assert.deepEqual(await learned(), ['我改过的 一条', '三，更准'])
  await rpc('partners/user/learned/enabled', { enabled: false })
  assert.equal(registry.user.text(), '')
  pass(DAY)
  write(chatId, ...'abcdef')
  await round('i')
  assert.equal(engine.completions.length, 2)
})

test('a failed study is tried again after an hour, and one the user switched off meanwhile changes nothing', async t => {
  const { engine, rpc, chatId, write, round, learned, pass } = setup(t)
  engine.reply = async () => { throw new Error('offline') }
  write(chatId, ...'abcdef')
  await round('一')
  await round('二')
  assert.equal(engine.completions.length, 1)
  pass(DAY / 24)
  let settle
  engine.reply = () => new Promise(resolve => { settle = resolve })
  await round('三')
  await rpc('partners/user/learned/enabled', { enabled: false })
  settle(answer({ action: 'add', text: '晚到的', evidence: [1, 2] }))
  await delay(20)
  assert.deepEqual(await learned(), [])
})
