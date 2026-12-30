/** Reproducible renderer measurements, with disposable data and no provider or remote origin. */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildClient } from './client.mjs'
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('playwright')
assert.equal(process.argv.length, 3, 'Usage: visual.mjs SCREENSHOTS')
const out = resolve(process.argv[2])
assert(!existsSync(join(out, 'runtime.json')), 'Output cannot be a Host installation')
const dist = join(out, 'dist')
mkdirSync(out, { recursive: true })
await buildClient(dist)
const browser = await chromium.launch({ headless: true, executablePath: process.env.VORA_CHROMIUM })
const results = []
const errors = []
function install({ theme, lang, wide }) {
  localStorage.setItem('vora.shell.v1', JSON.stringify({ theme, lang }))
  localStorage.setItem('activeChat', 'vora')
  const engine = { id: 'dsh', available: true }
  const partner = { id: 'vora', kind: 'default', status: 'active', running: false, engine, name: wide ? 'A long partner name · 很长的伙伴名称'.repeat(7) : 'Vora' }
  let prefs = { apps: { order: [], placement: {} }, collapsed: { partners: false, projects: false, dialogues: false } }
  const task = { id: 'home', kind: 'dialogue', project: null, title: '', running: false, engine }
  const snapshot = {
    messages: [], hasMore: false, interactions: [], queue: { inputs: [], paused: false },
    streaming: { text: '', reasoning: '' }, cursor: { epoch: 'visual', seq: 0 },
  }
  const drafts = new Map()
  const values = {
    'appearance/state': { plugin: { id: 'theme', enabled: true, revision: 'test', config: {} }, uploads: [] },
    'plugins/list': { plugins: ['news', 'content'].map(id => ({ moduleName: '@vora/dsh-' + id, enabled: true, fiberPhase: 'active' })) },
    'plugins/catalog': { plugins: [], extensions: [], builtins: [] },
    'content/social/status': { ok: true, value: [
      { platform: 'douyin', state: 'disconnected', hasSavedSession: false },
      { platform: 'xiaohongshu', state: 'closed', hasSavedSession: false },
    ] },
    'content/parse/records': { ok: true, value: { records: [], moved: {} } },
    'account/session/get': { ok: true, value: { status: 'signed-out', guest: true } },
    'partners/list': { partners: [partner], hidden: [] }, 'projects/list': { projects: [] }, 'partners/folders': { folders: [] }, 'tasks/list': { tasks: [] },
    'workspaces/list': { workspaces: [{ id: 'test', title: 'default-workspace', path: '/test' }] },
    'partners/chat': { ...snapshot, partner }, 'host/status': { state: 'ready' },
    'partners/model': { engine: 'dsh', pending: false, picks: { favorites: [], recent: [] }, route: { engine: 'dsh', provider: 'deepseek', model: 'deepseek-flash' },
      catalog: { failures: [], sources: [{ id: 'deepseek', name: 'DeepSeek', engine: 'dsh', models: [{ id: 'deepseek-flash', name: 'deepseek-flash' }] }] },
      permissionModes: { current: 'ask', options: [{ id: 'ask', name: '请求批准' }, { id: 'full', name: '完全访问' }] } },
    'partners/model/describe': { efforts: [{ id: 'high', name: 'High' }], defaultEffort: 'high' },
  }
  const listeners = new Set()
  window.vora = {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    async request(op, payload) {
      if (op === 'navigation/get') return prefs
      if (op === 'navigation/set') return prefs = payload
      if (op === 'tasks/draft') return task
      if (op === 'partners/chat' && payload.chatId === 'home') return { ...snapshot, task }
      if (op === 'draft/get') return drafts.get(payload.chatId) ?? { chatId: payload.chatId, text: '', revision: 0 }
      if (op === 'draft/save') {
        const draft = { chatId: payload.chatId, text: payload.text, revision: payload.revision + 1 }
        drafts.set(payload.chatId, draft)
        return draft
      }
      if (!(op in values)) throw Error(op)
      return values[op]
    },
  }
  window.listenerCount = () => listeners.size
}
async function verify(width, height, theme, lang) {
  const page = await browser.newPage({ viewport: { width, height }, locale: lang, colorScheme: theme })
  const key = [width, height, theme, lang].join('-')
  console.log(key)
  page.setDefaultTimeout(4000)
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message.slice(0,180)) })
  await page.addInitScript(install, { theme, lang, wide: width > 1300 })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === 'https://vora.test' && /^\/(assets\/)?[\w.-]+$/.test(url.pathname)
      ? route.fulfill({ path: join(dist, url.pathname.slice(1)) }) : route.abort()
  })
  const $ = selector => page.locator(selector)
  const motion = width === 1280 && lang === 'zh'
  const click = selector => $(selector).click()
  const esc = () => page.keyboard.press('Escape')
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(360)
    await page.screenshot({ path: join(out, key + '-' + name + '.png') })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  const measure = selector => $(selector).first().evaluate(el => {
    const s = getComputedStyle(el)
    return [s.fontFamily, s.fontSize, s.lineHeight, s.fontStretch, s.fontWeight]
  })
  try {
    await page.goto('https://vora.test/index.html')
    await page.waitForSelector('#draft:enabled')
    await page.locator('.vora-stage').waitFor({ state: 'detached' })
    await shot('partner')
    const result = { key, body: await measure('body') }
    if (motion) await page.evaluate(() => {
      window.effects = []
      document.addEventListener('animationstart', e => window.effects.push([e.animationName, getComputedStyle(e.target).animationDuration]))
    })
    const count = await page.evaluate(() => window.listenerCount())
    if (motion && theme === 'dark') {
      await click('#new')
      await $('.task-brand').waitFor()
      await shot('home')
      await click('#nav-more')
      await shot('home-more')
      await esc()
      await $('[role=menu]').waitFor({ state: 'detached' })
      await click('#nav-partners')
      await $('.task-empty').waitFor()
    }
    await click('#settings')
    await page.getByRole('menuitem', { name: /设置/ }).click()
    await shot('settings')
    result.dialog = await measure('[role=dialog]')
    await click('#general-shortcuts')
    await shot('shortcuts')
    result.number = await measure('#shortcut-collapse kbd')
    await esc()
    await $('#shortcut-collapse').waitFor({ state: 'detached' })
    await click('#language')
    await $('[role=option]').last().hover()
    result.menu = await measure('[role=option]')
    await esc()
    await $('[role=listbox]').waitFor({ state: 'detached' })
    assert(await $('[role=dialog]').isVisible())
    assert(await $('#language:focus').count())
    await click('#providers-tab')
    await $('[data-engine=dsh]').waitFor()
    assert.equal(await page.evaluate(() => window.listenerCount()), count)
    if (motion && theme === 'light') {
      await click('#appearance-tab')
      await click('#motion-toggle')
      assert.equal(await $('html').getAttribute('data-motion'), 'reduced')
    }
    await esc()
    await $('[role=dialog]').waitFor({ state: 'detached' })
    assert(await $('#settings:focus').count())
    await click('#nav-more')
    await $('#nav-dsh-content').hover()
    await shot('more')
    if (motion) {
      await $('[role=menuitem]').last().hover()
      await page.waitForTimeout(70)
      result.hover = await $('[role=menu] .vora-highlight').evaluate(node => getComputedStyle(node).transition)
      assert.equal(result.hover.includes('transform'), theme === 'dark')
    }
    await click('#nav-dsh-content')
    await $('#parse-input').waitFor()
    await click('.org-social-views [value="material"]')
    await shot('material')
    await click('.org-social-views [value="parse"]')
    await $('#parse-input').waitFor()
    await page.mouse.move(4, 4)
    await shot('parse')
    if (motion) {
      result.effects = await page.evaluate(() => window.effects)
      const names = result.effects.map(([name]) => name)
      if (theme === 'dark') {
        for (const name of ['vora-pop-in', 'vora-pop-out', 'shell-in']) assert(names.includes(name), name)
      } else {
        assert(!names.includes('shell-in'))
        assert(names.includes('vora-unfade'))
      }
    }
    result.title = await measure('.org-parse-hero h2')
    if (motion) {
      await $('#parse-input').fill('临时草稿')
      await click('#parse-submit')
      await shot('error')
      await $('#parse-input').fill('')
    }
    await click('#panel-toggle')
    await shot('chat')
    assert(await $('.pc-composer-tools').evaluate(el => {
      const r = el.getBoundingClientRect()
      return Array.from(el.children).every(child => {
        const box = child.getBoundingClientRect()
        return box.left >= r.left - 1 && box.right <= r.right + 1
      })
    }), 'composer overflow')
    await $('#parse-input').fill('invalid')
    await click('#parse-submit')
    await $('#parse-error').waitFor()
    await shot('invalid')
    for (const selector of ['#parse-submit', '#parse-error', '#parse-input']) {
      const rect = await $(selector).boundingBox()
      assert(rect && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height, selector)
    }
    await $('#draft').fill('草稿 draft')
    await click('#panel-expand')
    assert.equal(await $('#draft').inputValue(), '草稿 draft')
    await page.setViewportSize({ width: 760, height: 600 })
    await click('#content-back')
    assert.equal(await $('#parse-input').inputValue(), 'invalid')
    await click('#panel-toggle')
    assert.equal(await $('#draft').inputValue(), '草稿 draft')
    assert.equal(await $('#panel-expand').count(), 0)
    if (motion) {
      await page.evaluate(() => { document.body.style.zoom = '1.2' })
      await $('#draft').fill('line\n'.repeat(60))
      await $('#draft').press('Control+End')
      assert(await $('#draft').evaluate(el => el.scrollHeight > el.clientHeight && el.scrollTop > 0))
      await shot('zoom')
    }
    results.push(result)
  } catch (error) {
    await page.screenshot({ path: join(out, 'failure.png') })
    throw error
  } finally { await page.close() }
}
try {
  for (const [width, height] of [[1280,800],[1024,700],[1600,1000]]) {
    for (const theme of ['dark','light']) for (const lang of ['zh','en']) await verify(width, height, theme, lang)
  }
  assert.deepEqual(errors, [])
} finally {
  writeFileSync(join(out, 'measurements.json'), JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
