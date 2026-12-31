import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// A group on the real DSH engine with a model stub, driven through the same RPC as the client: a message, the answer of a quick
// model's session, the work in a project conversation with its list of steps and a question for the user, and the report; another
// partner's words never let a tool act for the user; what a stopped Host cut off is told by the next one.
const script = fileURLToPath(import.meta.url)
if (process.argv[2]) await host(process.argv[2])
else {
  const isolation = createCheckEnvironment('check-group-chat')
  try {
    for (const phase of ['talk', 'restart']) assert.equal(spawnSync(process.execPath, [script, phase], { stdio: 'inherit', env: process.env, timeout: 120_000 }).status, 0, `${phase} phase failed`)
    console.log('group chat passed on the DSH engine: answer, project work with steps and a question, report, sources, restart')
  } finally { isolation.remove() }
}

async function host(phase) {
  const { startPartnerHost, callChunks, textChunks, STUB_PROVIDER, STUB_MODEL } = await import('./partner-host.mjs')
  const { createPartnerRpc } = await import('../packages/partners/partner-rpc.js')
  const root = join(process.env.DSH_HOME, '..')
  const kept = join(root, 'group.json')
  const runtime = await startPartnerHost({ workingDirectory: root })
  const { scripts, requests, registry } = runtime
  const rpc = createPartnerRpc(runtime.partners)
  const open = groupId => rpc('groups/open', { groupId })
  // Reads the group again after each event, as long polling allows, until it is as `check` wants it.
  const until = async (groupId, check, what) => {
    for (const deadline = Date.now() + 30_000; ;) {
      const now = await open(groupId)
      if (check(now)) return now
      assert.ok(Date.now() < deadline, `timed out waiting for ${what}: ${JSON.stringify(now.messages.map(row => [row.author.name, row.content.text ?? row.content.kind, row.reads.map(read => [read.state, read.reason])]))} ${JSON.stringify(now.work)}`)
      await rpc('groups/events', { groupId, cursor: now.cursor }, AbortSignal.timeout(1000))
    }
  }
  const said = (now, text) => now.messages.some(row => row.author.kind === 'partner' && row.content.text?.includes(text))
  try {
    if (phase === 'restart') {
      const { groupId } = JSON.parse(fs.readFileSync(kept, 'utf8'))
      scripts.set('林一', [() => textChunks('没做成，应用关掉了')])
      runtime.partners.groups.recover()
      const now = await until(groupId, all => said(all, '没做成'), 'what became of the work')
      assert.deepEqual(now.work.map(row => row.state), ['done', 'failed'])
      assert.equal(requests.length, 1, 'only the report was asked of the model')
      return
    }
    const [lin, ming] = await Promise.all(['林一', '周明澈'].map(async name => (await rpc('partners/create', { name })).id))
    for (const partnerId of [lin, ming]) await rpc('partners/quick-model/set', { partnerId, enabled: true, route: { engine: 'dsh', provider: STUB_PROVIDER, model: STUB_MODEL } })
    const project = await rpc('projects/create', { name: '商城', partners: [lin, ming] })
    const { id: groupId } = await rpc('groups/create', { name: '功能测试', members: [lin, ming], answers: 'mentioned', projectIds: [project.id] })
    // The quick session and the work's session both speak as 林一, one after the other.
    scripts.set('林一', [
      () => callChunks('g1', 'start_work', { title: '测登录', brief: '手机号登录' }), () => textChunks('好，我去测登录'),
      () => callChunks('w1', 'todo_write', { todos: [{ content: '看页面', status: 'completed' }, { content: '写用例', status: 'in_progress' }] }),
      () => callChunks('w2', 'ask_user_question', { questions: [{ id: 'env', question: '在哪个环境测？', options: [{ label: '测试' }, { label: '预发' }] }] }),
      () => textChunks('12 条全过'),
      () => textChunks('测完了，12 条全过。@周明澈 你把结论记下来'),
    ])
    scripts.set('周明澈', [
      () => callChunks('m1', 'memory_write', { type: 'user', name: 'login', title: '登录', body: '12 条全过' }),
      () => textChunks('记不了，要用户自己说'),
    ])
    await rpc('groups/send', { groupId, clientId: 'm1', text: '@林一 测一下登录' })
    const asking = await until(groupId, now => now.work[0]?.attention, 'the question')
    const [{ id: workId, sessionId, done, total, now: step, attention }] = asking.work
    assert.ok(said(asking, '好，我去测登录'))
    assert.deepEqual([sessionId, attention.chatId, done, total, step], [workId, workId, 1, 2, '写用例'])
    assert.equal(registry.task(workId).projectId, project.id)
    await rpc('partners/respond', { chatId: attention.chatId, interactionId: attention.interactions[0].id, answer: { answers: [{ id: 'env', selected: ['测试'] }] } })
    const reported = await until(groupId, now => said(now, '记不了'), 'the report and its answer')
    assert.equal(reported.work[0].state, 'done')
    assert.equal(reported.work[0].result.text, '12 条全过')
    assert.equal(registry.memory(ming).list().length, 0, 'a partner speaks for nobody but itself')
    assert.equal(registry.messages(registry.get(lin).canonicalSessionId).filter(row => row.role !== 'notice').length, 0, 'nothing of the group is in its own chat')

    // Cut off by the end of this Host.
    let begun
    const running = new Promise(resolve => { begun = resolve })
    scripts.set('林一', [() => callChunks('g2', 'start_work', { title: '测注册', brief: '' }), () => textChunks('这就去'), ({ signal }) => { begun(); return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })) }])
    await rpc('groups/send', { groupId, clientId: 'm2', text: '@林一 再测注册' })
    await running
    fs.writeFileSync(kept, JSON.stringify({ groupId }))
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally { await runtime.stop() }
}
