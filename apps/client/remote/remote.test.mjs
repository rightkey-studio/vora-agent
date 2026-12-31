/** Vora 移动端 as it is used, its settings and its introduction, over a scripted desktop process. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { checkSource } from '../../../independent/client.mjs'
import { accountClientPlugin } from '../account/build.mjs'
import { strings } from '../locale.mjs'
import { words } from './intro-words.mjs'
import { labels, lastSeen, PAGE, problemOf } from './labels.mjs'

const bundle = await build({
  stdin: { contents: `
    import React from 'react'
    import { createRoot } from 'react-dom/client'
    import { flushSync } from 'react-dom'
    import { UIProvider } from '../../../packages/ui/index.jsx'
    import { session } from '../account/index.jsx'
    import { Keychain } from '../keychain/index.jsx'
    import { Remote } from './index.jsx'
    import { RemotePage } from './Intro.jsx'
    session.requestSignIn = () => window.log.push('sign-in')
    session.signOut = async () => window.log.push('sign-out')
    const root = createRoot(document.getElementById('root'))
    window.unmount = () => root.unmount()
    const notify = value => window.log.push(value), leave = to => () => window.log.push(to)
    // Drawn before it returns: what a test tells the page next must meet the page as it was asked to be.
    window.draw = props => flushSync(() => root.render(<UIProvider><Keychain lang="zh" />{window.intro ? <RemotePage lang="zh" visible {...{ notify }} openSettings={leave('settings')} {...props} /> : <Remote lang="zh" {...{ notify }} close={leave('close')} />}</UIProvider>))
    window.draw()
  `, resolveDir: import.meta.dirname, loader: 'jsx' },
  plugins: [accountClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out', platform: 'browser', format: 'iife', minify: true, loader: { '.ttf': 'file', '.woff2': 'file', '.webp': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.mp4': 'dataurl' },
})

async function open(t, start = {}, phones = [], refuse = {}, intro) {
  const { window } = new JSDOM('<html lang="zh"><body><div id="root"></div></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.unmount?.(); window.close() })
  const listeners = new Set(), sent = []
  let view = { enabled: false, awakeOnPower: true, awakeOnBattery: false, state: 'off', signedIn: true, hasBattery: true, openAtLogin: false, loginBlocked: false, ...start }
  let keys = { state: 'ready' }
  window.log = []
  window.intro = Boolean(intro)
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.vora = {
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
    async request(operation, payload) {
      if (operation === 'account/session/get') return { ok: true, value: { status: 'signed-out' } }
      if (operation === 'desktop/keychain/get') return keys
      sent.push([operation, JSON.parse(JSON.stringify(payload ?? {}))])
      if (refuse[operation]) throw Object.assign(new Error(refuse[operation]), { code: refuse[operation] })
      if (operation.startsWith('desktop/keychain/')) return keys = { state: 'ready' }
      if (operation === 'desktop/remote/set') view = { ...view, ...payload, state: { ...view, ...payload }.enabled ? 'online' : 'off' }
      if (operation === 'desktop/remote/remove') phones = phones.filter(phone => phone.id !== payload.id)
      if (operation === 'desktop/remote/android') return structuredClone(intro.app)
      return structuredClone(/devices|remove/.test(operation) ? phones : view)
    },
  }
  window.eval(bundle.outputFiles.find(file => file.path.endsWith('.js')).text)
  const until = async condition => {
    for (let attempt = 0; attempt < 200; attempt++) { if (condition()) return condition(); await delay(10) }
    assert.fail(String(condition) + ' · ' + document.body.textContent.slice(-400))
  }
  const toggle = key => document.getElementById((intro ? 'mobile-' : 'remote-') + key)
  await until(() => toggle('enabled'))
  return {
    window, document, sent, until, toggle, text: () => document.body.textContent,
    button: text => [...document.querySelectorAll('button')].find(element => element.textContent.trim() === text),
    keychain(next) { keys = next; for (const listener of listeners) listener({ type: 'desktop.keychain', view: next }) },
    tell(next) { view = { ...view, ...next }; for (const listener of listeners) listener({ type: 'desktop.remote', view: structuredClone(view) }) },
  }
}

test('Off, only the switch and opening at login show; on, what keeps the computer awake follows', async t => {
  const page = await open(t)
  assert.equal(page.toggle('enabled').getAttribute('aria-checked'), 'false')
  assert.ok(!page.toggle('awakeOnPower'))
  assert(page.toggle('openAtLogin'))
  await page.until(() => /在手机上用 同一个 Vora 账号 登录后/.test(page.text()))
  page.toggle('enabled').click()
  await page.until(() => page.toggle('awakeOnPower') && page.toggle('awakeOnBattery'))
  assert.deepEqual(page.sent.filter(([operation]) => operation.endsWith('/set')), [['desktop/remote/set', { enabled: true }]])
  page.tell({ hasBattery: false })
  await page.until(() => !page.toggle('awakeOnBattery'))
  assert(!/合上盖子/.test(page.text()))
})

test('Phones come and go as the desktop tells, and one is removed at once', async t => {
  const a = 'a'.repeat(32), b = 'b'.repeat(32)
  const page = await open(t, { enabled: true, state: 'online' }, [{ id: a, name: '我的 iPhone', online: true, lastSeenAt: Date.now() }, { id: b, name: '旧手机', online: false, lastSeenAt: Date.now() - 3 * 3600_000 }])
  const row = id => page.document.querySelector(`[data-phone="${id}"]`)
  await page.until(() => row(a) && row(b))
  assert.match(row(a).textContent, /我的 iPhone.*在线/)
  assert.match(row(b).textContent, /上次在线 3 小时前.*离线/)
  ;[...row(a).querySelectorAll('button')].find(button => button.textContent === '移除').click()
  await page.until(() => !row(a))
  assert(row(b))
  assert.deepEqual(page.sent.filter(([operation]) => operation.endsWith('/remove')), [['desktop/remote/remove', { id: a }]])
})

test('What needs the user names one thing to do, where it is wrong', async t => {
  const page = await open(t, { signedIn: false, state: 'off' })
  assert(page.toggle('enabled').disabled)
  page.button('登录').click()
  await page.until(() => page.window.log.length === 2)
  assert.deepEqual(page.window.log.splice(0), ['close', 'sign-in'])
  for (const [state, button, operation] of [['locked', '重新打开', 'desktop/relaunch'], ['key-unavailable', '重试', 'desktop/remote/retry'], ['replaced', '重新连接', 'desktop/remote/retry'], ['failed', '重新连接', 'desktop/remote/retry']]) {
    page.tell({ enabled: true, signedIn: true, state })
    await page.until(() => page.document.querySelector('[role=alert]')?.textContent === labels.zh.problems[state][0])
    page.sent.length = 0
    page.button(button).click()
    await page.until(() => page.sent.some(([sent]) => sent === operation))
    await delay(20)
  }
  page.tell({ state: 'offline' })
  await page.until(() => /连不上 Vora，正在自动重试/.test(page.text()) && !page.document.querySelector('[role=alert]'))
  page.tell({ state: 'online', openAtLogin: true, loginBlocked: true })
  await page.until(() => page.button('打开系统设置'))
  page.button('打开系统设置').click()
  await page.until(() => page.sent.some(([operation]) => operation === 'desktop/remote/login-settings'))
})

test('Why the keychain is needed is said on the page that needs it, before macOS asks', async t => {
  const page = await open(t, { enabled: true, state: 'locked' }, [], {}, { app: null })
  const dialog = () => page.document.querySelector('.keychain[data-state=open]')
  const allowed = () => page.sent.some(([operation]) => operation === 'desktop/keychain/allow')
  page.window.draw({ visible: false })
  page.keychain({ state: 'ask' })
  await page.until(() => page.document.querySelector('[role=alert]')?.textContent === labels.zh.problems.ask[0])
  assert(!dialog(), 'a page nobody is on asks nothing')
  page.window.draw({ visible: true })
  await page.until(() => /授权后即可连接手机.*Vora Agent 看不到.*始终允许/.test(dialog()?.textContent))
  page.button('稍后').click()
  await page.until(() => !dialog())
  // Put off, coming back does not bring it up; the button and the switch do.
  page.window.draw({ visible: false })
  page.window.draw({ visible: true })
  await delay(30)
  assert(!dialog())
  page.button('授权').click()
  await page.until(dialog)
  assert(!allowed())
  page.button('继续').click()
  await page.until(() => !dialog())
  assert(allowed())
})

test('A setting the system refuses goes back, with the reason', async t => {
  const page = await open(t, {}, [], { 'desktop/remote/set': 'login-item-refused' })
  page.toggle('openAtLogin').click()
  await page.until(() => page.window.log.length)
  assert.deepEqual(page.window.log, ['系统没有接受这项设置，请稍后重试'])
  assert.equal(page.toggle('openAtLogin').getAttribute('aria-checked'), 'false')
})

test('The introduction offers the app that is out, lets phones in and leads to the settings', async t => {
  const page = await open(t, {}, [], {}, { app: { version: '0.2.0', size: '34 MB' } })
  await page.until(() => page.document.querySelector('.mi-get img'))
  assert.match(page.text(), /测试版 0\.2\.034 MB/)
  let copied
  Object.defineProperty(page.window.navigator, 'clipboard', { value: { writeText: async text => { copied = text } } })
  page.button('复制链接').click()
  await page.until(() => page.window.log.length)
  assert.deepEqual([copied, page.window.log.splice(0)], [PAGE, ['已复制下载链接']])
  page.toggle('enabled').click()
  await page.until(() => page.toggle('enabled').getAttribute('aria-checked') === 'true')
  page.document.querySelector('button[aria-label="设置"]').click()
  assert.deepEqual(page.window.log, ['settings'])
  assert(page.document.querySelector('.mi-scene'))
  page.window.draw({ visible: false })
  await page.until(() => !page.document.querySelector('.mi-scene'))
})

test('Without an app to download there is no code, and a failed look may be repeated', async t => {
  const none = await open(t, {}, [], {}, { app: null })
  await none.until(() => /安卓版即将开放下载/.test(none.text()))
  assert(!none.document.querySelector('.mi-get img') && !none.button('复制链接'))
  const refuse = { 'desktop/remote/android': 'offline' }
  const page = await open(t, {}, [], refuse, { app: { version: '0.2.0', size: '34 MB' } })
  await page.until(() => /暂时查不到安装包/.test(page.text()))
  delete refuse['desktop/remote/android']
  page.button('重试').click()
  await page.until(() => page.document.querySelector('.mi-get img'))
})

test('Both languages of the introduction say the same things', () => {
  const form = value => Array.isArray(value) ? value.map(form) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, form(item)])) : typeof value
  assert.deepEqual(form(words.en), form(words.zh))
})

test('Words for when a phone was there, and which problem comes first', () => {
  const now = new Date(2026, 11, 24, 12).getTime()
  const seen = at => lastSeen(labels.zh, strings.zh, at, now)
  assert.deepEqual([seen(now), seen(now - 5 * 60_000), seen(new Date(2026, 9, 3).getTime()), seen(0)], ['刚刚在线', '上次在线 5 分钟前', '上次在线 10/3', ''])
  assert.equal(problemOf({ state: 'off', signedIn: false }, true), 'sign-in-again')
  assert.equal(problemOf({ state: 'sign-in', signedIn: true }, true), 'sign-in-again')
  assert.equal(problemOf({ state: 'sign-in', signedIn: false }, false), 'sign-in')
  assert.equal(problemOf({ state: 'connecting', signedIn: true }, true), null)
  assert.deepEqual(Object.keys(labels.en.problems), Object.keys(labels.zh.problems))
})
