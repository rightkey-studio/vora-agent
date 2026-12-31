import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createContacts } from './contacts.mjs'

const PNG = Buffer.from('89504e470d0a1a0a', 'hex')
const code = (name, image_url, rest) => ({ code: name, kind: 'QRCODE', label: name, image_url, ...rest })

/** `answers` by address; whatever is not in it fails. */
function reader(contacts, answers = {}, origin = 'https://vora.example') {
  const calls = []
  return { calls, read: createContacts({ origin, fetch: async (url, init) => {
    calls.push([url, init])
    if (url.includes('/api/')) return contacts instanceof Response ? contacts : new Response(JSON.stringify({ code: 0, data: { contacts } }))
    if (!answers[url]) throw new Error('offline')
    return answers[url]
  } }) }
}
const picture = (body = PNG, type = 'image/png') => new Response(body, { headers: { 'content-type': type } })

test('Vora’s own contacts come in their order, each code with its picture', async () => {
  const { calls, read } = reader([
    { code: 'margin_help_email', kind: 'EMAIL', label: '支持邮箱', value: 'help@vora.example' },
    code('vora_wechat', 'https://cdn.example/a.png', { description: '扫码进群' }),
    { code: 'vora_email', kind: 'EMAIL', label: '客服邮箱', value: 'service@vora.example', description: '' },
    { code: 'vora_empty', kind: 'EMAIL', value: '' }, code('vora_bare', ''), { code: 'vora_other', kind: 'PHONE', value: '1' }, null,
  ], { 'https://cdn.example/a.png': picture() })
  assert.deepEqual(await read(), [
    { code: 'vora_wechat', kind: 'qr', label: 'vora_wechat', description: '扫码进群', value: '', image: 'data:image/png;base64,' + PNG.toString('base64') },
    { code: 'vora_email', kind: 'email', label: '客服邮箱', description: '', value: 'service@vora.example', image: null },
  ])
  assert.equal(calls[0][0], 'https://vora.example/api/v1/public/support/contacts?product=vora')
  for (const [, init] of calls) assert.deepEqual([init.credentials, init.redirect, init.body], ['omit', 'error', undefined])
})

test('A picture that is none, too large, insecure or gone leaves the rest', async () => {
  const names = ['html', 'svg', 'large', 'gone'], address = name => `https://cdn.example/${name}`
  const { read, calls } = reader([...names.map(name => code('vora_' + name, address(name))), code('vora_plain', 'http://cdn.example/plain'), code('vora_file', 'file:///etc/passwd')], {
    [address('html')]: picture('<html>', 'text/html'), [address('svg')]: picture('<svg/>', 'image/svg+xml'), [address('large')]: picture(Buffer.alloc(2 * 1024 * 1024 + 1)),
  })
  const contacts = await read()
  assert.equal(contacts.length, 6)
  assert.ok(contacts.every(({ image }) => image === null))
  assert.equal(calls.some(([url]) => !url.startsWith('https:')), false)
})

test('Without the list the reading fails; an empty one is an answer', async () => {
  assert.deepEqual(await reader([]).read(), [])
  for (const answer of [new Response('{}', { status: 503 }), new Response('<html>'), new Response('{"code":1}')]) await assert.rejects(reader(answer).read())
})
