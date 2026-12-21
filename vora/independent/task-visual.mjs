/** Exercise the bundled renderer against a private Host with no live model account. */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createUserTerminals } from '../apps/desktop/user-terminal.mjs'
import { createSupervisor } from '../apps/host/supervisor.mjs'
import { createWorkspace } from '../packages/runtime-adapter/index.mjs'
import { createProjectFiles } from '../packages/runtime-adapter/project-files.mjs'
import { buildClient } from './client.mjs'

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('playwright')
const out = resolve(process.argv[3])
const dist = join(out, 'dist')
await buildClient(dist)
const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-task-check-')))
const path = join(root, 'hx-project-b')
mkdirSync(path)
mkdirSync(join(root, '.codex'))
writeFileSync(join(path, 'README.md'), '# Vora')
for (const key of Object.keys(process.env)) if (/KEY|TOKEN|PASSWORD|SECRET|^GIT_CONFIG_|^DSH_/i.test(key)) delete process.env[key]
Object.assign(process.env, { HOME: root, USERPROFILE: root, CODEX_HOME: join(root, '.codex') })
let page, browser
const runtime = realpathSync(process.argv[2])
const host = createSupervisor({ runtime, home: join(root, 'home'), testMode: true, emit(event) {
  if (page && !page.isClosed()) void page.evaluate(e => window.dispatchEvent(new CustomEvent('host', { detail: e })), event)
    .catch(() => { /* page may be navigating or closing */ })
} })
const errors = []
const workspace = createWorkspace()
const terminals = createUserTerminals({ runtime, supervisor: host })
try {
  await host.start()
  const project = await host.request('workspace/register', { path })
  await host.request('partners/create', { name: 'hx-test-甲' })
  await host.request('partners/create', { name: 'hx-test-乙' })
  const files = createProjectFiles({ workspace, lookup: async id => { assert.equal(id, project.id); return path } })
  browser = await chromium.launch({ headless: true, executablePath: process.env.VORA_CHROMIUM })
  page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN', colorScheme: 'dark' })
  page.setDefaultTimeout(5500)
  page.on('pageerror', e => { errors.push(e.name); console.error(e.message.slice(0, 180)) })
  page.on('console', e => { if (e.type() === 'error') console.error(e.text().slice(0,160)) })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === 'https://vora.test' && /^\/(assets\/)?[\w.-]+$/.test(url.pathname)
      ? route.fulfill({ path: join(dist, url.pathname.slice(1)) }) : route.abort()
  })
  const calls = new Map()
  let loseReply = true
  await page.exposeFunction('invoke', async (operation, payload, id) => {
    if (operation === 'desktop/cancel') return calls.get(payload.id)?.abort()
    const controller = new AbortController()
    if (id) calls.set(id, controller)
    try {
      if (operation.startsWith('desktop/terminal/')) return await terminals.request(operation, payload, controller.signal)
      if (operation.startsWith('project-files/')) return await files.request(operation, payload, controller.signal)
      if (operation === 'workspace/register' || operation === 'workspace/checkPreview') throw Error('Forbidden')
      const result = await host.request(operation, payload, controller.signal)
      if (operation === 'feedback/set' && loseReply) {
        loseReply = false
        throw Error('Lost acknowledgement')
      }
      return result
    } finally { if (id) calls.delete(id) }
  })
  await page.addInitScript(() => {
    window.vora = {
      request: (op, payload = {}, id) => window.invoke(op, payload, id),
      subscribe(fn) {
        const notify = event => fn(event.detail)
        window.addEventListener('host', notify)
        return () => window.removeEventListener('host', notify)
      },
    }
  })
  await page.goto('https://vora.test/index.html')
  const click = selector => page.locator(selector).first().click()
  const wait = selector => page.locator(selector).first().waitFor()
  const shot = async name => {
    await page.waitForTimeout(480)
    await page.screenshot({ path: join(out, name + '.png') })
    console.log('checked', name)
  }
  const esc = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(280) }
  if (process.argv[4] === 'workspace') {
    const { verifyWorkspace } = await import('./workspace-visual.mjs')
    await verifyWorkspace({ page, host, click, wait, shot, path })
  } else if (process.argv[4] === 'products') {
    const { verifyProducts } = await import('./product-visual.mjs')
    await verifyProducts({ page, host, click, wait, shot, esc })
  } else {
    await page.getByText('暂不登录', { exact: true }).click()
    await page.locator('.vora-stage').waitFor({ state: 'detached' })
    await wait('#draft:enabled')
    // U-034 applies to the frame around the whole composer as well as the editable field.
    const composerEdge = () => page.locator('.pc-composer').evaluate(el =>
      [el, el.querySelector('#draft')].map(node => {
        const css = getComputedStyle(node)
        return [css.border, css.outline, css.boxShadow]
      }))
    await page.locator('#draft').blur()
    const restingEdge = await composerEdge()
    await click('#draft')
    await shot('desktop')
    assert.deepEqual(await composerEdge(), restingEdge, 'focusing the composer preserves its edges')
    await click('#nav-schedules')
    await wait('#automation-create')
    await shot('automation')
    await click('#automation-create')
    await wait('#automation-title')
    await shot('schedule-create')
    await esc()
    await click('#new')
    await wait('#open-workspace')
    await click('#open-workspace')
    await wait('#workspace-files')
    await shot('new-tab')
    await click('#workspace-browser')
    await shot('browser')
    await click('#workspace-close')
    await click('#add-partner')
    await wait('.pc-gallery-item')
    assert.equal(await page.locator('.pc-gallery-item .dshp-assistant-avatar').first().evaluate(el => el.offsetWidth), 36)
    await shot('create')
    await esc()
    await page.getByText('hx-test-甲', { exact: true }).first().click()
    await wait('#partner-settings')
    await shot('partner')
    await click('#partner-settings')
    await shot('desktopmanage')
    for (const [text, name] of [['记忆','memory'], ['历史检索','history'], ['能力','abilities']]) {
      await page.getByText(text, { exact: true }).filter({ visible: true }).first().click()
      await shot(name)
      await page.getByRole('button', { name: '返回设置' }).first().click()
    }
    await esc()
    const draft = page.locator('#draft')
    await draft.fill('/')
    await wait('.pc-suggest-positioner')
    await shot('skills')
    await esc()
    assert.equal(await draft.inputValue(), '/')
    await draft.fill('')
    await draft.fill('/dsh-doc')
    await wait('.pc-suggest-row')
    await draft.press('Tab')
    assert.match(await draft.inputValue(), /^\/dsh-doc /)
    await draft.fill('')
    await click('.pc-model-trigger')
    await wait('.pc-model-body')
    await shot('models')
    await esc()
    await click('#new')
    await wait('#draft:enabled')
    await draft.fill('你好')
    await draft.press('Enter')
    await wait('.message-feedback')
    await draft.fill('#审批')
    await draft.press('Enter')
    await wait('#allow')
    await shot('approval')
    await draft.fill('后续问题')
    await draft.press('Enter')
    await page.getByText('后续问题', { exact: true }).first().waitFor()
    await shot('queue')
    await click('#allow')
    await wait('.message-feedback')
    await click('.message-feedback')
    await shot('feedback')
    const feedback = page.locator('[role=dialog]')
    const select = name => feedback.getByRole('button', { name, exact: true }).click()
    await select('有帮助')
    await select('保存')
    await select('重新读取')
    await wait('.feedback-options button[aria-pressed=true]')
    await feedback.getByRole('button', { name: '移除反馈' }).waitFor()
    assert.equal(loseReply, false)
    await esc()
    await feedback.waitFor({ state: 'detached' })
    for (const name of ['jobs', 'progress', 'mcp']) {
      if (!await page.locator('#nav-' + name).isVisible()) await click('#nav-more')
      await click('#nav-' + name)
      await shot(name)
    }
    await click('#new')
    await wait('#draft:enabled')
    await draft.fill('你好')
    await draft.press('Enter')
    await wait('.message-feedback')
    await draft.fill('#提问')
    await draft.press('Enter')
    await wait('.pc-question')
    await shot('question')
  }
  assert.deepEqual(errors, [])
} catch (error) {
  if (page && !page.isClosed()) await page.screenshot({ path: join(out, 'failure.png') })
  throw error
} finally {
  await browser?.close()
  terminals.close()
  await workspace.close()
  await host.stop()
  rmSync(root, { recursive: true, force: true, maxRetries: 4 })
}
