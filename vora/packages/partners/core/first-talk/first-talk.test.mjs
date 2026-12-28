// The first talk of an installation: who begins it and when, what is asked, where the answers are kept, and when it stops.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { ensureDefaultPartner } from '../../runtime.mjs'
import { createPartnerRpc } from '../../partner-rpc.js'
import { PartnerConductor } from '../engine/conductor.js'
import { PartnerFeed } from '../engine/feed.js'
import { PartnerSettings } from '../engine/settings.js'
import { PartnerSuggestions } from '../engine/suggestion.js'
import { createGroups } from '../groups/index.js'
import { settled, temporary } from '../groups/test-kit.mjs'
import { PartnerRegistry } from '../partners/registry.js'
import { FirstTalk } from './first-talk.js'
import { styleOf, withStyle } from './style.js'

const route = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }

function open(t, { root = temporary(t) } = {}) {
  const engine = scriptedEngine({ steer: true }), reports = []
  engine.reply = () => new Promise(() => {})
  const registry = new PartnerRegistry(root)
  registry.user.accountName = () => 'Castle'
  const vora = ensureDefaultPartner(registry).id
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: route, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: error => { reports.push(error.code ?? error.message) } })
  const settings = new PartnerSettings({ registry, conductor })
  const groups = createGroups({ registry, conductor, report: error => { throw error } })
  const firstTalk = new FirstTalk({ conductor })
  const rpc = createPartnerRpc({ registry, conductor, feed: new PartnerFeed(conductor), settings, groups, suggestions: new PartnerSuggestions({ conductor }) })
  let closed = false
  const close = async () => { if (closed) return; closed = true; firstTalk.close(); await groups.close(); await conductor.close(); registry.close() }
  t.after(async () => { await close(); assert.deepEqual(reports.filter(code => code !== 'quick-failed'), []) })
  // Whoever has the user's words: the quick model or the primary one.
  let count = 0, said = '', handle = () => engine.handles.at(-1)
  return {
    root, registry, conductor, engine, vora, firstTalk, rpc, reports, close, handle: () => handle(),
    guess(answer) { conductor.completeText = async (_chat, spec) => { this.guessed = spec; return answer } },
    chat: () => rpc('partners/chat', { chatId: vora }),
    begin: extra => rpc('partners/first-talk/begin', { chatId: vora, lang: 'zh', ...extra }),
    async say(text) { said = text; await rpc('partners/send', { chatId: vora, clientId: `u${++count}`, text }); await settled(); const now = engine.handles.findLast(row => row.running); handle = () => now; return now.sent.at(-1).text.replace(/^<work-status>[\s\S]*?<\/work-status>\n\n/u, '') },
    quick: () => Boolean(handle().spec.chatOnly),
    use: (name, args) => handle().spec.tools().find(tool => tool.name === name).execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: [{ text: said, grants: { userTask: true, todo: true } }] }) }),
    async done(text = '好') { handle().emit({ type: 'message', clientId: `a${++count}`, role: 'assistant', content: { text } }); handle().finish(); await settled() },
  }
}
const suggested = async ({ rpc, vora }) => { const { text, more = [] } = await rpc('partners/suggestion', { chatId: vora }); return text === null ? [] : [text, ...more] }
const OFFERS = ['帮我组一支团队', '拉个群聊一件事', '陪我演一场戏', '每天早上给我讲一件事']

