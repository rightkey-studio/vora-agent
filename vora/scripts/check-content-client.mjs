import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'
import { SOCIAL_CSS } from '../packages/dsh-content/dsh/social-styles.js'
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://localhost/', pretendToBeVisual: true })
const prior = new Map()
for (const key of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'HTMLFormElement', 'Image', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'Node', 'NodeFilter', 'DocumentFragment', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle']) {
  prior.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); globalThis[key] = dom.window[key]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
// jsdom has no ResizeObserver; Radix measures tooltip arrows with it.
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
dom.window.Element.prototype.scrollIntoView = function () {}
const require = createRequire(import.meta.url), React = require('react'), { createRoot } = require('react-dom/client'), { act } = React
let client, app
window.__ModuleLoader__ = { load({ factory }) { client = factory(require) } }
new Function('window', await readFile(new URL('../packages/dsh-content/dsh/client.js', import.meta.url), 'utf8'))(window)
const cleanups = [], calls = []
let finishDetail = null
let fail = false, nextName = '已恢复的收藏', pendingRefresh = null
const parseRecords = []
let statuses = [
  { platform: 'douyin', label: '抖音', state: 'saved', hasSavedSession: true, account: { id: 'one', name: '测试账号' }, auth: null },
  { platform: 'xiaohongshu', label: '小红书', state: 'disconnected', hasSavedSession: false, account: null, auth: null },
]
const current = platform => statuses.find(row => row.platform === platform)
const update = (platform, changes) => { Object.assign(current(platform), changes) }
const rpc = async (_channel, endpoint, payload, signal) => {
  calls.push({ endpoint, payload, signal })
  if (endpoint === 'social/status') return { ok: true, value: structuredClone(statuses) }
  if (endpoint === 'social/detail') { if (finishDetail) await finishDetail; return { ok: true, value: { id: 'work', title: nextName, author: '作者', type: 'images', images: ['/image-one', '/image-two', '/image-three'], sourceUrl: 'https://www.douyin.com/video/123', publishedAt: new Date(2026, 9, 28).getTime(), likeCount: 12800, collectCount: 940 } } }
  const status = current(payload.platform)
  if (endpoint === 'social/connect') update(payload.platform, { state: 'authorizing', hasSavedSession: true, auth: { imageUrl: '/dsh-content/media/qr/test', expiresAt: Date.now() + 120000 } })
  else if (endpoint === 'social/cancel-auth') update(payload.platform, { state: 'login-required', auth: null, message: '扫码等待已取消' })
  else if (endpoint === 'social/verify') update(payload.platform, { state: 'connected', reason: null })
  else if (endpoint === 'social/refresh') {
    if (pendingRefresh) await pendingRefresh
    if (fail) {
      update(payload.platform, { state: 'paused', reason: 'verification-required', message: '需要安全验证' })
      return { ok: false, error: { code: 'verification-required', message: '需要安全验证', details: { domainCode: 'verification-required', status: structuredClone(status) } } }
    }
    update(payload.platform, { state: 'connected', account: status.account || { id: 'xhs-one', name: '测试账号' } })
    return { ok: true, value: { status: structuredClone(status), scope: 'favorites', folderId: '', folders: { items: [], cursor: null }, works: { items: [{ id: 'work', title: nextName, author: '作者', type: 'images', images: [], cover: '/cover', coverWidth: 600, coverHeight: 600 }], cursor: null } } }
  }
  if (endpoint === 'social/works') return { ok: true, value: { items: [], hasMore: false, cursor: null } }
  if (endpoint === 'parse/records') return { ok: true, value: { records: structuredClone(parseRecords), moved: {} } }
  if (endpoint === 'parse/submit') {
    parseRecords.unshift({ id: 'parsed-work', platform: 'douyin', input: payload.text, state: 'parsing', createdAt: new Date().toISOString(), content: { id: 'work', title: '解析出的作品', author: '作者', kind: 'images' }, media: [] })
    return { ok: true, value: { created: [{ id: 'parsed-work' }], existing: [] } }
  }
  return { ok: true, value: structuredClone(statuses) }
}
client.apply({ inject(names, callback) {
  assert.deepEqual(names, ['assistantApps', 'connection'])
  callback({ connection: { rpc: { call: rpc } }, assistantApps: { register(entry) { app = entry; return () => {} } }, effect(callback) { const cleanup = callback(); if (cleanup) cleanups.push(cleanup) } })
} })
let root = createRoot(document.getElementById('app'))
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
const find = label => { const node = [...document.querySelectorAll('button')].find(node => (node.getAttribute('aria-label') || node.textContent.trim()).endsWith(label)); assert.ok(node, 'Missing button: ' + label); return node }
const click = async label => { await act(async () => { const node = find(label); if (node.getAttribute('role') === 'tab') node.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); node.click() }); await settle() }
// The host's floating corner beside 对话: the page portals its parse ball here.
const floatSlot = document.body.appendChild(document.createElement('div'))
const mount = async () => { await act(async () => root.render(React.createElement(app.component, { active: true, floatSlot }))); await settle() }
// Stands in for the host's own ⌘K / Ctrl+K session search, bound on the document as page handlers usually are.
let hostShortcuts = 0
document.addEventListener('keydown', event => { if (event.key === 'k' && (event.ctrlKey || event.metaKey)) hostShortcuts++ })
// Radix menus open from the keyboard in jsdom (no PointerEvent); items select on click.
const choosePlatform = async name => {
  await act(async () => document.querySelector('.org-social-platform-crumb').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))); await settle()
  const item = [...document.querySelectorAll('[role="menuitemradio"]')].find(node => node.textContent.startsWith(name))
  assert.ok(item, 'Missing platform: ' + name)
  await act(async () => item.click()); await settle()
}
const loadAs = (image, width, height) => act(async () => { Object.defineProperties(image, { naturalWidth: { value: width, configurable: true }, naturalHeight: { value: height, configurable: true } }); image.dispatchEvent(new Event('load')) })
// A page turn slides the image track for 250 ms before the index moves.
const slide = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 300)) })
const typeSearch = async value => {
  const input = document.querySelector('.org-social-search input')
  await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })) }); await settle()
}
try {
  await mount()
  assert.match(document.body.textContent, /已恢复的收藏/)
  assert.equal(calls.filter(row => row.endpoint === 'social/refresh').length, 1)
  assert.equal(calls.some(row => ['social/folders', 'social/works', 'social/connect'].includes(row.endpoint)), false)
  assert.equal(document.querySelector('[type="checkbox"]'), null)
  assert.equal(document.querySelectorAll('.org-social-top').length, 1, 'one bar: no second row of tabs or folders')
  assert.equal(document.querySelector('.org-social-platform-crumb').getAttribute('aria-label'), '平台：抖音')
  assert.equal(find('收藏').getAttribute('aria-checked'), 'true', 'the bar switches the source between 收藏 and 喜欢')
  assert.ok(find('收藏').querySelector('svg[fill="currentColor"]') && find('喜欢').querySelector('svg[fill="currentColor"]'), 'both sources carry a solid icon')
  assert.ok(document.querySelector('.org-social-strip [role="tab"][data-state="active"]'), 'folders live in the strip under 收藏')
  assert.equal(document.querySelector('[role="menu"]'), null)
  assert.doesNotMatch(document.querySelector('.org-social-top').textContent, /已连接|已加载|扫码登录/, 'a healthy connection shows no status text')
  assert.equal(document.querySelector('.org-social-dot'), null)
  assert.equal(document.querySelector('.org-social-kind').getAttribute('aria-label'), '图文')
  let resolveDetail
  finishDetail = new Promise(resolve => { resolveDetail = resolve })
  await act(async () => document.querySelector('.org-social-card-open').click()); await settle()
  assert.equal(document.querySelector('.org-social-image-open img[data-current]').getAttribute('src'), '/cover', 'cached cover appears while the detail API is pending')
  resolveDetail(); finishDetail = null; await settle()
  assert.ok(document.querySelector('.org-social-reader[role="dialog"]'), 'details always use a modal Dialog')
  const readerRatio = () => document.querySelector('.org-social-reader').style.getPropertyValue('--reader-media-ratio')
  await loadAs(document.querySelector('.org-social-image-open img[data-current]'), 800, 600)
  assert.equal(readerRatio(), String(4 / 3), 'the reader opens in the shape of the first media it measures')
  await act(async () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))); await settle()
  assert.notEqual(document.querySelector('.org-social-search')?.getAttribute('data-open'), 'true', 'the shortcut opens nothing over an open reader')
  assert.equal(hostShortcuts, 0, 'and still never reaches the host')
  assert.ok(document.querySelector('.org-social-detail-stage .org-social-image-open'))
  assert.match(document.querySelector('.org-social-detail-head').textContent, /作者/)
  assert.deepEqual([...document.querySelectorAll('.org-social-meta-row')].map(row => row.querySelector('dt').textContent + '=' + row.querySelector('dd').textContent), ['发布=2026-10-28', '点赞=1.3万', '收藏=940'], 'facts come first as labelled rows; a count the platform did not return stays out')
  assert.ok(document.querySelector('.org-social-meta').compareDocumentPosition(document.querySelector('.org-social-description')) & 4, 'the work text follows the facts')
  assert.equal(document.querySelectorAll('.org-social-gallery-dot').length, 3, 'an image set shows one progress dot per image')
  assert.equal(find('收起正文').getAttribute('aria-expanded'), 'true', 'the work text starts open')
  assert.ok(document.querySelector('.org-social-description'))
  await click('收起正文')
  assert.equal(document.querySelector('.org-social-text-body').getAttribute('data-state'), 'closed', 'the text folds before it leaves')
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 260)) })
  assert.equal(document.querySelector('.org-social-description'), null)
  assert.equal(find('显示正文').getAttribute('aria-expanded'), 'false')
  await click('显示正文')
  assert.ok(document.querySelector('.org-social-description'))
  const cardsBefore = [...document.querySelectorAll('.org-social-card')]
  assert.ok([...document.querySelectorAll('button')].every(node => !/排列$/.test(node.getAttribute('aria-label') || '')), 'the material view has one grid and no layout switch')
  await act(async () => document.querySelector('[aria-label="全屏查看图片"]').click()); await settle()
  const viewer = document.querySelector('[data-image-viewer]')
  assert.ok(viewer)
  await act(async () => viewer.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
  await slide()
  assert.match(viewer.querySelector('img[data-current]').alt, /第2张/)
  await act(async () => viewer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); await settle()
  assert.equal(document.querySelector('[data-image-viewer]'), null)
  assert.ok(document.querySelector('.org-social-detail'), 'first Escape closes only the image viewer')
  assert.match(document.querySelector('.org-social-image-open img[data-current]').alt, /第2张/)
  assert.equal(document.activeElement.getAttribute('aria-label'), '全屏查看图片', 'closing the nested dialog restores the image trigger focus')
  const detailCalls = calls.filter(row => row.endpoint === 'social/detail').length
  await act(async () => document.querySelector('.org-social-image-open img[data-current]').dispatchEvent(new Event('error')))
  await click('重试读取媒体')
  assert.equal(calls.filter(row => row.endpoint === 'social/detail').length, detailCalls, 'media retry does not refetch details')
  await act(async () => document.querySelector('.org-social-image-open').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
  assert.ok(document.querySelector('.org-social-gallery-track[data-animate]'), 'the track slides to the neighbour before the index moves')
  assert.match(document.querySelector('.org-social-image-open img[data-current]').alt, /第2张/)
  await slide()
  assert.match(document.querySelector('.org-social-image-open img[data-current]').alt, /第3张/)
  await loadAs(document.querySelector('.org-social-image-open img[data-current]'), 600, 1200)
  assert.equal(readerRatio(), String(4 / 3), 'turning to an image of another shape letterboxes it instead of resizing the reader')
  assert.equal(document.querySelectorAll('.org-social-image-open .org-social-gallery-slide').length, 2, 'the last image keeps only its previous neighbour on the track')
  await act(async () => document.querySelector('.org-social-image-open').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
  await slide()
  assert.match(document.querySelector('.org-social-image-open img[data-current]').alt, /第3张/, 'gallery stops at its final image')
  await act(async () => document.querySelector('[aria-label="关闭预览"]').click())
  assert.ok(document.querySelector('.org-social-reader[data-leaving]'), 'the reader shrinks back before it unmounts')
  // Radix returns focus in a task after the reader's effects clean up, so settle once more before looking.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 260)) }); await settle()
  assert.equal(document.querySelector('.org-social-detail'), null)
  assert.equal(document.activeElement, cardsBefore[0].querySelector('button'), 'closing details restores the original card focus')
  // A pointer open hands focus back without a ring, so Escape or the arrow keys afterwards light up nothing.
  const focusCalls = [], nativeFocus = window.HTMLElement.prototype.focus
  window.HTMLElement.prototype.focus = function (options) { focusCalls.push({ element: this, options }); return nativeFocus.call(this, options) }
  try {
    await act(async () => document.querySelector('.org-social-card-open').dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail: 1 }))); await settle()
    assert.ok(focusCalls.some(call => call.element.classList.contains('org-social-reader')), 'a pointer open lands on the reader panel')
    await act(async () => document.querySelector('.org-social-reader').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 260)) }); await settle()
    const restored = focusCalls.findLast(call => call.element.classList.contains('org-social-card-open'))
    assert.equal(restored?.options?.focusVisible, false, 'after a pointer open the card takes focus back without a focus ring')
  } finally { window.HTMLElement.prototype.focus = nativeFocus }
  // No focus rings (U-034): nothing draws an outline or glow on focus; the search field only turns its border accent.
  const rings = [...SOCIAL_CSS.matchAll(/([^{}]*:focus(?:-visible|-within)?[^{}]*)\{([^}]*)\}/g)].filter(([, , body]) => /(?:^|;)\s*outline:\s*(?!none)/.test(body) || /box-shadow/.test(body))
  assert.deepEqual(rings.map(([, selector]) => selector.trim()), [], 'the content page draws no focus ring')
  // A menu returns focus to its trigger ringed only when the keyboard opened it.
  const menuFocus = [], focusBefore = window.HTMLElement.prototype.focus
  window.HTMLElement.prototype.focus = function (options) { menuFocus.push({ element: this, options }); return focusBefore.call(this, options) }
  try {
    const crumb = document.querySelector('.org-social-platform-crumb')
    const closeMenu = async () => { await act(async () => document.querySelector('.org-social-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); await settle() }
    const returned = () => menuFocus.findLast(call => call.element === crumb)?.options?.focusVisible
    await act(async () => crumb.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, button: 0 }))); await settle()
    assert.ok(document.querySelector('.org-social-menu'), 'the pointer opens the platform menu')
    await closeMenu()
    assert.equal(returned(), false, 'Escape after a pointer open hands focus back without a ring')
    await act(async () => crumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))); await settle()
    await closeMenu()
    assert.equal(returned(), true, 'Escape after a keyboard open keeps the ring on the trigger')
  } finally { window.HTMLElement.prototype.focus = focusBefore }
  assert.deepEqual([...document.querySelectorAll('.org-social-card')], cardsBefore, 'opening and closing details keeps the grid mounted and ordered')
  await click('刷新')
  assert.equal(calls.filter(row => row.endpoint === 'social/refresh').length, 2)
  fail = true
  await click('刷新')
  assert.match(document.body.textContent, /需要安全验证/)
  assert.match(document.body.textContent, /已恢复的收藏/, 'loaded data survives a platform pause')
  assert.equal(find('喜欢').disabled, true, 'the source cannot change while reading is paused')
  assert.ok(document.querySelector('.org-social-dot'), 'the refresh button carries the failure light')
  assert.ok(find('继续读取'))
  const pausedCalls = calls.length
  await settle(); await settle()
  assert.equal(calls.length, pausedCalls, 'pause must not start verification or login automatically')
  fail = false
  await click('继续读取')
  assert.equal(find('喜欢').disabled, false)
  assert.equal(document.querySelector('.org-social-dot'), null)
  // The search shortcut is Ctrl+K off Apple systems (⌘K on them). The collapsed button shows its keycap; pressing it on
  // this page opens and focuses the field, and the host's own handler for the same keys never sees the event.
  assert.equal(document.querySelector('.org-social-search-trigger kbd').textContent, 'Ctrl K')
  await act(async () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))); await settle()
  assert.equal(hostShortcuts, 0, 'the host session search is held back on this page')
  assert.equal(document.querySelector('.org-social-search').getAttribute('data-open'), 'true')
  assert.equal(document.activeElement, document.querySelector('.org-social-search input'), 'the shortcut lands in the search field')
  assert.equal(document.querySelector('.org-social-search-key').textContent, 'Ctrl K')
  assert.equal(find('搜索作品').getAttribute('aria-keyshortcuts'), 'Control+K')
  await act(async () => document.querySelector('.org-social-search input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); await settle()
  assert.equal(document.querySelector('.org-social-search').getAttribute('data-open'), 'false', 'Escape on an empty field closes it')
  // 对标 sits beside 素材 in the bar, marked as not open yet; it shows only that, and the shortcut still never reaches the host.
  const viewItem = name => [...document.querySelectorAll('[aria-label="视图"] [role="radio"]')].find(node => node.textContent.startsWith(name))
  assert.equal(viewItem('素材').getAttribute('aria-checked'), 'true', 'the page opens on 素材')
  assert.ok(viewItem('对标').hasAttribute('data-pending'))
  assert.equal(viewItem('对标').textContent, '对标，暂未开放', 'assistive tech hears that 对标 is not open yet')
  const cardsInMaterial = document.querySelectorAll('.org-social-card').length
  await act(async () => viewItem('对标').click()); await settle()
  assert.match(document.querySelector('.org-social-whole h2').textContent, /对标账号暂未开放/)
  assert.equal(document.querySelector('[aria-label="来源"]'), null, 'favourites and likes leave the bar on 对标')
  assert.equal(document.querySelector('.org-social-search'), null)
  assert.equal(document.querySelector('[role="tablist"]'), null, 'and so does the folder strip')
  assert.ok(document.querySelector('.org-social-platform-crumb'), 'the platform applies to both views')
  await act(async () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))); await settle()
  assert.equal(hostShortcuts, 0, 'with nothing to search the page still keeps the shortcut from the host')
  await act(async () => viewItem('素材').click()); await settle()
  assert.equal(document.querySelectorAll('.org-social-card').length, cardsInMaterial, 'back on 素材 the list is as it was')
  // 下载 on a card parses the work where it is: the page stays on 素材, the card shows its stage and the parse ball in the
  // host's floating corner lists it. A finished parse names itself beside the ball, and 去下载 goes to its record.
  const downloadButtons = () => [...document.querySelectorAll('.org-social-parse-act')]
  assert.deepEqual(downloadButtons().map(node => node.textContent), downloadButtons().map(() => '下载'), 'cards say 下载, never 解析')
  assert.equal(floatSlot.querySelector('.org-dock-ball'), null, 'with no parse records the corner holds no ball')
  await act(async () => downloadButtons()[0].click()); await settle()
  assert.equal(viewItem('素材').getAttribute('aria-checked'), 'true', 'a card 下载 stays on 素材')
  assert.equal(calls.filter(row => row.endpoint === 'parse/submit').length, 1, 'a work not parsed yet is sent to 内容解析')
  assert.match(document.querySelector('.org-social-parsing').textContent, /读取作品/, 'the card shows the stage it is in')
  const ball = floatSlot.querySelector('.org-dock-ball')
  assert.ok(ball, 'the parse ball sits in the host floating corner')
  assert.match(floatSlot.querySelector('.org-dock-window').textContent, /进行中 1.*解析出的作品.*读取作品/, 'its window lists the work in progress with its stage')
  await act(async () => ball.click()); await settle()
  assert.equal(floatSlot.querySelector('.org-dock-window').hasAttribute('data-open'), true, 'a click on the ball opens the window too')
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))); await settle()
  assert.equal(floatSlot.querySelector('.org-dock-window').hasAttribute('data-open'), false, 'Esc closes the window')
  assert.equal(document.querySelector('.org-social-card') !== null, true, 'and leaves the page as it was')
  parseRecords[0].state = 'done'
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 1100)) }); await settle()
  assert.match(floatSlot.querySelector('.org-dock-notice')?.textContent || '', /已解析 解析出的作品去下载/, 'a finished parse names itself beside the ball')
  assert.ok(floatSlot.querySelector('.org-dock-dot'), 'and the ball marks a result not looked at yet')
  assert.equal(document.querySelector('.org-social-parsed')?.textContent, '已解析', 'the card shows it is parsed')
  await act(async () => floatSlot.querySelector('.org-dock-go').click()); await settle()
  assert.equal(viewItem('解析').getAttribute('aria-checked'), 'true', '去下载 goes to 解析')
  assert.equal(floatSlot.querySelector('.org-dock-ball'), null, 'on 解析 the ball steps away: the records are the page')
  await act(async () => viewItem('素材').click()); await settle()
  // The viewer's 下载 on a work already parsed goes straight to its record, without parsing it again.
  await act(async () => document.querySelector('.org-social-card-open').click()); await settle()
  const readerDownload = document.querySelector('[role="dialog"] [aria-label="下载"]')
  assert.ok(readerDownload, 'the viewer offers 下载')
  assert.equal(readerDownload.nextElementSibling?.getAttribute('aria-label')?.startsWith('在'), true, '下载 sits left of opening it on the platform')
  await act(async () => readerDownload.click()); await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)) }); await settle()
  assert.equal(document.querySelector('[role="dialog"]'), null, 'the viewer steps aside')
  assert.equal(viewItem('解析').getAttribute('aria-checked'), 'true', 'the viewer 下载 on a parsed work lands on its record')
  assert.equal(calls.filter(row => row.endpoint === 'parse/submit').length, 1, 'a parsed work is not sent again')
  await act(async () => viewItem('素材').click()); await settle()
  assert.equal(document.querySelector('.org-social-search').getAttribute('data-open'), 'false')
  // Search filters the loaded list by title, author or text, and says when nothing matches.
  await click('搜索作品')
  await typeSearch('作者')
  assert.equal(document.querySelectorAll('.org-social-card').length, 1)
  assert.match(document.querySelector('.org-social-results').textContent, /找到 1 个作品/)
  await typeSearch('不存在的词')
  assert.equal(document.querySelectorAll('.org-social-card').length, 0)
  assert.match(document.querySelector('.org-social-results').textContent, /没有找到「不存在的词」相关的作品/)
  await click('清除搜索')
  assert.equal(document.querySelectorAll('.org-social-card').length, 1)
  // 喜欢 has no folders, so the strip leaves with it.
  await click('喜欢')
  assert.equal(document.querySelector('.org-social-strip'), null)
  assert.ok(calls.some(row => row.endpoint === 'social/works' && row.payload.scope === 'likes'))
  await click('收藏')
  assert.ok(document.querySelector('.org-social-strip'))
  update('douyin', { account: { id: 'two', name: '切换账号' } }); nextName = '新账号的收藏'
  await click('刷新')
  assert.doesNotMatch(document.body.textContent, /已恢复的收藏/)
  assert.match(document.body.textContent, /新账号的收藏/)
  // Xiaohongshu is closed: its tab only shows that, and nothing signs in, restores or reads it.
  const beforeClosed = calls.length
  await choosePlatform('小红书')
  assert.match(document.querySelector('.org-social-whole').textContent, /小红书暂未开放/)
  assert.equal([...document.querySelectorAll('button')].some(node => node.textContent.trim() === '扫码登录'), false, 'no sign-in on a closed platform')
  await settle(); await settle()
  assert.equal(calls.slice(beforeClosed).filter(row => row.payload?.platform === 'xiaohongshu').length, 0, 'a closed platform sends no request')
  await choosePlatform('抖音')

  await act(async () => root.unmount())
  update('douyin', { state: 'authorizing', account: null, auth: { imageUrl: '/dsh-content/media/qr/reused', expiresAt: Date.now() + 120000 } })
  root = createRoot(document.getElementById('app')); await mount()
  assert.ok(document.querySelector('[role="dialog"]'), 'client reload reattaches to the existing authentication task')
  assert.equal(calls.filter(row => row.endpoint === 'social/connect').length, 0, 'reattaching never starts a new authentication')
  await act(async () => document.querySelector('[aria-label="取消扫码登录"]').click()); await settle()
  assert.equal(document.querySelector('[role="dialog"]'), null)
  assert.equal(calls.filter(row => row.endpoint === 'social/cancel-auth').length, 1)

  await act(async () => root.unmount())
  update('douyin', { state: 'saved', account: { id: 'two', name: '测试账号' }, auth: null })
  let release
  pendingRefresh = new Promise(resolve => { release = resolve })
  root = createRoot(document.getElementById('app')); await mount()
  const pending = calls.filter(row => row.endpoint === 'social/refresh').at(-1)
  await choosePlatform('小红书')
  assert.equal(pending.signal.aborted, true)
  release(); pendingRefresh = null; await settle()
  assert.doesNotMatch(document.body.textContent, /新账号的收藏/, 'late responses cannot populate another platform')
  console.log('content client passed: Loader build, source switch in the bar, one grid without a layout switch, 下载 parsing in place with the parse ball, its window, finished notice and 去下载, the viewer 下载 on a parsed work going to its record, whole-card selection, reader shrink-back and focus, facts before the 显示正文 / 收起正文 text, nested image viewer/focus/Escape, gallery bounds, media retry, automatic restore, QR reattachment/cancellation, structured pauses with the failure light, search and its shortcut, 收藏 / 喜欢 switch with the folder strip, platform menu, account changes and stale responses')
} finally {
  await act(async () => root.unmount())
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
  for (const cleanup of cleanups.reverse()) cleanup()
  dom.window.close()
  for (const [key, descriptor] of prior) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key] }
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
}
