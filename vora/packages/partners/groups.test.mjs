// A group as a client has it: every step goes through the Connection RPC of a whole partner runtime, on an engine whose turns the test drives.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scriptedEngine } from '../../scripts/partner-scripted-engine.mjs'
import { temporary } from './core/groups/test-kit.mjs'
import { createPartnerRpc, createPartnersRuntime } from './index.mjs'

const NOWHERE = { env: { PATH: '' }, locations: [], appLocations: [] }
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWNgAAIAAAUAAY27m/MAAAAASUVORK5CYII='

// What the partners say is `script.speak(name, input, use)`: the words, after what it did with the tools.
function open(t, root, script) {
  const engine = Object.assign(scriptedEngine({ steer: true }), { id: 'dsh' })
  engine.auxiliaryDefault = { provider: 'hx-source', model: 'hx-model-b' }
  engine.reply = request => script.judge(request)
  const { start } = engine
  engine.start = async spec => {
    const handle = await start(spec)
    if (!spec.chatOnly) return handle
    const { send } = handle
    handle.send = input => {
      send(input)
      const use = (name, args) => spec.tools().find(tool => tool.name === name).execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: input.inputs }) })
      void Promise.resolve(script.speak(spec.title, input, use)).then(text => {
        if (!handle.running) return
        if (text) handle.emit({ type: 'message', role: 'assistant', clientId: `v${Math.random()}`, content: { text } })
        handle.finish()
      })
    }
    return handle
  }
  const warnings = []
  const logger = { debug() {}, info() {}, warn: (what, error) => warnings.push(`${what}: ${error?.message}`), error: (what, error) => warnings.push(`${what}: ${error?.message}`) }
  const partners = createPartnersRuntime({ root, dshEngine: engine, defaultRoute: { engine: 'dsh', provider: 'hx-source', model: 'hx-model-b' }, logger, codex: { searchPath: false, appLocations: [] }, antigravity: NOWHERE, opencode: NOWHERE, pi: NOWHERE })
  t.after(() => partners.close())
  const rpc = createPartnerRpc(partners)
  return { partners, rpc, engine, warnings, workers: () => engine.handles.filter(handle => !handle.spec.chatOnly && handle.sent.length) }
}

// Follows a group as a client does and waits for what it is asked for.
async function follow(rpc, groupId) {
  const snapshot = await rpc('groups/open', { groupId })
  const seen = []
  let { cursor } = snapshot
  return { snapshot, seen, async until(match, what) {
    for (let at = 0, deadline = Date.now() + 5000; ;) {
      for (; at < seen.length; at += 1) if (match(seen[at])) return seen[at]
      assert.ok(Date.now() < deadline, `never came: ${what}`)
      const next = await rpc('groups/events', { groupId, cursor }, AbortSignal.timeout(200))
      assert.ok(!next.reset)
      ;({ cursor } = next)
      seen.push(...next.events.map(row => row.event))
    }
  } }
}

async function until(check, what) {
  for (const deadline = Date.now() + 5000; !check(); await new Promise(resolve => setTimeout(resolve, 5))) assert.ok(Date.now() < deadline, `never came: ${what}`)
}

const says = text => event => event.type === 'message' && event.message.author.kind === 'partner' && event.message.content.text?.includes(text)
const work = state => event => event.type === 'work' && event.work.state === state

