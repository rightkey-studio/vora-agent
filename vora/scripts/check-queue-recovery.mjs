import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { hash, patchedText } from './patch-content.mjs'
import { queueManifest, queueManifests } from './patch-dsh-queue.mjs'
import { DSH_VERSION, requireDSH } from './dsh-runtime.mjs'
import { createSessionInbox, disposeAgentFixtures } from './dsh-agent-fixture.mjs'

// The source patch D-091 keeps for ordinary project sessions, checked against
// the package the runtime ships and on the official driver with only the
// patched method swapped in. Nothing is written to the runtime. Partner
// sessions do not depend on it (check-partner-queue.mjs).
assert.deepEqual(queueManifests.map(row => row.dshVersion).sort(), ['0.1.5-rc.2', '0.2.1-rc.3'], 'one manifest per supported DSH version')
const manifest = queueManifest(DSH_VERSION)
const [file] = manifest.files
const source = readFileSync(join(dirname(dirname(requireDSH.resolve('@deepseek-ai/dsh-agent-loop'))), file.path), 'utf8')
// The runtime may carry the patch already (it was applied on purpose); the official text is recovered either way.
// Anything else is a runtime changed in place, on which no check here proves anything about the official packages.
if (![file.beforeSha256, file.afterSha256].includes(hash(source))) throw Error(`检查环境的 dsh-agent-loop 既不是官方 ${DSH_VERSION} 文件，也不是这份补丁的结果（sha256 ${hash(source)}）；请在官方运行时上检查（KB-230）`)
const official = patchedText(source, file, true)
assert.equal(hash(official), file.beforeSha256)
const patched = patchedText(official, file)
assert.equal(patchedText(patched, file), patched, 'applying it twice changes nothing')
assert.throws(() => patchedText(`${official}\n// an unknown local change`, file), /不一致/, 'an unknown package is refused, not patched')
assert.equal(patched.split('machine.cancel({ kind: "disposed" }, { keepInbox: true });').length, 2, 'a Host stop keeps the queued inputs')
assert.equal(official.split('machine.cancel({ kind: "disposed" });').length, 2, 'the official teardown discards them')
const parsed = mkdtempSync(join(tmpdir(), 'dsh-queue-patch-'))
try {
  writeFileSync(join(parsed, 'index.mjs'), patched)
  execFileSync(process.execPath, ['--check', join(parsed, 'index.mjs')])
} finally { rmSync(parsed, { recursive: true, force: true }) }

const methodOf = (text, name, next) => {
  const start = text.indexOf(`\n\tasync ${name}() {`), end = text.indexOf(`\n\t${next}`, start)
  assert.ok(start > 0 && end > start, `${name} in the driver source`)
  return text.slice(start, end)
}
// The official driver with its `kick` taken from `text`; model steps fail for inputs that say so.
let serial = 0
// `wait` runs while the patched driver waits before the next input.
async function driver(text, inputs, wait = () => {}) {
  const waits = []
  const { session, inbox, nativeAgent: agent } = await createSessionInbox(`queue-recovery-${++serial}`)
  const kick = runInNewContext(`(class {${methodOf(text, 'kick', 'async preStep(')}})`, { queueDelay: async (ms, _value, { signal }) => { waits.push(ms); wait(agent); signal.throwIfAborted() } }).prototype.kick
  for (const id of inputs) inbox.append('next-turn', { id, role: 'user', content: [{ type: 'text', text: id }] })
  Object.assign(agent, {
    kick,
    phase: { kind: 'running', turn: 0, step: 0, abort: new AbortController(), wakeRequested: false },
    dispatch: { emit() {}, async serial() {} },
    async preStep(target, { turn }) { return { kind: 'enter', messages: inbox.claim(target, turn), assembly: {} } },
    async step(decision) {
      for (const message of decision.messages) session.append('user/message', message, { surfaceOp: 'append' })
      if (decision.messages.some(message => message.id.startsWith('fail'))) throw Error('model 503')
      return { kind: 'completed' }
    },
  })
  await agent.kick()
  const events = session.snapshotEvents()
  return {
    agent, waits,
    admitted: events.filter(event => event.type === 'user/message').map(event => event.data.id),
    ends: events.filter(event => event.type === 'turn/end').map(event => event.data.reason.kind),
    pending: inbox.nextTurn.map(message => message.id),
  }
}

try {
  const before = await driver(official, ['fail-1', 'next'])
  assert.deepEqual([before.admitted, before.ends, before.pending], [['fail-1'], ['error'], ['next']], 'officially the input after a failed turn waits for the next prompt')
  const after = await driver(patched, ['fail-1', 'next'])
  assert.deepEqual([after.admitted, after.ends, after.pending, after.waits], [['fail-1', 'next'], ['error', 'completed'], [], [1000]], 'patched, the next input goes once, after a second')
  assert.equal(after.agent.status, 'idle')
  const outage = await driver(patched, ['fail-1', 'fail-2', 'fail-3', 'later'])
  assert.deepEqual([outage.admitted, outage.pending, outage.waits], [['fail-1', 'fail-2', 'fail-3'], ['later'], [1000, 2000]], 'the third failure in a row stops; what waits stays queued')
  const reset = await driver(patched, ['fail-1', 'ok', 'fail-2', 'fail-3', 'last'])
  assert.deepEqual([reset.admitted, reset.pending], [['fail-1', 'ok', 'fail-2', 'fail-3', 'last'], []], 'a success resets the count')
  const stopped = await driver(patched, ['fail-1', 'next'], agent => agent.phase.abort.abort({ kind: 'user' }))
  assert.deepEqual([stopped.admitted, stopped.pending, stopped.agent.status], [['fail-1'], ['next'], 'idle'], 'a stop during the wait takes nothing more')
  const removed = await driver(patched, ['fail-1', 'next'], agent => agent.inbox.remove('next'))
  assert.deepEqual([removed.admitted, removed.ends], [['fail-1'], ['error']], 'an input deleted during the wait is not run')

  // The teardown change, on the official driver's own cancel.
  const kept = await createSessionInbox(`queue-recovery-${++serial}`)
  kept.inbox.append('next-turn', { id: 'survives-restart', role: 'user', content: [{ type: 'text', text: 'queued at shutdown' }] })
  kept.nativeAgent.cancel({ kind: 'disposed' }, { keepInbox: true })
  assert.deepEqual(kept.inbox.nextTurn.map(message => message.id), ['survives-restart'])
  kept.nativeAgent.cancel({ kind: 'disposed' })
  assert.deepEqual(kept.inbox.nextTurn, [])
  assert.equal(kept.session.snapshotEvents().filter(event => event.type === 'agent/inbox/spliced').at(-1).data.outcome, 'canceled', 'the official teardown records a cancellation, the same as a user deleting it')
  console.log(`queue recovery passed (DSH ${DSH_VERSION}): the kept patch matches the official dsh-agent-loop of this runtime and parses, refuses an unknown package, and on the official driver lets the input after a failed turn go (officially it waits), stops at the third failure in a row, on a stop and on a deletion during the wait, and keeps queued inputs through a Host stop`)
} finally { await disposeAgentFixtures() }
