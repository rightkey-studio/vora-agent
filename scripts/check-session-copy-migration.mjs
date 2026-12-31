import assert from 'node:assert/strict'
import { zstdCompressSync } from 'node:zlib'
import { mkdtemp, mkdir, readFile, writeFile, rm, access, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { requireDSH } from './dsh-runtime.mjs'
import { migrateSessionCopy, inventory } from './upgrade/migrate-session-copy.mjs'
const load = name => import(pathToFileURL(requireDSH.resolve(name)))
const { Context } = await load('@deepseek-ai/cordis')
const { Session } = await load('@deepseek-ai/dsh-session')
const { default: Persistence } = await load('@deepseek-ai/dsh-session-persistence-jsonl')
const root = await mkdtemp(join(tmpdir(), 'dsh-migrate-copy-')), source = join(root, 'source'), context = new Context()
try {
  await mkdir(source)
  const backend = new Persistence(context, { root: source })
  for (const id of ['a', 'b']) { const handle = await backend.create(Session.create(id).header); await handle.flush(); await handle.close() }
  const legacy = join(source, '_no-cwd', 'legacy')
  await mkdir(legacy, { recursive: true })
  const historical = [{ type: 'session', version: 0, id: 'legacy', createdAt: 1, delegationDepth: 0 }, { type: 'turn/start', seq: 0, time: 2, data: { turn: 1 } }, { type: 'turn/end', seq: 1, time: 3, data: { turn: 1, reason: { kind: 'completed' } } }]
  await writeFile(join(legacy, 'session.jsonl.zstd'), Buffer.concat(historical.map(row => zstdCompressSync(Buffer.from(JSON.stringify(row) + '\n')))))
  const original = await inventory(source), output = join(root, 'candidate')
  await assert.rejects(migrateSessionCopy({ source, output, afterSession: async () => { throw Error('injected interruption') } }), /interruption/)
  await assert.rejects(access(output))
  await assert.rejects(access(join(output + '.incomplete', 'SESSION_VALIDATION.json')))
  assert.deepEqual(await inventory(source), original)
  const marker = await migrateSessionCopy({ source, output })
  assert.equal(marker.sessions, 3)
  assert.equal(marker.cutoverReady, false)
  assert.deepEqual(await migrateSessionCopy({ source, output }), marker)
  assert.deepEqual(await inventory(source), original)
  const file = original.find(entry => entry.file.endsWith('.zstd')).file
  await writeFile(join(output, 'sessions', file), 'corrupt')
  await assert.rejects(migrateSessionCopy({ source, output }), /does not match/)
  await assert.rejects(migrateSessionCopy({ source, output: join(source, 'nested') }), /overlap/)
  const linked = join(root, 'linked'); await symlink(source, linked, process.platform === 'win32' ? 'junction' : 'dir')
  await assert.rejects(migrateSessionCopy({ source: linked, output: join(root, 'escape') }), /real snapshot/)
  const blockedDir = join(source, '_no-cwd', 'blocked')
  await mkdir(blockedDir, { recursive: true })
  const blockedRows = [{ ...historical[0], id: 'blocked' }, { type: 'subagent/descriptor', seq: 0, time: 2, data: { version: 2 } }]
  await writeFile(join(blockedDir, 'session.jsonl.zstd'), Buffer.concat(blockedRows.map(row => zstdCompressSync(Buffer.from(JSON.stringify(row) + '\n')))))
  const extensionDir = join(source, '_no-cwd', 'extension')
  await mkdir(extensionDir, { recursive: true })
  const extensionRows = [{ ...historical[0], id: 'extension' }, historical[1], { type: 'step/start', seq: 1, time: 3, data: { turn: 1, step: 1 } }, { type: 'user/message', seq: 2, time: 4, data: { id: 'notice', role: 'user', source: { kind: 'plugin', plugin: '@dsh-plugins/dsh-call', form: 'notice', summary: 'test', callRecord: { version: 1, callId: 'test' } }, content: [{ type: 'text', text: 'test' }] }, surfaceOp: 'append' }, { type: 'step/end', seq: 3, time: 5, data: { turn: 1, step: 1, reason: { kind: 'completed' } } }, { ...historical[2], seq: 4, time: 6 }]
  await writeFile(join(extensionDir, 'session.jsonl.zstd'), Buffer.concat(extensionRows.map(row => zstdCompressSync(Buffer.from(JSON.stringify(row) + '\n')))))
  const blockedSource = await inventory(source)
  const refused = join(root, 'refused')
  await assert.rejects(migrateSessionCopy({ source, output: refused }), /rejected 2\/5/)
  await assert.rejects(access(refused))
  await assert.rejects(access(join(refused + '.incomplete', 'SESSION_VALIDATION.json')))
  assert.deepEqual(await inventory(source), blockedSource)
  const report = JSON.parse(await readFile(join(refused + '.incomplete', 'REPORT.json'), 'utf8'))
  assert.match(report.results.find(row => row.id === 'extension').error, /callRecord/)
  console.log('Session copy migration passed: official V3 reopen, interruption, resume, idempotence, source hashes, corruption and path isolation; never marks cutover ready')
} finally { await context.fiber.dispose(); await rm(root, { recursive: true, force: true }) }
