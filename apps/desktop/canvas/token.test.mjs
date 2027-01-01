/** Made-up Vora and system encryption: no sign-in, keychain or user directory takes part. */
import assert from 'node:assert/strict'
import fs, { existsSync, mkdtempDisposableSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { createAccount } from '../../../packages/account/index.mjs'
import { createVoraProvider } from '../../../packages/account/vora-provider.js'
import { createInterfaceToken } from './token.mjs'

const flip = data => Buffer.from(data.map(byte => byte ^ 0xff))
const cipher = { isEncryptionAvailable: () => true, encryptString: text => flip(Buffer.from(text)), decryptString: data => flip(data).toString() }
const issue = (name, expiresAt = Date.now() + 3600_000) => ({ accessToken: 'vui_at_' + name, refreshToken: 'vui_rt_' + name, expiresAt })
const refusal = code => Object.assign(new Error(code), { code })

function setup(options = {}) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-interface-'))
  const file = join(temp.path, 'desktop', 'token.json')
  const open = (more = {}) => createInterfaceToken({ file, cipher, refresh: async () => assert.fail('no refresh expected'), ...options, ...more })
  return { file, open, [Symbol.dispose]: () => temp[Symbol.dispose]() }
}

/** Refuses one file operation on `file` until the returned function is called, as an antivirus or a full disk does. */
function failing(t, operation, file, code) {
  const real = fs[operation]
  const mocked = t.mock.method(fs, operation, (...args) => {
    if (args.includes(file)) throw Object.assign(new Error(code), { code })
    return real(...args)
  })
  syncBuiltinESMExports()
  const restore = () => { mocked.mock.restore(); syncBuiltinESMExports() }
  t.after(restore)
  return restore
}

test('The token is written encrypted and is there again after a restart', async () => {
  using world = setup()
  const token = world.open()
  assert.deepEqual(token.view(), { status: 'signed-out' })
  token.accept({ owner: 'u1', credentials: issue('a') })
  assert(!/vui_/.test(readFileSync(world.file, 'utf8')))
  if (process.platform !== 'win32') assert.equal(statSync(world.file).mode & 0o777, 0o600)
  const again = world.open()
  again.accept({ owner: 'u1' })
  assert.deepEqual(again.view(), { status: 'signed-in', account: { id: 'u1' } })
  assert.equal(await again.accessToken(), 'vui_at_a')
})

test('Signing out, another account and a sign-in without a token all drop the earlier one', async () => {
  for (const change of [{ owner: null }, { owner: 'u2' }, { owner: 'u1', credentials: null }]) {
    using world = setup()
    const token = world.open()
    token.accept({ owner: 'u1', credentials: issue('a') })
    token.accept(change)
    assert(!existsSync(world.file))
    await assert.rejects(token.accessToken(), { code: 'signed-out' })
    assert.equal(token.view().account?.id ?? null, change.owner)
  }
})

test('Without system encryption the token is never written', async () => {
  using world = setup({ cipher: { ...cipher, isEncryptionAvailable: () => false } })
  const token = world.open()
  token.accept({ owner: 'u1', credentials: issue('a') })
  assert.equal(await token.accessToken(), 'vui_at_a')
  assert(!existsSync(world.file))
})

test('A key the system withholds leaves the token in place, and the next start can read it', async () => {
  using world = setup()
  world.open().accept({ owner: 'u1', credentials: issue('a') })
  const refused = world.open({ cipher: { ...cipher, isEncryptionAvailable: () => false, decryptString: () => assert.fail('no key to decrypt with') } })
  refused.accept({ owner: 'u1' })
  await assert.rejects(refused.accessToken(), { code: 'locked' })
  await assert.rejects(refused.accessToken(), { code: 'locked' })
  assert.equal(await world.open().accessToken(), 'vui_at_a')
})

test('A token this key cannot read asks for a new sign-in', async () => {
  using world = setup()
  world.open().accept({ owner: 'u1', credentials: issue('a') })
  const other = world.open({ cipher: { ...cipher, decryptString: () => { throw new Error('wrong key') } } })
  await assert.rejects(other.accessToken(), { code: 'signed-out' })
})

test('Requests made together share one refresh, and the new pair is kept', async () => {
  using world = setup()
  const used = []
  const token = world.open({ refresh: async old => { used.push(old.refreshToken); return issue('b') } })
  token.accept({ owner: 'u1', credentials: issue('a', Date.now()) })
  assert.deepEqual(await Promise.all([token.accessToken(), token.accessToken(), token.accessToken()]), Array(3).fill('vui_at_b'))
  assert.deepEqual(used, ['vui_rt_a'])
  assert.equal(await world.open().accessToken(), 'vui_at_b')
})

test('A new pair that cannot be written is not used, so a restart does not end the sign-in', async t => {
  using world = setup()
  // As Vora does (micro-service, idp mcp_oauth.go): a spent token may ask again until the pair it became is used.
  const became = new Map(), used = new Set()
  let count = 0
  const refresh = async ({ refreshToken }) => {
    if (used.has(became.get(refreshToken))) throw refusal('signed-out')
    const next = issue('n' + ++count)
    became.set(refreshToken, next.accessToken)
    return { ...next, expiresAt: Date.now() }
  }
  const token = world.open({ refresh })
  token.accept({ owner: 'u1', credentials: issue('a', Date.now()) })
  const written = readFileSync(world.file, 'utf8')
  const restore = failing(t, 'renameSync', world.file, 'EPERM')
  for (let turn = 0; turn < 2; turn++) await assert.rejects(token.accessToken().then(value => used.add(value)), { code: 'EPERM' })
  assert.equal(readFileSync(world.file, 'utf8'), written)
  assert.deepEqual(readdirSync(dirname(world.file)), ['token.json'])
  restore()
  const again = world.open({ refresh })
  again.accept({ owner: 'u1' })
  assert.equal(await again.accessToken(), 'vui_at_n3')
})