test('she speaks first, asks three things, keeps the answers and then shows what she can do', async t => {
  const room = open(t), { registry, vora } = room
  assert.equal((await room.chat()).first.step, 'waiting')
  await room.begin({ want: '做图、做视频' })
  await room.begin()
  let chat = await room.chat()
  assert.deepEqual(chat.messages.map(row => [row.role, row.content.text]), [['assistant', '你好，我是 Vora。'], ['assistant', '先认识一下，我该怎么称呼你？']])
  assert.deepEqual(await suggested(room), ['叫我 Castle'])

  // The model hears what the product said in its place, and which question stands.
  assert.deepEqual(room.engine.handles.map(row => [row.spec.chatOnly, row.sent.length]), [[true, 0]], 'the quick model is ready before the user answers')
  const heard = await room.say('叫我老康吧')
  assert.equal(room.quick(), true)
  assert.match(room.handle().primed.join(''), /先认识一下，我该怎么称呼你？/u)
  assert.match(heard, /first_talk_answer[\s\S]*叫我老康吧$/u)
  await assert.rejects(async () => room.use('first_talk_answer', { answer: '康总' }), { code: 'user-only' })
  await room.use('first_talk_answer', { answer: '老康' })
  assert.equal(registry.user.read().name, '老康')
  await room.done()
  room.guess('1. 直接说重点\n2. 温柔耐心一点\n\n- 温柔耐心一点\n「多开玩笑」\n第四条')
  assert.deepEqual(await suggested(room), ['直接说重点', '温柔耐心一点', '多开玩笑'], 'what she asks is answered in several ways')
  assert.match(room.guessed.prompt, /Return 3 clearly different/u)

  assert.doesNotMatch(await room.say('温柔耐心'), /先认识一下/u)
  assert.match((await room.use('first_talk_answer', { answer: '温柔耐心' })).next, /从这一句起/u)
  await room.done()
  assert.equal(styleOf(registry.home(vora).readSoul()), '温柔耐心')

  await room.say('帮我想几个')
  assert.match((await room.use('first_talk_answer', { answer: '', undecided: true })).next, /三个/u)
  await room.done('阿沃、薇拉、小满，喜欢哪个？')
  assert.equal((await room.chat()).first.step, 'name')
  await room.say('小满')
  await room.use('first_talk_answer', { answer: '小满' })
  await room.done('都记下了')
  chat = await room.chat()
  assert.equal(chat.partner.name, '小满')
  assert.match(registry.home(vora).readSoul(), /^你叫 小满，女性，是用户的/u)
  assert.deepEqual(chat.messages.slice(-2).map(row => row.content.text ?? row.content.kind), ['都记下了', 'first-talk-noted'])
  assert.deepEqual(chat.noted, { call: '老康', style: '温柔耐心', name: '小满' })
  assert.deepEqual(await suggested(room), OFFERS.filter(text => text !== OFFERS[1]), 'no group without anybody to be in it')
  await assert.rejects(async () => room.use('first_talk_answer', { answer: 'x' }), { code: 'nothing-asked' })

  assert.match(await room.say('帮我组一支团队'), /做图、做视频[\s\S]*partner_create/u)
  await room.done()
  registry.create({ name: '林舟' })
  const allowed = { content: { text: '', answered: { ability: 'partners', made: { kind: 'partner', id: 'x' } } } }
  assert.match(room.firstTalk.lead(vora, allowed), /第二位也请来/u, 'with the first there, the user is asked about the second')
  await room.done('要把第二位也请来吗？')
  room.guess('好，把第二位也请来')
  assert.deepEqual(await suggested(room), ['好，把第二位也请来'])
  assert.match(await room.say('好，把第二位也请来'), /partner_create[\s\S]*第二位也请来$/u)
  await room.done()
  assert.equal(room.firstTalk.lead(vora, { content: { text: '', answered: { ability: 'partners', made: null } } }), '', 'not after a no')
  registry.create({ name: '周远' })
  assert.deepEqual(await suggested(room), OFFERS.slice(1), 'the team is complete')

  // A scene goes on in the user's own words until they stop it.
  await room.say('陪我演一场戏')
  await room.done()
  room.guess('深夜小酒馆\n被困空间站')
  assert.deepEqual(await suggested(room), ['深夜小酒馆', '被困空间站'])
  assert.equal(room.quick(), false, 'what she shows takes the tools of the primary model')
  for (const words of ['深夜小酒馆', '来杯热的', '外面还在下雨']) { assert.match(await room.say(words), new RegExp(`接着演[\\s\\S]*${words}$`, 'u')); assert.equal(room.quick(), true); await room.done() }
  assert.match(await room.say('停。'), /出戏/u)
  await room.done()
  assert.deepEqual(await suggested(room), [OFFERS[1], OFFERS[3]])

  // Something of the user's own ends it for good.
  await room.say('帮我整理桌面')
  await room.done()
  assert.equal((await room.chat()).first, null)
  assert.ok(!room.handle().spec.tools().some(tool => tool.name === 'first_talk_answer'))
})

