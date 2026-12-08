import assert from 'node:assert/strict'
import { HomeControl } from '../packages/dsh-home/dsh/home.js'
const settings = { baseUrl: 'http://ha.test', accessToken: 'private-token', lights: [{ name: '书房灯', entityId: 'light.desk', aliases: [] }, { name: '卧室灯', entityId: 'light.bed', aliases: [] }], airConditioners: [], defaultLight: '书房灯' }
function fixture({ recovered = true, missing = 2, unavailable = 0, failPost = false, status = 200, readyMs = 1000 } = {}) {
  const counts = new Map(); let posts = 0
  const home = new HomeControl({ settings: async () => settings, environment: { ensure: async () => ({ status: 'ready', recovered }), dispose() {} }, pollMs: 1, readyMs,
    fetch: async (url, options) => {
      const id = url.split('/').at(-1), count = (counts.get(id) || 0) + 1; counts.set(id, count)
      if (options.method === 'POST') { posts++; if (failPost) throw Error('ambiguous response'); return Response.json([]) }
      if (status !== 200) return Response.json({}, { status })
      if (id === 'light.desk' && count <= missing) return Response.json({}, { status: 404 })
      return Response.json({ entity_id: id, state: id === 'light.desk' && count <= missing + unavailable ? 'unavailable' : posts ? 'off' : 'on', attributes: { supported_color_modes: ['onoff'] } })
    },
  })
  return { home, counts, get posts() { return posts } }
}
const cold = fixture({ unavailable: 2 })
const result = await cold.home.list({})
assert.equal(result.lights.length, 2)
assert.equal(result.lights[0].state, 'on')
assert.equal(cold.counts.get('light.desk'), 5)
assert.equal(cold.posts, 0)
const partial = fixture({ missing: Infinity, readyMs: 3 })
const lights = (await partial.home.list({})).lights
assert.equal(lights[0].reason, 'ha_entity_missing')
assert.equal(lights[1].state, 'on', 'one missing entity must not erase healthy results')
const warm = fixture({ recovered: false, missing: Infinity })
await warm.home.list({})
assert.equal(warm.counts.get('light.desk'), 1, 'do not mask a stale mapping with startup retries')
const control = fixture()
assert.equal((await control.home.set({ state: 'off' })).status, 'confirmed')
assert.equal(control.posts, 1)
const uncertain = fixture({ missing: 0, failPost: true })
assert.equal((await uncertain.home.set({ state: 'off' })).status, 'unconfirmed')
assert.equal(uncertain.posts, 1, 'never replay a possibly applied command')
const denied = fixture({ status: 401 })
await assert.rejects(denied.home.list({}), /令牌/)
assert.equal(denied.counts.get('light.desk'), 1)
const canceled = fixture({ missing: Infinity, readyMs: 1000 }), abort = new AbortController()
const operation = canceled.home.set({ state: 'off' }, abort.signal)
setTimeout(() => abort.abort(), 2)
await assert.rejects(operation)
assert.equal(canceled.posts, 0)
console.log('home readiness passed: delayed entities, unavailable recovery, partial list, timeout, authorization, cancellation and no write replay')
