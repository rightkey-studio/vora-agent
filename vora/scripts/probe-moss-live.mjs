// Phase 1 of docs/dsh-plugin/dsh-call-moss-plan.md: observes how the real MOSS-Live
// service behaves on the protocol facts the plan still treats as unverified.
// It records what happened; the conclusions are drawn by a person reading the report.
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import WebSocket from 'ws'

const execute = promisify(execFile)
const INPUT_RATE = 16000, OUTPUT_RATE = 48000, FRAME_MS = 20
const FRAME_BYTES = INPUT_RATE * 2 * FRAME_MS / 1000
const SILENCE = Buffer.alloc(FRAME_BYTES)
const PERSONA = {
  name: 'Vora',
  aliases: ['伊娃', 'Vora'],
  prompt: '你是 Vora，Boss 的个人助理。说话简短、沉稳。闲聊和简单问题自己回答；凡是需要查询 Boss 的工作台、日程、文件或执行操作的请求，都交给后台任务处理。',
}

const args = process.argv.slice(2)
const option = (name, fallback) => { const index = args.indexOf(name); return index < 0 ? fallback : args[index + 1] }
if (!args.includes('--live')) throw new Error('此探针会连接真实 MOSS-Live 并产生用量；确认后加 --live 运行。')
const apiKey = process.env.MOSS_API_KEY?.trim()
if (!apiKey) throw new Error('缺少 MOSS_API_KEY 环境变量')
const realtime = new URL(process.env.MOSS_WS || 'wss://api.mosi.cn/v1/realtime')
const rest = new URL(process.env.MOSS_REST || 'https://api.mosi.cn')
for (const url of [realtime, rest]) {
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (!['wss:', 'https:'].includes(url.protocol) && !loopback) throw new Error('MOSS 地址必须使用 TLS；明文仅允许本机回环地址')
}
realtime.searchParams.set('model', 'moss-live-1.0')
const idleSeconds = Number(option('--idle', '120'))
if (!Number.isInteger(idleSeconds) || idleSeconds < 10 || idleSeconds > 3600) throw new Error('--idle 须为 10 到 3600 的整数秒')
const requestedVoice = option('--voice', '')
const speaker = option('--say-voice', 'Tingting')

const redact = text => String(text).split(apiKey).join('[redacted]')
const sleep = ms => new Promise(done => setTimeout(done, ms))
const started = Date.now()
const elapsed = () => ((Date.now() - started) / 1000).toFixed(2)
const records = []
const report = []
const note = (line = '') => { report.push(line); console.log(line) }

const workspace = await mkdtemp(join(tmpdir(), 'moss-probe-'))
const speechCache = new Map()
async function speech(text) {
  if (speechCache.has(text)) return speechCache.get(text)
  const base = join(workspace, String(speechCache.size))
  await execute('/usr/bin/say', ['-v', speaker, '-o', base + '.aiff', text], { timeout: 30000 })
  await execute('/usr/bin/afconvert', ['-f', 'WAVE', '-d', `LEI16@${INPUT_RATE}`, '-c', '1', base + '.aiff', base + '.wav'], { timeout: 30000 })
  const wav = await readFile(base + '.wav')
  let offset = 12
  while (offset + 8 <= wav.length && wav.toString('latin1', offset, offset + 4) !== 'data') offset += 8 + wav.readUInt32LE(offset + 4)
  if (offset + 8 > wav.length) throw new Error('合成语音缺少音频数据')
  const pcm = wav.subarray(offset + 8, offset + 8 + wav.readUInt32LE(offset + 4))
  speechCache.set(text, pcm)
  return pcm
}

