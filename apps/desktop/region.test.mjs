import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRegion } from './region.mjs'

test('The region is what the server says, and otherwise not known', async () => {
  let answer
  const calls = [], region = createRegion({ origin: 'https://vora.example', fetch: async (url, init) => { calls.push([url, init]); return answer() } })
  const says = (data, status = 200) => () => new Response(JSON.stringify({ code: 0, data }), { status })
  answer = says({ region: 'HK' })
  assert.equal(await region(), 'HK')
  assert.equal(calls[0][0], 'https://vora.example/api/v1/vora/network-region')
  assert.deepEqual([calls[0][1].credentials, calls[0][1].body], ['omit', undefined])
  for (const other of [says({ region: '' }), says({ region: '中国' }), says(undefined), says({ region: 'CN' }, 404), () => new Response('<html>'), () => { throw new Error('offline') }]) {
    answer = other
    assert.equal(await region(), null)
  }
})
