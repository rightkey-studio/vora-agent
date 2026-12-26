// A group with a goal: what its partners are told, who looks at what, where work goes that comes back, and when they stop for the user.
import test from 'node:test'
import assert from 'node:assert/strict'
import { RETURNS_MAX } from '../board/limits.js'
import { CHAIN_MAX } from './coordinator.js'
import { settled } from './test-kit.mjs'
import { levels, room } from './test-room.mjs'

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
  const task = row => store.board.get(row.taskId)
  const begin = async () => { announce(); await settled(); await settled(); await settled() }
  return { ...talk, talk, group, begin, say, work, end, tell, task, last: name => script.replies.findLast(reply => reply.partnerId === people[name]), goal: () => store.get(group.id).goal, halt: () => store.get(group.id).halt }
}
const start = (title, extra = {}) => request => ({ text: '我来', work: { title, brief: '做完', ...(typeof extra === 'function' ? extra(request) : extra) } })
const review = (passed, problem = '') => request => ({ text: passed ? '通过' : problem, reviews: [{ taskId: request.review[0].task.id, passed, problem }] })

test('every turn is told what the group is for and how far it is; a group without a goal is told nothing of it', async t => {
  const { talk, begin, say, last, work, end, script, people, goal } = await goalRoom(t, { said: [{ id: 'u1', text: '登录今天测完' }] })
  say.周明澈.push(start('写登录用例'), { text: '写完了 22 条' })
  await begin()
  const asked = last('周明澈')
  assert.deepEqual(asked.purpose, { title: '登录今天测完', text: GOAL, done: 0, total: 0, leadId: people.林一, said: ['登录今天测完'] })
  assert.deepEqual([asked.finished, asked.review], [[], []])
  assert.deepEqual([goal().done, goal().total, work()[0].assignedBy], [0, 1, people.林一])
  say.林一.push(review(true))
  await end(work()[0])
  assert.deepEqual([last('林一').review.map(row => row.task.title), last('林一').purpose.total], [['写登录用例'], 1])
  assert.deepEqual([goal().done, goal().total], [1, 1])
  // The other group of the same partners.
  script.speak = () => ({ text: '在' })
  await talk.say('@周明澈 在吗')
  for (const key of ['purpose', 'finished', 'review']) assert.equal(key in last('周明澈'), false, key)
  assert.deepEqual(talk.errors, [])
})

test('what comes back goes on in the session it was done in, whoever sends it back and however', async t => {
  const { begin, say, work, end, task, script, people, store, group, goal } = await goalRoom(t)
  const { registry } = store.board
  const session = registry.createTask({ kind: 'dialogue', route: { engine: 'a', provider: 'b', model: 'c' } }).id
  script.start = async request => request.sessionId ?? session
  say.周明澈.push(start('写登录用例'), { text: '写完了' }, { text: '改好了' }, { text: '又改好了' })
  await begin()
  // The lead forgets the @: the host names whoever is to do it over.
  say.林一.push(review(false, '少了手机号格式错误的情况'))
  await end(work('周明澈')[0])
  const [first, second] = work('周明澈')
  assert.equal(second.taskId, first.taskId, 'another go at the same task')
  assert.deepEqual([second.request.returned, second.sessionId, second.assignedBy, task(first).returns, task(first).deliveredAt], [1, session, people.林一, 1, null])
  assert.deepEqual([script.started.length, script.started[1].sessionId, script.started[1].returned], [2, session, 1])
  assert.equal(script.started[1].inputs[0].text, '@周明澈 少了手机号格式错误的情况')
  assert.deepEqual([goal().done, goal().total], [0, 1])
  // It was woken by that message, and does not begin the same twice.
  assert.equal(work('周明澈').length, 2)
  // Said in passing instead: whoever does it takes it up again by itself, and that counts as well.
  say.林一.push({ text: '@周明澈 还是少一条' })
  say.周明澈.splice(1, 1, request => ({ text: '我补', work: { continues: request.finished[0].work.id, brief: '补一条', sentBack: true } }), { text: '又改好了' })
  await end(second)
  const third = work('周明澈')[2]
  assert.deepEqual([third?.taskId, third?.request.returned, third?.sessionId, task(first).returns], [first.taskId, 2, session, 2])
  assert.equal(store.work(group.id).length, 3)
  say.林一.push(review(true))
  await end(third)
  assert.deepEqual([task(first).closed, goal().done, goal().total], ['done', 1, 1])
})

