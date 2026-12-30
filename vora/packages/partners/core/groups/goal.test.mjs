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

// Lets everything that follows from what happened happen.
const quiet = async () => { for (let turn = 0; turn < 12; turn += 1) await settled() }
const partnerLines = (store, group) => store.page(group.id, { limit: 200 }).messages.filter(row => row.author.kind === 'partner')

test('with a goal, talk that comes to nothing stops, whatever work begins or ends meanwhile; only work somebody says is done lets it go on', async t => {
  const { begin, script, nameOf, store, group, halt, people, coordinator, tell } = await goalRoom(t)
  const other = { 林一: '周明澈', 周明澈: '林一' }
  let turns = 0, came = null
  script.speak = request => {
    const name = nameOf(request.partnerId)
    if (request.kind !== 'answer' || !other[name]) return { text: '', reason: '' }
    turns += 1
    if (came && turns % (CHAIN_MAX - 3) === 0 && turns < CHAIN_MAX * 3) {
      const row = store.addWork({ groupId: group.id, partnerId: people.小满, messageId: store.lastMessage(group.id).id, assignedBy: null, title: `第 ${turns} 件`, request: { brief: '', messageIds: [] } })
      coordinator.workStarted(row.id, null)
      coordinator.workEnded(row.id, came)
      store.setReported(row.id, store.lastMessage(group.id).id)
    }
    return { text: `@${other[name]} 你看呢` }
  }
  const talkedFor = async run => { turns = 0; await run(); for (let turn = 0; turn < CHAIN_MAX * 5; turn += 1) await settled(); return turns }
  assert.ok(await talkedFor(begin) <= CHAIN_MAX + 1)
  assert.equal(halt(), 'asking')
  came = { outcome: 'done', text: '不好说' }
  assert.ok(await talkedFor(() => tell('@林一 接着聊')) <= CHAIN_MAX + 2, 'a turn that ended without a word on how it went is nothing that came of it')
  assert.equal(halt(), 'asking')
  came = { outcome: 'done', sure: true, text: '过了' }
  assert.ok(await talkedFor(() => tell('@林一 接着聊')) > CHAIN_MAX * 2)
  assert.equal(halt(), 'asking', 'and it still ends')
})

// What happened on 2026-12-29: three partners were to change their own pictures, which work for a group may not. They and the lead passed the user's leave
// round for 54 messages. Here all of them want to go on for ever.
async function storm(t) {
  const talk = await goalRoom(t, { said: [{ id: 'u1', text: '建三位伙伴，设好头像' }] })
  const { script, nameOf, people, coordinator, group, store } = talk
  const tried = { 周明澈: 0, 小满: 0 }
  script.speak = request => {
    const name = nameOf(request.partnerId)
    if (request.stopping) return { text: '都停下了，头像还没换。@周明澈 @小满 先别动', work: { title: '换头像', brief: '' } }
    if (name === '林一') return { text: '@周明澈 @小满 用户已经同意了，再试一次' }
    if (request.kind === 'report') return { text: '@林一 换头像没成，用户同意了吗？' }
    const before = request.finished.at(-1)
    return { text: '@林一 我来换', work: { title: '换头像', brief: '', ...(before && { continues: before.id }) } }
  }
  const blocked = async () => {
    for (const row of store.work(group.id, { states: ['running'] })) {
      tried[nameOf(row.partnerId)] += 1
      coordinator.workEnded(row.id, { outcome: 'failed', stuck: 'blocked', text: '改自己的资料要用户在单聊里说' })
      await settled()
    }
    await quiet()
  }
  return { ...talk, tried, blocked, people, lines: () => partnerLines(store, group) }
}

test('work that is stuck is tried once and told once by the lead, and then the group is silent until the user speaks', async t => {
  const { begin, blocked, tried, lines, last, work, script, clock, tell, people, store, group } = await storm(t)
  await begin()
  await quiet()
  await blocked()
  for (let round = 0; round < 5; round += 1) await blocked()
  assert.deepEqual(tried, { 周明澈: 1, 小满: 1 })
  const said = lines()
  assert.ok(said.length <= 8, said.map(row => `${row.author.name}：${row.content.text}`).join('\n'))
  assert.equal(said.at(-1).author.id, people.林一)
  assert.deepEqual(last('林一').results.map(row => row.result.stuck), ['blocked', 'blocked'], 'both in one message')
  assert.equal(said.filter(row => row.author.id === people.林一).length <= 3, true)
  assert.deepEqual(store.page(group.id).messages.at(-1).reads.map(read => [read.state, read.reason]), [['passed', '手上的活卡住了，等用户说话'], ['passed', '手上的活卡住了，等用户说话']])
  const asked = script.replies.length
  await clock.advance(60 * 60_000)
  await quiet()
  assert.deepEqual([lines().length, script.replies.length], [said.length, asked], 'nobody says or thinks anything more')
  // The user's word lets them try again.
  await tell('@周明澈 现在可以了，再换一次')
  await quiet()
  assert.equal(work('周明澈').at(-1).state, 'running')
})

