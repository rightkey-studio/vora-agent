/** What a call's page may send to MOSS, and who may use the microphone. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { installPermissions } from './permissions.mjs'
import { isVoiceRequest, relayVoice } from './voice-relay.mjs'

const ask = (path, headers = {}, options = {}) => new Request('https://app/v1/realtime/rtc/' + path, { method: 'POST', body: '{"sdp":"x"}', headers, ...options })

test('only the two requests of a call reach MOSS, each with the credential of that call', async () => {
  const sent = [], fetch = async (url, options) => { sent.push([url, options]); return Response.json({ sdp: 'y' }, { status: 202, headers: { 'Retry-After': '2', 'Set-Cookie': 'a=b' } }) }
  const answer = await relayVoice(ask('offers', { Authorization: 'Bearer rtc_connect_1', 'Idempotency-Key': 'k', Origin: 'vora-ui://app' }), fetch)
  assert.deepEqual([answer.status, answer.headers.get('retry-after'), answer.headers.get('set-cookie'), await answer.json()], [202, '2', null, { sdp: 'y' }])
  assert.equal(sent[0][0], 'https://api.moss.cn/v1/realtime/rtc/offers')
  assert.deepEqual([sent[0][1].headers, sent[0][1].body], [{ Authorization: 'Bearer rtc_connect_1', 'Content-Type': 'application/json', 'Idempotency-Key': 'k' }, '{"sdp":"x"}'])
  assert.equal((await relayVoice(ask('sessions/s-1/close', { Authorization: 'Bearer rtc_control_1' }), fetch)).status, 202)
  for (const refused of [ask('offers', { Authorization: 'Bearer sk-real' }), ask('offers', { Authorization: 'Bearer rtc_control_1' }), ask('grants', { Authorization: 'Bearer rtc_connect_1' }),
    ask('sessions/a/b/close', { Authorization: 'Bearer rtc_control_1' }), ask('offers?x=1', { Authorization: 'Bearer rtc_connect_1' }), ask('offers', { Authorization: 'Bearer rtc_connect_1', Origin: 'https://evil.test' }),
    ask('offers', { Authorization: 'Bearer rtc_connect_1' }, { method: 'GET', body: undefined })]) assert.equal((await relayVoice(refused, fetch)).status, 403)
  assert.equal((await relayVoice(ask('offers', { Authorization: 'Bearer rtc_connect_1' }, { body: 'x'.repeat(301 * 1024) }), fetch)).status, 413)
  assert.equal(sent.length, 2)
  assert.equal((await relayVoice(ask('offers', { Authorization: 'Bearer rtc_connect_1' }), async () => { throw new TypeError('fetch failed') })).status, 503)
  assert.deepEqual([isVoiceRequest({ url: 'vora-ui://app/v1/realtime/rtc/offers' }), isVoiceRequest({ url: 'vora-ui://app/index.html' })], [true, false])
})

test('the main window alone may listen, never watch, and only when the system lets it', async () => {
  const main = {}, companion = {}, page = 'vora-ui://app/index.html'
  let request, check, system = true
  installPermissions({ setPermissionRequestHandler: value => { request = value }, setPermissionCheckHandler: value => { check = value }, setDevicePermissionHandler() {} }, { primary: () => main, ask: async () => system })
  const may = (owner, permission, details = {}) => new Promise(resolve => request(owner, permission, resolve, { isMainFrame: true, requestingUrl: page, mediaTypes: ['audio'], ...details }))
  assert.equal(await may(main, 'media'), true)
  for (const [owner, details] of [[companion, {}], [main, { isMainFrame: false }], [main, { mediaTypes: ['audio', 'video'] }], [main, { mediaTypes: [] }], [main, { requestingUrl: 'https://evil.test/' }]]) assert.equal(await may(owner, 'media', details), false)
  system = false
  assert.deepEqual([await may(main, 'media'), await may(main, 'clipboard-sanitized-write'), await may(main, 'geolocation')], [false, true, false])
  assert.deepEqual([check(main, 'media', page, { isMainFrame: true, mediaType: 'audio' }), check(main, 'media', page, { isMainFrame: true, mediaType: 'video' }), check(companion, 'media', page, { isMainFrame: true, mediaType: 'audio' }), check(main, 'clipboard-read', page, {}), check(main, 'clipboard-sanitized-write', page, {})], [true, false, false, false, true])
})