test(`sent back ${RETURNS_MAX} times it stops for the user, counted by the host; the user lets it go on`, async t => {
  const { begin, say, work, end, task, halt, coordinator, group, script, last } = await goalRoom(t)
  say.周明澈.push(start('写登录用例'))
  await begin()
  for (let count = 1; count <= RETURNS_MAX; count += 1) {
    assert.equal(halt(), null)
    say.周明澈.push({ text: `第 ${count} 次交` })
    say.林一.push(review(false, `第 ${count} 次还是不对`))
    await end(work('周明澈').at(-1))
    assert.equal(task(work()[0]).returns, count)
  }
  assert.deepEqual([halt(), work('周明澈').length], ['asking', RETURNS_MAX], 'the last return begins nothing')
  const spoke = script.replies.length
  await settled()
  assert.equal(script.replies.length, spoke, 'nobody talks on')
  coordinator.carryOn(group.id)
  await settled()
  const again = work('周明澈').at(-1)
  assert.deepEqual([halt(), work('周明澈').length, again.request.returned, task(again).returns], [null, RETURNS_MAX + 1, 0, 0])
  assert.match(script.started.at(-1).inputs[0].text, new RegExp(`第 ${RETURNS_MAX} 次还是不对`))
  // The count is new.
  say.周明澈.push({ text: '再交' })
  say.林一.push(review(false, '差一点'))
  await end(again)
  assert.deepEqual([halt(), task(again).returns, last('林一').review.length], [null, 1, 1])
})

test('a word of the user\'s begins the count again as well', async t => {
  const { begin, say, work, end, task, halt, tell } = await goalRoom(t)
  say.周明澈.push(start('写登录用例'))
  await begin()
  for (let count = 1; count <= RETURNS_MAX; count += 1) {
    say.周明澈.push({ text: '交' })
    say.林一.push(review(false, '不对'))
    await end(work('周明澈').at(-1))
  }
  assert.equal(halt(), 'asking')
  say.周明澈.push(request => ({ text: '好', work: { continues: request.finished[0].work.id, brief: '按用户说的' } }))
  await tell('@周明澈 格式错误的不用管，其他补上')
  assert.deepEqual([halt(), task(work()[0]).returns, work('周明澈').at(-1).request.returned], [null, 0, 0])
})

test('a check belongs to the task it looks at, and its finding closes that task or sends it back', async t => {
  const { begin, say, work, end, task, script, goal, last } = await goalRoom(t)
  say.周明澈.push(start('写登录用例'))
  await begin()
  say.周明澈.push({ text: '写完了' }, { text: '改好了' })
  say.林一.push(start('检查用例', request => ({ checks: request.review[0].task.id })))
  await end(work('周明澈')[0])
  const [check] = work('林一')
  assert.deepEqual([check.taskId, check.request.checks, script.started.at(-1).checks, goal().total], [work('周明澈')[0].taskId, true, true, 1], 'no task of its own')
  assert.equal(task(check).closed, null, 'reading the report is no yes while it looks')
  say.林一.push(review(false, '缺一条'))
  await end(check, 'done', '缺一条')
  assert.deepEqual([last('林一').kind, work('周明澈').at(-1).request.returned, task(check).returns, task(check).closed], ['report', 1, 1, null])
  say.林一.push(review(true))
  await end(work('周明澈').at(-1))
  assert.equal(task(check).closed, 'done')
})