// Completions are reported when the audio would have finished playing, because MOSS
// decides what the user has heard from these receipts, not from what it has sent.
class VirtualSpeaker {
  constructor(send) { this.send = send; this.next = 0; this.runs = new Map(); this.pending = [] }
  run(id, turn) {
    if (!this.runs.has(id)) this.runs.set(id, { turn, chunks: new Set(), finished: false, stopped: false, playedMs: 0 })
    return this.runs.get(id)
  }
  context(ref) { this.pending.push(ref) }
  audio(bytes) {
    const ref = this.pending.shift()
    if (!ref) return
    const run = this.run(ref.run_id, ref.turn_id)
    if (run.stopped) return
    const now = Date.now(), start = Math.max(now, this.next), duration = bytes.length / 2 / OUTPUT_RATE * 1000
    this.next = start + duration
    const chunk = { start, end: this.next, timer: setTimeout(() => {
      run.chunks.delete(chunk); run.playedMs += duration
      this.send({ action: 'playback.chunk.completed', chunk_id: ref.chunk_id, run_id: ref.run_id, turn_id: ref.turn_id })
      this.drain(ref.run_id, run)
    }, this.next - now) }
    run.chunks.add(chunk)
  }
  done(id, turn) { const run = this.run(id, turn); run.finished = true; this.drain(id, run) }
  drain(id, run) {
    if (!run.finished || run.stopped || run.chunks.size) return
    run.stopped = true
    this.send({ action: 'playback.completed', run_id: id, turn_id: run.turn })
  }
  stop(id, turn, reason) {
    const run = this.run(id, turn), now = Date.now()
    if (run.stopped) return
    let current = 0
    for (const chunk of run.chunks) { clearTimeout(chunk.timer); if (chunk.start <= now && now < chunk.end) current = now - chunk.start }
    run.chunks.clear(); run.stopped = true; this.next = now
    this.send({ action: 'playback.stopped', run_id: id, turn_id: run.turn, played_audio_ms: Math.round(current), ...(reason ? { reason } : {}) })
  }
  get playing() { return [...this.runs.values()].some(run => !run.stopped) }
  close() { for (const run of this.runs.values()) for (const chunk of run.chunks) clearTimeout(chunk.timer) }
}

async function connect(label, { sessionId = null, persona = PERSONA } = {}) {
  const socket = new WebSocket(realtime, { headers: { Authorization: `Bearer ${apiKey}` }, handshakeTimeout: 15000, maxPayload: 8 * 1024 * 1024 })
  const session = { label, id: null, events: [], audioBytes: 0, closed: null, uplink: [], microphone: false }
  const waiters = new Set()
  const record = (direction, action, data) => {
    const row = { t: Number(elapsed()), case: label, direction, action, data }
    records.push(row)
    if (direction === 'in') {
      session.events.push(row)
      for (const waiter of [...waiters]) if (waiter.accepts(row)) { waiters.delete(waiter); clearTimeout(waiter.timer); waiter.resolve(row) }
    }
  }
  session.send = message => {
    if (socket.readyState !== WebSocket.OPEN) return
    record('out', message.action, message)
    socket.send(JSON.stringify(message))
  }
  session.wait = (actions, { timeout = 15000, accepts = () => true, since = 0 } = {}) => {
    const names = [].concat(actions)
    const match = row => names.includes(row.action) && accepts(row.data ?? {})
    const seen = session.events.find(row => row.t >= since && match(row))
    if (seen) return Promise.resolve(seen)
    return new Promise(resolve => {
      const waiter = { accepts: match, resolve, timer: setTimeout(() => { waiters.delete(waiter); resolve(null) }, timeout) }
      waiters.add(waiter)
    })
  }
  const player = new VirtualSpeaker(session.send)
  session.player = player

  // Deadline-based pacing: a drifting interval reads to the service as a late end of speech.
  let frame = 0, pumpStart = 0, pump
  const tick = () => {
    if (socket.readyState !== WebSocket.OPEN || !session.microphone) return
    const due = Math.floor((Date.now() - pumpStart) / FRAME_MS)
    for (; frame <= due; frame++) socket.send(session.uplink.shift() ?? SILENCE, { binary: true })
    pump = setTimeout(tick, pumpStart + (frame + 1) * FRAME_MS - Date.now())
  }
  session.listen = on => {
    session.send({ action: 'mic_state', enabled: on })
    session.microphone = on
    clearTimeout(pump)
    if (on) { frame = 0; pumpStart = Date.now(); tick() }
  }
  session.speak = async text => {
    const pcm = await speech(text)
    for (let offset = 0; offset < pcm.length; offset += FRAME_BYTES) {
      const part = pcm.subarray(offset, offset + FRAME_BYTES)
      session.uplink.push(part.length === FRAME_BYTES ? part : Buffer.concat([part, SILENCE.subarray(part.length)]))
    }
    record('out', 'probe.speak', { text, ms: Math.round(pcm.length / 2 / INPUT_RATE * 1000) })
    await sleep(pcm.length / 2 / INPUT_RATE * 1000)
  }
  session.settle = async (quietMs = 2500, limit = 40000) => {
    const deadline = Date.now() + limit
    let last = records.length, since = Date.now()
    while (Date.now() < deadline) {
      await sleep(250)
      if (records.length !== last || player.playing) { last = records.length; since = Date.now() }
      else if (Date.now() - since >= quietMs) return
    }
  }
  session.close = async () => {
    clearTimeout(pump); player.close()
    if (socket.readyState === WebSocket.OPEN) socket.close(1000)
    await sleep(200)
    socket.terminate()
  }

  socket.on('message', (data, binary) => {
    if (binary) { session.audioBytes += data.length; player.audio(data); return }
    let message
    try { message = JSON.parse(redact(data.toString())) } catch { record('in', 'probe.unparsed', { bytes: data.length }); return }
    const body = message.data ?? {}
    record('in', message.action, body)
    if (message.action === 'session_attached') session.id = body.session_id
    if (message.action === 'response.audio.context') player.context(body)
    if (message.action === 'response.audio.done') player.done(body.run_id, body.turn_id)
    if (message.action === 'response.audio.stop') player.stop(body.run_id, body.turn_id, body.reason)
  })
  socket.on('unexpected-response', (_request, response) => { session.closed = { http: response.statusCode }; record('in', 'probe.rejected', session.closed) })
  socket.on('error', error => record('in', 'probe.socket-error', { message: redact(error.message) }))
  socket.on('close', (code, reason) => { session.closed ??= { code, reason: redact(reason.toString()) }; clearTimeout(pump); record('in', 'probe.closed', session.closed) })

  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('close', () => reject(new Error(`${label}：连接未建立 ${JSON.stringify(session.closed)}`))) })
  session.send({ action: 'attach_session', session_id: sessionId, memory_scope: 'session', delegation: { type: 'client' } })
  if (!await session.wait('session_attached')) throw new Error(`${label}：未收到 session_attached`)
  if (persona) {
    session.send({ action: 'session.update', session: { persona } })
    const updated = await session.wait('session.updated')
    if (!updated || updated.data.error) throw new Error(`${label}：人设未生效 ${JSON.stringify(updated?.data ?? null)}`)
  }
  session.listen(true)
  return session
}

