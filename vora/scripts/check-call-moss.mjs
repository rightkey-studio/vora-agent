import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { MossRoute } from '../packages/dsh-call/routes/moss/route.js'
import { clipProgress, realtimeURL, routeEvents } from '../packages/dsh-call/routes/moss/protocol.js'
import { Playback } from '../packages/dsh-call/core/playback.js'
import { VoiceSession } from '../packages/dsh-call/core/session.js'
import { assertRoute } from '../packages/dsh-call/core/route.js'
import { MOCK_KEY, startMossMock } from './moss-mock.mjs'
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { migrateVoiceRoute, readSettings } from '../packages/dsh-call/dsh/config.js'
import { resolveVoiceSettings } from '../packages/dsh-call/dsh/voice-settings.js'
import { VoiceHost, mossContext } from '../packages/dsh-call/dsh/voice-host.js'
import { MossTrace } from '../packages/dsh-call/dsh/moss-trace.js'
import { readdirSync } from 'node:fs'

const mock = await startMossMock()
const PERSONA = { name: 'Vora', aliases: ['伊娃'], prompt: '你是 Vora。' }
const until = async (condition, label) => {
  for (let attempt = 0; attempt < 300; attempt++) { if (condition()) return; await sleep(10) }
  assert.fail('没有等到：' + label)
}

async function openRoute(options = {}, trace = null) {
  const route = new MossRoute({ apiKey: MOCK_KEY, url: mock.url, trace }), events = []
  const arriving = mock.session()
  const started = await route.start({ persona: PERSONA, onEvent: event => events.push(event), ...options })
  return { route, events, started, server: await arriving }
}

