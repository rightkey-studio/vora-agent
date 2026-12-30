// A group with a goal: what its partners are told of it, and where more of the same work goes on.
import test from 'node:test'
import assert from 'node:assert/strict'
import { CHAIN_MAX } from './coordinator.js'
import { settled } from './test-kit.mjs'
import { room } from './test-room.mjs'

const GOAL = '22 条用例跑完，给出能不能上线的结论'

// 林一 opened the group; whoever is named says what `say[name]` holds, in order, and nothing when it is empty.
async function goalRoom(t, { said = [], settings } = {}) {
  const talk = room(t, { name: '闲聊', ...settings })
  const { people, store, coordinator, script } = talk
  const say = Object.fromEntries(Object.keys(people).map(name => [name, []]))
  script.speak = request => {
    const next = say[talk.nameOf(request.partnerId)].shift()
    return (typeof next === 'function' ? next(request) : next) ?? { text: '', reason: '没有要说的' }
  }
  const { group, announce } = coordinator.openFor({ partnerId: people.林一, name: '登录今天测完', goal: GOAL, members: [{ id: people.周明澈, duty: '写用例' }, { id: people.小满, duty: '执行' }], said })
  const work = (name = null) => store.work(group.id).filter(row => !name || row.partnerId === people[name])
  const end = async (row, outcome = 'done', text = '好了') => { coordinator.workEnded(row.id, { outcome, text }); await settled(); await settled(); await settled() }
  const tell = async (text, input = {}) => { const message = coordinator.send(group.id, { clientId: `tell-${talk.count += 1}`, text, ...input }); await settled(); await settled(); return message }
  const begin = async () => { announce(); await settled(); await settled(); await settled() }
  return { ...talk, talk, group, begin, say, work, end, tell, last: name => script.replies.findLast(reply => reply.partnerId === people[name]), halt: () => store.get(group.id).halt }
}
const start = title => () => ({ text: '我来', work: { title, brief: '做完' } })

test('every turn is told what the group is for and what the partner did for it; a group without a goal is told nothing of it', async t => {
  const { talk, begin, say, last, work, end, script, people, tell } = await goalRoom(t, { said: [{ id: 'u1', text: '登录今天测完' }] })
  say.周明澈.push(start('写登录用例'), { text: '写完了 22 条' })
  await begin()
  const asked = last('周明澈')
  assert.deepEqual(asked.purpose, { title: '登录今天测完', text: GOAL, leadId: people.林一, said: ['登录今天测完'] })
  assert.deepEqual([asked.finished, work()[0].assignedBy], [[], people.林一])
  await end(work()[0])
  await tell('@周明澈 写了几条')
  assert.deepEqual(last('周明澈').finished.map(row => row.title), ['写登录用例'])
  // The other group of the same partners.
  script.speak = () => ({ text: '在' })
  await talk.say('@周明澈 在吗')
  assert.equal(last('周明澈').purpose, null)
  assert.deepEqual(talk.errors, [])
})

test('more to do on what was done goes on in the session it was done in', async t => {
  const { begin, say, work, end, script, registry } = await goalRoom(t)
  const session = registry.createTask({ kind: 'dialogue', route: { engine: 'a', provider: 'b', model: 'c' } }).id
  script.start = async request => request.sessionId ?? session
  say.周明澈.push(start('写登录用例'), { text: '写完了' }, request => ({ text: '我补', work: { title: '写登录用例', brief: '补一条', continues: request.finished[0].id } }))
  await begin()
  say.林一.push({ text: '@周明澈 少了手机号格式错误的情况' })
  await end(work('周明澈')[0])
  const [first, second] = work('周明澈')
  assert.deepEqual([second.request.continues, second.sessionId, script.started.map(row => row.sessionId ?? null)], [first.id, session, [null, session]])
})

test('with a goal, talk that comes to nothing stops; work that begins, ends or comes back lets it go on', async t => {
  const talk = await goalRoom(t)
  const { begin, script, nameOf, store, group, halt, people, coordinator, tell } = talk
  const other = { 林一: '周明澈', 周明澈: '林一' }
  const chatter = request => ({ text: `@${other[nameOf(request.partnerId)] ?? '林一'} 你看呢` })
  script.speak = request => (nameOf(request.partnerId) === '小满' ? { text: '', reason: '' } : chatter(request))
  await begin()
  for (let turn = 0; turn < CHAIN_MAX * 3; turn += 1) await settled()
  const spoken = () => store.page(group.id, { limit: 200 }).messages.filter(row => row.chained).length
  assert.deepEqual([halt(), spoken()], ['asking', CHAIN_MAX], 'nothing came of it')
  // The same talk, with work ending now and then.
  await tell('@小满 你先别说')
  const ref = store.lastMessage(group.id)
  let turns = 0
  script.speak = request => {
    if (nameOf(request.partnerId) === '小满') return { text: '', reason: '' }
    turns += 1
    if (turns % (CHAIN_MAX - 2) === 0 && turns < CHAIN_MAX * 3) {
      const row = store.addWork({ groupId: group.id, partnerId: people.小满, messageId: ref.id, assignedBy: null, title: `第 ${turns} 件`, request: { brief: '', messageIds: [ref.id] } })
      coordinator.workStarted(row.id, null)
    }
    return chatter(request)
  }
  await tell('@林一 接着聊')
  for (let turn = 0; turn < CHAIN_MAX * 8; turn += 1) await settled()
  assert.equal(halt(), 'asking', 'and it still ends')
  assert.ok(turns > CHAIN_MAX * 2, `talked on for ${turns} turns`)
})