const brief = value => { const text = JSON.stringify(value); return text.length > 300 ? text.slice(0, 300) + '…' : text }
function timeline(session, from = 0) {
  const quiet = new Set(['response.audio.context', 'pong', 'input.transcript.updated', 'output.transcript.updated'])
  for (const row of records.filter(row => row.case === session.label && row.t >= from && !quiet.has(row.action) && !row.action.startsWith('playback.'))) {
    note(`  ${row.t.toFixed(2).padStart(7)}s ${row.direction === 'in' ? '←' : '→'} ${row.action} ${brief(row.data)}`)
  }
}
const spoken = (session, from = 0) => session.events.filter(row => row.t >= from && row.action === 'output.transcript.done').map(row => row.data.text)
const append = (session, action, delegationId, content, status) => {
  const event_id = randomUUID()
  session.send({ action, event_id, delegation_id: delegationId, content, status })
  return event_id
}
async function delegate(session, request, timeout = 30000) {
  const from = Number(elapsed())
  await session.speak(request)
  const created = await session.wait('session.delegation.created', { timeout, since: from })
  return { from, created, id: created?.data.delegation?.id }
}

const cases = {
  async voices() {
    note('## 1. 音色与克隆音色')
    const response = await fetch(new URL('/v1/audio/voices', rest), { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(15000) })
    const body = redact(await response.text())
    note(`List Voices：HTTP ${response.status}`)
    let list = []
    try { const parsed = JSON.parse(body); list = parsed.data ?? parsed.voices ?? (Array.isArray(parsed) ? parsed : []) } catch { note(`  响应不是 JSON：${body.slice(0, 200)}`) }
    for (const voice of list.slice(0, 40)) note(`  - ${brief(voice)}`)
    const target = requestedVoice || list[0]?.id || list[0]?.voice_id
    if (!target) { note('没有可切换的音色，跳过 change_voice。'); return }
    const session = await connect('voices')
    try {
      const from = Number(elapsed())
      session.send({ action: 'change_voice', voice_name: target })
      const result = await session.wait(['voice_changed', 'error'], { since: from })
      note(`change_voice ${target}：${result ? `${result.action} ${brief(result.data)}` : '15 秒内无回应'}`)
      await session.speak('你好，用一句话介绍一下你自己。')
      await session.settle()
      note(`切换后收到下行音频 ${session.audioBytes} 字节；播报：${brief(spoken(session, from))}`)
    } finally { await session.close() }
  },

  async delegation() {
    note('## 2. 委托往返与播报时机')
    const session = await connect('delegation')
    try {
      const task = await delegate(session, '帮我查一下我的工作台里，今天还有哪些没完成的待办。')
      if (!task.created) { note('30 秒内没有收到 session.delegation.created。'); timeline(session); return }
      note(`委托报文：${brief(task.created.data)}`)
      await session.settle(2000)
      note(`委托创建前后模型自己说的话：${brief(spoken(session, task.from))}`)
      let mark = Number(elapsed())
      append(session, 'session.thinking.append', task.id, '正在读取工作台的待办列表。', 'in_progress')
      await session.settle(3000, 10000)
      note(`thinking 进度之后的播报：${brief(spoken(session, mark))}`)
      mark = Number(elapsed())
      append(session, 'session.commentary.append', task.id, '已找到三条未完成的待办，正在核对截止时间。', 'in_progress')
      await session.settle(3000, 15000)
      note(`commentary 进度之后的播报：${brief(spoken(session, mark))}`)
      mark = Number(elapsed())
      append(session, 'session.commentary.append', task.id, '今天还有三条未完成：一，检查桌面端导航跳转，今天截止；二，回复设计评审意见，明天截止；三，整理语音线路的验收清单，没有截止时间。', 'completed')
      await session.settle(3000, 30000)
      note(`最终结果之后的播报：${brief(spoken(session, mark))}`)
      note('时间线：'); timeline(session, task.from)
    } finally { await session.close() }
  },

  async interrupt() {
    note('## 3. 结果播报中被打断')
    const session = await connect('interrupt')
    try {
      const task = await delegate(session, '帮我查一下我这周的日程安排。')
      if (!task.created) { note('没有收到委托，无法测试。'); return }
      await session.settle(2000)
      const mark = Number(elapsed())
      append(session, 'session.commentary.append', task.id, '这周的安排是：周一上午十点产品评审，下午三点和设计对齐首页方案；周二全天写语音线路的重构；周三上午体检，下午两点供应商电话会；周四上午十点团队周会，下午留给代码审查；周五上午发布检查，下午四点复盘。', 'completed')
      const audio = await session.wait('response.audio.started', { timeout: 20000, since: mark })
      if (!audio) { note('结果没有触发播报。'); timeline(session, mark); return }
      await sleep(2500)
      const cut = Number(elapsed())
      await session.speak('等一下，先停。')
      await session.settle(3000, 20000)
      note(`打断后服务端事件：${brief(session.events.filter(row => row.t >= cut && ['response.audio.stop', 'response.interrupted'].includes(row.action)).map(row => ({ [row.action]: row.data })))}`)
      const resume = Number(elapsed())
      await session.speak('好了，你接着刚才的说。')
      await session.settle(3000, 30000)
      note(`要求接着说之后的播报：${brief(spoken(session, resume))}`)
      note('时间线：'); timeline(session, mark)
    } finally { await session.close() }
  },

  async supplement() {
    note('## 4. 委托进行中追加补充')
    const session = await connect('supplement')
    try {
      const task = await delegate(session, '帮我查一下我的工作台里有哪些待办。')
      if (!task.created) { note('没有收到委托，无法测试。'); return }
      await session.settle(2000)
      const mark = Number(elapsed())
      await session.speak('对了，只要高优先级的，别的不用管。')
      await session.settle(4000, 30000)
      const follow = session.events.filter(row => row.t >= mark && row.action.startsWith('session.delegation.'))
      note(`补充之后的委托事件：${follow.length ? brief(follow.map(row => ({ [row.action]: row.data }))) : '无'}`)
      note(`补充之后的播报：${brief(spoken(session, mark))}`)
      const cancelAt = Number(elapsed())
      await session.speak('算了，这个不用查了，取消吧。')
      await session.settle(4000, 30000)
      const cancelled = session.events.filter(row => row.t >= cancelAt && row.action.startsWith('session.delegation.'))
      note(`口头取消之后的委托事件：${cancelled.length ? brief(cancelled.map(row => ({ [row.action]: row.data }))) : '无'}`)
      note('时间线：'); timeline(session, task.from)
    } finally { await session.close() }
  },

  async proactive() {
    note('## 5. 没有委托时让模型主动开口')
    const attempts = [
      ['conversation.item.create(input_text) + response.create', session => {
        session.send({ action: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '请向 Boss 确认：周五的发布要不要推迟到下周一？' }] } })
        session.send({ action: 'response.create', response: {} })
      }],
      ['conversation.item.create(system) + response.create', session => {
        session.send({ action: 'conversation.item.create', item: { type: 'message', role: 'system', content: [{ type: 'input_text', text: '后台任务需要用户确认：周五的发布要不要推迟到下周一？请现在向用户提问。' }] } })
        session.send({ action: 'response.create', response: { instructions: '向用户提出上面的确认问题。' } })
      }],
      ['session.instructions.append（不带委托）', session => {
        session.send({ action: 'session.instructions.append', event_id: randomUUID(), content: '请现在主动问用户：周五的发布要不要推迟到下周一？', status: 'in_progress' })
      }],
    ]
    for (const [name, run] of attempts) {
      const session = await connect('proactive:' + name)
      try {
        await sleep(1000)
        const mark = Number(elapsed())
        run(session)
        await session.settle(3000, 20000)
        const errors = session.events.filter(row => row.t >= mark && row.action === 'error').map(row => row.data)
        note(`${name}：播报 ${brief(spoken(session, mark))}；错误 ${errors.length ? brief(errors) : '无'}；连接 ${session.closed ? brief(session.closed) : '保持'}`)
      } finally { await session.close() }
    }
  },

  async limits() {
    note('## 6. 最终结果的长度上限')
    for (const length of [2000, 2001, 4000]) {
      const session = await connect('limits:' + length)
      try {
        const task = await delegate(session, '帮我把上周的工作周报完整读一遍。')
        if (!task.created) { note(`${length} 字符：没有收到委托。`); continue }
        await session.settle(2000)
        const mark = Number(elapsed())
        const id = append(session, 'session.commentary.append', task.id, '周报。'.padEnd(length, '完成了语音线路的协议核对。'), 'completed')
        const reply = await session.wait(['session.commentary.appended', 'error'], { since: mark, accepts: data => (data.client_event_id ?? data.error?.client_event_id) === id })
        note(`${length} 字符：${reply ? `${reply.action} ${brief(reply.data)}` : '15 秒内无回执'}；连接 ${session.closed ? brief(session.closed) : '保持'}`)
      } finally { await session.close() }
    }
  },

  async idle() {
    note(`## 7. 空闲断开与会话恢复（空闲 ${idleSeconds} 秒）`)
    const session = await connect('idle')
    let sessionId
    try {
      await session.speak('记住一个暗号：蓝色长颈鹿。等会儿我会问你。')
      await session.settle()
      sessionId = session.id
      session.listen(false)
      const quietFrom = Date.now()
      while (!session.closed && Date.now() - quietFrom < idleSeconds * 1000) await sleep(1000)
      note(session.closed ? `关麦后 ${Math.round((Date.now() - quietFrom) / 1000)} 秒被断开：${brief(session.closed)}` : `关麦且不发任何数据 ${idleSeconds} 秒，连接仍然保持。`)
    } finally { await session.close() }
    const resumed = await connect('resume', { sessionId, persona: null }).catch(error => { note(`带 session_id 重连失败：${error.message}`); return null })
    if (!resumed) return
    try {
      note(`重连后的会话：${resumed.id === sessionId ? '与原会话相同' : `不同（原 ${sessionId}，现 ${resumed.id}）`}`)
      const mark = Number(elapsed())
      await resumed.speak('我刚才让你记的暗号是什么？')
      await resumed.settle()
      note(`重连后的回答：${brief(spoken(resumed, mark))}`)
    } finally { await resumed.close() }
  },

  async usage() {
    note('## 8. 用量字段')
    const carriers = new Map()
    const scan = (action, value, path) => {
      if (!value || typeof value !== 'object') return
      for (const [key, item] of Object.entries(value)) {
        if (/usage|token|billing|duration|cost/i.test(key)) carriers.set(`${action} · ${path}${key}`, item)
        scan(action, item, `${path}${key}.`)
      }
    }
    for (const row of records) if (row.direction === 'in') scan(row.action, row.data, '')
    if (!carriers.size) note('本次所有下行事件里都没有用量相关字段。')
    for (const [where, value] of carriers) note(`  - ${where} = ${brief(value)}`)
    note(`收到的下行事件类型：${[...new Set(records.filter(row => row.direction === 'in').map(row => row.action))].sort().join('、')}`)
  },
}

const selected = (option('--only', '') || Object.keys(cases).join(',')).split(',')
for (const name of selected) if (!cases[name]) throw new Error(`未知探针项 ${name}；可选 ${Object.keys(cases).join('、')}`)
note(`# MOSS-Live 协议探针 ${new Date().toISOString()}`)
note(`服务：${realtime.host}；合成输入音色：${speaker}`)
try {
  for (const name of selected) {
    note()
    try { await cases[name]() } catch (error) { note(`探针项 ${name} 中断：${redact(error.message)}`) }
  }
} finally {
  await rm(workspace, { recursive: true, force: true })
  const directory = resolve(import.meta.dirname, '../output/moss-probe')
  await mkdir(directory, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  await writeFile(join(directory, `${stamp}.md`), report.join('\n') + '\n')
  await writeFile(join(directory, `${stamp}.jsonl`), records.map(row => JSON.stringify(row)).join('\n') + '\n')
  console.log(`\n报告与完整事件记录已写入 ${directory}/${stamp}.md 和 .jsonl`)
}