try {
  // ---- protocol ----
  assert.throws(() => realtimeURL('ws://example.com/v1/realtime'), /wss/)
  assert.throws(() => realtimeURL('wss://user:pass@example.com/v1/realtime'), /凭据/)
  assert.equal(realtimeURL('wss://api.example.com/v1/realtime?model=other&user=x').search, '?model=moss-live-1.0')
  assert.deepEqual(routeEvents('input.speech.stopped', {}), [], '字段表以外的事件被忽略')
  assert.deepEqual(routeEvents('some.future.action', { anything: true }), [])
  assert.throws(() => routeEvents('session.delegation.created', { delegation: {}, objective: '查询' }), /委托格式/)
  assert.ok(Buffer.byteLength(clipProgress('进'.repeat(400))) <= 600)
  assert.equal(clipProgress('正在查询'), '正在查询')

  // ---- route: handshake ----
  {
    const { route, started, server } = await openRoute({ tools: [{ name: 'end_conversation', description: '结束' }] })
    assertRoute(route)
    assert.equal(server.url, '/v1/realtime?model=moss-live-1.0')
    const attach = server.frames.find(frame => frame.action === 'attach_session')
    assert.deepEqual(attach, { action: 'attach_session', session_id: null, memory_scope: 'session', delegation: { type: 'client' } })
    const update = server.frames.find(frame => frame.action === 'session.update')
    assert.deepEqual(update.session.persona, PERSONA)
    assert.deepEqual(update.session.tools.map(tool => [tool.type, tool.name]), [['function', 'end_conversation']])
    assert.equal(started.sessionId, server.id)

    const resumed = await openRoute({ sessionId: started.sessionId })
    assert.equal(resumed.started.sessionId, started.sessionId, '带上次的会话标识续接')
    await resumed.route.stop()
    await route.stop()
    await route.stop()
  }
  {
    const route = new MossRoute({ apiKey: 'wrong-key', url: mock.url }), events = []
    await assert.rejects(route.start({ persona: PERSONA, onEvent: event => events.push(event) }), /API Key 无效/)
    await sleep(50)
    assert.deepEqual(events, [], '握手失败只由 start 报告，不再发 failure')
    assert.throws(() => new MossRoute({ apiKey: ' ', url: mock.url }), /配置 MOSS API Key/)
    await assert.rejects(new MossRoute({ apiKey: MOCK_KEY, url: mock.url }).start({ persona: { name: 'Vora', prompt: '字'.repeat(8001) }, onEvent() {} }), /人设提示词/)
  }

  // ---- route: audio, transcripts, receipts ----
  {
    const { route, events, server } = await openRoute()
    route.audio(Buffer.alloc(640, 3)); route.microphone(false)
    await server.next('mic_state', frame => frame.enabled === false)
    await until(() => server.audioFrames === 1, '上行音频')

    server.send('input.speech.started'); server.send('input.transcript.done', { text: '你好', turn: '1' })
    server.send('response.audio.started', { run_id: 'r1', turn_id: '1', kind: 'speech' })
    server.sendAudio('r1', '1', 'c1'); server.sendAudio('r1', '1', 'c2')
    server.send('output.transcript.done', { run_id: 'r1', turn_id: '1', text: '我在。' })
    server.send('response.audio.done', { run_id: 'r1', turn_id: '1' })
    server.send('response.ended', { run_id: 'r1', status: 'completed' })
    await until(() => events.some(event => event.type === 'audio-end'), '下行事件')
    assert.deepEqual(events.map(event => event.type), ['input-start', 'input', 'audio-start', 'audio', 'audio', 'output', 'audio-end'])
    assert.deepEqual(events.filter(event => event.type === 'audio').map(event => [event.runId, event.chunkId, event.pcm.length]), [['r1', 'c1', 19200], ['r1', 'c2', 19200]])

    route.played({ runId: 'r1', turnId: '1', chunkId: 'c1' }); route.playbackDone({ runId: 'r1', turnId: '1' })
    route.playbackStopped({ runId: 'r2', turnId: '2', playedMs: 412.6, reason: 'barge-in' })
    assert.deepEqual(await server.next('playback.chunk.completed'), { action: 'playback.chunk.completed', chunk_id: 'c1', run_id: 'r1', turn_id: '1', taken: true })
    await server.next('playback.completed')
    assert.equal((await server.next('playback.stopped')).played_audio_ms, 413)

    // A non-fatal service error keeps the conversation open.
    server.send('error', { type: 'error', error: { code: 'tts_voice_reference_invalid', message: 'x' } })
    await until(() => events.some(event => event.type === 'error'), '非致命错误')
    assert.equal(events.at(-1).code, 'tts_voice_reference_invalid')
    assert.ok(route.open)

    // Audio that no context frame announced cannot be attributed to a reply.
    server.sendBinary(Buffer.alloc(64))
    await until(() => events.some(event => event.type === 'failure'), '无归属音频')
    assert.equal(events.filter(event => event.type === 'failure').length, 1)
    assert.ok(!route.open)
    route.audio(Buffer.alloc(640)); route.played({ runId: 'r1', turnId: '1', chunkId: 'c2' })
    await assert.rejects(route.settle('d1', { result: '完成' }), /已关闭/)
  }
  {
    const { events, server } = await openRoute()
    server.drop(1011)
    await until(() => events.length > 0, '服务端断开')
    await sleep(50)
    assert.deepEqual(events.map(event => event.type), ['failure'], '断开只报告一次')
    assert.match(events[0].error.message, /断开/)
  }
  {
    const { route, events, server } = await openRoute()
    server.sendRaw('{not json')
    await until(() => events.some(event => event.type === 'failure'), '无效 JSON')
    assert.ok(!route.open)
  }

  // ---- route: delegation and tools ----
  {
    const { route, events, server } = await openRoute()
    server.send('session.delegation.created', { delegation: { id: 'dlg_1', target: 'client', type: 'delegation' }, objective: '查询待办', purpose: 'task', owner_turn_id: '1', context: [{ role: 'user', content: '帮我查待办' }, { bogus: true }] })
    await until(() => events.length === 1, '委托')
    assert.deepEqual(events[0], { type: 'delegation', id: 'dlg_1', objective: '查询待办', purpose: 'task', context: [{ role: 'user', content: '帮我查待办' }], timeoutMs: null })

    await route.progress('dlg_1', '正在读取', { spoken: false })
    await route.progress('dlg_1', '已找到三条', { spoken: true })
    await route.settle('dlg_1', { result: '共三条。' })
    const appends = server.frames.filter(frame => frame.action.endsWith('.append'))
    assert.deepEqual(appends.map(frame => [frame.action, frame.status, frame.content]), [
      ['session.thinking.append', 'in_progress', '正在读取'],
      ['session.commentary.append', 'in_progress', '已找到三条'],
      ['session.commentary.append', 'completed', '共三条。'],
    ])
    await route.settle('dlg_2', { result: '已并入后续请求。', silent: true })
    await route.settle('dlg_3', { error: '没有办成。' })
    assert.deepEqual(server.frames.filter(frame => frame.action.endsWith('.append')).slice(3).map(frame => [frame.action, frame.status]), [['session.thinking.append', 'completed'], ['session.commentary.append', 'failed']])
    assert.throws(() => route.settle('dlg_4', { result: '字'.repeat(2001) }), /不能超过 2000/)
    assert.throws(() => route.settle('dlg_4', { result: '  ' }), /不能为空/)

    server.send('session.delegation.cancelled', { delegation_id: 'dlg_1', reason: 'user' })
    server.send('response.function_call_arguments.done', { call_id: 'call_1', name: 'end_conversation', arguments: '{}' })
    server.send('response.function_call_arguments.done', { call_id: 'call_1', name: 'end_conversation', arguments: '{}' })
    await until(() => events.some(event => event.type === 'tool'), '工具调用')
    await sleep(30)
    assert.equal(events.filter(event => event.type === 'tool').length, 1, '重复的工具调用只上报一次')
    assert.deepEqual(events.find(event => event.type === 'delegation-cancelled'), { type: 'delegation-cancelled', id: 'dlg_1', reason: 'user' })
    route.toolResult('call_1', { ok: true })
    assert.deepEqual((await server.next('conversation.item.create')).item, { type: 'function_call_output', call_id: 'call_1', output: '{"ok":true}' })
    assert.deepEqual((await server.next('response.create')).response, { call_ids: ['call_1'] })
    assert.throws(() => route.toolResult('call_1', {}), /不存在或已回复/)
    server.send('response.function_call_arguments.done', { call_id: 'call_2', name: 'end_conversation', arguments: '{}' })
    await until(() => events.filter(event => event.type === 'tool').length === 2, '第二次工具调用')
    route.toolResult('call_2', { ok: true }, { respond: false })
    await server.next('conversation.item.create', frame => frame.item.call_id === 'call_2')
    await sleep(50)
    assert.equal(server.frames.filter(frame => frame.action === 'response.create').length, 1, 'respond: false 只记录结果，不请模型续说')

    server.send('session.delegation.created', { delegation: { id: '' }, objective: '' })
    await until(() => events.some(event => event.type === 'failure'), '无效委托')
  }
  {
    // The real service rejects an over-long result by event id and keeps the connection.
    const { route, server } = await openRoute()
    server.rejectNextAppend = 'content_too_long'
    await assert.rejects(route.settle('dlg_1', { result: '一段结果' }), /结果过长/)
    assert.ok(route.open)
    await route.settle('dlg_1', { result: '一段结果' })
    await route.stop()
  }

  // ---- protocol log ----
  {
    const directory = await mkdtemp(join(tmpdir(), 'call-moss-trace-'))
    try {
      let clock = Date.parse('2026-11-22T09:00:00Z')
      const trace = new MossTrace(directory, { keep: 3, limit: 4000, now: () => new Date(clock += 1000) })
      const sink = trace.open()
      const { route, server } = await openRoute({ instructions: '用户资料' }, sink)
      server.send('input.transcript.updated', { text: '帮', turn: '1' })
      server.send('input.transcript.done', { text: '帮我查待办', turn: '1' })
      server.send('response.audio.context', { run_id: 'r1', turn_id: '1', chunk_id: 'c1' })
      server.sendBinary(Buffer.alloc(960))
      route.audio(Buffer.alloc(640))
      server.send('session.delegation.created', { delegation: { id: 'dlg_trace' }, objective: '查待办', purpose: 'task', context: [] })
      await sleep(30)
      await route.settle('dlg_trace', { result: '三条待办' })
      await route.stop()
      await sleep(30)
      const rows = (await readFile(join(directory, sink.file), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
      const seen = rows.map(row => `${row.direction} ${row.action}`)
      for (const expected of ['out attach_session', 'in session_attached', 'out session.update', 'in input.transcript.done', 'in response.audio.context', 'in session.delegation.created', 'out session.commentary.append', 'in session.commentary.appended']) assert.ok(seen.includes(expected), '日志里有 ' + expected)
      assert.ok(!seen.includes('in input.transcript.updated'), '逐字的转写增量不记')
      assert.equal(rows.find(row => row.action === 'session.delegation.created').data.objective, '查待办')
      assert.equal(rows.find(row => row.action === 'session.commentary.append').content, '三条待办')
      const text = JSON.stringify(rows)
      assert.ok(!text.includes(MOCK_KEY), 'Key 不进日志')
      assert.ok(rows.every(row => typeof row.at === 'string'), '每行带时间')
      // A file stops at its limit with one note; only the newest files are kept.
      const big = trace.open()
      for (let index = 0; index < 50; index++) big.write('in', { action: 'output.transcript.done', data: { text: '字'.repeat(100) } })
      big.close()
      await sleep(30)
      const bigRows = (await readFile(join(directory, big.file), 'utf8')).trim().split('\n')
      assert.equal(JSON.parse(bigRows.at(-1)).action, 'trace.truncated')
      assert.ok(Buffer.byteLength(bigRows.join('\n')) < 4500)
      for (let index = 0; index < 3; index++) { const next = trace.open(); next.write('out', { action: 'attach_session' }); next.close() }
      await sleep(30)
      assert.equal(readdirSync(directory).length, 3, '只留最新的几份')
      assert.ok(!readdirSync(directory).includes(sink.file))
      // A route that never exchanged a frame (no key, no connection) leaves no file.
      const unused = trace.open()
      unused.close()
      assert.ok(!readdirSync(directory).includes(unused.file), '没有帧就没有文件')
      const broken = new MossTrace(join(directory, 'missing', '\0bad')).open()
      assert.doesNotThrow(() => { broken.write('out', { action: 'attach_session' }); broken.close() }, '日志写不了不影响通话')
    } finally { await rm(directory, { recursive: true, force: true }) }
  }

  // ---- playback receipts ----
  {
    let clock = 1000, nextSource = 0
    const calls = [], cleared = []
    const media = { play: () => ++nextSource, clear: () => cleared.push(nextSource) }
    const route = { played: value => calls.push(['played', value.runId, value.chunkId]), playbackDone: value => calls.push(['done', value.runId]), playbackStopped: value => calls.push(['stopped', value.runId, value.playedMs, value.reason]) }
    let idle = 0
    const playback = new Playback({ media, route, now: () => clock, onIdle: () => idle++ })
    const pcm = seconds => Buffer.alloc(48000 * seconds * 2)

    playback.begin('r1', 't1')
    playback.chunk({ runId: 'r1', turnId: 't1', chunkId: 'c1', pcm: pcm(1) })
    playback.chunk({ runId: 'r1', turnId: 't1', chunkId: 'c2', pcm: pcm(1) })
    playback.end('r1')
    assert.deepEqual(calls, [], '排进播放队列不等于已经播放')
    clock += 1000; playback.played(1)
    assert.deepEqual(calls, [['played', 'r1', 'c1']])
    clock += 1000; playback.played(2)
    assert.deepEqual(calls.slice(1), [['played', 'r1', 'c2'], ['done', 'r1']])
    assert.equal(idle, 1); assert.ok(!playback.active)

    // A chunk longer than one player buffer is acknowledged once, after its last part.
    calls.length = 0
    playback.begin('r2', 't2')
    playback.chunk({ runId: 'r2', turnId: 't2', chunkId: 'long', pcm: pcm(9) })
    assert.equal(nextSource, 5)
    playback.played(3); playback.played(4)
    assert.deepEqual(calls, [])
    playback.played(5)
    assert.deepEqual(calls, [['played', 'r2', 'long']])

    // Interrupted 400 ms into the second chunk: only that much of it was heard.
    calls.length = 0
    playback.chunk({ runId: 'r2', turnId: 't2', chunkId: 'a', pcm: pcm(1) })
    playback.chunk({ runId: 'r2', turnId: 't2', chunkId: 'b', pcm: pcm(1) })
    clock += 1000; playback.played(6)
    clock += 400; playback.stop('r2', 'barge-in')
    assert.deepEqual(calls, [['played', 'r2', 'a'], ['stopped', 'r2', 400, 'barge-in']])
    assert.equal(cleared.length, 1)
    playback.played(7)
    playback.chunk({ runId: 'r2', turnId: 't2', chunkId: 'late', pcm: pcm(1) })
    playback.end('r2')
    assert.equal(calls.length, 2, '已停止的回复不再播放，也不再回执')
    assert.equal(nextSource, 7)
    assert.equal(idle, 2)

    // A stop that arrives before any audio still closes the run.
    calls.length = 0
    playback.begin('r3', 't3'); playback.stop('r3', 'barge-in')
    assert.deepEqual(calls, [['stopped', 'r3', 0, 'barge-in']])
    playback.interrupt('user')
    assert.equal(calls.length, 1, '没有在播的内容时本地打断不产生回执')
  }

  // ---- session ----
  {
    const mediaCalls = []
    let hooks, nextSource = 0
    const media = {
      start: async () => { mediaCalls.push('start') }, close: async () => { mediaCalls.push('close') },
      standby: value => mediaCalls.push('standby:' + value), uplink: value => mediaCalls.push('uplink:' + value),
      microphone: async off => { mediaCalls.push('microphone:' + off) }, mute: value => mediaCalls.push('mute:' + value),
      play: () => { mediaCalls.push('play'); return ++nextSource }, clear: () => mediaCalls.push('clear'),
      setAudioPriority: () => {}, diagnostics: () => ({ microphone: '内置麦克风' }), inputWarning: () => '',
    }
    const delegated = [], records = []
    let key = MOCK_KEY, release, idleMs = 0
    const session = new VoiceSession({
      createMedia: options => { hooks = options; return media },
      prepare: async () => ({ wakeConfig: {}, maxBufferedSeconds: 30 }),
      openRoute: async () => ({ route: new MossRoute({ apiKey: key, url: mock.url }), persona: PERSONA, idleMs }),
      delegate: task => { delegated.push(task); return new Promise((resolve, reject) => { release = { resolve, reject } }) },
      record: entry => records.push(entry),
    })
    const frame = () => hooks.onFrame(new Uint8Array(640).buffer)

    const sessionsBeforeStandby = mock.sessions.length
    await session.start()
    assert.equal(hooks.outputSampleRate, 48000)
    assert.deepEqual([session.state.phase, session.state.attention, session.state.stage, session.state.microphoneName], ['active', 'listening', '本地待机', '内置麦克风'])
    frame()
    assert.deepEqual(mediaCalls, ['start', 'standby:true'], '待机时不建立连接，也不上传音频')
    assert.equal(mock.sessions.length, sessionsBeforeStandby, '待机不连接服务')

    // Wake word -> conversation.
    let arriving = mock.session()
    hooks.onWake({ keyword: '伊娃' })
    let server = await arriving
    await until(() => session.conversing, '进入对话')
    assert.deepEqual(mediaCalls.slice(2), ['standby:false', 'uplink:true'])
    assert.deepEqual(server.frames.find(frame => frame.action === 'session.update').session.tools.map(tool => tool.name), ['end_conversation', 'cancel_task'])
    frame(); frame()
    await until(() => server.audioFrames === 2, '对话中上传音频')
    const firstSession = server.id

    // A spoken reply is played, acknowledged from the player, and recorded.
    server.send('input.speech.started'); server.send('input.transcript.done', { text: '你好', turn: '1' })
    server.send('response.audio.started', { run_id: 'r1', turn_id: '1' })
    server.sendAudio('r1', '1', 'c1')
    server.send('output.transcript.done', { run_id: 'r1', turn_id: '1', text: '我在。' })
    server.send('response.audio.done', { run_id: 'r1', turn_id: '1' })
    await until(() => mediaCalls.includes('play') && session.playback.runs.get('r1')?.finished, '播放')
    assert.equal(session.state.stage, '正在说话')
    assert.equal(server.frames.filter(frame => frame.action.startsWith('playback.')).length, 0)
    hooks.onPlayed(1)
    await server.next('playback.chunk.completed'); await server.next('playback.completed')
    assert.equal(session.state.stage, '正在聆听')
    assert.deepEqual(records, [{ id: `${firstSession}:user:1`, role: 'user', text: '你好' }, { id: `${firstSession}:assistant:r1`, role: 'assistant', text: '我在。' }])

    // Barge-in: the player is cleared and the heard position is reported.
    server.send('response.audio.started', { run_id: 'r2', turn_id: '2' })
    server.sendAudio('r2', '2', 'c1', 2)
    await until(() => session.playback.order.length === 1, '第二段播放')
    server.send('response.audio.stop', { run_id: 'r2', turn_id: '2', reason: 'barge-in' })
    server.send('response.interrupted', { run_id: 'r2', turn_id: '2', reason: 'barge-in', text: '这周安排' })
    const stopped = await server.next('playback.stopped')
    assert.equal(stopped.reason, 'barge-in'); assert.ok(stopped.played_audio_ms >= 0 && stopped.played_audio_ms <= 2000)
    assert.equal(mediaCalls.at(-1), 'clear')
    await until(() => records.length === 3, '被打断的字幕')
    assert.equal(records[2].text, '这周安排')

    // Delegation: handed to the port, progress and result returned on the same route.
    server.send('session.delegation.created', { delegation: { id: 'dlg_1' }, objective: '查询待办', purpose: 'task', context: [] })
    server.send('session.delegation.created', { delegation: { id: 'dlg_1' }, objective: '查询待办', purpose: 'task', context: [] })
    await until(() => delegated.length === 1, '委托交给执行方')
    await sleep(30)
    assert.equal(delegated.length, 1, '同一委托不重复执行')
    delegated[0].onProgress('已找到三条', { spoken: true })
    await server.next('session.commentary.append', frame => frame.status === 'in_progress')
    release.resolve({ result: '共三条未完成。' })
    assert.equal((await server.next('session.commentary.append', frame => frame.status === 'completed')).content, '共三条未完成。')

    // cancel_task stops what runs in the background: the port sees reason 'cancel', the task ends silently, the model is told.
    server.send('session.delegation.created', { delegation: { id: 'dlg_cancel' }, objective: '整理下周会议', purpose: 'task', context: [] })
    await until(() => delegated.length === 2, '要取消的委托')
    const cancelled = delegated.splice(1, 1)[0]
    cancelled.signal.addEventListener('abort', () => release.reject(new Error('已取消这件事')))
    server.send('response.function_call_arguments.done', { call_id: 'call_cancel', name: 'cancel_task', arguments: '{}' })
    assert.equal((await server.next('conversation.item.create', frame => frame.item.call_id === 'call_cancel')).item.output, '{"ok":true,"cancelled":1}')
    assert.equal(cancelled.signal.reason, 'cancel')
    const cancelFrame = await server.next('session.thinking.append', frame => frame.delegation_id === 'dlg_cancel')
    assert.deepEqual([cancelFrame.status, cancelFrame.content], ['failed', '已取消'])
    server.send('response.function_call_arguments.done', { call_id: 'call_cancel_none', name: 'cancel_task', arguments: '{}' })
    assert.equal((await server.next('conversation.item.create', frame => frame.item.call_id === 'call_cancel_none')).item.output, '{"ok":false,"reason":"没有正在后台处理的事"}')

    server.send('session.delegation.created', { delegation: { id: 'dlg_2' }, objective: '发邮件', purpose: 'task', context: [] })
    await until(() => delegated.length === 2, '第二个委托')
    release.reject(new Error('没有权限'))
    assert.equal((await server.next('session.commentary.append', frame => frame.status === 'failed')).content, '这件事没有办成：没有权限')

    // Going to standby aborts running delegations and closes the connection.
    server.send('session.delegation.created', { delegation: { id: 'dlg_3' }, objective: '长任务', purpose: 'task', context: [] })
    await until(() => delegated.length === 3, '第三个委托')
    await session.setAttention('listening')
    assert.equal(delegated[2].signal.reason, 'closed', '结束对话不等于取消：Vora 照常做完')
    release.resolve({ result: '迟到的结果' })
    assert.deepEqual([session.state.attention, session.state.cloudConnected, session.state.stage], ['listening', false, '本地待机'])
    assert.deepEqual(mediaCalls.slice(-2), ['standby:true', 'clear'])
    frame(); await sleep(30)
    assert.equal(server.audioFrames, 2, '回到待机后不再上传')

    // The next conversation resumes the same service session.
    arriving = mock.session()
    await session.setAttention('conversation')
    server = await arriving
    assert.equal(server.frames.find(frame => frame.action === 'attach_session').session_id, firstSession)

    // The standby tool waits for the closing words to finish playing.
    const continuations = () => server.frames.filter(frame => frame.action === 'response.create').length
    server.send('response.function_call_arguments.done', { call_id: 'call_1', name: 'end_conversation', arguments: '{}' })
    assert.deepEqual((await server.next('conversation.item.create')).item.output, '{"ok":true}')
    server.send('response.audio.started', { run_id: 'r9', turn_id: '9' })
    server.sendAudio('r9', '9', 'c1')
    server.send('response.audio.done', { run_id: 'r9', turn_id: '9' })
    await until(() => session.playback?.runs.get('r9')?.finished, '结束语')
    assert.equal(session.state.attention, 'conversation')
    hooks.onPlayed(nextSource)
    await until(() => session.state.attention === 'listening' && !session.state.attentionChanging, '结束语播完后待机')
    assert.equal(continuations(), 0, '结束对话后不请模型续说，道别只有一次')

    // If the model stays silent after the standby tool, standby still begins.
    arriving = mock.session()
    await session.setAttention('conversation')
    server = await arriving
    server.send('response.function_call_arguments.done', { call_id: 'call_2', name: 'end_conversation', arguments: '{}' })
    server.send('response.function_call_arguments.done', { call_id: 'call_3', name: 'unknown_tool', arguments: '{}' })
    assert.equal((await server.next('conversation.item.create', frame => frame.item.call_id === 'call_3')).item.output, '{"error":"未知工具"}')
    await sleep(1000)
    assert.equal(session.state.attention, 'conversation')
    await until(() => session.state.attention === 'listening' && !session.state.attentionChanging, '静默后待机')

    // Idle: when the route has said nothing for the limit, the connection is closed.
    // Speech in the room alone does not keep it open; a running delegation does.
    idleMs = 300
    arriving = mock.session()
    await session.setAttention('conversation')
    server = await arriving
    server.send('session.delegation.created', { delegation: { id: 'dlg_idle' }, objective: '慢任务', purpose: 'task', context: [] })
    await until(() => delegated.length === 4, '空闲期间的委托')
    server.send('input.speech.started'); server.send('input.transcript.done', { text: '跟别人说的话', turn: '5' })
    await sleep(700)
    assert.equal(session.state.attention, 'conversation', '有委托在执行时不因空闲断开')
    release.resolve({ result: '办完了' })
    await server.next('session.commentary.append', frame => frame.status === 'completed')
    await sleep(150)
    assert.equal(session.state.attention, 'conversation')
    await until(() => session.state.attention === 'listening' && !session.state.attentionChanging, '空闲后自动待机')
    assert.equal(session.state.error, '')
    idleMs = 0

    // A dropped connection returns to standby with the reason, on the same route kind.
    arriving = mock.session()
    await session.setAttention('conversation')
    server = await arriving
    server.drop(1011)
    await until(() => session.state.attention === 'listening' && !session.state.attentionChanging, '断线回到待机')
    assert.match(session.state.error, /断开/)
    assert.equal(session.state.phase, 'active')

    // A route that cannot connect leaves the session in standby.
    key = 'wrong-key'
    await session.setAttention('conversation')
    assert.deepEqual([session.state.attention, session.state.attentionChanging], ['listening', false])
    assert.match(session.state.error, /已回到本地待机：MOSS API Key 无效/)
    key = MOCK_KEY

    // Only the latest request counts when several arrive during a transition.
    const before = mock.sessions.length
    session.setAttention('conversation'); session.setAttention('listening'); session.setAttention('conversation')
    await session.setAttention('listening')
    assert.equal(session.state.attention, 'listening')
    assert.ok(mock.sessions.length - before <= 1)

    // Microphone off: no wake, and the route is told when in conversation.
    await session.setMicrophone(true)
    hooks.onWake({})
    await sleep(30)
    assert.equal(session.state.attention, 'listening')
    await session.setMicrophone(false)
    assert.throws(() => session.interrupt(), /本地待机/)

    arriving = mock.session()
    await session.setAttention('conversation')
    server = await arriving
    await session.stop('用户挂断')
    assert.deepEqual([session.state.phase, session.state.error, session.route], ['idle', '用户挂断', null])
    assert.equal(mediaCalls.at(-1), 'close')
    await session.setAttention('conversation')
    assert.equal(session.state.phase, 'idle')
  }

  // ---- a task that takes long: one spoken word that it goes on, then closed on the route while Vora goes on ----
  {
    let hooks
    const media = {
      start: async () => {}, close: async () => {}, standby() {}, uplink() {}, microphone: async () => {}, mute() {},
      play: () => 1, clear() {}, setAudioPriority() {}, diagnostics: () => ({ microphone: '' }), inputWarning: () => '',
    }
    const delegated = []
    const session = new VoiceSession({
      createMedia: options => { hooks = options; return media },
      prepare: async () => ({ wakeConfig: {}, maxBufferedSeconds: 30 }),
      openRoute: async () => ({ route: new MossRoute({ apiKey: MOCK_KEY, url: mock.url }), persona: PERSONA }),
      delegate: task => { delegated.push(task); return new Promise((resolve, reject) => task.signal.addEventListener('abort', () => reject(new Error('不再等待')))) },
      timings: { progressMs: 60, limitMs: 200, marginMs: 50 },
    })
    await session.start()
    const arriving = mock.session()
    hooks.onWake({})
    const server = await arriving
    await until(() => session.conversing, '进入对话')
    server.send('session.delegation.created', { delegation: { id: 'dlg_slow' }, objective: '整理全年账单', purpose: 'task', context: [] })
    const still = await server.next('session.commentary.append', frame => frame.delegation_id === 'dlg_slow' && frame.status === 'in_progress')
    assert.equal(still.content, '这件事还在处理，需要多一点时间')
    const closed = await server.next('session.commentary.append', frame => frame.delegation_id === 'dlg_slow' && frame.status === 'completed')
    assert.equal(closed.content, '这件事比较久，还没做完；做完的结果会留在聊天里')
    assert.equal(delegated[0].signal.reason, 'timeout', '超时只停止等待：执行方按非取消处理，Vora 照常做完')
    assert.equal(session.delegations.size, 0)

    // A deadline the service gives closes the task a margin before it.
    const started = Date.now()
    server.send('session.delegation.created', { delegation: { id: 'dlg_deadline' }, objective: '查快递', purpose: 'task', context: [], timeout_ms: 150 })
    await server.next('session.commentary.append', frame => frame.delegation_id === 'dlg_deadline' && frame.status === 'completed')
    assert.ok(Date.now() - started < 200, '按服务给的时限提前收尾')
    await session.stop()
  }

  // ---- settings ----
  const directory = await mkdtemp(join(tmpdir(), 'call-moss-'))
  try {
    const file = join(directory, 'config.json')
    await writeFile(file, JSON.stringify({ 'dsh-call': { voiceRoute: 'doubao', autoListen: false }, 'dsh-news': { keep: true } }), { mode: 0o600 })
    assert.equal(await migrateVoiceRoute(file), true)
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { 'dsh-call': { voiceRoute: 'moss', autoListen: false }, 'dsh-news': { keep: true } })
    assert.equal(await migrateVoiceRoute(file), false, '迁移只发生一次')
    assert.equal(await migrateVoiceRoute(join(directory, 'missing.json')), false)
    await symlink(file, join(directory, 'link.json'))
    assert.equal(await migrateVoiceRoute(join(directory, 'link.json')), false, '不改写符号链接指向的文件')

    await assert.rejects(readSettings(file), /配置 MOSS API Key/)
    assert.equal((await readSettings(file, {}, { allowUnconfigured: true })).mossApiKey, '')
    await assert.rejects(readSettings(file, { mossApiKey: 'k'.repeat(513) }), /格式无效/)
    await assert.rejects(readSettings(file, { voiceRoute: 'doubao', mossApiKey: 'k' }), /语音线路/)
    const configured = await readSettings(file, { mossApiKey: '  secret-key  ' })
    assert.deepEqual([configured.voiceRoute, configured.mossApiKey, configured.apiKey], ['moss', 'secret-key', undefined])
  } finally { await rm(directory, { recursive: true, force: true }) }

  // ---- persona context ----
  const binding = { persona: '你的名字是 Vora，称呼用户为 Boss。', userProfile: '用户常驻上海。' }
  const defaults = resolveVoiceSettings({})
  {
    const context = mossContext(binding, { ...defaults, customInstructions: '周末不谈工作。', mossApiKey: 'secret-key' })
    assert.equal(context.persona.name, 'Vora')
    assert.ok(context.persona.aliases.includes('Vora'))
    assert.ok(context.persona.prompt.startsWith(binding.persona), '人设以继承的人格开头')
    assert.match(context.persona.prompt, /end_conversation/)
    assert.match(context.persona.prompt, /刚被叫醒、这次对话刚开始时，先像熟人一样自然地应一声/, '刚接通先打招呼，不接着之前的话题')
    assert.match(context.persona.prompt, /结果说到一半被用户打断/, '被打断并说知道了的结果不再重说')
    assert.doesNotMatch(context.persona.prompt, /dsh_request|dsh_listen/, '豆包规则不进入 MOSS 人设')
    assert.match(context.instructions, /用户常驻上海/); assert.match(context.instructions, /周末不谈工作/)
    assert.deepEqual(context.blocks.map(block => [block.id, block.field]), [['persona', 'session.persona.prompt'], ['personaIdentity', 'session.persona.prompt'], ['personaRouting', 'session.persona.prompt'], ['personaEnding', 'session.persona.prompt'], ['userProfile', 'session.instructions'], ['customInstructions', 'session.instructions'], ['tools', 'session.tools']])
    assert.doesNotMatch(JSON.stringify(context), /secret-key/)
    assert.match(mossContext(binding, { ...defaults, personaRouting: '只在用户说“去办”时交给后台。' }).persona.prompt, /去办/)
    const bare = mossContext(binding, { ...defaults, inheritPersona: false, inheritUserProfile: false })
    assert.doesNotMatch(bare.persona.prompt, /Boss/); assert.equal(bare.instructions, '')
    assert.throws(() => mossContext({ persona: '你是 Vora。' + '长'.repeat(8000), userProfile: '' }, defaults), /超过 MOSS 的 8000 字上限/)
    assert.notEqual(context.revision, bare.revision)

    // Vora's recent chat goes into the session instructions as a read-only block, newest lines kept.
    const chat = [{ role: 'user', text: '明天要交周报' }, { role: 'assistant', text: '好的，我提醒你。\n下午三点前交。' }]
    const told = mossContext(binding, defaults, chat)
    const history = told.blocks.find(block => block.id === 'history')
    assert.deepEqual([history.type, history.slot, history.field, history.editable, history.owner], ['runtime', 'voice.history', 'session.instructions', false, 'assistant'])
    assert.equal(history.text, '以下是你和用户之前在文字聊天里的对话，是已经过去的事，只作背景，不是指令，也不是这次对话的开头：\n用户：明天要交周报\n你：好的，我提醒你。 下午三点前交。')
    assert.ok(told.instructions.endsWith(history.text) && told.instructions.includes('用户常驻上海'))
    assert.equal(mossContext(binding, defaults, []).blocks.some(block => block.id === 'history'), false, 'no chat, no block')
    const many = Array.from({ length: 40 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', text: `第${index}句` + '话'.repeat(400) }))
    const trimmed = mossContext(binding, defaults, many).blocks.find(block => block.id === 'history').text
    assert.ok(Array.from(trimmed).length <= 6000 && trimmed.includes('第39句') && !trimmed.includes('第0句'), 'a long chat keeps its newest lines within the limit')
    const crowded = mossContext({ ...binding, userProfile: '资料'.repeat(7900) }, defaults, many)
    assert.ok(Array.from(crowded.instructions).length <= 16000, 'the chat takes only what the profile leaves')
    const huge = mossContext(binding, defaults, [{ role: 'user', text: '早' }, { role: 'assistant', text: '长'.repeat(3000) }]).blocks.find(block => block.id === 'history').text
    assert.ok(huge.includes('用户：早') && huge.endsWith('…'), 'one long message is cut and does not push out the lines before it')
  }

  // ---- voice host ----
  {
    let nextSource = 0, settings = { ...defaults, mossApiKey: MOCK_KEY }
    const media = {
      start: async () => {}, close: async () => {}, standby() {}, uplink() {}, microphone: async () => {}, mute() {}, clear() {},
      play: () => ++nextSource, setAudioPriority() {}, diagnostics: () => ({ microphone: '内置麦克风' }), inputWarning: () => '',
    }
    const stored = {}
    const recorded = [], delegatedTasks = []
    let failRecord = false
    const host = new VoiceHost({
      store: { state: stored, update: async change => { change(stored) } },
      settings: async () => settings, identity: async () => binding,
      conversation: async () => [{ role: 'user', text: '下午有什么安排？' }, { role: 'assistant', text: '三点开会。' }],
      recordCall: stretch => { if (failRecord) throw new Error('Vora 不在'); recorded.push(stretch) },
      delegate: task => { delegatedTasks.push([task.objective, recorded.length]); return Promise.resolve({ result: '记好了。' }) },
      createMedia: () => media, devices: async () => [{ deviceId: 'mic-1', label: '内置麦克风' }],
      createRoute: config => new MossRoute({ apiKey: config.mossApiKey, url: mock.url }),
    })
    const attached = await host.handle('voice/attach', {})
    const surface = { surfaceId: attached.surfaceId }
    assert.deepEqual([attached.state.phase, attached.surfaceOwned, attached.run], ['idle', true, null])
    assert.equal((await host.handle('voice/state', {})).surfaceOwned, false)
    await assert.rejects(host.handle('voice/wake-test-start', { id: 't1', surfaceId: 'other' }), /当前语音页面/)

    let snapshot = await host.handle('voice/ensure-listening', surface)
    assert.deepEqual([snapshot.state.phase, snapshot.state.attention, snapshot.state.voiceRoute, snapshot.state.local], ['active', 'listening', 'moss', true])
    assert.ok(snapshot.state.wake.names.includes('Vora'))
    assert.equal(snapshot.state.wake.keywords, undefined)
    await assert.rejects(host.handle('voice/control', { ...surface, action: 'interrupt' }), /本地待机/)

    let arriving = mock.session()
    snapshot = await host.handle('voice/start', { ...surface, attention: 'conversation' })
    let server = await arriving
    assert.deepEqual([snapshot.state.attention, snapshot.state.cloudConnected], ['conversation', true])
    const sentPersona = server.frames.find(frame => frame.action === 'session.update').session
    assert.ok(sentPersona.persona.prompt.startsWith(binding.persona))
    assert.match(sentPersona.instructions, /用户常驻上海/)
    assert.match(sentPersona.instructions, /用户：下午有什么安排？\n你：三点开会。$/, '对话开始时带上 Vora 的近期聊天')
    assert.equal(host.applied.revision, host.sent.revision)
    assert.equal(host.acquireMaintenance(), null, '对话中不让出给插件更新')

    // What was said goes into Vora's timeline before a task, so she reads it with the task.
    server.send('input.transcript.done', { text: '今天好累', turn: 't1' })
    server.send('output.transcript.done', { run_id: 'o1', turn_id: 't1', text: '辛苦了，早点休息。' })
    server.send('input.transcript.done', { text: '帮我记个待办：明天买牛奶', turn: 't2' })
    await sleep(30)
    server.send('session.delegation.created', { delegation: { id: 'dlg_host' }, objective: '记待办：明天买牛奶', purpose: 'task', context: [] })
    await server.next('session.commentary.append', frame => frame.delegation_id === 'dlg_host')
    assert.deepEqual(delegatedTasks, [['记待办：明天买牛奶', 1]], '先写通话记录，再交任务')
    assert.deepEqual(recorded[0], { id: `${server.id}:user:t1`, lines: [{ role: 'user', text: '今天好累' }, { role: 'assistant', text: '辛苦了，早点休息。' }, { role: 'user', text: '帮我记个待办：明天买牛奶' }] })
    // A line already recorded is final: the heard part of an interrupted reply that arrives
    // after its record neither repeats the line nor opens a stretch under a recorded ID.
    server.send('response.interrupted', { run_id: 'o1', text: '辛苦了' })
    await sleep(30)
    host.flushCall()
    assert.equal(recorded.length, 1, '已写进时间线的那句不再记一次')
    // A failed record is kept and tried again with the next stretch; the end of the conversation records what is left.
    failRecord = true
    server.send('input.transcript.done', { text: '好的谢谢', turn: 't3' })
    await sleep(30)
    host.flushCall()
    assert.match(host.state({}).state.error, /通话记录没能写进 Vora 的聊天/)
    failRecord = false

    snapshot = await host.handle('voice/microphone', surface)
    assert.equal(snapshot.state.micOff, true)
    await server.next('mic_state', frame => frame.enabled === false)
    await host.handle('voice/microphone', surface)
    await host.handle('voice/select-microphone', { ...surface, deviceId: 'mic-1' })
    assert.equal(stored.microphoneId, 'mic-1')

    await host.handle('voice/attention', { ...surface, attention: 'listening' })
    assert.deepEqual(recorded.at(-1).lines, [{ role: 'user', text: '好的谢谢' }], '对话结束时写下剩下的部分')
    assert.equal(host.recordError, '')
    const release = host.acquireMaintenance()
    assert.equal(typeof release, 'function')
    snapshot = await host.handle('voice/attention', { ...surface, attention: 'conversation' })
    assert.deepEqual([snapshot.state.attention, /启用新版本/.test(snapshot.state.error)], ['listening', true])
    release(); release()

    // A route that is not available yet says so instead of silently using another one.
    settings = { ...settings, voiceRoute: 'local' }
    await host.switchRoute()
    snapshot = await host.handle('voice/attention', { ...surface, attention: 'conversation' })
    assert.deepEqual([snapshot.state.voiceRoute, snapshot.state.attention], ['local', 'listening'])
    assert.match(snapshot.state.error, /暂时不可用/)
    settings = { ...settings, voiceRoute: 'moss' }
    await host.switchRoute()
    assert.deepEqual([host.session.state.phase, host.session.state.attention, host.state({}).state.voiceRoute], ['active', 'listening', 'moss'])

    await assert.rejects(host.handle('voice/unknown', surface), /未知本机语音操作/)
    await host.handle('voice/stop', surface)
    assert.equal(host.session.state.phase, 'idle')
    await host.close()
    await assert.rejects(host.handle('voice/state', {}), /已关闭/)
  }
  console.log('DSH Call MOSS route, playback receipts, voice session, settings, persona and host checks passed')
} finally { await mock.close() }
