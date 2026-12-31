/** A made-up key store: the real keychain is never opened, so no system dialog can appear. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempDisposableSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createInterfaceToken } from './canvas/token.mjs'
import { createKeychain } from './keychain.mjs'

const flip = data => Buffer.from(data.map(byte => byte ^ 0xff))

function setup(t) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-keychain-'))
  t.after(() => temp[Symbol.dispose]())
  const world = { file: join(temp.path, 'desktop', 'keychain.json'), dialogs: 0, answer: true, opened: 0, events: [] }
  const cipher = {
    isEncryptionAvailable: () => { world.dialogs++; return world.answer },
    encryptString: text => flip(Buffer.from(text)), decryptString: data => flip(data).toString(),
  }
  world.start = (seen, onOpen = () => {}) => createKeychain({ cipher, file: world.file, seen, emit: event => world.events.push(event.view), onOpen() { world.opened++; onOpen() } })
  return world
}

test('An update is explained first, and macOS is only asked once the user agrees', t => {
  const world = setup(t)
  const keychain = world.start({ identity: 'build-2', kept: true })
  assert.equal(keychain.isEncryptionAvailable(), false)
  assert.deepEqual(keychain.request('get', {}), { state: 'ask' })
  assert.equal(world.dialogs, 0)
  assert.deepEqual(keychain.request('allow', {}), { state: 'ready' })
  assert.deepEqual(world.events, [{ state: 'ready' }])
  assert.equal(world.opened, 1)
  assert.equal(keychain.isEncryptionAvailable(), true)
  // The same build is approved now; the next one is not.
  assert.equal(world.start({ identity: 'build-2', kept: true }).request('get', {}).state, 'ready')
  assert.equal(world.start({ identity: 'build-3', kept: true }).request('get', {}).state, 'ask')
  assert.equal(world.start({ identity: null, kept: true }).request('get', {}).state, 'ask')
})

test('Nothing is explained to a new user, or where the system never asks', t => {
  const world = setup(t)
  const fresh = world.start({ identity: 'build-1', kept: false })
  assert.equal(fresh.isEncryptionAvailable(), true)
  assert.deepEqual(world.events, [])
  assert.equal(JSON.parse(readFileSync(world.file, 'utf8')).approved, 'build-1')
  assert.equal(world.start({ identity: 'build-1', kept: true }).isEncryptionAvailable(), true)
  const elsewhere = setup(t)
  assert.equal(elsewhere.start(null).isEncryptionAvailable(), true)
  assert(!existsSync(elsewhere.file))
})

test('Refused by the user in the system dialog, it stays refused until the next start, which explains again', t => {
  const world = setup(t)
  world.answer = false
  const keychain = world.start({ identity: 'build-2', kept: true })
  assert.deepEqual(keychain.request('allow', {}), { state: 'refused' })
  assert.equal(world.opened, 0)
  assert.equal(keychain.isEncryptionAvailable(), false)
  assert.equal(keychain.request('allow', {}).state, 'refused')
  assert.equal(world.dialogs, 1)
  assert.equal(world.start({ identity: 'build-2', kept: true }).request('get', {}).state, 'ask')
})

test('A sign-in made before agreeing is written once the key is there', async t => {
  const world = setup(t)
  const file = join(world.file, '..', 'token.json')
  const keychain = world.start({ identity: 'build-2', kept: true }, () => token.keep())
  const open = cipher => createInterfaceToken({ file, cipher, refresh: () => assert.fail('no refresh expected') })
  const token = open(keychain)
  token.accept({ owner: 'u1', credentials: { accessToken: 'vui_at', refreshToken: 'vui_rt', expiresAt: Date.now() + 3600_000 } })
  assert.equal(await token.accessToken(), 'vui_at')
  assert(!existsSync(file))
  keychain.request('allow', {})
  assert(!readFileSync(file, 'utf8').includes('vui_'))
  assert.equal(await open(keychain).accessToken(), 'vui_at')
})

test('Page operations are checked', t => {
  const keychain = setup(t).start(null)
  assert.throws(() => keychain.request('constructor', {}), { code: 'unsupported-operation' })
  assert.throws(() => keychain.request('allow', { more: 1 }), { code: 'invalid-argument' })
})
