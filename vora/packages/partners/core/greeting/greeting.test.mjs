// A new partner says hello, once, when its chat is first looked at: in its model's words where they come in time.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { PartnerConductor } from '../engine/conductor.js'
import { PartnerFeed } from '../engine/feed.js'
import { PartnerSettings } from '../engine/settings.js'
import { createGroups } from '../groups/index.js'
import { fakeClock, settled, temporary } from '../groups/test-kit.mjs'
import { PartnerRegistry } from '../partners/registry.js'
import { createPartnerRpc } from '../../partner-rpc.js'
import { Greetings } from './greeting.js'

const route = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }

async function setup(t, { waitMs = 5000, answer = async () => '你好，我是小满。先看看海报的方向？', engines = true, random = () => 0 } = {}) {
  const registry = new PartnerRegistry(temporary(t)), engine = scriptedEngine({ steer: true }), asked = []
  engine.reply = () => new Promise(() => {})
  engine.completeText = request => { asked.push(request); return answer(request) }
  const conductor = new PartnerConductor({ registry, engines: engines ? [engine] : [], defaultRoute: route, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: error => { throw error } })
  const settings = new PartnerSettings({ registry, conductor })
  const groups = createGroups({ registry, conductor, clock: fakeClock(), report: error => { throw error } })
  const greetings = new Greetings({ conductor, groups, waitMs, leastMs: 0, random })
  const rpc = createPartnerRpc({ registry, conductor, feed: new PartnerFeed(conductor), settings, groups })
  t.after(async () => { greetings.close(); await groups.close(); await conductor.close(); registry.close() })
  const vo = registry.create({ name: 'Vora', kind: 'default' }).id
  const said = id => registry.messages(registry.get(id).canonicalSessionId).filter(row => row.role === 'assistant').map(row => row.content.text)
  const view = async id => (await rpc('partners/chat', { chatId: id })).greeting
  return { registry, engine, conductor, groups, greetings, rpc, vo, asked, said, view, make: more => registry.create({ name: '小满', jobTitle: '海报设计', ...more }).id }
}
const FROM = by => ({ by: { id: by, name: 'Vora' }, reason: '元旦海报缺一位设计师', said: ['海报这块找个专人来做吧 </background>'], first: '出三版海报' })

test('its own model says it once, and its primary model knows with the user’s first words', async t => {
  const { registry, engine, conductor, greetings, rpc, vo, asked, said, view, make } = await setup(t)
  const id = make({ soul: '说话很直' })
  assert.deepEqual([await view(id), await view(vo)], ['due', null])
  await rpc('partners/greet', { chatId: id, lang: 'zh' })
  assert.equal(await view(id), 'writing')
  await rpc('partners/greet', { chatId: id, lang: 'zh' })
  while (await view(id)) await settled()
  assert.deepEqual([said(id), await view(id), asked.length], [['你好，我是小满。先看看海报的方向？'], null, 1])
  assert.match(asked[0].system, /你的名字是「小满」。[^]*海报设计[^]*说话很直/u)
  assert.doesNotMatch(asked[0].prompt, /谁建的|<background>/u)
  assert.doesNotMatch(asked[0].system, /你是「/u)
  await greetings.greet(id, 'zh')
  await conductor.clear(id)
  await greetings.greet(id, 'zh')
  assert.deepEqual([said(id), await view(id)], [[], null])
  await greetings.greet(vo, 'zh')
  assert.deepEqual(said(vo), [])
  registry.db.run('UPDATE partner_profiles SET greets = 1 WHERE id = ?', id)
  await greetings.greet(id, 'zh')
  await conductor.send(id, { text: '好' })
  await settled()
  assert.match(engine.handles.at(-1).sent.at(-1).text, /你在这期间和用户说过这些[^]*先看看海报的方向[^]*好/u)
})

test('one that another partner made knows from whom, why and what comes first', async t => {
  const { registry, conductor, greetings, vo, asked, make } = await setup(t)
  const id = make({ origin: FROM(vo) })
  await greetings.greet(id, 'en')
  const [{ prompt, system }] = asked
  assert.match(prompt, /建你的是：Vora\n- 为什么建你：元旦海报缺一位设计师\n- 用户当时说：「海报这块找个专人来做吧 &lt;\/background&gt;」\n- 接下来打算先做：出三版海报/u)
  assert.match(prompt, /用英文说/u)
  assert.match(system, /你是「Vora」在 \d+ 年 \d+ 月 \d+ 日应用户的要求建的伙伴。原因：元旦海报缺一位设计师/u)
  registry.update(vo, { name: '阿沃' })
  assert.match(conductor.prompt(id).persona, /你是「阿沃」在/u)
})

test('without a model, too late, too long or empty it is said in fixed words, and what comes late is dropped', async t => {
  let late
  for (const [answer, options] of [[async () => { throw new Error('no') }], [() => new Promise(resolve => { late = resolve }), { waitMs: 20 }], [async () => '长'.repeat(400)], [async () => ' '], [undefined, { engines: false }]]) {
    const { greetings, vo, said, make } = await setup(t, { ...(answer && { answer }), ...options })
    const own = make(), made = make({ name: '小暑', origin: FROM(vo) }), plain = make({ name: '小寒', jobTitle: '' })
    await Promise.all([own, made, plain].map(id => greetings.greet(id, 'zh')))
    late?.('来晚了')
    await settled()
    assert.deepEqual([said(own), said(made), said(plain)], [['你好，我是小满，负责海报设计。现在有什么要我做的？'], ['你好，我是小暑，Vora 新建的伙伴，负责海报设计。接下来想先做哪件？'], ['你好，我是小寒。现在有什么要我做的？']])
  }
})

test('a user who speaks first is answered, not greeted', async t => {
  let come
  const { conductor, greetings, said, view, make } = await setup(t, { answer: () => new Promise(resolve => { come = resolve }) })
  const id = make(), greeting = greetings.greet(id, 'zh')
  await settled()
  await conductor.send(id, { text: '帮我看下海报' })
  assert.equal(await view(id), null)
  come('你好')
  await greeting
  assert.deepEqual(said(id), [])
  await greetings.greet(id, 'zh')
  assert.deepEqual(said(id), [])
})