test('A token file that cannot be read right now stays and is read again later', async t => {
  for (const code of ['EACCES', 'EPERM', 'EBUSY', 'EIO']) {
    using world = setup()
    world.open().accept({ owner: 'u1', credentials: issue('a') })
    const restore = failing(t, 'readFileSync', world.file, code)
    const token = world.open()
    token.accept({ owner: 'u1' })
    assert.equal(token.issued(), true, code)
    assert.deepEqual(token.view(), { status: 'signed-in', account: { id: 'u1' } })
    await assert.rejects(token.accessToken(), { code: 'token-unreadable' })
    restore()
    assert.equal(await token.accessToken(), 'vui_at_a', code)
  }
})

test('A token file read late is not used for another account, and signing out does not wait for it', async t => {
  using world = setup()
  world.open().accept({ owner: 'u1', credentials: issue('a') })
  const restore = failing(t, 'readFileSync', world.file, 'EBUSY')
  const other = world.open(), leaving = world.open()
  other.accept({ owner: 'u2' })
  restore()
  await assert.rejects(other.accessToken(), { code: 'signed-out' })
  assert.equal(other.issued(), false)
  leaving.accept({ owner: null })
  assert(!existsSync(world.file))
})

test('Neither a damaged file nor one that cannot be written or removed stops the app', async t => {
  using world = setup()
  world.open().accept({ owner: 'u1', credentials: issue('a') })
  for (const text of ['', '{', 'null', '{"owner":1}']) {
    writeFileSync(world.file, text)
    assert.equal(world.open().issued(), false, text)
  }
  const token = world.open()
  const restoreRename = failing(t, 'renameSync', world.file, 'EPERM')
  token.accept({ owner: 'u1', credentials: issue('b') })
  assert.equal(await token.accessToken(), 'vui_at_b')
  token.keep()
  restoreRename()
  token.keep()
  assert.equal(await world.open().accessToken(), 'vui_at_b')
  const restoreRemove = failing(t, 'rmSync', world.file, 'EPERM')
  token.accept({ owner: null })
  assert.deepEqual(token.view(), { status: 'signed-out' })
  restoreRemove()
  const next = world.open()
  next.accept({ owner: null })
  assert(!existsSync(world.file))
})

test('A refused refresh forgets the token, a lost connection keeps it', async () => {
  using world = setup()
  let code = 'network'
  const token = world.open({ refresh: async () => { throw refusal(code) } })
  token.accept({ owner: 'u1', credentials: issue('a', Date.now()) })
  await assert.rejects(token.accessToken(), { code: 'network' })
  assert(existsSync(world.file))
  code = 'signed-out'
  await assert.rejects(token.accessToken(), { code: 'signed-out' })
  assert(!existsSync(world.file))
})

test('A refresh that ends after signing out brings nothing back', async () => {
  using world = setup()
  const { promise, resolve } = Promise.withResolvers()
  const token = world.open({ refresh: () => promise })
  token.accept({ owner: 'u1', credentials: issue('a', Date.now()) })
  const asked = token.accessToken()
  token.accept({ owner: null })
  resolve(issue('b'))
  await assert.rejects(asked, { code: 'signed-out' })
  assert(!existsSync(world.file))
})

test('Only an app that wants it asks for the interface token, and the Host hands it over without keeping it', async () => {
  for (const wanted of [true, false]) {
    using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-account-'))
    const asked = [], heard = []
    const provider = createVoraProvider({ origin: 'https://vora.test', device: () => ({ id: 'device-01', name: 'Test' }), withInterface: wanted, async fetch(url, { body }) {
      const { pathname } = new URL(url)
      if (pathname === '/oauth/revoke') return Response.json({})
      if (pathname.endsWith('/client-token')) {
        asked.push(JSON.parse(body).with_ui)
        return Response.json({ code: 0, data: { access_token: 'vmcp_at', refresh_token: 'vmcp_rt', expires_in: 3600, ui_access_token: 'vui_at', ui_refresh_token: 'vui_rt' } })
      }
      return Response.json({ code: 0, data: pathname.endsWith('/user/me') ? { user_id: 'u1', name: 'Castle' } : { Balance: 1 } })
    } })
    const { session } = createAccount({ dataHome: temp.path, provider, onInterface: change => heard.push(change) })
    const view = await session.signIn({ method: 'email', email: 'a@example.com', code: '123456' })
    assert.deepEqual(asked, [wanted || undefined])
    assert.deepEqual(heard.map(change => change.owner), [null, 'u1'])
    assert.equal(heard[1].credentials?.accessToken ?? null, wanted ? 'vui_at' : null)
    const kept = readdirSync(join(temp.path, 'vora')).map(name => readFileSync(join(temp.path, 'vora', name), 'utf8')).join()
    assert(kept.includes('vmcp_rt') && !kept.includes('vui_'))
    assert(!JSON.stringify(view).includes('vui_'))
    session.signOut()
    assert.deepEqual(heard.at(-1), { owner: null })
  }
})

test('The interface token is refreshed for its own resource', async () => {
  let form
  const { refreshInterface } = createVoraProvider({ origin: 'https://vora.test', async fetch(_url, { body }) {
    form = Object.fromEntries(new URLSearchParams(body))
    return Response.json({ access_token: 'vui_at_b', refresh_token: 'vui_rt_b', expires_in: 3600 })
  } })
  assert.equal((await refreshInterface(issue('a'))).refreshToken, 'vui_rt_b')
  assert.deepEqual([form.resource, form.refresh_token], ['https://vora.test/api/v1/vora/ui', 'vui_rt_a'])
})
