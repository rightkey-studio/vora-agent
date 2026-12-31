/** Signing in, reading and signing out against a page that answers from here. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { SocialError, SocialLibrary, loadSessionState } from './index.mjs'

const douyin = { platform: 'douyin' }
const work = { aweme_id: '7', desc: '作品', author: { nickname: '作者' }, video: { cover: { url_list: ['https://p3.douyinpic.com/a.png'] }, play_addr: { url_list: ['https://v.douyinvod.com/a.mp4'] } } }

function setup(t, { signedIn = false, ...options } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-content-library-')))
  // What the platform's side of it says at each moment.
  const site = { signedIn, panel: true, account: { status: 200, json: { status_code: 0, user: { sec_uid: 'u1', nickname: '演练' } } }, opened: 0, cleared: 0, visits: [], pages: [] }
  const sites = {
    async open() {
      site.opened++
      let closed = false
      const page = {
        url: () => 'https://www.douyin.com/', isClosed: () => closed, close() { closed = true },
        async goto(address) { if (site.unreachable) throw new SocialError('network-error', '没能打开官方页面，检查网络后再试'); site.visits.push(address) },
        async evaluate(run, input) {
          if (run.name === 'officialPageLoaded') return true
          if (!input) return null
          return input.path?.includes('/user/profile/') ? site.account : { status: 200, json: { status_code: 0, aweme_list: [work], has_more: false, cursor: '0' } }
        },
      }
      site.pages.push(page)
      return page
    },
    async clear() { site.cleared++; site.pages.at(-1)?.close(); site.signedIn = false },
  }
  const library = new SocialLibrary({ root, sites, pollInterval: 5, requestInterval: 0, inspectPage: async () => ({ loggedIn: site.signedIn, panel: site.panel }), ...options })
  t.after(async () => { await library.dispose(); rmSync(root, { recursive: true, force: true }) })
  const until = async test => { for (let n = 0; n < 200; n++) { const status = library.platformStatus('douyin'); if (test(status)) return status; await delay(5) } assert.fail(JSON.stringify(library.platformStatus('douyin'))) }
  return { root, site, library, until, ask: (command, payload = douyin) => library.dispatch('social/' + command, payload) }
}

test('signing in shows the page once its panel stands there, then reads with the same page', async t => {
  const { root, site, ask, until } = setup(t)
  site.panel = false
  await ask('connect')
  assert.deepEqual((await until(status => site.visits.length)).auth, { shown: false, checking: false })
  assert.match(site.visits[0], /douyin\.com\/user\/self/)
  await assert.rejects(ask('works', { ...douyin, scope: 'likes' }), { code: 'authentication-pending' })
  site.panel = true
  await until(status => status.auth?.shown)
  site.signedIn = true
  const status = await until(({ state }) => state === 'connected')
  assert.deepEqual([status.account, status.auth, status.hasSavedSession], [{ id: 'u1', name: '演练' }, null, true])
  assert.equal(loadSessionState(root, 'douyin').value.account.name, '演练')
  assert.equal((await ask('works', { ...douyin, scope: 'likes' })).items[0].id, '7')
  assert.equal(site.opened, 1)
})

test('a sign-in given up leaves no page behind, and one that cannot be opened says why', async t => {
  const { site, ask, until } = setup(t)
  await ask('connect')
  await until(status => status.auth?.shown)
  await ask('cancel-auth')
  assert.ok(site.pages[0].isClosed())
  assert.equal((await until(() => true)).state, 'disconnected')
  site.unreachable = true
  await ask('connect')
  const status = await until(({ error }) => error)
  assert.deepEqual([status.state, status.error.code, status.message], ['disconnected', 'network-error', '没能打开官方页面，检查网络后再试'])
})

test('a page that still counts a sign-in the platform dropped forgets it and asks again', async t => {
  const { site, ask, until } = setup(t, { signedIn: true })
  const good = site.account
  site.account = { status: 401, json: null }
  await ask('connect')
  await until(() => site.cleared === 1 && site.opened === 2)
  site.account = good
  await until(status => status.auth?.shown)
  site.signedIn = true
  assert.equal((await until(({ state }) => state === 'connected')).account.id, 'u1')
})

test('while the platform wants a check, its page waits for the user to say it is done', async t => {
  const { site, library, ask, until } = setup(t, { signedIn: true })
  await ask('connect')
  await until(({ state }) => state === 'connected')
  library.recordError('douyin', new SocialError('verification-required', '平台要求安全验证，完成后继续读取'))
  await ask('connect')
  assert.deepEqual((await until(status => status.auth?.shown)).auth, { shown: true, checking: true })
  await delay(30)
  assert.equal(library.platformStatus('douyin').state, 'authorizing', 'being signed in is no answer')
  await ask('verify')
  assert.deepEqual([library.platformStatus('douyin').state, library.platformStatus('douyin').reason], ['connected', null])
  assert.ok(!site.pages.at(-1).isClosed())
})

test('signing out forgets the page, its storage and the saved file', async t => {
  const { root, site, ask, until } = setup(t, { signedIn: true })
  await ask('connect')
  await until(({ state }) => state === 'connected')
  await ask('disconnect')
  assert.deepEqual([site.cleared, site.pages[0].isClosed(), existsSync(join(root, 'douyin'))], [1, true, false])
  assert.deepEqual([(await until(() => true)).state, (await until(() => true)).hasSavedSession], ['disconnected', false])
})
