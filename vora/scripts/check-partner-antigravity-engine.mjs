import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { programLog, agyProgram, alive, until } from './program-stub.mjs'
import { createCheckEnvironment } from './isolated-environment.mjs'

// The Antigravity engine behind the partner conductor, against the scripted
// `agy` (agy-acp-stub.mjs); the real one is never started. One turn of every
// kind of work becomes the timeline rows the other engines write; identity,
// tools and skills reach the session; approvals, questions, a steer, a stop, a
// background command that speaks up later, compaction, failures, an exited
// process, an idle session and the user's own setup each end as the interface
// promises, with no process left.
const isolation = createCheckEnvironment('check-partner-antigravity-engine')
const logPath = join(isolation.root, 'stub.log')
const log = programLog(logPath)
const signedOut = join(isolation.root, 'signed-out')
const dataDir = join(isolation.root, 'agy-data')
const home = join(isolation.root, 'home')
mkdirSync(home)
const env = { ...process.env, AGY_STUB_LOG: logPath, AGY_STUB_SIGNED_OUT: signedOut }
const words = params => params.prompt.map(block => block.text ?? block.type)

let conductor = null
let engine = null
let registry = null
try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const { buildTimeline } = await import('../packages/partners/ui/timeline.js')
  const { assertEngine } = await import('../packages/partners/core/engine/interface.js')
  const { AntigravityEngine, ANTIGRAVITY_ENGINE_ID } = await import('../packages/partners/core/antigravity/engine.js')
  const { agyArguments } = await import('../packages/partners/core/antigravity/host.js')
  const { classifyAgyError, describeCall } = await import('../packages/partners/core/antigravity/translator.js')
  assert.deepEqual(describeCall({ name: 'update_steps', args: { steps: [{ title: 'a', status: 'done' }, { title: 'b', status: 'skipped' }, { title: 'c', status: 'failed' }] } }),
    { name: 'update_plan', arguments: { plan: [{ step: 'a', status: 'completed' }, { step: 'b', status: 'cancelled' }, { step: 'c', status: 'failed' }] } })

  let ownConfig = false
  engine = new AntigravityEngine({ binaryPath: agyProgram(isolation.root), dataDir, env, home, ownConfig: () => ownConfig, timeouts: { control: 700, quiet: 120, unanswered: 1500, linger: 150 } })
  assertEngine(engine)
  assert.equal(log.spawned().length, 0, 'constructing the engine starts no process')

  // ── models ──
  const catalog = await engine.catalog()
  assert.deepEqual(catalog, {
    sources: [{ id: 'antigravity', name: 'Antigravity CLI', models: [{ id: 'gemini-4-neon', name: 'Gemini Neon' }, { id: 'gemini-4-hydrogen', name: 'Gemini Hydrogen' }, { id: 'claude-sonnet-5-5', name: 'Claude Sonnet' }] }],
    fallback: { provider: 'antigravity', model: 'gemini-4-neon' }, failures: [],
  })
  assert.deepEqual(await engine.describeModel({ model: 'gemini-4-hydrogen' }), { efforts: ['low', 'medium', 'high'].map(id => ({ id, name: id })), defaultEffort: 'medium' })
  assert.deepEqual(await engine.describeModel({ model: 'claude-sonnet-5-5' }), { efforts: [] })
  assert.ok(existsSync(join(dataDir, 'models.json')), 'the list is kept, so the next start shows it at once')
  assert.deepEqual(log.spawned()[0].args, ['acp', '--process-per-session', `--gemini-dir=${dataDir}`], 'apart from the user’s own setup')
  assert.ok(log.spawned()[0].cwd.endsWith(join('agy-data', 'run')), 'in a folder of its own, whose rules would count for every session')

  registry = new PartnerRegistry(join(isolation.pluginsHome, 'assistant'))
  const route = { engine: ANTIGRAVITY_ENGINE_ID, provider: 'antigravity', model: 'gemini-4-hydrogen', reasoningEffort: 'high' }
  const partner = registry.create({ name: 'hx-test-引', soul: 'hx-SOUL：说话简短。\n', capabilities: { models: [route] } })
  registry.user.update({ about: 'hx-USER：在上海。' })
  conductor = new PartnerConductor({
    registry, engines: [engine], defaultRoute: { engine: ANTIGRAVITY_ENGINE_ID },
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

  // ── a session and its first turn ──
  const opened = log.requests('session/new').length
  assert.equal((await turnOf('你好')).outcome, 'completed')
  assert.equal(log.requests('session/new').length, opened + 1)
  const created = log.requests('session/new').at(-1)
  const append = created._meta.antigravity.systemPrompt.append
  for (const part of ['hx-人设规则', 'hx-SOUL：说话简短', 'hx-记忆规则', 'hx-USER：在上海', '不要用 schedule']) assert.ok(append.includes(part), `the session is told ${part}`)
  assert.equal(created.cwd, registry.home(partner.id).workspace)
  assert.deepEqual(created.mcpServers.map(row => [row.type, row.name, row.headers[0].name]), [['http', 'vora_partner', 'Authorization']])
  assert.deepEqual(created._meta.antigravity.eagerMcpServers, ['vora_partner'])
  const { sessionId: nativeId } = prompts()[0]
  assert.equal(registry.session(sessionId).engineSessionId, nativeId)
  const configured = log.requests('session/set_config_option').filter(params => params.sessionId === nativeId).map(({ configId, value }) => [configId, value])
  assert.deepEqual(configured, [['model', 'gemini-4-hydrogen'], ['thought_level', 'high']])
  assert.equal(log.requests('session/set_mode').at(-1).modeId, 'accept-edits')
  assert.match(words(prompts()[0])[0], /^<current-time time-zone="Asia\/Shanghai">/)
  assert.deepEqual(words(prompts()[0]).slice(1), ['你好'])
  assert.equal(rows().at(-1).content.text, '收到：你好')
  assert.deepEqual(rows().at(-1).content.usage, { inputTokens: 100, cacheReadTokens: 30, outputTokens: 20 })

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
  assert.equal(full.find(row => row.role === 'tool_result').content.text, 'ls -la', 'the command’s output without agy’s own lines around it')
  assert.match(full.at(-1).content.text, /"action":"accept"/)
  assert.match(full.at(-1).content.text, /"q1_other":"紫"/)
  assert.match(full.at(-1).content.text, /"q2":\["1","2"\]/)

  // Refused by the user; refused by a stop.
  let done = await start('[run] 一')
  await until(() => pending().length === 1, 'the approval')
  await conductor.respond(partner.id, pending()[0].id, { decision: 'reject' })
  assert.equal((await done()).outcome, 'completed')
  assert.equal(rows().at(-1).content.text, '没跑。')
  done = await start('[silent-deny] 二')
  await until(() => pending().length === 1, 'the approval')
  await conductor.interrupt(partner.id)
  assert.equal((await done()).outcome, 'interrupted')
  assert.equal(pending().length, 0)
  assert.deepEqual(log.replies().at(-1), { outcome: { outcome: 'cancelled' } })
  await conductor.resumeQueue(partner.id)

  // ── what needs no answer: the partner's own tools, and reading what it was given ──
  assert.equal((await turnOf('[tool] 记一下')).outcome, 'completed')
  assert.ok(registry.memory(partner.id).list().some(entry => entry.filename === 'user_hx-tea.md'), 'the partner tool ran in this turn')
  assert.ok(rows().some(row => row.role === 'tool_use' && row.content.name === 'memory_write' && !('toolSummary' in row.content.arguments)))
  assert.equal((await turnOf('看看 [plain]', { files: [{ name: 'a.txt', data: Buffer.from('hx').toString('base64') }] })).outcome, 'completed')
  const given = /## a\.txt: (\S+)/.exec(words(prompts().at(-1)).join('\n'))[1]
  assert.equal(readFileSync(given, 'utf8'), 'hx')
  assert.ok(words(prompts().at(-1))[0].includes('hx-爱喝茶'), 'changed memory reaches the open session in front of the turn')
  const told = prompts().length
  assert.equal((await turnOf(`[read] ${given}`)).outcome, 'completed')
  assert.equal(rows().at(-1).content.text, '读到了。')
  assert.equal(words(prompts()[told]).length, 2, 'and only once')
  done = await start(`[read] ${join(isolation.root, 'stub.log')}`)
  await until(() => pending().length === 1, 'reading elsewhere asks')
  assert.equal(pending()[0].reason, `路径：${join(isolation.root, 'stub.log')}`)
  await conductor.respond(partner.id, pending()[0].id, { decision: 'reject' })
  await done()

  // ── a steer joins the running turn ──
  const steered = await newRows(async () => {
    done = await start('[wait] 等')
    await until(() => conductor.activity(partner.id).running && rows().at(-1).role === 'tool_use', 'the running command')
    await conductor.steer(partner.id, { text: '[note] 加一句', clientId: 'hx-steer' })
    assert.equal((await done()).outcome, 'completed')
  })
  assert.deepEqual(steered.filter(row => ['user', 'assistant'].includes(row.role)).map(row => row.content.text), ['[wait] 等', '开始。', '[note] 加一句', '补充收到：[note] 加一句'])
  assert.deepEqual(steered.at(-1).content.usage, { inputTokens: 200, cacheReadTokens: 60, outputTokens: 40 }, 'both prompts of the turn count')
  assert.equal(conductor.queue(partner.id).inputs.length, 0)

  // ── stops: answered at once, and not answered at all ──
  done = await start('[wait] 停')
  await until(() => rows().at(-1).role === 'tool_use', 'the running command')
  await conductor.interrupt(partner.id)
  assert.equal((await done()).outcome, 'interrupted')
  await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('停过之后')).outcome, 'completed')
  const resumedBefore = log.requests('session/resume').length
  done = await start('[deaf] 聋')
  await until(() => events.some(event => event.type === 'delta' && event.text?.includes('不停')), 'its first words')
  await conductor.interrupt(partner.id)
  assert.equal((await done()).outcome, 'interrupted')
  await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('聋过之后')).outcome, 'completed')
  assert.equal(log.requests('session/resume').length, resumedBefore + 1, 'the session is opened again')
  await sleep(2200)
  assert.ok(!rows().some(row => row.content.text?.includes('迟到的话')), 'nothing of the stopped turn reaches a later one')

  // ── a background command that ends after its turn: a turn of its own ──
  const endedBefore = ends().length
  const background = await newRows(async () => {
    assert.equal((await turnOf('[daemon] 起服务')).outcome, 'completed')
    await until(() => ends().length === endedBefore + 2, 'the turn agy opened by itself')
    await idle()
  })
  assert.deepEqual(background.filter(row => row.role !== 'user').map(row => [row.role, row.content.text ?? row.content.name]), [['tool_use', 'exec'], ['assistant', '已启动。'], ['tool_result', 'crashed\n（退出码 3）'], ['assistant', '后台任务已退出。']])
  assert.equal((await turnOf('后台之后')).outcome, 'completed')

  // ── sub-agents: their work and reports read under the call that sent them off ──
  const outline = steps => steps.map(step => step.kind === 'tool'
    ? [step.use.content.arguments.description ?? step.use.content.arguments.command, step.result?.content.text, step.result?.content.isError, ...(step.children ? [outline(step.children)] : [])] : step.message.content.text)
  const reasons = []
  const delegated = await newRows(async () => {
    done = await start('[sub-agents] 分头查')
    for (let index = 0; index < 3; index++) {
      await until(() => pending().length === 1, 'what a sub-agent asks')
      reasons.push(pending()[0].reason)
      await conductor.respond(partner.id, pending()[0].id, { decision: 'allow' })
      await until(() => pending().length === 0, 'the answer')
    }
    assert.equal((await done()).outcome, 'completed')
  })
  assert.deepEqual(reasons, ['来自子 Agent「数文件」\n命令：ls', '来自子 Agent「复核」\n命令：ls -a', '来自子 Agent「查日期」\n命令：date'])
  assert.deepEqual(delegated.filter(row => row.role === 'assistant').map(row => row.content.text), ['派出去了。', '一个好了。', '都好了。'])
  const items = buildTimeline(delegated)
  assert.deepEqual(items.filter(item => item.kind === 'work').map(item => outline(item.steps)), [[
    ['查日期', '今天', false, [['date', 'date', false], '补充：周六']],
    ['数文件', '三个', false, [['ls', 'ls', false], ['复核', '没错', false, [['ls -a', 'ls -a', false]]]]],
  ]])
  assert.deepEqual(items.flatMap(item => item.seqs), delegated.map(row => row.seq), 'every row is accounted for, in order')
  const halted = await newRows(async () => {
    done = await start('[sub-agents] 慢慢查')
    await until(() => pending().length === 1, 'what the slow sub-agent asks')
    await conductor.interrupt(partner.id)
    assert.equal((await done()).outcome, 'interrupted')
  })
  assert.deepEqual(outline(buildTimeline(halted).find(item => item.kind === 'work').steps), [['查日期', '已停止。', true, []], ['数文件', '已停止。', true, [['sleep 60', halted.find(row => row.content.agent && row.role === 'tool_result').content.text, true]]]])
  await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('停掉子 Agent 之后')).outcome, 'completed')

  // ── pictures: one agy made is shown, a link to anywhere else is only a link ──
  const drawn = await newRows(() => turnOf('[image] 画'))
  assert.deepEqual(drawn.filter(row => row.content.images).map(row => row.content.images.length), [1])

  // ── compaction ──
  registry.user.update({ about: 'hx-USER：搬到了北京。' })
  await turnOf('改了资料')
  assert.ok(words(prompts().at(-1))[0].includes('hx-USER：搬到了北京'))
  const compactions = prompts().length
  assert.deepEqual(await conductor.compact(partner.id), { compacted: true })
  assert.deepEqual(prompts().slice(compactions).map(words), [['/compact']], 'alone, or agy reads it as words')
  assert.equal(rows().at(-1).content.kind, 'compacted')
  await turnOf('压缩之后')
  assert.ok(words(prompts().at(-1))[0].includes('hx-USER：搬到了北京'), 'the current instructions are told again after a compaction')

  // ── failures ──
  assert.deepEqual([(await turnOf('[quota] 超')).outcome, ends().at(-1).error.code], ['error', 'QUOTA'])
  if (conductor.queue(partner.id).reason) await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('额度之后')).outcome, 'completed')
  assert.equal(registry.session(sessionId).engineSessionId, nativeId, 'the same conversation after a failed turn')
  assert.equal((await turnOf('[auth] 掉登录')).error.code, 'ACCOUNT_SIGN_IN_REQUIRED')
  if (conductor.queue(partner.id).reason) await conductor.resumeQueue(partner.id)
  assert.equal(classifyAgyError(new Error('The input token count (2) exceeds the maximum')).fault, 'context-overflow')
  const crashed = await turnOf('[exit] 崩')
  assert.equal(crashed.error.code, 'antigravity-exited')
  if (conductor.queue(partner.id).reason) await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('崩过之后')).outcome, 'completed')
  assert.equal(registry.session(sessionId).engineSessionId, nativeId)

  // ── the engine's own handles: idle release, native records, full access, skills, pictures of the user ──
  const spec = (extra = {}) => {
    const seen = []
    return { seen, workingDir: isolation.root, writableRoots: () => [], filesDir: join(isolation.root, 'files'), currentRoute: () => ({ ...route }), prompt: () => conductor.prompt(partner.id), tools: null, skills: () => ({ enabled: [], disabled: [] }), onEvent: event => seen.push(event), ...extra }
  }
  const input = (text, extra = {}) => ({ text, timeZone: 'Asia/Shanghai', ...extra })
  await assert.rejects(engine.resume(spec(), 'agy-none'), { code: 'native-missing' })
  await assert.rejects(engine.resume(spec(), nativeId), { code: 'native-in-use' })
  const skillDir = join(isolation.root, 'skills', 'hx-skill')
  mkdirSync(skillDir, { recursive: true })
  const skill = { name: 'hx-skill', description: '测试技能', path: join(skillDir, 'SKILL.md'), content: 'hx-技能正文' }
  writeFileSync(skill.path, skill.content)
  const skilled = spec({ skills: () => ({ enabled: [skill], disabled: ['hx-off'] }), currentRoute: () => ({ ...route, permission: 'full' }) })
  const handle = await engine.start(skilled)
  const handleAppend = log.requests('session/new').at(-1)._meta.antigravity.systemPrompt.append
  assert.ok(handleAppend.includes(`- hx-skill：测试技能（${skill.path}）`) && handleAppend.includes('不要使用：hx-off'))
  assert.deepEqual(log.requests('session/new').at(-1).mcpServers, [], 'a task has no partner tools')
  handle.send(input('/hx-skill 做一下', { staged: { images: await handle.stageImages([{ mediaType: 'image/png', data: 'aHg=' }]), files: [] } }))
  await handle.whenIdle()
  assert.deepEqual(words(prompts().at(-1)).slice(1), [`用户要你用技能「hx-skill」（${skill.path}），照下面的内容做：\n\nhx-技能正文`, '做一下', 'image'])
  handle.send(input('[run] 不用问'))
  await handle.whenIdle()
  assert.ok(!skilled.seen.some(event => event.type === 'interaction'), 'full access asks nothing')
  assert.ok(skilled.seen.some(event => event.type === 'message' && event.content.text === '跑了。'))
  // While a turn runs, full access is taken at once and `agy`'s own reviewer waits for the next turn.
  let permission = 'ask'
  const switched = spec({ currentRoute: () => ({ ...route, permission }) })
  const switching = await engine.start(switched)
  const choose = chosen => { permission = chosen; return switching.routeChanged() }
  switching.send(input('[run] 换档'))
  await until(() => switched.seen.some(event => event.type === 'interaction'), 'the approval')
  assert.deepEqual([choose('full'), choose('auto'), choose('ask')], [true, false, true])
  switching.interrupt()
  await switching.whenIdle()
  assert.equal(choose('auto'), true, 'nothing runs, so nothing keeps the old mode')
  await switching.close()
  assert.ok((await engine.sharedSkills({ workingDir: isolation.root })).some(row => row.name === 'hx-project-skill'))
  assert.ok(!(await engine.sharedSkills({ workingDir: isolation.root })).some(row => row.name === 'compact'), 'agy’s own commands are no skills')

  // ── a session that only talks (quick.js): agy's own tools are refused unasked, questions declined, the partner's tools run ──
  const talk = spec({ chatOnly: true, currentRoute: () => ({ ...route, permission: 'full' }) })
  const talkSeen = talk.seen
  const talker = await engine.start(talk)
  for (const text of ['[run] 不许跑', '[full] 都来一遍']) {
    talker.send(input(text))
    await talker.whenIdle()
  }
  assert.ok(!talkSeen.some(event => event.type === 'interaction'))
  assert.ok(talkSeen.some(event => event.type === 'message' && event.content.text === '没跑。'))
  assert.match(talkSeen.filter(event => event.type === 'message' && event.role === 'assistant').at(-1).content.text, /"action":"decline"/)
  await talker.close()

  // ── one reply of the auxiliary model ──
  const before = log.requests('session/close').length
  assert.equal(await engine.completeText({ route: { ...route, model: 'gemini-4-hydrogen' }, system: 'hx-辅助', prompt: '下一句', maxTokens: 96, signal: AbortSignal.timeout(5000) }), '收到：下一句')
  assert.equal(log.requests('session/new').at(-1)._meta.antigravity.systemPrompt.append, 'hx-辅助')
  assert.equal(log.requests('session/set_config_option').at(-1).value, 'low')
  assert.equal(log.requests('session/close').length, before + 1, 'and its session is closed')
  await assert.rejects(engine.completeText({ route, system: '', prompt: '[wait] 久', maxTokens: 96, signal: AbortSignal.timeout(300) }), { name: 'TimeoutError' })

  // ── the user's own setup: another process, the same conversation ──
  ownConfig = true
  engine.renew()
  assert.equal((await turnOf('沿用配置')).outcome, 'completed')
  assert.deepEqual(log.spawned().at(-1).args, agyArguments({ dataDir, ownConfig: true, home }))
  assert.equal(registry.session(sessionId).engineSessionId, nativeId)
  await handle.close()
  await until(() => log.spawned().filter(row => row.args.includes(`--gemini-dir=${dataDir}`)).every(row => !alive(row.pid)), 'the earlier process to end once no session is on it')

  // ── asking before what leaves the folders: a sandboxed command runs unasked ──
  {
    const seenArgs = () => log.spawned().map(row => row.args)
    const isSandboxed = args => args.includes('--sandbox')
    const boxDir = join(isolation.root, 'boxed-data')
    let own = false
    const openEngine = (extra = {}, version = '1.6.4') => new AntigravityEngine({ binaryPath: engine.binaryPath, dataDir: boxDir, env: { ...env, AGY_STUB_VERSION: version }, home, platform: 'darwin', ownConfig: () => own, timeouts: { control: 700, quiet: 120, linger: 100 }, ...extra })
    const boxed = openEngine()
    let chosen = {}
    const boxSpec = extra => spec({ currentRoute: () => ({ ...route, ...chosen }), ...extra })
    // What the user is asked while the commands run; each question is answered with yes.
    const askedFor = async (session, seen, text) => {
      const from = seen.length
      const questions = () => seen.slice(from).filter(event => event.type === 'interaction').map(event => event.interaction)
      session.send(input(text))
      const answering = setInterval(() => { for (const { id } of questions()) if (session.pending.has(id)) session.respond(id, { decision: 'allow' }) }, 5)
      await session.whenIdle()
      clearInterval(answering)
      assert.equal(seen.filter(event => event.type === 'turn-end').at(-1).outcome, 'completed', text)
      return questions().map(row => row.reason)
    }
    const commands = (...rows) => ['[commands]', ...rows.map(row => JSON.stringify(typeof row === 'string' ? { CommandLine: row } : row))].join('\n')
    const main = boxSpec()
    const session = await boxed.start(main)
    const run = (...rows) => askedFor(session, main.seen, commands(...rows))
    assert.deepEqual(seenArgs().at(-1), ['acp', '--process-per-session', `--gemini-dir=${boxDir}`, '--sandbox', '--cli_dir_name=sandboxed'])
    const settings = JSON.parse(readFileSync(join(boxDir, 'antigravity-cli', 'sandboxed', 'settings.json'), 'utf8'))
    assert.deepEqual(settings.permissions.allow, ['write_file(.)'])
    for (const name of ['.git', '.vscode', '.env', '.env.local', '.npmrc']) assert.ok(settings.permissions.ask.includes(`write_file(${name})`), `a file tool still asks before it changes ${name}`)
    assert.ok(!existsSync(join(boxDir, 'antigravity-cli', 'settings.json')), 'the other process keeps its own settings')

    assert.deepEqual(await run('ls -la', 'npm test', { CommandLine: 'npm run build', BypassSandbox: false, Cwd: '/x', WaitMsBeforeAsync: 1, toolSummary: 's' }), [])
    assert.deepEqual(await run('rm a.txt', "ls && sh -c 'rm a'"), ['这条命令可能会删除文件。\n命令：rm a.txt', "这条命令可能会删除文件。\n命令：ls && sh -c 'rm a'"])
    assert.deepEqual(await run({ CommandLine: 'curl x', BypassSandbox: true }), ['这条命令要在沙盒外运行，可以联网，也可以改动项目外的文件。\n命令：curl x'])
    for (const unreadable of [{ CommandLine: 'ls', BypassSandbox: 'false' }, { CommandLine: 'ls', RunPersistent: true }, { CommandLine: 'echo "a' }, {}]) assert.equal((await run(unreadable)).length, 1, `asked about ${JSON.stringify(unreadable)}`)
    assert.equal((await askedFor(session, main.seen, '[read] /etc/hosts')).length, 1, 'a file outside is asked about')
    assert.equal((await run({ CommandLine: 'ls', agent: 'aaaaaaaa-1111-4111-8111-111111111111' })).length, 1, 'so is a sub-agent nobody knows')
    assert.deepEqual(await askedFor(session, main.seen, '[sub-agents]'), [], 'a known one works by the same rule')

    // The other modes run where nothing is sandboxed, in the same conversation, and keep to their own rules.
    const processOf = () => session.host.sandboxed
    const openedSessions = log.requests('session/new').length
    chosen = { plan: true }
    assert.equal((await run('ls')).length, 1, 'a turn that plans is asked about everything')
    assert.equal(processOf(), false)
    chosen = {}
    assert.deepEqual(await run('ls'), [])
    assert.equal(processOf(), true)
    // It plans to its end, whatever the user switches before the session is where the turn needs it.
    chosen = { plan: true }
    const planned = run('ls')
    chosen = {}
    assert.equal((await planned).length, 1)
    assert.equal(processOf(), false)
    assert.equal(await session.decide({ call: { name: 'exec', arguments: {} }, own: false, concern: null }), 'allow')
    session.turn = { plan: true }
    const undecided = session.decide({ call: { name: 'exec', arguments: { command: 'ls' } }, own: false, concern: null })
    session.cancelInteractions()
    session.turn = null
    assert.notEqual(await undecided, 'allow', 'no sandbox answers for a turn that plans')
    chosen = { permission: 'full' }
    assert.deepEqual(await run('rm a', { CommandLine: 'curl x', BypassSandbox: true }), [])
    assert.equal(processOf(), false)
    chosen = { permission: 'auto' }
    assert.equal((await run('ls')).length, 1, 'what its reviewer passes on is the user’s to answer')
    assert.equal(processOf(), false)
    assert.equal(log.requests('session/new').length, openedSessions, 'moving between them opens no other conversation')

    // A background command keeps the session where it is, but not where a turn that plans could write.
    chosen = {}
    session.send(input('[wait] 开着'))
    await until(() => session.turn?.opened, 'the turn')
    session.translator.update({ sessionUpdate: 'tool_call', toolCallId: 'kept', name: 'run_command', args: { CommandLine: 'dev', IsDaemon: true }, status: 'in_progress' })
    session.steer(input('[note] 好'))
    await session.whenIdle()
    assert.equal(session.background, true)
    chosen = { permission: 'full' }
    await askedFor(session, main.seen, '一')
    assert.equal(processOf(), true)
    // What full access was asked while it stayed there runs unasked, and back at asking the rule applies again.
    assert.deepEqual(await run('rm a'), [])
    chosen = {}
    assert.equal((await run('rm a')).length, 1)
    chosen = { plan: true }
    assert.equal((await run('ls')).length, 1)
    assert.equal(processOf(), false)
    chosen = {}

    // A session that only talks is refused, wherever it runs.
    const talkBox = boxSpec({ chatOnly: true })
    const quiet = await boxed.start(talkBox)
    assert.equal(quiet.host.sandboxed, false)
    assert.deepEqual(await askedFor(quiet, talkBox.seen, commands('ls')), [])
    assert.ok(talkBox.seen.some(event => event.role === 'tool_result' && event.content.isError))

    // The user's setup is theirs: kept, it is run as before and asks about every command. So does an `agy` or a system whose sandbox was never seen to work.
    own = true
    boxed.renew()
    assert.equal((await run('ls')).length, 1)
    assert.ok(!isSandboxed(seenArgs().at(-1)))
    own = false
    await boxed.shutdown()
    for (const other of [openEngine({ platform: 'win32' }), openEngine({ platform: 'linux' }), openEngine({}, '1.6.3')]) {
      const plain = boxSpec()
      const unboxed = await other.start(plain)
      assert.equal((await askedFor(unboxed, plain.seen, commands('ls'))).length, 1)
      assert.ok(!isSandboxed(seenArgs().at(-1)))
      await other.shutdown()
    }
  }

  // ── signed out: said as such, never from the kept list ──
  writeFileSync(signedOut, '')
  engine.forgetModels()
  assert.deepEqual((await engine.catalog()).failures.map(row => [row.id, row.code]), [['antigravity', 'signed-out']])
  rmSync(signedOut)
  assert.equal((await engine.catalog()).failures.length, 0)

  // ── an idle session lets its worker go and is resumed for the next turn ──
  const lazy = new AntigravityEngine({ binaryPath: engine.binaryPath, dataDir, env, home, timeouts: { idle: 150, linger: 100 } })
  const lazySpec = spec()
  const idleHandle = await lazy.start(lazySpec)
  idleHandle.send(input('一'))
  await idleHandle.whenIdle()
  const idlePid = log.spawned().at(-1).pid
  await until(() => !alive(idlePid), 'the unused process to end')
  idleHandle.send(input('二'))
  await idleHandle.whenIdle()
  assert.deepEqual(lazySpec.seen.filter(event => event.type === 'message').map(event => event.content.text), ['收到：一', '收到：二'])
  // A background command keeps its session, and so does the reply that follows its end.
  const lazyEnds = () => lazySpec.seen.filter(event => event.type === 'turn-end').length
  idleHandle.send(input('[daemon] 起服务'))
  await until(() => lazyEnds() === 4, 'the turn after the background command')
  assert.equal(lazySpec.seen.filter(event => event.type === 'message').at(-1).content.text, '后台任务已退出。')
  await lazy.shutdown()

  // ── an older agy is told apart, and an account without the reviewer is asked ──
  const old = new AntigravityEngine({ binaryPath: engine.binaryPath, dataDir: join(isolation.root, 'old-data'), env: { ...env, AGY_STUB_VERSION: '1.6.0' } })
  const [outdated] = (await old.catalog()).failures
  assert.deepEqual([outdated.code, outdated.action], ['outdated', '在设置的「模型引擎」里更新后再打开'])
  await old.shutdown()
  for (const [extra, modes] of [[{}, ['auto']], [{ AGY_STUB_NO_AUTO: '1' }, ['auto', 'accept-edits']]]) {
    const reviewed = new AntigravityEngine({ binaryPath: engine.binaryPath, dataDir, env: { ...env, ...extra }, home })
    const autoSpec = spec({ currentRoute: () => ({ ...route, permission: 'auto' }) })
    const auto = await reviewed.start(autoSpec)
    auto.send(input('一'))
    await auto.whenIdle()
    assert.deepEqual(log.requests('session/set_mode').filter(params => params.sessionId === auto.id).map(params => params.modeId), modes)
    assert.equal(autoSpec.seen.find(event => event.type === 'turn-end').outcome, 'completed')
    await reviewed.shutdown()
  }

  await conductor.close()
  conductor = null
  await engine.shutdown()
  for (const { pid } of log.spawned()) await until(() => !alive(pid), `agy ${pid} to exit`)
  console.log('check-partner-antigravity-engine: ok')
} finally {
  await conductor?.close()
  await engine?.shutdown()
  registry?.close()
  isolation.remove()
}
