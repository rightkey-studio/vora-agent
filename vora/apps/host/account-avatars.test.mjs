/** Account pictures use isolated DNS and HTTPS responses, with actual raster conversion. */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { isIP } from 'node:net'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { format } from 'node:util'
import sharp from 'sharp'
import { createAccountAvatars } from './account-avatars.mjs'

const jpeg = await sharp({ create: { width: 512, height: 128, channels: 3, background: 'green' } }).jpeg().toBuffer()
const signed = 'https://account.example.test/path?signature=private'
const session = avatar => ({ status: 'signed-in', account: { id: 'fixture', avatar } })

function fixture({ addresses = ['8.8.8.8'], status = 200, mime = 'image/jpeg', chunks = [jpeg], length, hold } = {}) {
  const calls = []
  const logs = []
  const avatars = createAccountAvatars({
    log: (...line) => logs.push(format(...line)),
    runtime: import.meta.dirname,
    resolve(host, options, done) {
      done(null, addresses.map(address => ({ address, family: isIP(address) })))
    },
    request(url, options, accept) {
      const req = new EventEmitter()
      queueMicrotask(() => options.lookup(url.hostname, { all: true }, (error, list) => {
        if (error) return req.emit('error', error)
        calls.push({ url, options, list })
        if (hold) return hold(options.signal, req)
        const response = Readable.from(chunks)
        response.statusCode = status
        response.headers = { 'content-type': mime ?? undefined, 'content-length': length, location: 'https://redirect.example.test/' }
        accept(response)
      }))
      return req
    },
  })
  const ticket = (avatar = signed) => avatars.present('dsh-vora/session/get', session(avatar)).account.avatar
  return { avatars, calls, logs, ticket }
}

test('Vora and DeepSeek expose revocable picture tickets and only return resized PNG data', async () => {
  const { avatars, calls, ticket } = fixture({ addresses: ['8.8.8.8', '2606:4700:4700::1111'] })
  const reply = avatars.present('account/session/sign-in', { ok: true, value: session(signed) })
  const vora = reply.value.account.avatar
  assert.equal(vora, ticket())
  const details = avatars.present('preferences/deepseek/details', { profile: { name: 'D', avatarUrl: signed } })
  const deepseek = details.profile.avatarUrl
  assert.notEqual(deepseek, vora)
  assert.doesNotMatch(JSON.stringify([reply, details]), /example|private/)
  assert.equal(await avatars.read(signed), null)
  const [a, b] = await Promise.all([avatars.read(vora), avatars.read(vora)])
  assert.equal(a, b)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].options.agent, false)
  assert.equal(calls[0].options.headers, undefined)
  assert.equal(calls[0].list.length, 2)
  assert.match(a, /^data:image\/png;base64,/)
  const info = await sharp(Buffer.from(a.split(',')[1], 'base64')).metadata()
  assert.deepEqual([info.format, info.width, info.height], ['png', 192, 48])
  assert.equal(await avatars.read(deepseek), a)
  assert.notEqual(ticket(signed + 'renewed'), vora)
  assert.equal(await avatars.read(vora), null)
  avatars.present('preferences/deepseek/sign-out', { status: 'signed-out' })
  assert.equal(await avatars.read(deepseek), null)
  const last = ticket()
  avatars.close()
  assert.equal(await avatars.read(last), null)
  assert.equal(ticket(), null)
})

test('Only public HTTPS names are eligible, with every socket address validated', async () => {
  const host = fixture()
  for (const url of ['data:image/png;base64,xxx', 'https://[::1]/', 'https://127.1', 'https://10.0.0.1/',
    'http://example.test', 'https://a:b@example.test', 'https://example.test:1234/', 'https://foo.localhost']) {
    assert.equal(host.ticket(url), null, url)
  }
  for (const ip of ['192.168.0.13', '172.17.0.1', '100.64.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1',
    'fd00::1', 'fe80::1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1']) {
    const { avatars, calls, ticket } = fixture({ addresses: ['8.8.8.8', ip] })
    assert.equal(await avatars.read(ticket()), null, ip)
    assert.equal(calls.length, 0)
  }
})