test('told to stop, in words or with the button, all of it stops: at most one message comes after and no work begins', async t => {
  for (const way of ['words', 'button']) {
    const { begin, tell, lines, work, script, halt, talk, group, clock, coordinator } = await storm(t)
    await begin()
    await quiet()
    assert.deepEqual(work().map(row => row.state), ['running', 'running'])
    const before = lines().length, started = script.started.length
    if (way === 'words') await tell('都停一停，先别做了')
    else { coordinator.stop(group.id); coordinator.stop(group.id) }
    await quiet()
    await clock.advance(60 * 60_000)
    assert.deepEqual([work().map(row => row.state), halt(), script.started.length], [['stopped', 'stopped'], 'stopped', started], way)
    assert.equal(lines().length - before, way === 'words' ? 1 : 0, way)
    assert.equal(script.stopped.length, 2)
    if (way === 'words') assert.equal(lines().at(-1).author.name, '林一')
    // Any other word of the user's lets them go on.
    await tell('@周明澈 接着做')
    await quiet()
    assert.equal(halt(), null)
    assert.ok(work('周明澈').some(row => row.state === 'running'), way)
    assert.deepEqual(talk.errors, [])
  }
})

test('one partner told to stop stops alone', async t => {
  const { begin, tell, work, halt, lines, last } = await storm(t)
  await begin()
  await quiet()
  const before = lines().length
  await tell('@小满 停一下')
  await quiet()
  assert.deepEqual([work('小满')[0].state, work('周明澈')[0].state, halt()], ['stopped', 'running', null])
  assert.deepEqual([lines().length - before, last('小满').stopping, work().length], [1, true, 2])
})

test('what is stuck stops alone with what waits for it; the lead hears of both when the rest is through', async t => {
  const { begin, say, work, end, coordinator, people, last, store, group } = await goalRoom(t)
  say.周明澈.push(start('写用例'), { text: '没有账号，写不下去' })
  say.小满.push(start('搭环境'), { text: '在等 @周明澈 的用例' }, { text: '用例没有，跑不了' }, { text: '好了' })
  await begin()
  const [cases, rig] = [work('周明澈')[0], work('小满')[0]]
  coordinator.workWaiting(rig.id, { forId: people.周明澈, text: '要用例' })
  await quiet()
  const own = store.addWork({ groupId: group.id, partnerId: people.小满, messageId: store.lastMessage(group.id).id, assignedBy: null, title: '写说明', request: { brief: '', messageIds: [] } })
  coordinator.workStarted(own.id, null)
  coordinator.workEnded(cases.id, { outcome: 'failed', stuck: 'user', text: '要测试账号' })
  await quiet()
  assert.deepEqual([store.getWork(rig.id).state, store.getWork(rig.id).result.stuck, store.getWork(own.id).state], ['failed', 'user', 'running'])
  assert.deepEqual(last('林一')?.results ?? [], [], 'not while somebody is still at something')
  say.林一.push({ text: '要一个测试账号' })
  await end(store.getWork(own.id))
  await quiet()
  assert.ok(partnerLines(store, group).some(row => row.content.text === '要一个测试账号'))
})

test('failed twice in a row it is stuck; done, it goes to the lead, who says what is next', async t => {
  const { begin, say, work, end, last, store, tell } = await goalRoom(t)
  say.周明澈.push(start('写用例'), { text: '没成，换个写法' }, request => ({ text: '我再试', work: { title: '写用例', brief: '', continues: request.finished[0].id } }), { text: '还是没成' })
  say.林一.push({ text: '@周明澈 换个写法再试一次' }, { text: '两次都没成，你看怎么办' })
  await begin()
  await end(work('周明澈')[0], 'failed')
  await quiet()
  assert.equal(store.getWork(work('周明澈')[0].id).result.stuck, undefined)
  await end(work('周明澈')[1], 'failed')
  await quiet()
  assert.equal(work('周明澈')[1].result.stuck, 'again')
  assert.deepEqual(last('林一').results.map(row => row.result.stuck), ['again'])
  // After the user spoke it counts anew.
  say.周明澈.push(request => ({ text: '好', work: { title: '写用例', brief: '', continues: request.finished[0].id } }), { text: '没成' })
  await tell('@周明澈 再来一次')
  await end(work('周明澈')[2], 'failed')
  assert.equal(work('周明澈')[2].result.stuck, undefined)
})
