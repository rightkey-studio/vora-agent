import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startFixture, restartFixture } from './desktop/fixture.mjs'
import { desktopRuntimeOf } from './desktop/runtime.mjs'

// Every Desktop launch finds Vora's canonical session persisted but without a live Agent.
// Two Host processes share one temporary home so the second boot resumes her native session from disk.
// `--gate` takes whatever release the application ships (scripts/upgrade-gate.mjs).
const gate = process.argv.includes('--gate')
const [app, phase, home] = process.argv.slice(2).filter(arg => arg !== '--gate')
const fixture = gate ? { version: null } : {}
const script = fileURLToPath(import.meta.url)

async function withEva(application, run) {
  try {
    const ctx = application.ctx
    const sessionIds = async () => (await ctx.sessionController.list()).items.map(row => row.sessionId).sort()
    await run({ ctx, main: ctx.get('assistantMain'), sessionIds })
  } finally { await application.shutdown.shutdown(0) }
}

if (phase === 'seed') {
  await withEva(await startFixture(app, home, 19393, { ...fixture, plugins: ['@dsh-plugins/dsh-assistant'] }), async ({ ctx, main, sessionIds }) => {
    const binding = await main.resolveExisting(), agent = binding.agent
    agent.step = async decision => {
      for (const row of decision.messages) agent.session.append('user/message', row, { surfaceOp: 'append' })
      return { kind: 'completed' }
    }
    agent.followup({ id: 'before-restart', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'before restart' }] })
    await agent.whenIdle()
    assert.ok(agent.session.snapshotEvents().some(event => event.type === 'turn/start'), 'Vora\'s native session must have started a turn')
    await ctx.sessions.flush(agent.session)
    fs.writeFileSync(join(home, 'seed.json'), JSON.stringify({ sessionId: binding.sessionId, canonicalSessionId: binding.canonicalSessionId, generation: binding.generation, sessions: await sessionIds() }))
  })
} else if (phase === 'resume') {
  const seed = JSON.parse(fs.readFileSync(join(home, 'seed.json'), 'utf8'))
  await withEva(await restartFixture(app, home, fixture), async ({ ctx, main, sessionIds }) => {
    assert.equal(ctx.agents.get(seed.sessionId), undefined, 'a relaunched Host starts without Vora\'s Agent')
    const resumed = await main.resolveExisting()
    assert.equal(resumed.canonicalSessionId, seed.canonicalSessionId)
    assert.equal(resumed.sessionId, seed.sessionId, 'the same native session is resumed, not rebuilt')
    assert.equal(resumed.generation, seed.generation)
    assert.equal(resumed.agent, ctx.agents.get(seed.sessionId))
    assert.ok(resumed.agent.session.snapshotEvents().some(event => event.type === 'user/message' && event.data.id === 'before-restart'))
    assert.deepEqual(await sessionIds(), seed.sessions, 'resuming Vora must not mint sessions')
    fs.writeFileSync(join(home, 'resumed'), '')
  })
} else {
  const root = await mkdtemp(join(tmpdir(), 'dsh-desktop-resume-'))
  try {
    for (const step of ['seed', 'resume']) {
      const child = spawnSync(process.execPath, [script, app, step, root, ...(gate ? ['--gate'] : [])], { stdio: 'inherit', env: process.env })
      assert.equal(child.status, 0, `${step} phase failed`)
    }
    assert.ok(fs.existsSync(join(root, 'resumed')), 'resume phase did not reach its assertions')
    console.log(`Desktop ${desktopRuntimeOf(app).version} Vora: relaunch resumes her canonical session on the same native session without minting sessions`)
  } finally { fs.rmSync(root, { recursive: true, force: true }) }
}
