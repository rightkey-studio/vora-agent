import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { verifyRuntime, verifyRuntimeAsync } from './runtime-check.mjs'
import { openState } from './state.mjs'

for (const [title, message] of [
  ['wrong protocol', { type: 'init', protocol: 2, nonce: 'test' }],
  ['missing challenge', { type: 'init', protocol: 1 }],
  ['request before handshake', { type: 'request', protocol: 1, nonce: 'test' }],
]) {
  test('Reject ' + title + ' before loading the runtime', async () => {
    using root = mkdtempDisposableSync(join(tmpdir(), 'vora-admission-'))
    const child = fork(new URL('./child.mjs', import.meta.url), [], {
      cwd: root.path, env: { HOME: root.path, USERPROFILE: root.path, DSH_HOME: root.path, SystemRoot: process.env.SystemRoot },
      execArgv: [], windowsHide: true,
    })
    const closed = once(child, 'close')
    try {
      const reply = once(child, 'message', { signal: AbortSignal.timeout(10000) })
      child.send({ ...message, home: root.path })
      const [result] = await reply
      assert.equal(result.type, 'failure')
      assert.equal(result.code, 'protocol-mismatch')
    } finally {
      child.kill()
      await closed
    }
  })
}

test('Reject runtime whose files do not match the recorded digest', async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), 'vora-runtime-'))
  mkdirSync(join(root.path, 'nested'))
  writeFileSync(join(root.path, 'boot.mjs'), 'export const valid = true')
  writeFileSync(join(root.path, 'nested', 'mod.mjs'), 'export const x = 1')
  const fileHash = text => createHash('sha256').update(text).digest('hex')
  const expected = createHash('sha256')
    .update('boot.mjs\0' + fileHash('export const valid = true'))
    .update('nested/mod.mjs\0' + fileHash('export const x = 1'))
    .digest('hex')
  assert.doesNotThrow(() => verifyRuntime(root.path, expected))
  await verifyRuntimeAsync(root.path, expected)
  assert.throws(() => verifyRuntime(root.path, '0'.repeat(64)), /runtime-digest/)
  await assert.rejects(() => verifyRuntimeAsync(root.path, '0'.repeat(64)), /runtime-digest/)
})

test('A failed send remains reserved through a restart and cannot change content', () => {
  using root = mkdtempDisposableSync(join(tmpdir(), 'vora-reserve-'))
  const input = { clientId: 'id', chatId: 'chat', text: 'hi' }
  const first = openState(root.path)
  try { assert(first.reserve(input)) } finally { first.close() }
  const next = openState(root.path)
  try {
    assert.equal(next.reserve(input), false)
    assert.throws(() => next.reserve({ ...input, text: 'changed' }), { code: 'conflict' })
  } finally { next.close() }
})
