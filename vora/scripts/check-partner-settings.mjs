import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { NO_CODEX } from './partner-host.mjs'
import { checkSettingsClient } from './partner-settings-client.mjs'
import { checkSelfContracts } from './partner-self-contracts.mjs'
import { checkSettingsContracts } from './partner-settings-contracts.mjs'

// Partner settings end to end. The Host contracts and the mounted settings
// drawer run against a scripted engine; then an official Web Host boots in a
// private DSH_HOME/DSH_PLUGINS_HOME, with a model stub that records every
// request, to prove what the settings change reaches the real DSH engine:
// skills, SOUL, the model and work mode, linked projects and a restart.
const script = fileURLToPath(import.meta.url)
const [phase, root] = process.argv.slice(2)
const PROJECT_MARKER = 'hx-项目说明：这是关联项目里的 README。'

if (!phase) {
  await checkSettingsContracts()
  await checkSelfContracts()
  await checkSettingsClient()
  const isolation = createCheckEnvironment('check-partner-settings')
  try {
    const child = spawnSync(process.execPath, [script, 'host', isolation.root], { stdio: 'inherit', env: process.env, timeout: 300_000 })
    assert.equal(child.status, 0, 'host phase failed')
  } finally { isolation.remove() }
  console.log('partner settings passed: Cindy create dialog (NFKC duplicate refusal, a random gallery face, straight into the chat), gallery and uploaded avatars kept in the partner home, versioned profile and SOUL edits saved 1.2 s after typing pauses (one version a burst) and on leaving, Cindy memory page (switch keeping the index and memory tools out, 关于我, search, single entry edit and delete, no clear-all), its own skills saved by skill_save and deleted from settings, Cindy eight settings groups with history search and the partner folder, the composer model panel (search, recent, starred and per-source views, picks shared by every partner) and the effort menu marking the model default, the engines page shared by every partner (DSH counted, Codex link by link: the user’s own Codex setup left out until switched on, disconnect asked about and restored, signed out with the desktop app and the login command, missing with the download) with a timeline note per change, `/` skills and `@` linked-project files picked into the draft (Esc keeping it), a work mode change behind a risk notice, skill switches, linked projects read only while registered and only as regular files (a FIFO, socket, link to them or device refused without waiting), restart, resume only for a paused partner, hide (the default partner too), pin and delete in Cindy words, tooltips on every control without visible text and arrow keys browsing the avatar gallery without saving, self_profile and self_profile_update seeing and changing the partner itself (the Eva portrait and gallery faces as real files, the latest sent or a local image as the upload, stale versions, links and non-images refused without changes, models of its engine, skills, projects, partial failures named); and on a real Web Host: skills switched for the next turn, SOUL edits, the chosen model answering the next turn, a new work mode on a new native session with the handoff, linked projects in the model input and readable, and restart rebuilding with a paused queue')
} else {
  await runHost(root)
}

