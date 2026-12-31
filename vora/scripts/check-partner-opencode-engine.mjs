import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { setTimeout as sleep } from 'node:timers/promises'
import { alive, opencodeProgram, programLog, until } from './program-stub.mjs'

// The OpenCode engine behind the partner conductor, against the scripted
// `opencode` (opencode-stub.mjs); the real one is never started. Each session
// has a process of its own; one turn of every kind of work becomes the timeline
// rows the other engines write; what a partner is told is a file kept current;
// approvals (a sub-agent's too), questions, steers read at once or with a prompt
// of their own, stops, background work that speaks up later, compaction,
// failures, an idle session and the user's own setup each end as the interface
// promises, with no process left.
const isolation = createCheckEnvironment('check-partner-opencode-engine')
const logPath = join(isolation.root, 'stub.log')
const log = programLog(logPath)
const home = join(isolation.root, 'oc-home')
const dataDir = join(isolation.root, 'oc-data')
mkdirSync(home)
const has = name => writeFileSync(join(home, name), '')
has('account')
const env = { ...process.env, OC_STUB_LOG: logPath, OC_STUB_HOME: home, OPENCODE_CONFIG: '/hx/mine.json', OPENCODE_PASSWORD: 'hx-mine' }
const words = params => params.prompt.map(block => block.text ?? block.type)
const acps = () => log.spawned().filter(row => row.args[0] === 'acp')