test('from a message in the group to the reply, the work, what it asks, its report, and on after a restart', async t => {
  const root = temporary(t)
  const script = {
    judge: async () => { throw new Error('nobody is judged here') },
    speak: async (name, { text }, use) => {
      if (text.includes('做完了。结果')) return '测完了：12 条全过。@周明澈 你看看'
      if (text.includes('没有做成。结果')) return '没做成，应用关掉了'
      if (name === '周明澈') { await use('stay_silent', { reason: '没有要补的' }); return '' }
      await use('start_work', { title: '测登录', brief: '手机号登录' })
      return '好，我去测登录'
    },
  }
  const first = open(t, root, script)
  const { rpc } = first
  const [lin, ming] = await Promise.all(['林一', '周明澈'].map(async name => (await rpc('partners/create', { name })).id))
  const { id: groupId } = await rpc('groups/create', { members: [lin, ming], answers: 'mentioned', waitMinutes: 0 })
  const talk = await follow(rpc, groupId)
  assert.equal(talk.snapshot.group.name.includes('林一'), true)

  const sent = { groupId, clientId: 'm1', text: '@林一 测一下登录页', images: [{ mediaType: 'image/png', data: PIXEL, name: '页面.png' }] }
  const { message } = await rpc('groups/send', sent)
  assert.equal((await rpc('groups/send', sent)).message.id, message.id)
  const picture = message.content.images[0]
  assert.equal((await rpc('groups/attachment', { groupId, id: picture.id, mediaType: picture.mediaType })).data, PIXEL)
  await talk.until(says('我去测登录'), 'the reply')
  const { work: { id: workId } } = await talk.until(work('running'), 'the work under way')
  // The queue hands it over a moment later.
  await until(() => first.workers().length, 'the work reaching its engine')
  const [worker] = first.workers()
  assert.equal(worker.sent.length, 1)
  assert.match(worker.sent[0].text, /测一下登录页/)
  assert.equal((await rpc('groups/list', {})).groups[0].working, 1)

  // An approval, seen from the group and answered in the chat it names.
  worker.emit({ type: 'interaction', interaction: { id: 'i1', kind: 'approval', toolName: 'bash', reason: '运行测试' } })
  const { attention } = await talk.until(event => event.type === 'attention' && event.attention, 'what the user is asked')
  assert.equal(attention.interactions[0].id, 'i1')
  const reopened = await rpc('groups/open', { groupId })
  assert.deepEqual(reopened.work.find(row => row.id === workId).attention, attention)
  assert.equal((await rpc('groups/list', {})).groups[0].asking, true)
  await rpc('partners/respond', { chatId: attention.chatId, interactionId: 'i1', answer: { decision: 'allow' } })
  await talk.until(event => event.type === 'attention' && event.attention === null, 'that nothing is asked any more')
  assert.deepEqual(worker.answers, [['i1', { decision: 'allow' }]])

  worker.emit({ type: 'message', role: 'assistant', clientId: 'r1', content: { text: '12 条全过' } })
  worker.finish()
  await talk.until(says('12 条全过'), 'the report')
  // The report names 周明澈, who has nothing to add.
  await talk.until(event => event.type === 'read' && event.read.partnerId === ming && event.read.state === 'passed', 'the other partner passing')
  assert.equal((await rpc('groups/open', { groupId })).messages.length, 3)

  // Stopped in the middle of another one.
  await rpc('groups/send', { groupId, clientId: 'm2', text: '@林一 再测一下注册' })
  await talk.until(event => work('running')(event) && event.work.id !== workId, 'the second work')
  await first.partners.close()

  const second = open(t, root, script)
  second.partners.groups.recover()
  const again = await follow(second.rpc, groupId)
  if (!again.snapshot.messages.some(row => row.content.text?.includes('应用关掉了'))) await again.until(says('应用关掉了'), 'what became of the work')
  const { messages, work: all } = await second.rpc('groups/open', { groupId })
  assert.deepEqual(all.map(row => row.state).sort(), ['done', 'failed'])
  assert.equal(messages.filter(row => row.author.kind === 'user').length, 2)
  assert.equal(second.workers().length, 0, 'cut-off work is not done over by itself')
  assert.deepEqual([first.warnings, second.warnings], [[], []])
})

