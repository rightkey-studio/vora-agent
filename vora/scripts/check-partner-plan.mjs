import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { agyProgram, alive, opencodeProgram, programLog, stubProgram, until } from './program-stub.mjs'

// Plan mode on each official program, against its scripted stand-in: a turn
// that plans runs in the program's own plan mode and asks whatever the user
// allowed elsewhere, its plan is one row of the timeline and one file, and the
// turn after the user let it go ahead runs in the ordinary mode with the plan.
const isolation = createCheckEnvironment('check-partner-plan')
const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
const { PartnerSettings } = await import('../packages/partners/core/engine/settings.js')
const { AntigravityEngine } = await import('../packages/partners/core/antigravity/engine.js')
const { CodexEngine, CODEX_THREAD_POLICIES } = await import('../packages/partners/core/codex/engine.js')
const { OpencodeEngine } = await import('../packages/partners/core/opencode/engine.js')

const logOf = name => { const path = join(isolation.root, `${name}.log`); return { path, ...programLog(path) } }
const last = list => list.at(-1)
const wordsOf = params => (params.prompt ?? params.input).map(block => block.text ?? block.type).join('\n')

const programs = {
  codex() {
    const log = logOf('codex')
    const engine = new CodexEngine({ binaryPath: stubProgram(isolation.root, 'codex', 'codex-app-server-stub.mjs'), env: { ...process.env, CODEX_STUB_MODE: 'ready', CODEX_STUB_LOG: log.path } })
    const turns = () => log.requests('turn/start')
    return {
      engine, log, route: { provider: 'codex', model: 'gpt-5.5-codex' }, turns,
      planned() {
        assert.equal(last(turns()).collaborationMode.mode, 'plan')
        assert.equal(last(turns()).collaborationMode.settings.model, 'gpt-5.5-codex')
        const { sandbox, approvalPolicy } = last([...log.requests('thread/start'), ...log.requests('thread/resume')])
        assert.deepEqual([sandbox, approvalPolicy], ['read-only', 'on-request'])
      },
      worked() {
        assert.equal(last(turns()).collaborationMode.mode, 'default')
        const { sandbox, approvalPolicy } = last(log.requests('thread/resume'))
        assert.deepEqual({ sandbox, approvalPolicy }, CODEX_THREAD_POLICIES.full, 'the thread is loaded again with the policy of its permission mode')
        assert.equal(last(turns()).sandboxPolicy, undefined)
      },
    }
  },
  antigravity() {
    const log = logOf('agy')
    const engine = new AntigravityEngine({ binaryPath: agyProgram(isolation.root), dataDir: join(isolation.root, 'agy-data'), home: isolation.root, env: { ...process.env, AGY_STUB_LOG: log.path }, timeouts: { control: 700, linger: 100 } })
    const modes = () => log.requests('session/set_mode').map(params => params.modeId)
    return {
      engine, log, route: { provider: 'antigravity', model: 'gemini-4-neon' }, turns: () => log.requests('session/prompt'),
      planned() { assert.equal(last(modes()), 'plan'); assert.match(wordsOf(last(log.requests('session/prompt'))), /计划模式[\s\S]*implementation_plan\.md/) },
      worked() { assert.equal(last(modes()), 'accept-edits'); assert.doesNotMatch(wordsOf(last(log.requests('session/prompt'))), /现在是计划模式/) },
    }
  },
  opencode() {
    const log = logOf('opencode')
    const home = join(isolation.root, 'oc-home')
    mkdirSync(home)
    writeFileSync(join(home, 'account'), '')
    const engine = new OpencodeEngine({ binaryPath: opencodeProgram(isolation.root), dataDir: join(isolation.root, 'oc-data'), env: { ...process.env, OC_STUB_LOG: log.path, OC_STUB_HOME: home }, timeouts: { control: 700 } })
    const modes = () => log.requests('session/set_config_option').filter(params => params.configId === 'mode').map(params => params.value)
    const opened = () => [...log.requests('session/new'), ...log.requests('session/resume')].length
    let openedForPlans = 0
    return {
      engine, log, route: { provider: 'opencode', model: 'team/glm-6' }, turns: () => log.requests('session/prompt'),
      planned() { assert.equal(last(modes()), 'plan'); assert.match(wordsOf(last(log.requests('session/prompt'))), /vora_partner_present_plan/); openedForPlans = opened() },
      worked() { assert.equal(last(modes()), 'build'); assert.equal(opened(), openedForPlans, 'leaving plan mode opens no process') },
    }
  },
}