let conductor = null
let engine = null
let registry = null
try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const { assertEngine } = await import('../packages/partners/core/engine/interface.js')
  const { buildTimeline } = await import('../packages/partners/ui/timeline.js')
  const { OpencodeEngine, OPENCODE_ENGINE_ID, permissionRules } = await import('../packages/partners/core/opencode/engine.js')

  let ownConfig = false
  engine = new OpencodeEngine({ binaryPath: opencodeProgram(isolation.root), dataDir, env, ownConfig: () => ownConfig, timeouts: { control: 700, quiet: 120, unanswered: 1500 } })
  assertEngine(engine)
  assert.equal(log.spawned().length, 0, 'constructing the engine starts no process')

  // ── models: a source for each provider, the user's account first ──
  assert.deepEqual(await engine.catalog(), {
    sources: [
      { id: 'opencode', name: 'OpenCode', models: [{ id: 'big-pickle', name: 'Big Pickle', description: '免费' }, { id: 'team/glm-6', name: 'GLM 6' }] },
      { id: 'anthropic', name: 'OpenCode · Anthropic', models: [{ id: 'claude-sonnet-5-5', name: 'Claude Sonnet' }, { id: 'claude-haiku-5', name: 'Claude Haiku' }] },
    ],
    fallback: { provider: 'anthropic', model: 'claude-sonnet-5-5' }, small: { provider: 'anthropic', model: 'claude-haiku-5' }, failures: [],
  }, 'without what Claude Code pays for, and what cannot use tools')
  const effortsOf = async model => engine.describeModel({ provider: 'anthropic', model })
  assert.deepEqual(await effortsOf('claude-sonnet-5-5'), { efforts: ['low', 'medium', 'high'].map(id => ({ id, name: id })), defaultEffort: 'medium' })
  assert.deepEqual(await engine.describeModel({ provider: 'opencode', model: 'big-pickle' }), { efforts: [] })
  assert.ok(existsSync(join(dataDir, 'models.json')))
  const pickle = { provider: 'opencode', id: 'big-pickle', free: true }, flash = { provider: 'opencode', id: 'deepseek-v4.1-flash-free', free: true }, bought = { provider: 'opencode', id: 'glm-6' }
  const startsOn = (models, current) => engine.defaultOf({ models, current: current && { provider: 'opencode', model: current } }).model
  assert.equal(startsOn([pickle, flash], 'big-pickle'), flash.id, 'of the free models, the one that keeps nothing')
  assert.equal(startsOn([pickle, flash]), flash.id)
  assert.equal(startsOn([pickle], 'big-pickle'), pickle.id, 'until OpenCode offers it no more')
  assert.equal(startsOn([pickle, flash, bought], 'glm-6'), bought.id, 'what the user pays for stays')
  const [server] = log.spawned()
  assert.deepEqual(server.args, ['serve', '--stdio', '--port', '0'])
  assert.deepEqual([server.configDir, server.projectConfig, server.config], [join(dataDir, 'config'), false, { update: 'disable', automations: false, experimental: { todo: true } }], 'apart from the user’s own setup')

  registry = new PartnerRegistry(join(isolation.dataHome, 'assistant'))
  const route = { engine: OPENCODE_ENGINE_ID, provider: 'opencode', model: 'team/glm-6' }
  const partner = registry.create({ name: 'hx-test-引', soul: 'hx-SOUL：说话简短。\n', capabilities: { models: [{ ...route, provider: 'anthropic', model: 'claude-haiku-5', reasoningEffort: 'high' }] } })
  registry.user.update({ about: 'hx-USER：在上海。' })
  conductor = new PartnerConductor({
    registry, engines: [engine], defaultRoute: { engine: OPENCODE_ENGINE_ID },
    rules: () => ({ partnerPersona: 'hx-人设规则', partnerMemory: 'hx-记忆规则', mainRules: '' }), report: () => {},
  })
  const events = []
  conductor.subscribe(partner.id, event => events.push(event))
  const ends = () => events.filter(event => event.type === 'turn-end')
  const sessionId = partner.canonicalSessionId
  const rows = () => registry.messages(sessionId)
  const idle = () => until(() => !conductor.activity(partner.id).running, 'idle')
  const pending = () => conductor.pendingInteractions(partner.id)
  const start = async (text, extra = {}) => {
    const ended = ends().length
    await conductor.send(partner.id, { text, timeZone: 'Asia/Shanghai', ...extra })
    return async () => {
      await until(() => ends().length > ended, `the turn of ${text}`)
      await idle()
      return ends().at(-1)
    }
  }
  const turnOf = async (text, extra) => (await start(text, extra))()
  const newRows = async run => { const before = rows().length; await run(); return rows().slice(before) }
  const prompts = () => log.requests('session/prompt')
  const answer = async decision => {
    await until(() => pending().length === 1, 'the approval')
    await conductor.respond(partner.id, pending()[0].id, { decision })
  }
  const textsOf = list => list.filter(row => ['user', 'assistant'].includes(row.role)).map(row => row.content.text)

  // ── a session and its first turn ──
  assert.equal((await turnOf('你好')).outcome, 'completed')
  const created = log.requests('session/new').at(-1)
  assert.equal(created.cwd, registry.home(partner.id).workspace)
  assert.deepEqual(created.mcpServers.map(row => [row.type, row.name, row.headers[0].name]), [['http', 'vora_partner', 'Authorization']])
  const { sessionId: nativeId } = prompts()[0]
  assert.equal(registry.session(sessionId).engineSessionId, nativeId)
  assert.deepEqual(log.requests('session/set_config_option').map(({ configId, value }) => [configId, value]), [['model', 'anthropic/claude-haiku-5'], ['effort', 'high']])
  const [process1] = acps()
  assert.ok(process1.cwd.endsWith(join('oc-data', 'run')))
  assert.deepEqual([process1.configDir, process1.projectConfig], [join(dataDir, 'config'), false])
  const { instructions, ...rules } = process1.config
  assert.deepEqual(rules, { update: 'disable', automations: false, experimental: { todo: true }, ...permissionRules() })
  const told = () => readFileSync(instructions[0], 'utf8')
  for (const part of ['hx-人设规则', 'hx-SOUL：说话简短', 'hx-记忆规则', 'hx-USER：在上海']) assert.ok(told().includes(part), `the session is told ${part}`)
  assert.match(words(prompts()[0])[0], /^<current-time time-zone="Asia\/Shanghai">/, 'the clock opens the turn, so no words of the user’s are a command')
  assert.deepEqual(words(prompts()[0]).slice(1), ['你好'])
  assert.equal(rows().at(-1).content.text, '收到：你好')
  assert.deepEqual(rows().at(-1).content.usage, { inputTokens: 100, cacheReadTokens: 30, outputTokens: 20 })
  assert.equal(log.requests('initialize').at(-1).clientCapabilities._meta['opencode/child-session-updates'], true)

  // ── every kind of work, an approval and a question ──
  const full = await newRows(async () => {
    const done = await start('[full] 都来一遍')
    await until(() => pending().length === 1, 'the approval')
    assert.deepEqual([pending()[0].kind, pending()[0].toolName, pending()[0].reason], ['approval', 'exec', '命令：ls -la'])
    await conductor.respond(partner.id, pending()[0].id, { decision: 'allow' })
    await until(() => pending()[0]?.kind === 'question', 'the question')
    const { questions } = pending()[0]
    assert.deepEqual(questions.map(row => [row.question, row.options.map(option => option.label), Boolean(row.multiSelect)]), [['用哪种颜色？', ['红', '蓝'], false], ['哪些水果？', ['苹果', '梨'], true]])
    await conductor.respond(partner.id, pending()[0].id, { answers: [{ id: questions[0].id, selected: [], custom: '紫' }, { id: questions[1].id, selected: ['苹果', '梨'] }] })
    assert.equal((await done()).outcome, 'completed')
  })
  assert.deepEqual(full.map(row => [row.role, row.content.name ?? null]), [
    ['user', null], ['thinking', null], ['assistant', null], ['tool_use', 'exec'], ['approval', null], ['tool_result', null], ['tool_use', 'file_change'], ['tool_result', null], ['ask_user', null], ['assistant', null],
  ])
  assert.deepEqual(full.filter(row => row.role === 'tool_use').map(row => row.content.arguments), [{ command: 'ls -la' }, { changes: [{ path: 'a.txt', kind: 'write', added: 1, removed: 0, diff: '+x' }] }])
  assert.match(full.at(-1).content.text, /"q0_custom":"紫"/)
  assert.match(full.at(-1).content.text, /"q1":\["apple","pear"\]/)
  assert.deepEqual(log.replies()[0], { outcome: { outcome: 'selected', optionId: 'once' } }, 'never for good')

  // ── approvals refused, stopped, and a command that failed ──
  let done = await start('[run] 一')
  await answer('reject')
  assert.equal((await done()).outcome, 'completed')
  assert.equal(rows().at(-1).content.text, '没跑。')
  done = await start('[run] 二')
  await until(() => pending().length === 1, 'the approval')
  await conductor.interrupt(partner.id)
  assert.equal((await done()).outcome, 'interrupted')
  assert.equal(pending().length, 0)
  await conductor.resumeQueue(partner.id)
  const broken = await newRows(async () => { done = await start('[exit-code] 三'); await answer('allow'); await done() })
  assert.equal(broken.find(row => row.role === 'tool_result').content.isError, true)

  // ── the partner's own tools need no answer, and what changed is told before the next request ──
  assert.equal((await turnOf('[tool] 记一下')).outcome, 'completed')
  assert.ok(registry.memory(partner.id).list().some(entry => entry.filename === 'user_hx-tea.md'), 'the partner tool ran in this turn')
  assert.ok(rows().some(row => row.role === 'tool_use' && row.content.name === 'memory_write'))
  assert.equal((await turnOf('[told] 现在')).outcome, 'completed')
  assert.ok(rows().at(-1).content.text.includes('hx-爱喝茶'), 'changed memory reaches the open session')

  // ── steers: read by the running prompt, and by one more when it was over ──
  const steered = await newRows(async () => {
    done = await start('[wait] 等')
    await until(() => rows().at(-1).role === 'tool_use', 'the running command')
    await conductor.steer(partner.id, { text: '[note] 加一句', clientId: 'hx-steer' })
    assert.equal((await done()).outcome, 'completed')
  })
  assert.deepEqual(textsOf(steered), ['[wait] 等', '开始。', '[note] 加一句', '补充收到：[note] 加一句'])
  assert.equal(conductor.queue(partner.id).inputs.length, 0)
  const before = prompts().length
  const late = await newRows(async () => {
    done = await start('[last-words] 等')
    await until(() => events.some(event => event.type === 'delta' && event.text?.includes('说完了')), 'its last words')
    await conductor.steer(partner.id, { text: '还有一句', clientId: 'hx-late' })
    assert.equal((await done()).outcome, 'completed')
  })
  assert.equal(prompts().length, before + 2, 'the input still queued is read with a prompt of its own')
  assert.match(words(prompts().at(-1)).join('\n'), /^<current-time[^]*<\/current-time>$/)
  assert.deepEqual(textsOf(late), ['[last-words] 等', '说完了。', '还有一句', '收到：还有一句'])
  assert.deepEqual(late.at(-1).content.usage, { inputTokens: 200, cacheReadTokens: 60, outputTokens: 40 }, 'both prompts of the turn count')

  // ── stops: answered at once, and not answered at all ──
  done = await start('[wait] 停')
  await until(() => rows().at(-1).role === 'tool_use', 'the running command')
  await conductor.interrupt(partner.id)
  assert.equal((await done()).outcome, 'interrupted')
  await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('停过之后')).outcome, 'completed')
  const opened = acps().length
  done = await start('[deaf] 聋')
  await until(() => events.some(event => event.type === 'delta' && event.text?.includes('不停')), 'its first words')
  await conductor.interrupt(partner.id)
  assert.equal((await done()).outcome, 'interrupted')
  await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('聋过之后')).outcome, 'completed')
  assert.equal(acps().length, opened + 1, 'the session is opened again on a new process')
  assert.equal(log.requests('session/resume').at(-1).sessionId, nativeId)
  await until(() => !alive(acps().at(-2).pid), 'the deaf process to end')

  // ── what goes on after the turn: a turn of its own ──
  const later = async (text, expected) => {
    const count = ends().length
    const list = await newRows(async () => {
      done = await start(text)
      await answer('allow')
      assert.equal((await done()).outcome, 'completed')
      await until(() => ends().length === count + 2, 'the turn OpenCode opened by itself')
      await idle()
    })
    assert.deepEqual(list.filter(row => row.role === 'assistant').map(row => row.content.text), expected)
    return list
  }
  await later('[daemon] 起服务', ['已启动。', '后台任务已退出。'])

  // ── sub-agents: their work reads under the call that sent them off, and the turn lasts until they are done ──
  const turns = ends().length
  const delegated = await newRows(async () => {
    done = await start('[child] 派出去')
    await until(() => pending().length === 1, 'what the sub-agent asks')
    assert.deepEqual([pending()[0].toolName, pending()[0].reason], ['exec', '来自子 Agent「找文件」\n命令：find .'])
    assert.ok(pending()[0].toolUseId, 'the call it asks for has a row')
    assert.equal(ends().length, turns, 'the turn goes on after the partner’s first reply')
    await answer('allow')
    assert.equal((await done()).outcome, 'completed')
  })
  assert.equal(ends().length, turns + 1, 'one turn in all')
  assert.deepEqual(textsOf(delegated).slice(1), ['交给子 Agent 了。', '还在等。', '都做完了。', '没有变化。'], 'only the partner speaks as itself')
  const outline = steps => steps.map(step => step.kind === 'tool'
    ? [step.use.content.arguments.description ?? step.use.content.name, step.result?.content.text, step.result?.content.isError, ...(step.children ? [outline(step.children)] : [])] : step.message.content.text)
  const items = buildTimeline(delegated)
  assert.deepEqual(items.filter(item => item.kind === 'work').map(item => outline(item.steps)), [
    [
      ['找文件', '找到三个', false, ['先看看。', '我来找。', ['exec', 'ran find .', false], ['数一数', '三个', false, []], '等它数。']],
      ['查日期', '没有完成。', true, ['查不到']],
    ],
    [['再找一次', '还是三个', false, []]],
  ])
  assert.deepEqual(items.flatMap(item => item.seqs), delegated.map(row => row.seq), 'every row is accounted for, in order')

  // A stop ends the process they run in, whether or not the prompt has returned; an input goes to the model meanwhile.
  for (const text of ['[slow-child] 停', '[slow-child] 等着停']) {
    const stopped = await newRows(async () => {
      done = await start(text)
      await until(() => pending().length === 1, 'what the slow sub-agent asks')
      if (!text.includes('等着')) {
        await until(() => rows().some(row => row.content.text === '派出去了。') || events.some(event => event.type === 'delta' && event.text?.includes('派出去')), 'the first reply')
        await sleep(50)
        await conductor.steer(partner.id, { text: '顺便问一句', clientId: 'hx-meanwhile' })
        await until(() => events.some(event => event.type === 'delta' && event.text?.includes('顺便')), 'the answer to the input')
      }
      await conductor.interrupt(partner.id)
      assert.equal((await done()).outcome, 'interrupted')
    })
    assert.deepEqual(outline(buildTimeline(stopped).find(item => item.kind === 'work').steps), [['慢慢查', '已停止。', true, [['exec', '已停止。', true]]]])
    assert.ok(stopped.filter(row => row.role === 'tool_result').every(row => row.content.stopped), 'cut off, not failed')
    if (!text.includes('等着')) assert.ok(textsOf(stopped).some(words => words.includes('收到：顺便问一句')))
    assert.equal(pending().length, 0)
    await until(() => !alive(acps().at(-1).pid), 'the process of the stopped sub-agent to end')
    await conductor.resumeQueue(partner.id)
    assert.equal((await turnOf('停掉子 Agent 之后')).outcome, 'completed')
    assert.equal(log.requests('session/resume').at(-1).sessionId, nativeId)
  }

  await later('[daemon] 再起服务', ['已启动。', '后台任务已退出。'])
  assert.equal((await turnOf('后台之后')).outcome, 'completed')

  assert.deepEqual((await newRows(() => turnOf('[image] 画'))).filter(row => row.content.images).map(row => row.content.images.length), [1])

  // ── compaction ──
  const compactions = prompts().length
  assert.deepEqual(await conductor.compact(partner.id), { compacted: true })
  assert.deepEqual(prompts().slice(compactions).map(words), [['/compact']])

  // ── failures ──
  const failed = async text => {
    const { outcome, error } = await turnOf(text)
    if (conductor.queue(partner.id).reason) await conductor.resumeQueue(partner.id)
    assert.equal(outcome, 'error')
    return error.code
  }
  assert.deepEqual([await failed('[quota] 超'), await failed('[auth] 掉登录'), await failed('[exit] 崩')], ['QUOTA', 'ACCOUNT_SIGN_IN_REQUIRED', 'opencode-exited'])
  assert.equal((await turnOf('崩过之后')).outcome, 'completed')
  assert.equal(registry.session(sessionId).engineSessionId, nativeId, 'the same conversation throughout')

  // ── the engine's own handles ──
  const spec = (extra = {}) => {
    const seen = []
    return { seen, workingDir: isolation.root, writableRoots: () => [], filesDir: join(isolation.root, 'files'), currentRoute: () => ({ ...route }), prompt: () => conductor.prompt(partner.id), tools: null, skills: () => ({ enabled: [], disabled: [] }), onEvent: event => seen.push(event), ...extra }
  }
  const said = seen => seen.filter(event => event.type === 'message' && event.role === 'assistant').map(event => event.content.text)
  const input = (text, extra = {}) => ({ text, timeZone: 'Asia/Shanghai', ...extra })
  await assert.rejects(engine.resume(spec(), 'ses_none'), { code: 'native-missing' })
  await assert.rejects(engine.resume(spec(), nativeId), { code: 'native-in-use' })
  let permission = 'full'
  let roots = []
  const free = spec({ currentRoute: () => ({ ...route, permission }), writableRoots: () => roots, skills: () => ({ enabled: [], disabled: ['hx-off'] }) })
  const handle = await engine.start(free)
  assert.ok(readFileSync(acps().at(-1).config.instructions[0], 'utf8').includes('不要使用：hx-off'))
  handle.send(input('[run] 不用问', { staged: { images: await handle.stageImages([{ mediaType: 'image/png', data: 'aHg=' }]), files: [] } }))
  await handle.whenIdle()
  assert.ok(!free.seen.some(event => event.type === 'interaction'), 'full access asks nothing')
  assert.deepEqual([said(free.seen), words(prompts().at(-1)).at(-1)], [['跑了。'], 'image'])
  assert.deepEqual(log.requests('session/set_config_option').at(-1).value, 'opencode/team/glm-6', 'a model’s own ID may have a slash')
  // Another folder has the session opened again; another permission mode counts at once.
  permission = 'ask'
  roots = [join(isolation.root, 'more')]
  handle.refresh()
  handle.send(input('[run] 要问'))
  await until(() => free.seen.some(event => event.type === 'interaction'), 'the approval')
  assert.deepEqual([log.requests('session/resume').at(-1).sessionId, log.requests('session/resume').at(-1).additionalDirectories], [handle.id, roots])
  handle.interrupt()
  await handle.whenIdle()
  await handle.close()
  assert.ok(!existsSync(acps().at(-1).config.instructions[0]), 'the instructions go with the session')

  // ── a session that only talks ──
  const talk = spec({ chatOnly: true, currentRoute: () => ({ ...route, permission: 'full' }) })
  const talker = await engine.start(talk)
  assert.deepEqual(acps().at(-1).config.permissions, [{ action: '*', resource: '*', effect: 'deny' }, { action: 'vora_partner_*', resource: '*', effect: 'allow' }])
  talker.send(input('[run] 不许跑'))
  await talker.whenIdle()
  assert.deepEqual([said(talk.seen), talk.seen.some(event => event.type === 'interaction')], [['没跑。'], false])
  const talkId = talker.id
  await talker.close()
  assert.equal(log.requests('session/delete').at(-1).sessionId, talkId, 'and leaves nothing behind')

  // ── one reply of the auxiliary model ──
  const complete = (prompt, timeout = 5000) => engine.completeText({ route: { ...route, provider: 'anthropic', model: 'claude-haiku-5' }, system: 'hx-辅助', prompt, maxTokens: 96, signal: AbortSignal.timeout(timeout) })
  assert.equal(await complete('下一句'), '收到：下一句（anthropic/claude-haiku-5/low）')
  await assert.rejects(complete('[wait] 久', 300), { name: 'TimeoutError' })
  assert.deepEqual(await engine.sharedSkills({ workingDir: isolation.root }), [{ name: 'hx-project-skill', description: '项目技能', userInvocable: true }])

  // ── the user's own setup: another process, the same conversation ──
  ownConfig = true
  engine.renew()
  assert.equal((await turnOf('沿用配置')).outcome, 'completed')
  assert.deepEqual([acps().at(-1).configDir, acps().at(-1).projectConfig], [null, true])
  assert.equal(registry.session(sessionId).engineSessionId, nativeId)

  // ── nothing to run on, and too old ──
  has('empty')
  engine.forgetModels()
  assert.deepEqual((await engine.catalog()).failures.map(row => [row.id, row.code]), [['opencode', 'signed-out']])
  rmSync(join(home, 'empty'))
  const old = new OpencodeEngine({ binaryPath: engine.binaryPath, dataDir: join(isolation.root, 'old-data'), env: { ...env, OC_STUB_VERSION: '1.18.3' } })
  assert.deepEqual((await old.catalog()).failures.map(row => [row.code, row.action]), [['outdated', '在设置的「模型引擎」里更新后再打开']])
  await old.shutdown()

  // ── an idle session lets its process go and is resumed; one with work in the background keeps it ──
  const lazy = new OpencodeEngine({ binaryPath: engine.binaryPath, dataDir: join(isolation.root, 'lazy-data'), env, timeouts: { idle: 150, quiet: 120, control: 700 } })
  const lazySpec = spec({ currentRoute: () => ({ ...route, permission: 'full' }) })
  const idleHandle = await lazy.start(lazySpec)
  idleHandle.send(input('一'))
  await idleHandle.whenIdle()
  const idlePid = acps().at(-1).pid
  await until(() => !alive(idlePid), 'the unused process to end')
  idleHandle.send(input('[daemon] 起服务'))
  await until(() => lazySpec.seen.filter(event => event.type === 'turn-end').length === 3, 'the turn after the background command')
  assert.deepEqual(said(lazySpec.seen), ['收到：一', '已启动。', '后台任务已退出。'])
  await lazy.shutdown()

  await conductor.close()
  conductor = null
  await engine.shutdown()
  for (const { pid } of log.spawned()) await until(() => !alive(pid), `opencode ${pid} to exit`)
  assert.deepEqual(readdirSync(join(dataDir, 'instructions')), [])
  console.log('check-partner-opencode-engine: ok')
} finally {
  await conductor?.close()
  await engine?.shutdown()
  registry?.close()
  isolation.remove()
}