test('the partners and projects a group has change with the settings', async t => {
  const script = { judge: async () => '', speak: async () => '好' }
  const { rpc, partners, engine } = open(t, temporary(t), script)
  const [lin, ming, xiao] = await Promise.all(['林一', '周明澈', '小满'].map(async name => (await rpc('partners/create', { name })).id))
  const project = await rpc('projects/create', { name: '商城', partners: [lin] })
  const { id: groupId } = await rpc('groups/create', { name: '测试', members: [lin, ming, xiao], projectIds: [project.id] })
  const talk = await follow(rpc, groupId)
  const group = check => event => event.type === 'group' && check(event.group)
  const { version } = await rpc('partners/profile', { partnerId: lin })
  await rpc('partners/profile/update', { partnerId: lin, expectedVersion: version, name: '林一一' })
  await talk.until(group(({ members }) => members[0].name === '林一一'), 'the new name')
  await rpc('partners/pause', { partnerId: ming, paused: true })
  await talk.until(group(({ members }) => members[1].resting), 'the pause')
  await rpc('groups/send', { groupId, clientId: 'm1', text: '@周明澈 在吗' })
  await talk.until(event => event.type === 'read' && event.read.partnerId === ming && event.read.state === 'passed' && event.read.reason === '已暂停', 'a paused partner passing')
  await rpc('partners/pause', { partnerId: ming, paused: false })
  await talk.until(group(({ members }) => !members[1].resting), 'the return')
  await rpc('groups/send', { groupId, clientId: 'm2', text: '@小满 在吗' })
  await talk.until(says('好'), 'an answer')
  const closed = []
  for (const handle of engine.handles) handle.close = async () => { closed.push(handle.spec.partnerId) }
  await rpc('partners/delete', { partnerId: xiao })
  await talk.until(group(({ members }) => members.length === 2), 'the leaving')
  assert.deepEqual(closed, [xiao])
  await rpc('groups/send', { groupId, clientId: 'm3', text: '@周明澈 在吗' })
  await until(() => engine.handles.some(handle => handle.spec.partnerId === ming), 'its session')
  const [talker] = engine.handles.filter(handle => handle.spec.partnerId === ming)
  talker.close = async () => { closed.push(ming) }
  await rpc('projects/delete', { projectId: project.id })
  await talk.until(group(({ projectIds }) => !projectIds.length), 'the end of the project')
  await rpc('groups/avatar/upload', { groupId, mediaType: 'image/png', data: PIXEL })
  await talk.until(group(({ avatar }) => avatar.startsWith('upload:')), 'the picture')
  assert.equal((await rpc('groups/avatar', { groupId })).data, PIXEL)
  assert.equal((await rpc('groups/search', { groupId, query: '在吗' })).messages.length, 3)
  await assert.rejects(rpc('groups/work/stop', { groupId, workId: 'none' }), { code: 'not-found' })
  await assert.rejects(rpc('groups/send', { groupId: 'none', clientId: 'x', text: 'x' }), { code: 'not-found' })
  await assert.rejects(rpc('groups/open', { groupId, limit: 101 }), { code: 'bad-request' })
  await rpc('groups/delete', { groupId })
  assert.deepEqual(closed, [xiao, ming])
  await talk.until(event => event.type === 'deleted', 'the end').catch(error => assert.equal(error.code, 'not-found'))
  assert.equal((await rpc('groups/list', {})).groups.length, 0)
  assert.equal(partners.registry.get(lin).name, '林一一')
})