test('skipping keeps everything as it is', async t => {
  const room = open(t), { registry, vora } = room, soul = registry.home(vora).readSoul()
  await room.begin()
  for (const words of ['先跳过', '先跳过', '就叫 Vora']) { await room.say(words); await room.use('first_talk_answer', { answer: '' }); await room.done() }
  const { noted, first } = await room.chat()
  assert.deepEqual([noted, first.step, registry.user.read().name], [{ call: 'Castle', style: '', name: 'Vora' }, 'offers', ''])
  assert.equal(registry.home(vora).readSoul(), soul)
})

test('whoever speaks first is not asked, and somebody with other things to do is left alone', async t => {
  const first = open(t)
  assert.equal(await first.say('帮我查天气'), '帮我查天气')
  await first.begin()
  assert.equal((await first.chat()).first, null)

  const room = open(t)
  await room.begin()
  await room.say('先帮我查天气')
  await room.done()
  assert.deepEqual([(await room.chat()).first, await suggested(room)], [{ step: 'call' }, []], 'nothing is suggested, the question may still be answered')
  await room.say('再查明天的')
  await room.done()
  assert.equal((await room.chat()).first, null)
})

test('what the quick model leaves unanswered the primary one answers, from the same question', async t => {
  const room = open(t), { registry, vora } = room
  room.reports.length = 0
  await room.begin()
  await room.say('叫我老康')
  await room.use('first_talk_answer', { answer: '老康' })
  assert.equal((await room.chat()).first.step, 'style')
  room.handle().finish('error')
  await settled()
  const main = room.engine.handles.findLast(row => row.running)
  assert.equal(Boolean(main.spec.chatOnly), false)
  assert.match(main.sent.at(-1).text, /该怎么称呼 TA[\s\S]*叫我老康$/u)
  assert.equal((await room.chat()).first.step, 'call')
  assert.equal(registry.get(vora).kind, 'default')
  assert.match(room.reports.join(), /quick-failed/u)
})

test('it goes on after a restart, and an older or a cleared installation never begins one', async t => {
  const room = open(t)
  await room.begin()
  await room.say('叫我老康')
  await room.use('first_talk_answer', { answer: '老康' })
  await room.done()
  await room.close()
  const again = open(t, { root: room.root })
  await again.begin()
  const chat = await again.chat()
  assert.equal(chat.first.step, 'style')
  assert.equal(chat.messages.filter(row => row.role === 'assistant').length, 3)
  await again.rpc('partners/clear', { chatId: again.vora })
  assert.equal((await again.chat()).first, null)

  const root = temporary(t), registry = new PartnerRegistry(root)
  registry.create({ name: 'Vora', kind: 'default', soul: '用户自己写的' })
  registry.close()
  const old = open(t, { root })
  await old.begin()
  assert.deepEqual([(await old.chat()).first, (await old.chat()).messages, existsSync(join(root, 'first-talk.json'))], [null, [], false])
})

test('the card changes what was noted where it is kept', async t => {
  const room = open(t), { registry, vora } = room
  const { noted } = await room.rpc('partners/first-talk/set', { chatId: vora, call: '阿堡', style: '像朋友一样聊', name: '阿沃' })
  assert.deepEqual(noted, { call: '阿堡', style: '像朋友一样聊', name: '阿沃' })
  assert.equal(registry.get(vora).name, '阿沃')
  await room.rpc('partners/first-talk/set', { chatId: vora, style: '' })
  assert.equal(styleOf(registry.home(vora).readSoul()), '')
})

test('the way of talking is one section of the SOUL, whatever stands around it', () => {
  const soul = '你叫 Vora。\n\n## 规矩\n\n先问。\n'
  const once = withStyle(soul, '干脆利落')
  assert.equal(once, `${soul.trimEnd()}\n\n## 跟用户说话的方式\n\n干脆利落\n`)
  assert.equal(withStyle(once, ''), soul)
  const between = withStyle(`${once}\n## 后来加的\n\n别的。\n`, '爱开玩笑')
  assert.equal(styleOf(between), '爱开玩笑')
  assert.match(between, /后来加的\n\n别的。/u)
  assert.equal(between.match(/跟用户说话的方式/gu).length, 1)
})