test('Fake-IP proxy answers in 198.18.0.0/15 still load, while mapped private addresses stay blocked', async () => {
  for (const addresses of [['198.18.6.250'], ['198.18.6.250', '::ffff:0:c612:6fa'], ['198.19.255.1', '::ffff:198.19.255.1']]) {
    const { avatars, calls, ticket } = fixture({ addresses })
    assert.match(await avatars.read(ticket()), /^data:image\/png;base64,/u, addresses.join(','))
    assert.equal(calls.length, 1)
  }
  for (const ip of ['::ffff:0:7f00:1', '::ffff:0:192.168.1.1', '::ffff:a00:1', '198.51.100.7']) {
    const { avatars, calls, ticket } = fixture({ addresses: ['198.18.6.250', ip] })
    assert.equal(await avatars.read(ticket()), null, ip)
    assert.equal(calls.length, 0)
  }
})

test('Redirects, unexpected media, malformed images and excessive payloads preserve the initial', async () => {
  const svg = Buffer.from('<svg/>')
  for (const options of [{ status: 302 }, { mime: 'text/html' }, { mime: 'image/svg+xml', chunks: [svg] },
    { mime: 'image/png', chunks: [svg] }, { chunks: [jpeg.subarray(0, 5)] },
    { length: 2 ** 22 }, { chunks: [jpeg, Buffer.alloc(2 ** 21)] }]) {
    const { avatars, calls, logs, ticket } = fixture(options)
    assert.equal(await avatars.read(ticket()), null)
    assert.equal(calls.length, 1)
    assert.equal(logs.length, 1)
    assert.doesNotMatch(logs[0], /example|private/)
  }
})

test('A picture served without a type of its own is known by its bytes, and a failure says why in the Host log', async () => {
  for (const mime of ['binary/octet-stream', 'application/octet-stream', null]) {
    const { avatars, logs, ticket } = fixture({ mime })
    assert.match(await avatars.read(ticket()), /^data:image\/png;base64,/, String(mime))
    assert.deepEqual(logs, [])
  }
  for (const [options, reason] of [
    [{ status: 403 }, 'HTTP 403'], [{ mime: 'text/html' }, 'unsupported content text/html'],
    [{ mime: 'binary/octet-stream', chunks: [Buffer.from('<svg/>')] }, 'unsupported content binary/octet-stream'],
    [{ mime: 'constructor', chunks: [Buffer.from('<svg/>')] }, 'unsupported content constructor'], [{ length: 2 ** 22 }, 'too large'],
  ]) {
    const { avatars, logs, ticket } = fixture(options)
    assert.equal(await avatars.read(ticket()), null)
    assert.deepEqual(logs, ['[account-avatars] vora picture unavailable: ' + reason])
  }
  const { logs, ticket } = fixture()
  assert.equal(ticket('http://account.example.test/private'), null)
  assert.deepEqual(logs, ['[account-avatars] vora picture unavailable: address refused'])
})

test('Signing out cancels the picture in flight and invalidates its ticket', async () => {
  const started = Promise.withResolvers()
  const { avatars, ticket } = fixture({ hold(signal, req) {
    signal.addEventListener('abort', () => req.emit('error', signal.reason))
    started.resolve(signal)
  } })
  const current = ticket()
  const pending = avatars.read(current)
  const signal = await started.promise
  avatars.present('account/session/sign-out', { ok: true, value: { status: 'signed-out' } })
  assert.ok(signal.aborted)
  assert.equal(await pending, null)
  assert.equal(await avatars.read(current), null)
})

test('DeepSeek account changes and credential expiry revoke tickets even for identical profile names', async () => {
  const { avatars } = fixture()
  const ticket = id => avatars.present('preferences/deepseek/details', {
    profile: { id, name: 'same', avatarUrl: signed },
  }).profile.avatarUrl
  const first = ticket('one')
  const second = ticket('two')
  assert.notEqual(first, second)
  assert.equal(await avatars.read(first), null)
  avatars.signedOut()
  assert.equal(await avatars.read(second), null)
  avatars.close()
})