test('a partner asks to open a group, the user says yes, and the group goes to work', async t => {
  const root = temporary(t)
  const script = {
    judge: async () => { throw new Error('nobody is judged here') },
    speak: async (name, { text }, use) => {
      if (text.includes('做完了。结果')) return '写完了 22 条 @林一'
      if (name === '林一') { if (text.includes('<to-review>')) { await use('review_work', { work: 1, passed: true, problem: '' }); return '用例没问题' } await use('stay_silent', { reason: '在等' }); return '' }
      await use('start_work', { title: '写登录用例', brief: '', checks: 0 })
      return '我来写'
    },
  }
  const { rpc, partners, warnings, workers } = open(t, root, script)
  const [lin, ming] = await Promise.all(['林一', '周明澈'].map(async name => (await rpc('partners/create', { name })).id))
  assert.equal((await rpc('partners/profile', { partnerId: lin })).system.groups, 'ask')
  await rpc('partners/send', { chatId: lin, clientId: 'c1', text: '登录今天测完' })
  await until(() => workers().length === 1, 'the turn')
  const [worker] = workers()
  let { cursor, requests } = await rpc('partners/chat', { chatId: lin })
  assert.deepEqual(requests, [])
  const result = await worker.spec.tools().find(tool => tool.name === 'group_open').execute({ name: '登录今天测完', goal: '22 条跑完', reason: '要有人写用例', members: [{ name: '周明澈', duty: '写用例' }], quotes: ['登录今天测完'] }, { callId: 'c', turn: () => ({ id: 't', inputs: [] }) })
  assert.equal(result.waiting, true)
  const { events } = await rpc('partners/events', { chatId: lin, cursor }, AbortSignal.timeout(1000))
  const told = events.map(row => row.event).find(event => event.type === 'requests')
  const chat = await rpc('partners/chat', { chatId: lin })
  assert.deepEqual([told.requests, chat.partner.waiting, chat.requests.length], [chat.requests, 'approval', 1])
  assert.equal((await rpc('partners/list', {})).partners.find(row => row.id === lin).waiting, 'approval')
  worker.finish()
  await assert.rejects(async () => rpc('partners/request/answer', { requestId: told.requests[0].id, decision: 'yes' }), { code: 'invalid-input' })
  await assert.rejects(async () => rpc('partners/request/answer', { requestId: told.requests[0].id, decision: 'once', by: 'me' }), /不接受参数/)
  const { state, made } = await rpc('partners/request/answer', { requestId: told.requests[0].id, decision: 'once' })
  assert.deepEqual(await rpc('partners/request/answer', { requestId: told.requests[0].id, decision: 'refuse' }), { state, made })
  const groupId = made.id
  assert.deepEqual((await rpc('partners/chat', { chatId: lin })).requests, [])
  const talk = await follow(rpc, groupId)
  assert.deepEqual([talk.snapshot.group.openedBy, talk.snapshot.group.goal.text], [lin, '22 条跑完'])
  assert.equal((await rpc('groups/list', {})).groups.find(row => row.id === groupId).goal.taskId, talk.snapshot.group.goal.taskId)
  const writer = () => workers().find(handle => handle.spec.partnerId === ming)
  await until(writer, 'the work')
  writer().emit({ type: 'message', role: 'assistant', clientId: 'r', content: { text: '22 条' } })
  writer().finish()
  await until(() => partners.groups.store.get(groupId).goal.done === 1, 'the yes of the lead')
  assert.deepEqual(warnings, [])
  // How far it may go, as the settings change it.
  const { version } = await rpc('partners/profile', { partnerId: ming })
  const changed = await rpc('partners/profile/update', { partnerId: ming, expectedVersion: version, system: { groups: 'always' } })
  assert.deepEqual([changed.system.groups, changed.version], ['always', version])
  const both = await rpc('partners/profile/update', { partnerId: ming, expectedVersion: version, system: { groups: 'off' }, description: '写用例' })
  assert.deepEqual([both.system.groups, both.description], ['off', '写用例'])
  await assert.rejects(async () => rpc('partners/profile/update', { partnerId: ming, expectedVersion: both.version, system: { groups: 'yes' } }), { code: 'bad-request' })
  await assert.rejects(async () => rpc('partners/profile/update', { partnerId: ming, expectedVersion: version, system: { groups: 'always' }, description: '旧的' }), { code: 'version-conflict' })
  assert.equal((await rpc('partners/profile', { partnerId: ming })).system.groups, 'off')
  // It can be chosen when the partner is made, and is part of no version.
  const { id: created } = await rpc('partners/create', { name: '许雾', system: { groups: 'always' } })
  assert.deepEqual((({ system, version }) => [system.groups, version])(await rpc('partners/profile', { partnerId: created })), ['always', 1])
  await assert.rejects(async () => rpc('partners/create', { name: '许岚', system: { groups: 'yes' } }), { code: 'bad-request' })
})
