import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Desktop, batchEntry, nativeEnvironment, sessionHome } from '../packages/dsh-agent-desktop/dsh/desktop.js'
import { ACCESSIBILITY_SETTINGS, DesktopPermissions } from '../packages/dsh-agent-desktop/dsh/permissions.js'
import { createTools } from '../packages/dsh-agent-desktop/dsh/index.js'

const root = await mkdtemp(join(tmpdir(), 'dsh-agent-desktop-check-'))
const native = new Desktop({ root: join(root, 'native') })
let spawns = 0
const blocked = new Desktop({ root, spawnProcess() { spawns++; throw Error('forbidden dispatch') } })
try {
  for (const command of ['screenshot', 'press', 'key-down', 'key-up', 'hover', 'drag', 'mouse-move', 'mouse-click', 'mouse-down', 'mouse-up', 'mouse-wheel', 'double-click', 'triple-click', 'clipboard-get', 'clipboard-set', 'clipboard-clear', 'session', 'trace', 'cursor-overlay', 'batch', 'list-notifications', 'dismiss-notification', 'notification-action', 'close']) {
    assert.throws(() => blocked.command({ command, args: {} }, 'session-a'))
  }
  for (const key of ['headed', 'xy', 'session', 'agent_id', 'home', 'out', 'output', 'output_path', 'screenshot', 'screenshots', 'trace', 'cursor', 'cdp', 'cwd', 'env', 'args', 'notification']) {
    assert.throws(() => blocked.command({ command: 'snapshot', args: { [key]: false } }, 'session-a'), undefined, key)
  }
  for (const args of [{ request: true }, { request: false }, { request: null }]) assert.throws(() => blocked.command({ command: 'permissions', args }, 'session-a'))
  for (const input of [null, [], { command: 'version', session: 'other' }, { command: 'version', args: [] }]) assert.throws(() => blocked.command(input, 'session-a'))
  assert.throws(() => blocked.command({ command: 'version' }, undefined))
  assert.equal(spawns, 0, 'rejected capabilities cannot even start version discovery')
  const inherited = { PATH: '/usr/bin', AGENT_DESKTOP_HOME: '/foreign', AGENT_DESKTOP_SESSION: 'foreign', AGENT_DESKTOP_INTERNAL_HOST_CLIENT: '1', AGENT_DESKTOP_MACOS_HELPER_PATH: '/foreign/helper', AGENT_DESKTOP_PERMISSION_HELPER: '1', AGENT_DESKTOP_BINARY_PATH: '/foreign/bin' }
  assert.deepEqual(nativeEnvironment('/owned', '/installed/helper', inherited), { PATH: '/usr/bin', AGENT_DESKTOP_HOME: '/owned', AGENT_DESKTOP_MACOS_HELPER_PATH: '/installed/helper' })
  assert.equal(inherited.AGENT_DESKTOP_SESSION, 'foreign')
  assert.notEqual(sessionHome('session-a', root), sessionHome('session-b', root))
  assert.equal(sessionHome('session-a', root), sessionHome('session-a', root))

  const version = batchEntry(await native.command({ command: 'version' }, 'session-a'))
  assert.equal(version.data.version, '0.9.4')
  const invalid = await native.command({ command: 'snapshot', args: { unknown_option: true } }, 'session-a')
  assert.equal(invalid.ok, false); assert.equal(invalid.error.code, 'INVALID_ARGS')
  assert.equal(invalid.error.disposition.delivery, 'not_delivered')
  const badType = await native.command({ command: 'type', args: { ref_id: 5, text: 'hello' } }, 'session-a')
  assert.equal(badType.error.code, 'INVALID_ARGS', 'the official parser owns command field types')
  const permissions = batchEntry(await native.permissions())
  assert.equal(permissions.ok, true); assert.ok(['granted', 'denied', 'unknown'].includes(permissions.data.accessibility.state))
  for (const topic of ['overview', 'observation', 'interaction', 'system', 'workflows', 'macos']) {
    const help = await native.help(topic)
    assert.equal(help.upstream, 'agent-desktop@0.9.4'); assert.ok(help.content.length > 100)
  }
  assert.throws(() => native.help('../../private'))

  // Only substitute the OS process boundary; exercise the real queue, environment,
  // byte decoding, deadline cancellation and process-group cleanup.
  const script = join(root, 'native-boundary.mjs')
  await writeFile(script, `import { writeFileSync } from 'node:fs';
    const args=process.argv.slice(2);
    if(args[0]==='--version') {console.log('agent-desktop 0.9.4'); process.exit(0)}
    const command=JSON.parse(args[1])[0];
    writeFileSync('started.json',JSON.stringify({pid:process.pid,command,home:process.env.AGENT_DESKTOP_HOME}));
    if(command.command==='wait') {setInterval(()=>{},1000)}
    else {const data=JSON.stringify({ok:true,command:command.command,data:{label:'中文🎵',disposition:{delivery:'delivered',verification:'not_verified'},home:process.env.AGENT_DESKTOP_HOME}}); const bytes=Buffer.from(data); for(const byte of bytes) process.stdout.write(Buffer.from([byte]))}
  `)
  let calls = 0
  const simulated = new Desktop({ root: join(root, 'simulated'), runtime: async () => ({ binary: process.execPath, helper: process.execPath }), spawnProcess(binary, args, options) { calls++; return spawn(binary, [script, ...args], options) } })
  try {
    const received = await simulated.command({ command: 'click', args: { ref_id: '@tree:e1' } }, 'session-a')
    assert.equal(received.data.label, '中文🎵'); assert.equal(received.data.disposition.verification, 'not_verified')
    const other = await simulated.command({ command: 'version' }, 'session-b')
    assert.notEqual(other.data.home, received.data.home)
    let observed
    const tools = createTools(simulated, { observe: async value => { observed = value } })
    const result = await tools[0].execute({ command: 'click', args: { ref_id: '@tree:e1' } }, { agent: { id: 'session-a' }, signal: new AbortController().signal })
    assert.equal(result, observed, 'the canonical receipt is not rewritten into business success')
    const controller = new AbortController()
    const pending = simulated.command({ command: 'wait', args: { ms: 60000 } }, 'session-a', controller.signal)
    const rejection = assert.rejects(pending, /cancel fixture/)
    let started
    for (let tries = 0; tries < 100; tries++) {
      try { started = JSON.parse(await readFile(join(sessionHome('session-a', simulated.root), 'started.json'), 'utf8')) } catch {}
      if (started?.command.command === 'wait') break
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    assert.equal(started.command.command, 'wait')
    const queued = simulated.command({ command: 'version' }, 'session-b')
    controller.abort(Error('cancel fixture')); await rejection
    assert.throws(() => process.kill(started.pid, 0), /ESRCH/, 'cancellation settles after the owned child exits')
    assert.equal((await queued).ok, true, 'queue recovers after a canceled invocation')
    const deadline = AbortSignal.timeout(100)
    await assert.rejects(simulated.command({ command: 'wait', args: { ms: 60000 } }, 'session-a', deadline), /timeout|aborted/i)
    const unloading = simulated.command({ command: 'wait', args: { ms: 60000 } }, 'session-b')
    const unloaded = assert.rejects(unloading)
    let unloadingPid
    for (let tries = 0; tries < 100; tries++) {
      try { const value = JSON.parse(await readFile(join(sessionHome('session-b', simulated.root), 'started.json'), 'utf8')); if (value.command.command === 'wait') { unloadingPid = value.pid; break } } catch {}
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    assert.ok(unloadingPid)
    await simulated.dispose(); await unloaded
    assert.throws(() => process.kill(unloadingPid, 0), /ESRCH/, 'unload settles after the owned process exits')
    const count = calls
    await assert.rejects(simulated.command({ command: 'version' }, 'session-b'))
    assert.equal(calls, count, 'disposed plugins cannot dispatch late work')
  } finally { simulated.dispose() }

  let granted = false, checks = 0, opens = 0
  const report = () => ({ ok: true, data: { results: [{ ok: true, data: { accessibility: { state: granted ? 'granted' : 'denied' } } }] } })
  const guide = new DesktopPermissions({ permissions: async () => { checks++; return report() } }, { supported: true, openSettings: async () => { opens++ } })
  try {
    assert.equal(checks, 0); assert.equal(opens, 0); assert.equal(guide.snapshot().visible, false)
    await guide.observe({ ok: false, error: { code: 'STALE_REF' } }); assert.equal(checks, 0)
    await guide.observe({ ok: false, error: { code: 'PERM_DENIED' } })
    assert.equal(guide.snapshot().visible, true); assert.equal(opens, 0)
    await guide.handle('dismiss', {}); await guide.observe({ ok: false, error: { code: 'PERM_DENIED' } })
    assert.equal(guide.snapshot().visible, false)
    for (const payload of [null, [], { kind: 'screenCapture' }, { url: 'https://evil.test' }]) await assert.rejects(guide.handle('request', payload))
    await guide.handle('request', {}); assert.equal(opens, 1); assert.equal(guide.snapshot().permissions.accessibility, false)
    granted = true; await guide.handle('check', {}); assert.equal(guide.snapshot().permissions.accessibility, true)
    assert.equal(ACCESSIBILITY_SETTINGS.endsWith('?Privacy_Accessibility'), true)
    guide.dispose(); await assert.rejects(guide.handle('check', {}))
  } finally { guide.dispose() }
  const failedCheck = new DesktopPermissions({ permissions: async () => { throw Error('native permissions unavailable') } }, { supported: true })
  try {
    await failedCheck.observe({ ok: false, error: { code: 'PERM_DENIED' } })
    assert.equal(failedCheck.snapshot().visible, true)
    assert.equal(failedCheck.snapshot().permissions, null)
    assert.equal(failedCheck.snapshot().error, 'native permissions unavailable')
  } finally { failedCheck.dispose() }
  console.log('Agent Desktop passed: official version/parser/help, forbidden capability fences, native receipts, UTF-8, session isolation, queue cancellation, disposal and AX-only permission recovery')
} finally { native.dispose(); blocked.dispose(); await rm(root, { recursive: true, force: true }) }