test('read and let be is a yes; asking about it is none', async t => {
  const { begin, say, work, end, task, tell } = await goalRoom(t)
  say.周明澈.push(start('写登录用例'))
  await begin()
  say.周明澈.push({ text: '写完了' })
  say.林一.push({ text: '@周明澈 第三条是什么意思' })
  await end(work('周明澈')[0])
  assert.equal(task(work()[0]).closed, null)
  say.小满.push(start('执行用例'))
  await tell('@小满 执行')
  // What the user gave out is the user's to look at, whatever the lead makes of it.
  say.小满.push({ text: '@林一 跑完了' })
  await end(work('小满')[0])
  assert.equal(task(work('小满')[0]).closed, null)
  say.林一.push(null)
  say.周明澈.push(request => ({ text: '重写了', work: { continues: request.finished[0].work.id, brief: '' } }), { text: '写完了' })
  await tell('@周明澈 重写一遍')
  await end(work('周明澈').at(-1))
  assert.deepEqual([work('周明澈').length, task(work('周明澈')[0]).id], [2, work('周明澈')[1].taskId])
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

test('without a goal the count takes no notice of work, and nothing comes back by itself', async t => {
  const talk = room(t)
  const { script, nameOf, store, group, coordinator } = talk
  const other = { 林一: '周明澈', 周明澈: '林一' }
  let turns = 0
  script.speak = request => { turns += 1; return { text: `@${other[nameOf(request.partnerId)]} 你看呢`, ...(turns === 4 ? { work: { title: '写用例', brief: '' } } : {}) } }
  await talk.say('@林一 聊聊')
  for (let turn = 0; turn < CHAIN_MAX * 3; turn += 1) await settled()
  assert.deepEqual([store.get(group.id).halt, store.page(group.id, { limit: 200 }).messages.filter(row => row.chained).length], ['asking', CHAIN_MAX])
  // Its work is on the board all the same, as a task of its own.
  const [work] = store.work(group.id)
  const task = store.board.get(work.taskId)
  assert.deepEqual([task.parentId, task.title, task.ownerId, store.get(group.id).goal], [null, '写用例', work.partnerId, null])
  coordinator.workEnded(work.id, { outcome: 'done', text: '写完了' })
  await settled()
  assert.notEqual(store.board.get(work.taskId).deliveredAt, null)
  assert.equal(store.work(group.id).length, 1)
})

test('what was sent back while the app closed goes on after it, once', async t => {
  const { talk, begin, say, work, end, script } = await goalRoom(t)
  say.周明澈.push(start('写登录用例'))
  await begin()
  script.start = () => new Promise(() => {})
  say.周明澈.push({ text: '写完了' })
  say.林一.push(review(false, '少一条'))
  await end(work('周明澈')[0])
  assert.equal(work('周明澈').at(-1).state, 'pending')
  await talk.leave()
  script.start = async () => {}
  script.started.length = 0
  await talk.reopen()
  assert.deepEqual(script.started.map(row => [row.title, row.returned]), [['写登录用例', 1]])
  assert.equal(talk.store.work(talk.store.list().find(row => row.goal).id).length, 2)
})

test('a fault is on the board as one, with how it shows, and whoever found it looks at it again', async t => {
  const { begin, say, work, end, task, tell, script, people, goal, talk } = await goalRoom(t)
  say.周明澈.push(start('写登录用例'))
  await begin()
  say.周明澈.push({ text: '写完了' })
  await end(work('周明澈')[0])
  // 小满 finds one while the lead reads; 周明澈 takes it on.
  say.小满.push({ text: '@周明澈 验证码能重放：同一个码提交两次都成功' })
  say.周明澈.push(start('修验证码重放', { bug: { raisedBy: people.小满 } }))
  await tell('@小满 说说你看到的')
  await settled()
  const mend = work('周明澈').at(-1)
  assert.deepEqual([task(mend).kind, task(mend).raisedBy, task(mend).ownerId, task(mend).steps], ['bug', people.小满, people.周明澈, '@周明澈 验证码能重放：同一个码提交两次都成功'])
  // Read and let be is no yes to a fault: the host has it tried again, by whoever found it.
  say.周明澈.push({ text: '改好了，@小满 再试试' })
  await end(mend)
  const [check] = work('小满')
  assert.deepEqual([check?.taskId, check?.request.checks, check?.title, script.started.at(-1).workId], [mend.taskId, true, '复测：修验证码重放', check?.id])
  assert.equal(task(mend).closed, null)
  say.小满.push(review(false, '第三次提交还是成功'))
  await end(check, 'done', '还是能重放')
  assert.deepEqual([task(mend).returns, work('周明澈').at(-1).request.returned], [1, 1])
  say.周明澈.push({ text: '这回好了' })
  await end(work('周明澈').at(-1))
  say.小满.push(review(true))
  await end(work('小满').at(-1), 'done', '过了')
  assert.equal(task(mend).closed, 'done')
  assert.deepEqual([goal().total, talk.errors], [2, []], 'trying it again is no task of its own')
})

test('a fault written down before is the one that gets mended', async t => {
  const { begin, say, work, tell, people, store, group } = await goalRoom(t)
  await begin()
  const whole = store.board.ofGroup(group.id)
  const noted = store.board.add({ parentId: whole.id, kind: 'bug', title: '闪退', steps: '点两次', raisedBy: people.小满, assignedBy: people.小满 })
  say.周明澈.push(start('修闪退问题', request => ({ faults: request.faults.map(task => task.id) })))
  await tell('@周明澈 先把小满提的那个改了')
  assert.deepEqual([work('周明澈')[0].taskId, store.board.get(noted.id).ownerId, store.board.get(noted.id).steps, store.board.parts(whole.id).length], [noted.id, people.周明澈, '点两次', 1])
})

// 小满 writes three faults down for 周明澈, who mends them in one go.
async function threeFaults(t) {
  const world = await goalRoom(t)
  const { begin, say, work, tell, people, store, group, script, registry } = world
  const session = registry.get(people.周明澈).canonicalSessionId
  script.start = async ({ checks }) => (checks ? null : session)
  await begin()
  const whole = store.board.ofGroup(group.id)
  const noted = ['闪退', '重放', '提示不对'].map(title => store.board.add({ parentId: whole.id, kind: 'bug', title, steps: `${title}怎么复现`, raisedBy: people.小满, assignedBy: people.小满, ownerId: people.周明澈 }).id)
  say.周明澈.push(start('修复三个登录缺陷', request => ({ faults: request.faults.map(task => task.id) })))
  await tell('@周明澈 三个都改了')
  return { ...world, whole, noted, session, bugs: () => noted.map(id => store.board.get(id)), now: row => work(row).at(-1) }
}

test('several faults mended in one go are the ones on the board: worked on, tried and done together', async t => {
  const { store, script, whole, noted, session, bugs, now, say, end, goal, people, talk, group } = await threeFaults(t)
  const mend = now('周明澈')
  assert.deepEqual([mend.taskId, mend.request.also, store.board.parts(whole.id).length], [noted[0], noted.slice(1), 3], 'nothing new is on the board')
  assert.deepEqual(noted.map(id => store.lastRun(id).id), noted.map(() => mend.id))
  assert.deepEqual([bugs().every(row => row.sessionId === session), store.openFaults(group.id)], [true, []])
  assert.deepEqual(script.started.at(-1).faults.map(row => row.steps), ['闪退怎么复现', '重放怎么复现', '提示不对怎么复现'])
  say.周明澈.push({ text: '都改好了，@小满 再试试' })
  await end(mend)
  const check = now('小满')
  assert.deepEqual([check.title, check.request.checks, noted.map(id => store.checkRun(id)?.id)], ['复测：修复三个登录缺陷', true, noted.map(() => check.id)])
  say.小满.push(review(true))
  await end(check, 'done', '都过了')
  assert.deepEqual([bugs().map(row => row.closed), goal().done, goal().total, store.toReview(group.id, people.小满)], [['done', 'done', 'done'], 3, 3, []])
  assert.deepEqual(talk.errors, [])
})

test('several that did not pass come back in one go and count once; those that did are done', async t => {
  const { store, noted, bugs, now, say, end, work } = await threeFaults(t)
  say.周明澈.push({ text: '都改好了，@小满 再试试' })
  await end(now('周明澈'))
  say.小满.push(review(false, '都还在'))
  await end(now('小满'), 'done', '没过')
  const again = now('周明澈')
  assert.deepEqual([work('周明澈').length, again.request.returned, [again.taskId, ...again.request.also], bugs().map(row => row.returns)], [2, 1, noted, [1, 1, 1]])
  say.周明澈.push({ text: '又改了，@小满 再试试' })
  await end(again)
  say.小满.push(request => ({ text: '重放还在', reviews: [{ taskId: request.review[0].task.id, passed: false, problem: '重放还在', failed: [noted[1]] }] }))
  await end(now('小满'), 'done', '一件没过')
  assert.deepEqual([bugs().map(row => row.closed), bugs().map(row => row.returns)], [['done', null, 'done'], [1, 2, 1]])
  assert.deepEqual([now('周明澈').taskId, now('周明澈').request.also], [noted[1], undefined])
  assert.equal(store.checkRun(noted[0]), null)
})

test('several sent back too often wait together, and one word of the user lets all go on', async t => {
  const { noted, bugs, now, say, end, work, halt, coordinator, group } = await threeFaults(t)
  for (let count = 0; count < RETURNS_MAX; count += 1) {
    say.周明澈.push({ text: '改好了，@小满 再试试' })
    await end(now('周明澈'))
    say.小满.push(review(false, '都还在'))
    await end(now('小满'), 'done', '没过')
  }
  assert.deepEqual([halt(), bugs().map(row => row.returns), work('周明澈').length], ['asking', noted.map(() => RETURNS_MAX), RETURNS_MAX])
  coordinator.carryOn(group.id)
  await settled()
  assert.deepEqual([work('周明澈').length, [now('周明澈').taskId, ...now('周明澈').request.also], bugs().map(row => row.returns)], [RETURNS_MAX + 1, noted, [0, 0, 0]])
})

test('with everything done the lead concludes, and the user is asked; whatever begins after that takes it back', async t => {
  const { begin, say, work, end, tell, store, group, script, coordinator } = await goalRoom(t)
  const whole = () => store.board.ofGroup(group.id)
  say.周明澈.push(start('写登录用例'))
  await begin()
  assert.equal(whole().deliveredAt, null)
  say.周明澈.push({ text: '写完了' })
  say.林一.push(request => ({ ...review(true)(request), text: '可以上线，弱网没测', concluded: '22 条都过了，弱网没验证' }))
  await end(work('周明澈')[0])
  assert.deepEqual([whole().result?.text, whole().closed, whole().deliveredAt !== null], ['22 条都过了，弱网没验证', null, true], 'the user has the last word')
  say.小满.push(start('补弱网'))
  await tell('@小满 弱网也测一下')
  assert.equal(whole().deliveredAt, null)
  // Its own word is the user's; with the user's yes the lead is called to conclude anew.
  say.小满.push({ text: '弱网也过了' })
  await end(work('小满')[0])
  assert.equal(whole().deliveredAt, null, 'nobody but the user passes what the user asked for')
  store.board.close(work('小满')[0].taskId)
  const before = script.replies.length
  say.林一.push({ text: '都好了，可以上线' })
  coordinator.partClosed(group.id, work('小满')[0].reportId)
  await settled()
  await settled()
  assert.deepEqual([script.replies.length > before, whole().result.text, whole().deliveredAt !== null], [true, '都好了，可以上线', true])
})

test('the user hands a task over on the board, and it begins with their words in the group', async t => {
  const { begin, work, script, people, store, group, coordinator } = await goalRoom(t)
  await begin()
  const part = store.board.add({ parentId: store.board.ofGroup(group.id).id, title: '跑冒烟', goal: '主流程走通', ownerId: people.小满 })
  coordinator.assign(group.id, { task: part, partnerId: people.小满, text: '做「跑冒烟」' })
  await settled()
  await settled()
  const [run] = work('小满')
  assert.deepEqual([run.taskId, run.assignedBy, script.started.at(-1).brief, store.message(run.messageId).content.text, store.message(run.messageId).author.kind], [part.id, null, '主流程走通', '@小满 做「跑冒烟」', 'user'])
  assert.throws(() => coordinator.assign(group.id, { task: part, partnerId: 'another', text: 'x' }), { code: 'not-member' })
})

test('whoever gave a fault out, its finder tries it out, and the last yes of another calls the lead', async t => {
  const { begin, say, work, end, task, people, store, group, script } = await goalRoom(t)
  say.林一.push({ text: '@周明澈 把小满说的闪退改了' })
  say.周明澈.push(start('修闪退', { bug: { raisedBy: people.小满 } }))
  await begin()
  const mend = work('周明澈')[0]
  assert.deepEqual([task(mend).assignedBy, task(mend).raisedBy], [people.林一, people.小满])
  say.周明澈.push({ text: '改好了' })
  await end(mend)
  // The lead has read it, and that is no yes: it is 小满's to say.
  assert.equal(task(mend).closed, null)
  assert.deepEqual(store.toReview(group.id, people.小满).map(row => row.task.id), [mend.taskId])
  assert.deepEqual(store.toReview(group.id, people.林一), [])
  const whole = () => store.board.ofGroup(group.id)
  say.小满.push(review(true))
  say.林一.push({ text: '都好了，能上线' })
  const run = store.addWork({ groupId: group.id, partnerId: people.小满, messageId: mend.reportId ?? mend.messageId, assignedBy: people.周明澈, title: '复测', taskIds: [mend.taskId], request: { brief: '', messageIds: [], checks: true } })
  await end(run, 'done', '过了')
  assert.equal(task(mend).closed, 'done')
  assert.deepEqual([whole().result?.text, script.replies.at(-1).partnerId], ['都好了，能上线', people.林一])
})

test('more to do on something that was right is no return', async t => {
  const { begin, say, work, end, task, goal, halt, script } = await goalRoom(t)
  say.周明澈.push(start('写登录用例'))
  await begin()
  // Nothing was wrong with it; it is run once more each time something else is mended.
  for (let count = 0; count <= RETURNS_MAX; count += 1) {
    say.林一.push(request => ({ ...review(true)(request), text: '@周明澈 通过。那处修好了，你再跑一遍' }))
    say.周明澈.push({ text: '好了' }, request => ({ text: '我再跑一遍', work: { continues: request.finished[0].work.id, brief: '再跑一遍' } }))
    await end(work('周明澈').at(-1))
    assert.deepEqual([work('周明澈').length, work('周明澈').at(-1).request.returned, script.started.at(-1).returned, task(work()[0]).returns, halt()], [count + 2, 0, 0, 0, null])
  }
  // It was wrong once; what comes after that is a next step again, and is told as one.
  const next = sentBack => request => ({ text: '我来', work: { continues: request.finished[0].work.id, brief: '', sentBack } })
  const said = async (words, sentBack, outcome) => {
    say.林一.push({ text: `@周明澈 ${words}` })
    say.周明澈.push({ text: '交了' }, next(sentBack))
    await end(work('周明澈').at(-1), outcome)
    return [work('周明澈').at(-1).request.returned, task(work()[0]).returns]
  }
  assert.deepEqual([await said('少一条', true), await said('再跑一遍', false)], [[1, 1], [0, 1]])
  // What was never handed in cannot come back.
  assert.deepEqual(await said('不对', true, 'failed'), [0, 1])
  say.周明澈.push({ text: '好了' })
  say.林一.push(review(true))
  await end(work('周明澈').at(-1))
  assert.deepEqual([task(work()[0]).closed, goal().done, goal().total], ['done', 1, 1])
})

test('the lead asks: the answer goes to the lead whomever it names, and nothing is concluded meanwhile', async t => {
  const { begin, say, work, end, tell, store, group, last, people } = await goalRoom(t)
  const whole = () => store.board.ofGroup(group.id)
  const asks = { question: '弱网要不要测？', options: ['要测', '先不测'] }
  say.周明澈.push(start('写登录用例'))
  await begin()
  say.周明澈.push({ text: '写完了' })
  say.林一.push(request => ({ ...review(true)(request), text: '', asks }))
  await end(work('周明澈')[0])
  const question = store.openQuestion(group.id)
  assert.deepEqual([question.message.content.text, question.message.content.asks, whole().deliveredAt], ['弱网要不要测？', asks, null], 'all is done, and yet it is no conclusion')
  // What the lead says while it waits is none either.
  say.小满.push({ text: '@林一 我这边也好了' })
  say.林一.push({ text: '等用户定' })
  await end(store.addWork({ groupId: group.id, partnerId: people.小满, messageId: question.message.id, assignedBy: people.小满, title: '跑一遍', request: { brief: '', messageIds: [] } }))
  assert.deepEqual([last('林一').question, whole().deliveredAt], [{ text: asks.question, answered: false }, null])
  say.林一.push({ text: '那就按现在的结论，可以上线' })
  await tell('@小满 辛苦了，先不测')
  assert.deepEqual([last('林一').question, last('小满').question], [{ text: asks.question, answered: true }, null])
  assert.deepEqual([store.openQuestion(group.id), whole().result?.text], [null, '那就按现在的结论，可以上线'])
  // Once answered it is over: the next word is nobody's answer.
  const before = last('林一')
  await tell('@小满 再看一眼')
  assert.equal(last('林一'), before)
})

test('the user\'s answer reaches the lead where nobody is to answer unasked, and each reads it once', async t => {
  for (const settings of [{}, { answers: 'mentioned' }]) {
    const { begin, tell, store, group, people, coordinator } = await goalRoom(t)
    await begin()
    if (settings.answers) coordinator.update(group.id, settings)
    store.append(group.id, { clientId: 'q', authorId: people.林一, text: '要测吗', asks: { question: '要测吗', options: [] } })
    const told = []
    coordinator.observe((_id, event) => { if (event.type === 'read' && event.read.partnerId === people.林一) told.push(event.read.state) })
    const message = await tell('先不测')
    assert.equal(told[0], 'chosen')
    const reads = store.page(group.id).messages.find(row => row.id === message.id).reads
    assert.deepEqual(reads.filter(read => read.partnerId === people.林一).map(read => read.verdict), ['mentioned'])
    assert.equal(reads.length, settings.answers ? 1 : 3)
  }
})

test('a question is asked whatever the others said meanwhile', async t => {
  const { begin, say, tell, script, store, group } = await goalRoom(t)
  await begin()
  script.judge = request => levels(request.system, { 林一: 'mine' })
  script.recheck = () => '{"level":"drop","reason":"说过了"}'
  const both = ask => async () => { store.append(group.id, { clientId: `x${ask}`, authorId: store.get(group.id).members[2].id, text: '我也这么想' }); return { text: '弱网要测吗', ...(ask && { asks: { question: '弱网要测吗', options: [] } }) } }
  say.林一.push(both(false))
  await tell('大家看看还差什么')
  assert.equal(script.rechecked.length, 1)
  const count = store.page(group.id).messages.length
  say.林一.push(both(true))
  await tell('再看看还差什么')
  assert.deepEqual([store.page(group.id).messages.length - count, store.openQuestion(group.id)?.question], [3, '弱网要测吗'])
})
