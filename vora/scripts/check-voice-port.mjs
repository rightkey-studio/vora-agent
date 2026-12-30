import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { scriptedEngine } from './partner-scripted-engine.mjs'

// In a live call a task the voice model hands over is the partner's input, and the
// reply of the turn that took it is the result.
// Driven on the real registry and conductor with a scripted engine.
const isolation = createCheckEnvironment('check-voice-port')
const settle = () => new Promise(resolve => setTimeout(resolve, 0))
async function until(predicate, label) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > 5000) throw Error(`timed out waiting for ${label}`)
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}
const outcome = promise => promise.then(value => ({ value }), error => ({ error: error.message }))

try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const { VoicePort, conclusion, VOICE_RESULT_MAX_LENGTH } = await import('../packages/partners/core/engine/voice-port.js')
  const { buildHandoff } = await import('../packages/partners/core/engine/handoff.js')
  const engine = scriptedEngine({ steer: true })
  const registry = new PartnerRegistry(join(isolation.dataHome, 'assistant'))
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: () => {} })
  const voice = new VoicePort({ registry, conductor })

  const eva = registry.create({ name: 'Vora', kind: 'default', soul: '# Vora\n温和、直接。' })
  const other = registry.create({ name: 'hx-别的伙伴', jobTitle: '测试', soul: '话少。' })
  registry.user.update({ about: '用户住在上海。' })
  assert.deepEqual(voice.identity(eva.id), { name: 'Vora', jobTitle: '', description: '', persona: '# Vora\n温和、直接。', userProfile: '用户住在上海。', memory: '', voice: null, language: null })
  assert.deepEqual(voice.setVoice(other.id, { id: 'v1', name: '暖暖' }), { id: 'v1', name: '暖暖' })
  assert.deepEqual([voice.identity(other.id).name, voice.identity(other.id).jobTitle, voice.identity(other.id).voice, voice.identity(eva.id).voice], ['hx-别的伙伴', '测试', { id: 'v1', name: '暖暖' }, null], 'each partner has its own voice')
  assert.equal(voice.setVoice(other.id, null), null)
  assert.deepEqual([voice.setLanguage(other.id, 'ja'), voice.identity(other.id).language, voice.language(eva.id)], ['ja', 'ja', null], 'each partner has its own language')
  assert.equal(voice.setLanguage(other.id, null), null)
  assert.deepEqual(voice.recentConversation(eva.id), [], 'a fresh Vora has no chat to tell')

  const handle = () => engine.handles.find(row => row.spec.partnerId === eva.id)
  const reply = (text, id = `reply:${Math.random()}`) => handle().emit({ type: 'message', clientId: id, role: 'assistant', content: { text } })
  const rows = () => registry.messages(registry.get(eva.id).canonicalSessionId)

  // What was said in the call is a note in Vora's timeline; it leads her next input.
  assert.equal(voice.recordCall({ partnerId: eva.id, id: 's1:user:1', lines: [{ role: 'user', text: '早上好' }, { role: 'assistant', text: '早，今天想先做什么？' }, { role: 'system', text: '不该进来' }, { role: 'user', text: '  ' }] }), true)
  assert.equal(voice.recordCall({ partnerId: eva.id, id: 's1:user:1', lines: [{ role: 'user', text: '早上好' }] }), false, 'recording the same stretch again changes nothing')
  assert.equal(voice.recordCall({ partnerId: eva.id, id: 's1:user:9', lines: [{ role: 'user', text: '   ' }] }), false, 'a stretch without words is not recorded')
  const note = rows().find(row => row.role === 'notice')
  assert.deepEqual([note.clientId, note.source, note.content], ['voice-call:s1:user:1', 'voice-call', { kind: 'voice-call', lines: [{ role: 'user', text: '早上好' }, { role: 'assistant', text: '早，今天想先做什么？' }] }])
  assert.equal(voice.recordCall({ partnerId: eva.id, id: 's1:user:2', lines: [{ role: 'user', text: '帮我看看今天有什么事' }, { role: 'assistant', text: '我看一下' }] }), true)

  // An idle Vora takes the task as a new turn; the reply of that turn is the result.
  const first = voice.delegate({ partnerId: eva.id, id: 'd1', objective: '  看看今天的待办  ' })
  await until(() => handle()?.sent.length === 1, 'the first task reaching the engine')
  const sent = handle().sent[0]
  assert.equal(sent.clientId, 'voice:d1')
  assert.match(sent.text, /^（你在语音通话里和用户说过这些，是你自己说的话，供参考；每段开头是通话的时间）\n\d\d-\d\d \d\d:\d\d\n用户：早上好\n你：早，今天想先做什么？\n\n\d\d-\d\d \d\d:\d\d\n用户：帮我看看今天有什么事\n你：我看一下\n\n（用户在语音通话里交给你的事，你的结论会由语音说给用户听）\n看看今天的待办$/, 'every stretch since her last input leads the task, under its time')
  const userRow = rows().find(row => row.clientId === 'voice:d1')
  assert.deepEqual([userRow.role, userRow.content.text, userRow.content.voice], ['user', '看看今天的待办', true], 'the chat shows the task as said')
  assert.equal(voice.delegate({ partnerId: eva.id, id: 'd1', objective: '看看今天的待办' }) instanceof Promise, true)
  await settle()
  assert.equal(handle().sent.length + handle().steered.length, 1, 'the same delegation never runs twice')
  reply('先看一下日程。')
  reply('今天有三件事：写周报、取快递、给妈妈打电话。')
  handle().finish('completed')
  assert.deepEqual(await first, { result: '今天有三件事：写周报、取快递、给妈妈打电话。' }, 'the last reply of the turn is the result')
  assert.deepEqual(voice.recentConversation(eva.id).map(line => line.role), ['user', 'assistant', 'assistant'], 'Vora\'s chat, including what voice handed her, is what the next call is told')

  // A task spoken while Vora works queues for its own turn, even on an engine that
  // could steer; each task gets its own conclusion, none is lost.
  const early = voice.delegate({ partnerId: eva.id, id: 'd2', objective: '查一下明天的天气' })
  await until(() => handle().sent.length === 2, 'the second task')
  assert.doesNotMatch(handle().sent[1].text, /早上好/, 'a stretch already read is not read again')
  const added = voice.delegate({ partnerId: eva.id, id: 'd3', objective: '帮我记个待办：周五交周报' })
  await settle()
  assert.deepEqual([handle().steered.length, conductor.queue(eva.id).inputs.map(input => input.clientId)], [0, ['voice:d3']], 'the second task waits instead of joining the running turn')
  reply('明天晴，最高 18 度。')
  handle().finish('completed')
  assert.deepEqual(await early, { result: '明天晴，最高 18 度。' })
  await until(() => handle().sent.at(-1).clientId === 'voice:d3', 'the queued task going out')
  reply('记好了：周五交周报。')
  handle().finish('completed')
  assert.deepEqual(await added, { result: '记好了：周五交周报。' })

  // A turn typed in the chat is not a voice task's turn: the task waits for its own.
  await conductor.send(eva.id, { text: '帮我起草一封邮件', clientId: 'typed-1' })
  const waited = voice.delegate({ partnerId: eva.id, id: 'd4', objective: '提醒我下午开会' })
  await settle()
  assert.deepEqual(conductor.queue(eva.id).inputs.map(input => input.clientId), ['voice:d4'], 'the task queues behind the typed turn')
  reply('邮件草稿写好了。')
  handle().finish('completed')
  await until(() => handle().sent.at(-1).clientId === 'voice:d4', 'the queued task going out')
  reply('已经记下下午三点开会的提醒。')
  handle().finish('completed')
  assert.deepEqual(await waited, { result: '已经记下下午三点开会的提醒。' }, 'the result is the reply of the task\'s own turn, not the typed one')

  // Typed into a running turn, an input is steered; what was said in the call since
  // the input before it still leads it.
  await conductor.send(eva.id, { text: '写一份周报', clientId: 'typed-2' })
  await until(() => handle().sent.at(-1).clientId === 'typed-2', 'the turn to steer into')
  voice.recordCall({ partnerId: eva.id, id: 's1:user:5', lines: [{ role: 'user', text: '我周三请假' }, { role: 'assistant', text: '好，记住了。' }] })
  await conductor.steer(eva.id, { text: '周报里把请假也写上', clientId: 'typed-3' })
  assert.match(handle().steered.at(-1).text, /用户：我周三请假\n你：好，记住了。\n\n周报里把请假也写上$/, 'a steered input carries the call too')
  handle().read()
  reply('周报写好了。')
  handle().finish('completed')
  await settle()

  // Calls without a task between them pile up; the lead keeps the newest lines within its budget.
  for (let index = 0; index < 30; index++) voice.recordCall({ partnerId: eva.id, id: `chat${index}:user:1`, lines: Array.from({ length: 20 }, (_, line) => ({ role: line % 2 ? 'assistant' : 'user', text: `第 ${index} 通第 ${line} 句：${'闲聊'.repeat(40)}` })) })
  voice.recordCall({ partnerId: eva.id, id: 'chat-long:user:1', lines: [{ role: 'user', text: '长'.repeat(5000) }, { role: 'assistant', text: '最后一句' }] })
  await conductor.send(eva.id, { text: '在吗', clientId: 'typed-4' })
  await until(() => handle().sent.at(-1).clientId === 'typed-4', 'the input after many calls')
  const led = handle().sent.at(-1).text
  assert.ok(led.length < 6200, `the lead stays within its budget, got ${led.length}`)
  assert.ok(led.includes('你：最后一句') && led.includes('第 29 通第 19 句') && !led.includes('第 0 通'), 'the newest lines are the ones kept')
  assert.ok(led.includes('长'.repeat(1000) + '…') && !led.includes('长'.repeat(1001)), 'one long line is cut, not dropped')
  handle().finish('completed')
  await settle()

  // A handoff (rebuild, engine switch) keeps the call as a stretch of its own.
  const handoff = buildHandoff(rows(), { reason: 'compact' }).text
  assert.match(handoff, /- [^\n]+ 语音通话：用户：早上好 你：早，今天想先做什么？/, 'an older stretch is one digest line')
  assert.match(buildHandoff(rows().slice(0, 4), { reason: 'compact' }).text, /### 语音通话（[^）]+）\n用户：早上好\n你：早，今天想先做什么？/, 'a recent stretch is word for word')
  assert.ok(handoff.indexOf('早上好') < handoff.indexOf('看看今天的待办'), 'in timeline order')

  // Cancelling stops Vora's turn; a cancelled task that still waited is withdrawn.
  const cancelRunning = new AbortController()
  const running = outcome(voice.delegate({ partnerId: eva.id, id: 'd5', objective: '把下周的会议都整理出来', signal: cancelRunning.signal }))
  await until(() => handle().sent.at(-1).clientId === 'voice:d5', 'the long task')
  const queuedCancel = new AbortController()
  const queued = outcome(voice.delegate({ partnerId: eva.id, id: 'd6', objective: '再查一下快递', signal: queuedCancel.signal }))
  await settle()
  queuedCancel.abort('cancel')
  assert.deepEqual([(await queued).error, conductor.queue(eva.id).inputs.length], ['已取消这件事', 0], 'a waiting task is withdrawn, not left to run later')
  const interrupts = handle().interrupts
  await conductor.send(eva.id, { text: '顺便看下邮件', clientId: 'typed-5' })
  cancelRunning.abort('cancel')
  assert.equal((await running).error, '已取消这件事')
  assert.equal(handle().interrupts, interrupts + 1, 'cancelling a running task stops Vora\'s turn')
  await until(() => handle().sent.at(-1).clientId === 'typed-5', 'what waited behind the cancelled task')
  assert.equal(conductor.queue(eva.id).paused, false, 'cancelling one task does not hold Vora\'s queue')
  reply('没有新邮件。')
  handle().finish('completed')
  await settle()

  // Cancelled while the task is still on its way to Vora (her engine starting): it is stopped all the same.
  const cancelEarly = new AbortController()
  const early2 = outcome(voice.delegate({ partnerId: eva.id, id: 'd5b', objective: '查一下汇率', signal: cancelEarly.signal }))
  cancelEarly.abort('cancel')
  assert.equal((await early2).error, '已取消这件事')
  await settle()
  assert.ok(conductor.queue(eva.id).inputs.every(input => input.clientId !== 'voice:d5b') && (handle().sent.at(-1).clientId !== 'voice:d5b' || !handle().running), 'a task cancelled on its way does not run')

  // The call ending only stops waiting: Vora finishes and her reply stays in the chat.
  const closing = new AbortController()
  const ended = outcome(voice.delegate({ partnerId: eva.id, id: 'd7', objective: '把今天的支出记一下', signal: closing.signal }))
  await until(() => handle().sent.at(-1).clientId === 'voice:d7', 'the task before the call ends')
  closing.abort('closed')
  assert.equal((await ended).error, '语音对话已结束，结果会留在聊天里')
  assert.equal(handle().running, true, 'Vora keeps working after the call ends')
  reply('记好了：午饭 32 元。')
  handle().finish('completed')
  assert.equal(rows().at(-1).content.text, '记好了：午饭 32 元。')

  // A failed or stopped turn fails the task; a turn with no text reply fails it with a pointer to the chat.
  const failing = outcome(voice.delegate({ partnerId: eva.id, id: 'd8', objective: '打开音乐' }))
  await until(() => handle().sent.at(-1).clientId === 'voice:d8', 'the failing task')
  handle().emit({ type: 'turn-end', outcome: 'error', error: { code: 'model-error', message: '模型暂时不可用' } })
  handle().running = false
  handle().emit({ type: 'status', running: false })
  assert.equal((await failing).error, '这一轮出错：模型暂时不可用')
  const silentTurn = outcome(voice.delegate({ partnerId: eva.id, id: 'd9', objective: '整理桌面文件' }))
  await until(() => handle().sent.at(-1).clientId === 'voice:d9', 'the turn without a reply')
  handle().finish('completed')
  assert.equal((await silentTurn).error, '这一轮没有给出文字回复，请在聊天里查看')
  const stopped = outcome(voice.delegate({ partnerId: eva.id, id: 'd10', objective: '查一下航班' }))
  await until(() => handle().sent.at(-1).clientId === 'voice:d10', 'the turn stopped from the chat')
  await conductor.interrupt(eva.id)
  assert.equal((await stopped).error, '这件事被停下了')
  await conductor.resumeQueue(eva.id)

  // A delegation handed over before is not run again.
  assert.equal((await outcome(voice.delegate({ partnerId: eva.id, id: 'd1', objective: '看看今天的待办' }))).error, '这件事已经处理过了，结果在聊天里')
  assert.equal(handle().sent.filter(input => input.clientId === 'voice:d1').length, 1)
  await assert.rejects(voice.delegate({ partnerId: eva.id, id: 'd11', objective: '   ' }), /格式错误/)

  // A turn that stops to ask says so to the task it is on, and goes on once answered.
  const asked = []
  const asking = voice.delegate({ partnerId: eva.id, id: 'd-ask', objective: '删掉旧文件', onWaiting: kind => asked.push(kind) })
  await until(() => handle().sent.at(-1).clientId === 'voice:d-ask', 'the task that asks')
  handle().emit({ type: 'interaction', interaction: { id: 'i1', kind: 'approval', toolName: 'rm', reason: '删除文件' } })
  assert.deepEqual(asked, ['approval'])
  handle().emit({ type: 'interaction-settled', id: 'i1', kind: 'approval', outcome: 'allowed' })
  reply('删好了。')
  handle().finish('completed')
  assert.deepEqual(await asking, { result: '删好了。' })

  // Two partners work for their own calls side by side: neither hears the other's turn.
  const otherHandle = () => engine.handles.find(row => row.spec.partnerId === other.id)
  const forOther = voice.delegate({ partnerId: other.id, id: 'o1', objective: '跑一遍用例' })
  const forEva = voice.delegate({ partnerId: eva.id, id: 'e1', objective: '看看邮件' })
  await until(() => otherHandle()?.sent.at(-1)?.clientId === 'voice:o1' && handle().sent.at(-1).clientId === 'voice:e1', 'a task with each partner')
  reply('没有新邮件。')
  handle().finish('completed')
  assert.deepEqual(await forEva, { result: '没有新邮件。' })
  otherHandle().emit({ type: 'message', clientId: 'reply:o1', role: 'assistant', content: { text: '全部通过。' } })
  otherHandle().finish('completed')
  assert.deepEqual(await forOther, { result: '全部通过。' })

  // The voice model accepts 2000 characters: a long reply keeps its last paragraphs.
  const long = Array.from({ length: 30 }, (_, index) => `第 ${index + 1} 段：${'细节'.repeat(40)}`).join('\n\n') + '\n\n结论：一切正常。'
  const clipped = conclusion(long)
  assert.ok(clipped.length <= VOICE_RESULT_MAX_LENGTH && clipped.endsWith('结论：一切正常。') && !clipped.includes('第 1 段'))
  const single = conclusion('长'.repeat(5000))
  assert.ok(single.length === VOICE_RESULT_MAX_LENGTH && single.startsWith('…'))
  assert.equal(conclusion('短回复'), '短回复')

  // Closing the runtime fails what still waits.
  const pending = outcome(voice.delegate({ partnerId: eva.id, id: 'd12', objective: '最后一件事' }))
  await until(() => handle().sent.at(-1).clientId === 'voice:d12', 'the last task')
  voice.close()
  assert.equal((await pending).error, '伙伴运行时已停止')
  await conductor.close()
  registry.close()
  console.log('voice port passed: identity, voice and recent chat of the partner called, two partners side by side, a turn that waits for the user, call stretches recorded once and leading her next input (steered ones too, within a budget), a task as her input, the reply of its own turn as the result, a second task queued and answered on its own, a task queued behind a typed turn, the call kept in a handoff, cancel stops or withdraws without holding the queue (also on the way in), a call ending leaves Vora working, failed / stopped / reply-less turns, no second run of a delegation, and the 2000-character conclusion')
} finally { isolation.remove() }