async function runHost(root) {
  const { requireDSH, runtimeRoot } = await import('./dsh-runtime.mjs')
  const load = name => import(pathToFileURL(requireDSH.resolve(name)))
  const boot = await load('@deepseek-ai/dsh-app-boot')
  const { LlmAdapter } = await load('@deepseek-ai/dsh-llm')
  const bootFile = fs.readdirSync(join(runtimeRoot, 'lib')).find(name => /^profile-boot-.*\.js$/.test(name) && /export \{ runProfile \}/.test(fs.readFileSync(join(runtimeRoot, 'lib', name), 'utf8')))
  const { runProfile } = await import(pathToFileURL(join(runtimeRoot, 'lib', bootFile)))
  const anchor = join(runtimeRoot, 'package.json')
  const dshHome = process.env.DSH_HOME
  const profile = join(dshHome, 'profiles/web')
  process.chdir(root)
  boot.initProfile(profile, ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
  fs.writeFileSync(join(profile, 'cordis.patch.yml'), JSON.stringify([{ id: 'webserver', config: { host: '127.0.0.1', port: 0 } }]))
  fs.writeFileSync(join(dshHome, 'settings.yaml'), 'agent-default-model:\n  provider: hx-stub\n  model: hx-stub-model\n')
  // A shared skill every DSH session sees (the user skill root), and two registered projects.
  fs.mkdirSync(join(dshHome, 'skills/hx-shared-skill'), { recursive: true })
  fs.writeFileSync(join(dshHome, 'skills/hx-shared-skill/SKILL.md'), '---\nname: hx-shared-skill\ndescription: hx 共享技能，用来验证开关。\n---\nhx-shared-skill 正文。\n')
  const projectA = join(root, 'projects/hx-project-a')
  const projectB = join(root, 'projects/hx-project-b')
  for (const directory of [projectA, projectB]) fs.mkdirSync(join(directory, 'docs'), { recursive: true })
  fs.writeFileSync(join(projectA, 'README.md'), `${PROJECT_MARKER}\n`)
  const app = await runProfile({ environment: boot.loadLayeredEnv('dsh', root), profile: 'web', resolvedProfile: { profile: boot.loadProfileDirectory('dsh', profile, anchor), installAnchor: anchor }, patchFiles: [], args: ['--no-open'] })
  const ctx = app.ctx

  // The model stub: every request is recorded with the partner named in its
  // system prompt and the model that served it; scripted replies per partner.
  const requests = []
  const scripts = new Map()
  const flat = message => (message.content ?? []).map(block => block.text ?? (block.type === 'tool-result' ? flat({ content: block.content }) : '')).join('')
  const textChunks = text => [{ type: 'block-start', index: 0, blockType: 'text' }, { type: 'text-delta', index: 0, text }, { type: 'block-end', index: 0, block: { type: 'text', text } }, { type: 'usage', usage: { inputTokens: 10, outputTokens: 2 } }, { type: 'finish', reason: { kind: 'stop' } }]
  const callChunks = (id, name, args) => [{ type: 'block-start', index: 0, blockType: 'tool-call' }, { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: JSON.stringify(args) }, { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: JSON.stringify(args) } }, { type: 'finish', reason: { kind: 'tool-calls' } }]
  class Stub extends LlmAdapter {
    listModels(provider) { return Promise.resolve([{ provider, id: 'hx-stub-model', name: '桩模型' }, { provider, id: 'hx-stub-alt', name: '桩模型（备用）' }]) }
    resolveModel(provider, model) {
      return Promise.resolve({ provider, id: model, name: model, context: { contextWindow: 200000 }, ...(model === 'hx-stub-alt' ? { reasoning: { efforts: [{ id: 'low', name: '低' }, { id: 'high', name: '高' }] } } : {}) })
    }
    async *stream(options) {
      const system = options.messages.filter(message => message.role === 'system').map(flat).join('\n')
      const partner = /你的名字是「([^」]+)」/.exec(system)?.[1] ?? null
      const record = { partner, model: options.model, effort: options.reasoningEffort, system, input: options.messages.map(flat).join('\n'), messages: options.messages, signal: options.signal }
      requests.push(record)
      const next = partner ? scripts.get(partner)?.shift() : undefined
      for (const chunk of next ? await next(record) : textChunks(`模型 ${options.model} 收到`)) yield chunk
    }
  }
  await ctx.plugin({ inject: ['llm'], apply(scope) { scope.llm.registerAdapter(['hx-stub'], new Stub()) } })
  const partnerRuntime = await import('../packages/dsh-assistant/dsh/partner-runtime.js')
  await ctx.plugin(partnerRuntime, { root: join(process.env.DSH_PLUGINS_HOME, 'assistant'), codex: NO_CODEX })
  const { registry, conductor, settings } = ctx.get('assistantPartners')
  await ctx.workspaceRegistry.create(projectA, 'hx-项目甲')
  await ctx.workspaceRegistry.create(projectB, 'hx-项目乙')

  const nextEvent = (partnerId, match, ms = 30_000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { stop(); reject(Error('timed out waiting for a partner event')) }, ms)
    const stop = conductor.subscribe(partnerId, event => { if (match(event)) { clearTimeout(timer); stop(); resolve(event) } })
  })
  const waitFor = async (predicate, label, ms = 30_000) => {
    const started = Date.now()
    while (!predicate()) {
      if (Date.now() - started > ms) throw Error(`timed out waiting for ${label}`)
      await new Promise(resolve => setTimeout(resolve, 10))
    }
  }
  const turn = async (partnerId, text) => {
    const ended = nextEvent(partnerId, event => event.type === 'turn-end')
    await conductor.send(partnerId, { text })
    return ended
  }
  const requestsOf = name => requests.filter(record => record.partner === name)
  const canonical = id => registry.session(registry.get(id).canonicalSessionId)
  const timeline = id => registry.messages(registry.get(id).canonicalSessionId)
  // The skill catalog a request offers is the newest catalog message in it.
  const offeredSkills = record => {
    const catalogs = record.messages.filter(message => message.source?.kind === 'skill-catalog')
    return catalogs.at(-1)?.source.entries.map(entry => entry.name) ?? []
  }

  try {
    // AC4: the 能力 group lists the partner's own and the shared skills; a switch changes what the next turn may use.
    const a = settings.create({ name: 'hx-test-设置甲' })
    const ownSkill = join(registry.home(a.id).skills, 'hx-own-skill')
    fs.mkdirSync(ownSkill)
    fs.writeFileSync(join(ownSkill, 'SKILL.md'), '---\nname: hx-own-skill\ndescription: hx 伙伴自己的技能。\n---\nhx-own-skill 正文。\n')
    const listed = await settings.skills(a.id)
    assert.deepEqual(listed.filter(skill => skill.name.startsWith('hx-')).map(skill => [skill.name, skill.origin, skill.enabled]), [['hx-own-skill', 'own', true], ['hx-shared-skill', 'shared', true]])
    await turn(a.id, 'hx-第一轮')
    const firstOffer = offeredSkills(requestsOf('hx-test-设置甲').at(-1))
    assert.ok(firstOffer.includes('hx-own-skill') && firstOffer.includes('hx-shared-skill'), `the first turn offers both skills: ${firstOffer}`)
    const versionBefore = registry.get(a.id).version
    await settings.setSkill(a.id, 'hx-shared-skill', false)
    assert.equal(registry.get(a.id).version, versionBefore + 1, 'a skill switch is a new profile version')
    await turn(a.id, 'hx-关掉共享技能之后')
    const secondOffer = offeredSkills(requestsOf('hx-test-设置甲').at(-1))
    assert.ok(secondOffer.includes('hx-own-skill') && !secondOffer.includes('hx-shared-skill'), `the next turn no longer offers the shared skill: ${secondOffer}`)
    scripts.set('hx-test-设置甲', [() => callChunks('s1', 'skill', { name: 'hx-shared-skill' }), () => textChunks('试过了')])
    await turn(a.id, 'hx-硬要加载关掉的技能')
    const refused = timeline(a.id).filter(row => row.role === 'tool_result').at(-1)
    assert.equal(refused.content.isError, true, `the skill tool refuses a switched-off skill: ${refused.content.text}`)
    await settings.setSkill(a.id, 'hx-own-skill', false)
    await settings.setSkill(a.id, 'hx-shared-skill', true)
    await turn(a.id, 'hx-再换一次技能')
    const thirdOffer = offeredSkills(requestsOf('hx-test-设置甲').at(-1))
    assert.ok(!thirdOffer.includes('hx-own-skill') && thirdOffer.includes('hx-shared-skill'), `own skill off, shared back on: ${thirdOffer}`)

    // AC5: one sentence changed in 性格: SOUL.md has it, one version more, the next turn reads it, the canonical session stays.
    const canonicalA = canonical(a.id).id
    const nativeA = canonical(a.id).engineSessionId
    const v = registry.get(a.id).version
    settings.update(a.id, { soul: 'hx-性格：说话温和，先问清楚再动手。' }, v)
    assert.equal(fs.readFileSync(join(registry.home(a.id).root, 'SOUL.md'), 'utf8'), 'hx-性格：说话温和，先问清楚再动手。')
    assert.equal(registry.get(a.id).version, v + 1)
    await turn(a.id, 'hx-改了性格之后')
    assert.ok(requestsOf('hx-test-设置甲').at(-1).system.includes('hx-性格：说话温和，先问清楚再动手。'))
    assert.deepEqual([canonical(a.id).id, canonical(a.id).engineSessionId], [canonicalA, nativeA])

    // AC7: the model selector lists DSH routes; the chosen model answers the next turn on the same sessions.
    const model = await settings.model(a.id)
    assert.deepEqual(model.catalog.sources.find(source => source.id === 'hx-stub').models.map(row => row.id), ['hx-stub-model', 'hx-stub-alt'])
    assert.ok(model.workModes.some(mode => mode.id === 'standard') && !model.workModes.some(mode => mode.id === 'assistant'))
    assert.equal(requestsOf('hx-test-设置甲').at(-1).model, 'hx-stub-model')
    await settings.setModel(a.id, { provider: 'hx-stub', model: 'hx-stub-alt', reasoningEffort: 'high' })
    await assert.rejects(settings.setModel(a.id, { provider: 'hx-stub', model: 'hx-not-listed' }), /当前不可用/)
    await assert.rejects(settings.setModel(a.id, { provider: 'hx-stub', model: 'hx-stub-model', reasoningEffort: 'high' }), /思考档位/)
    await turn(a.id, 'hx-换了模型之后')
    const routed = requestsOf('hx-test-设置甲').at(-1)
    assert.deepEqual([routed.model, routed.effort], ['hx-stub-alt', 'high'], 'the next request goes to the chosen model and effort')
    assert.equal(timeline(a.id).filter(row => row.role === 'assistant').at(-1).content.text, '模型 hx-stub-alt 收到')
    assert.equal(timeline(a.id).filter(row => row.role === 'assistant').at(-1).model, 'hx-stub-alt')
    assert.deepEqual([canonical(a.id).id, canonical(a.id).engineSessionId], [canonicalA, nativeA], 'a new model keeps both sessions')
    assert.deepEqual(registry.capabilities(a.id).models, [{ engine: 'dsh', preset: 'standard', provider: 'hx-stub', model: 'hx-stub-alt', reasoningEffort: 'high' }])

    // AC7: a new work mode: a new native session composed with it, a divider holding the handoff, the next turn carrying it.
    const otherMode = model.workModes.find(mode => mode.id !== 'standard')
    assert.ok(otherMode, `another work mode exists: ${JSON.stringify(model.workModes)}`)
    await settings.setWorkMode(a.id, otherMode.id)
    const switched = canonical(a.id)
    assert.equal(switched.id, canonicalA)
    assert.notEqual(switched.engineSessionId, nativeA, 'a new work mode runs on a new native session')
    assert.equal(switched.route.preset, otherMode.id)
    const divider = timeline(a.id).at(-1)
    assert.deepEqual([divider.role, divider.content.reason], ['agent_switch', 'preset-change'])
    const agent = ctx.agents.get(switched.engineSessionId)
    assert.equal(ctx.sessionProjections.stateOf(agent.session, 'agentPreset'), otherMode.id, 'the native session is composed with the new work mode')
    assert.ok(registry.sessions(a.id).some(row => row.role === 'history' && row.engineSessionId === nativeA), 'the old native session is kept as history')
    await turn(a.id, 'hx-换了工作方式之后')
    const afterSwitch = requestsOf('hx-test-设置甲').at(-1)
    assert.ok(afterSwitch.input.includes('hx-换了模型之后'), 'the first turn on the new native session carries the handoff')
    assert.equal(afterSwitch.model, 'hx-stub-alt', 'the chosen model stays across the work mode change')

    // AC8: linked projects are written to workbench.json, listed in the model input with name and path, and readable;
    // the default working directory stays workspace/ and an unlinked project never appears.
    const b = settings.create({ name: 'hx-test-设置乙' })
    const projects = settings.projects(b.id).filter(project => project.name.startsWith('hx-项目'))
    assert.deepEqual(projects.map(project => [project.name, project.linked]), [['hx-项目乙', false], ['hx-项目甲', false]])
    const realA = fs.realpathSync(projectA)
    const linkedPath = settings.projects(b.id).find(project => project.name === 'hx-项目甲').path
    settings.setProject(b.id, linkedPath, true)
    const workbench = JSON.parse(fs.readFileSync(join(registry.home(b.id).root, 'workbench.json'), 'utf8'))
    assert.deepEqual(workbench.directories.map(row => [row.name, row.path]), [['hx-项目甲', linkedPath]])
    scripts.set('hx-test-设置乙', [() => callChunks('p1', 'project_read', { project: 'hx-项目甲', path: 'README.md' }), () => textChunks('读完了')])
    await turn(b.id, 'hx-看看关联项目')
    const withProject = requestsOf('hx-test-设置乙')[0]
    assert.ok(withProject.system.includes(`hx-项目甲：${linkedPath}`), 'the linked project is named with its path in the model input')
    assert.ok(!withProject.input.includes('hx-项目乙'), 'an unlinked project never appears')
    const read = timeline(b.id).find(row => row.role === 'tool_result')
    assert.ok(read.content.text.includes(PROJECT_MARKER) && !read.content.isError, read.content.text)
    assert.equal(ctx.agents.get(canonical(b.id).engineSessionId).session.header.cwd, registry.home(b.id).workspace, 'the working directory stays the partner workspace')
    assert.ok(realA.length > 0)
    scripts.set('hx-test-设置乙', [() => callChunks('p2', 'project_read', { project: 'hx-项目甲', path: '../hx-project-b' }), () => textChunks('越界了')])
    await turn(b.id, 'hx-越界读取')
    assert.equal(timeline(b.id).filter(row => row.role === 'tool_result').at(-1).content.isError, true, 'a path out of the project is refused')
    settings.setProject(b.id, linkedPath, false)
    await turn(b.id, 'hx-取消关联之后')
    assert.ok(!requestsOf('hx-test-设置乙').at(-1).system.includes('hx-项目甲'), 'an unlinked project leaves the model input')

    // AC9: context compaction (/compact) is DSH's own compaction between turns: refused while a turn runs; then the
    // model summarizes in place on the same native session, the timeline, memory and files are kept, a held input
    // stays held, and the next turn runs on the compacted session without a handoff.
    registry.memory(b.id).write({ type: 'user', name: 'tea', title: 'hx-喜欢喝茶', body: '用户喜欢喝茶。' })
    fs.writeFileSync(join(registry.home(b.id).workspace, 'hx-note.txt'), 'hx 工作区文件')
    const memoryDigest = () => createHash('md5').update(fs.readFileSync(join(registry.home(b.id).root, 'memories', 'user_tea.md'))).digest('hex')
    const digest = memoryDigest()
    const nativeB = canonical(b.id).engineSessionId
    scripts.set('hx-test-设置乙', [record => new Promise((_resolve, reject) => record.signal.addEventListener('abort', () => reject(record.signal.reason), { once: true }))])
    const stopped = nextEvent(b.id, event => event.type === 'turn-end')
    const before = requestsOf('hx-test-设置乙').length
    await conductor.send(b.id, { text: 'hx-压缩前在跑的一轮' })
    await waitFor(() => requestsOf('hx-test-设置乙').length > before, 'the running request')
    await conductor.send(b.id, { text: 'hx-压缩前排队的一条' })
    await assert.rejects(conductor.compact(b.id), error => error.code === 'busy')
    await conductor.interrupt(b.id)
    assert.equal((await stopped).outcome, 'interrupted', 'the running turn was stopped')
    await waitFor(() => !conductor.activity(b.id).running, 'the stopped turn settled')
    const rowsBefore = timeline(b.id).length
    const requestsBefore = requests.length
    const statuses = []
    const stopWatching = conductor.subscribe(b.id, event => { if (event.type === 'status') statuses.push(event.running) })
    assert.deepEqual(await conductor.compact(b.id), { compacted: true })
    stopWatching()
    assert.deepEqual(statuses, [true, false], 'the chat sees the compaction run')
    assert.equal(canonical(b.id).engineSessionId, nativeB, 'the native session stays')
    assert.ok(requests.length > requestsBefore, 'the model wrote the summary')
    assert.ok(ctx.agents.get(nativeB).session.snapshotEvents().some(event => event.type === 'compaction/summary'), 'dsh-compaction replaced the older history')
    assert.deepEqual(timeline(b.id).slice(rowsBefore).map(row => [row.role, row.content.kind]), [['notice', 'compacted']], 'the timeline keeps everything and notes the compaction')
    assert.equal(memoryDigest(), digest)
    assert.equal(fs.readFileSync(join(registry.home(b.id).workspace, 'hx-note.txt'), 'utf8'), 'hx 工作区文件')
    assert.deepEqual([conductor.queue(b.id).paused, conductor.queue(b.id).inputs.map(input => input.content.text)], [true, ['hx-压缩前排队的一条']], 'the queued input waits, paused')
    const resumed = nextEvent(b.id, event => event.type === 'turn-end')
    const beforeResume = requestsOf('hx-test-设置乙').length
    await conductor.resumeQueue(b.id)
    assert.equal((await resumed).outcome, 'completed')
    const firstAfterCompaction = requestsOf('hx-test-设置乙')[beforeResume]
    assert.ok(firstAfterCompaction.input.includes('hx-压缩前排队的一条'))
    assert.ok(!firstAfterCompaction.messages.some(message => message.source?.kind === 'plugin:@dsh-plugins/dsh-assistant/handoff'), 'no handoff: the session itself was compacted')
    assert.equal(canonical(b.id).engineSessionId, nativeB)
    // Stopping a compaction cancels it like a stopped turn: a note in the timeline, not an error.
    scripts.set('hx-test-设置乙', [record => new Promise((_resolve, reject) => record.signal.addEventListener('abort', () => reject(record.signal.reason), { once: true }))])
    const summaryAsked = requests.length
    const rowsBeforeStop = timeline(b.id).length
    const compacting = conductor.compact(b.id)
    await waitFor(() => requests.length > summaryAsked, 'the summary request')
    assert.equal(conductor.activity(b.id).running, true, 'a compaction runs like a turn')
    assert.deepEqual(await conductor.interrupt(b.id), { interrupted: true })
    assert.deepEqual(await compacting, { compacted: false })
    assert.deepEqual(timeline(b.id).slice(rowsBeforeStop).map(row => [row.role, row.content.kind]), [['notice', 'interrupted']])
    assert.equal(canonical(b.id).engineSessionId, nativeB)
    await conductor.resumeQueue(b.id)

    // AC10: pause refuses sending, resume allows it; hidden and pinned partners; deleting keeps the native session.
    await settings.setPaused(b.id, true)
    await assert.rejects(conductor.send(b.id, { text: 'hx-暂停中' }), /已暂停/)
    await settings.setPaused(b.id, false)
    assert.equal((await turn(b.id, 'hx-恢复之后')).outcome, 'completed')
    settings.setHidden(b.id, true)
    assert.ok(!registry.list().some(partner => partner.id === b.id) && registry.hidden().some(partner => partner.id === b.id))
    settings.setHidden(b.id, false)
    settings.setPinned(b.id, true)
    assert.equal(registry.list()[0].id, b.id, 'a pinned partner comes first')
    const nativeIds = registry.sessions(b.id).map(row => row.engineSessionId).filter(Boolean)
    await settings.remove(b.id)
    assert.throws(() => registry.get(b.id), /不存在/)
    assert.equal(fs.existsSync(join(process.env.DSH_PLUGINS_HOME, 'assistant/partners', b.id)), false)
    for (const id of nativeIds) assert.notEqual(await ctx.sessionPersistence.stat(id), undefined, `the native session ${id} stays`)
  } finally {
    await app.stop?.()
  }
  process.exit(0)
}
