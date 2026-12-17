/** Isolated account and product journey invoked by task-visual.mjs with the products argument. */
import assert from 'node:assert/strict'

export async function verifyProducts({ page, host, click, wait, shot, esc }) {
  const text = name => page.getByText(name, { exact: true }).filter({ visible: true }).first().click()
  const gone = selector => page.locator(selector).waitFor({ state: 'detached' })
  const session = async () => (await host.request('account/session/get', {})).value
  assert.equal((await session()).provider, 'mock')
  await wait('#vora-stage-email')
  await shot('login')
  await text('暂不登录')
  await gone('.vora-stage')
  assert.equal((await session()).guest, true)
  await wait('#draft:enabled')
  await shot('m5home')
  const examples = page.locator('.vora-hero-task')
  const prompt = await examples.first().getAttribute('aria-description')
  await examples.first().click()
  const draft = page.locator('#draft')
  assert.equal(await draft.inputValue(), prompt)
  await draft.fill('')
  await click('#settings')
  await shot('account')
  await click('[data-item=sign-in]')
  await wait('#vora-stage-email')
  await click('#vora-stage-consent')
  await text('在浏览器中登录')
  await text('取消')
  assert(!(await session()).waiting)
  await page.locator('#vora-stage-email').fill('sample@example.org')
  await text('获取验证码')
  await page.getByLabel('验证码', { exact: true }).fill('123456')
  await gone('.vora-stage')
  assert.equal((await session()).status, 'signed-in')
  await page.reload()
  await wait('#settings')
  await gone('.vora-stage')
  await click('#settings')
  await click('[data-item=sign-out]')
  await wait('#vora-stage-email')
  await text('暂不登录')
  await gone('.vora-stage')
  await click('#settings')
  await click('[data-item=settings]')
  await wait('#language')
  await wait('#execution-permission')
  await shot('general')
  await click('#general-shortcuts')
  await wait('#shortcut-collapse')
  await shot('shortcuts')
  await esc()
  await click('#appearance-tab')
  await shot('appearance')
  for (const tab of ['personal','providers','voice','changes']) {
    await click('#' + tab + '-tab')
    await page.waitForTimeout(500)
    await shot(tab)
  }
  await click('#plugins-tab')
  await wait('#dshp-plugin-dsh-workbench')
  await shot('plugins')
  await click('#plugins-builtins')
  await wait('#agent-loop-maxParallelToolCalls')
  await shot('builtins')
  await esc()
  for (const name of ['workbench','content','news']) {
    await click('#nav-more')
    await click('#nav-dsh-' + name)
    await page.waitForTimeout(650)
    await shot(name)
    if (name === 'workbench') {
      await text('空间')
      await shot('space')
      await text('回顾')
      await shot('review')
    }
    if (name === 'content') {
      await text('解析')
      await shot('parse')
    }
    if (name === 'news') {
      const route = path => page.locator('.vora-news-page a[href="/' + path + '"]').first().click()
      for (const path of ['all', 'hot', 'daily', 'topics', 'starred', 'admin/sources']) {
        await route(path)
        if (path === 'topics') {
          const size = selector => page.locator('.vora-news-root ' + selector).first().evaluate(el => getComputedStyle(el).fontSize)
          assert.equal(await size('h1.text-ink'), '24px')
          assert.equal(await size('h2[id^="topics-"]'), '15px')
        }
        await shot('news-' + path.replace('/', '-'))
      }
      await route('admin/sources/new')
      await shot('news-admin-sources-new')
      await route('admin/sources')
      await page.locator('.vora-news-page a[href^="/admin/sources/"]:not([href$="/new"])').first().click()
      await shot('news-admin-detail')
      for (const path of ['content', 'import', 'reports', 'runs', 'models', 'prompts', 'selectbench', 'audit']) {
        await route('admin/' + path)
        await shot('news-admin-' + path)
      }
    }
  }
}