async function check(name, create) {
  const program = create()
  const { engine, log, route, turns } = program
  const registry = new PartnerRegistry(join(isolation.pluginsHome, name))
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({}), report: () => {} })
  const memory = { read: () => ({}), noteModel() {}, notePermission() {} }
  const settings = new PartnerSettings({ registry, conductor, picks: memory, defaultChoice: memory, lastChoice: memory })
  try {
    const { id } = registry.createTask({ kind: 'dialogue', route: { engine: engine.id, ...route, permission: 'full' } })
    const ends = []
    conductor.subscribe(id, event => { if (event.type === 'turn-end') ends.push(event) })
    const pending = () => conductor.pendingInteractions(id)
    const turn = async (run, during) => {
      const [count, rows] = [ends.length, registry.messages(id).length]
      await run()
      await during?.()
      await until(() => ends.length > count, `${name}: the turn's end`)
      await until(() => !conductor.activity(id).running, `${name}: idle`)
      assert.equal(last(ends).outcome, 'completed', `${name}: ${JSON.stringify(last(ends))}`)
      return registry.messages(id).slice(rows)
    }
    const say = (text, during) => turn(() => conductor.send(id, { text }), during)

    await say('你好')
    await settings.setPlan(id, true)
    const rows = await say('[plan] 加英文问候')
    program.planned()
    const roles = rows.map(row => row.role).filter(role => role !== 'notice')
    assert.deepEqual(roles, name === 'codex' ? ['user', 'plan'] : ['user', 'assistant', 'plan'], `${name}: the plan ends the turn, and how it was handed over does not show`)
    const plan = last(rows)
    assert.deepEqual([plan.content.title, plan.content.summary], ['加英文问候', '加一个函数。'])
    assert.equal(readFileSync(plan.content.path, 'utf8'), `${plan.content.text}\n`)

    // Whatever the user allows elsewhere, a turn that plans asks.
    if (name !== 'codex') {
      await say('[run] 试试', async () => {
        await until(() => pending().length === 1, `${name}: the approval`)
        conductor.respond(id, pending()[0].id, { decision: 'reject' })
      })
    }
    assert.equal(registry.openPlan(id).id, plan.id, `${name}: talking about a plan makes no other`)

    const again = last(await say('[plan] 再加测试'))
    assert.equal(again.role, 'plan')
    assert.equal(again.content.path, plan.content.path)

    const worked = await turn(() => conductor.startPlan(id, again.id))
    program.worked()
    assert.match(wordsOf(last(turns())), /用户批准了下面的计划[\s\S]*# 加英文问候/)
    assert.deepEqual(worked[0].content, { kind: 'plan-approved', planId: again.id })
    if (name !== 'codex') await say('[run] 执行')
    assert.equal(pending().length, 0)
    console.log(`${name}: plan mode ok`)
  } finally {
    await conductor.close()
    await engine.shutdown?.()
    await engine.close?.()
    registry.close()
    for (const spawned of log.spawned()) await until(() => !alive(spawned.pid ?? spawned), `${name} to exit`)
  }
}

try {
  const results = await Promise.allSettled(Object.entries(programs).map(([name, create]) => check(name, create)))
  const failures = results.filter(result => result.status === 'rejected').map(result => result.reason)
  if (failures.length) throw new AggregateError(failures, failures.map(error => error.stack).join('\n\n'))
  console.log('check-partner-plan: ok')
} finally {
  isolation.remove()
}
