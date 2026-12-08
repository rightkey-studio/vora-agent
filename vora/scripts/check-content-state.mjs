import assert from 'node:assert/strict'
import { SocialBrowserState } from '../packages/dsh-content/dsh/social-state.js'

const status = (platform = 'douyin', id = 'one', state = 'connected') => ({ platform, state, hasSavedSession: true, account: { id } })
const work = id => ({ id, title: id })
const page = (ids, cursor = null) => ({ items: ids.map(work), cursor })
const refresh = (ids, cursor = null, extra = {}) => ({ status: status(), scope: 'favorites', folderId: '', folders: { items: [{ id: 'folder', name: '分类' }], cursor: null }, works: page(ids, cursor), ...extra })
function fixture() {
  const requests = []
  const browser = new SocialBrowserState((method, payload, signal) => new Promise((resolve, reject) => requests.push({ method, payload, signal, resolve, reject })), () => {})
  browser.consume(status()); browser.consume(status('xiaohongshu'))
  return { browser, requests, take: () => { assert.ok(requests.length); return requests.shift() } }
}
{
  const { browser, take, requests } = fixture()
  let reading = browser.refresh(); take().resolve(refresh(['a', 'b'], 'p2')); await reading
  const query = browser.query(); query.scrollTop = 480
  reading = browser.loadWorks(); const request = take()
  await browser.loadWorks(); assert.equal(requests.length, 0, 'only one append may run')
  request.resolve(page(['b', 'c'], 'p3')); await reading
  assert.deepEqual(query.items.map(item => item.id), ['a', 'b', 'c']); assert.equal(query.scrollTop, 480)
  reading = browser.loadWorks(); take().resolve(page(['d'], 'p3')); await reading
  assert.match(query.moreError, /新内容/); assert.equal(query.cursor, 'p3'); assert.equal(query.items.length, 3)
  await browser.loadWorks(); assert.equal(requests.length, 0, 'cursor stall stops automatic append')
  reading = browser.retryWorks(); take().resolve(page(['d'], 'p4')); await reading
  assert.equal(query.items.length, 4); assert.equal(query.moreError, '')
  reading = browser.loadWorks(); take().resolve(page(['d'], 'p5')); await reading
  assert.match(query.moreError, /新内容/, 'duplicate-only response stops append even with new cursor')
  reading = browser.retryWorks(); take().reject(new Error('网络失败')); await reading
  assert.equal(query.cursor, 'p4'); assert.equal(query.scrollTop, 480)
  reading = browser.refresh(); take().reject(new Error('刷新失败')); await reading
  assert.equal(query.items.length, 4); assert.equal(query.cursor, 'p4'); assert.equal(query.scrollTop, 480)
  reading = browser.refresh(); take().resolve(refresh(['new'], 'next')); await reading
  assert.deepEqual(query.items.map(item => item.id), ['new']); assert.equal(query.cursor, 'next'); assert.equal(query.scrollTop, 0)
}
{
  const { browser, take } = fixture()
  let loading = browser.refresh(); take().resolve(refresh(['a'], 'next')); await loading
  browser.query().scrollTop = 600
  loading = browser.select('folder', 'folder'); take().resolve(page(['folder-item'])); await loading
  browser.query().scrollTop = 400
  loading = browser.select('likes'); take().resolve(page(['liked'])); await loading
  await browser.select('favorites'); assert.equal(browser.query().scope, 'folder'); assert.equal(browser.query().scrollTop, 400)
  browser.source.favourite = 'favorites:'; await browser.select('favorites'); assert.equal(browser.query().scrollTop, 600)
  const append = browser.loadWorks(), late = take()
  loading = browser.select('likes'); await loading; assert.equal(late.signal.aborted, true)
  late.resolve(page(['late'])); await append
  assert.deepEqual(browser.query().items.map(item => item.id), ['liked'])
  browser.switchPlatform('xiaohongshu'); assert.equal(browser.query().items.length, 0)
  browser.switchPlatform('douyin'); assert.equal(browser.query().scope, 'likes')
}
{
  const { browser, take } = fixture()
  let loading = browser.refresh(); take().resolve(refresh(['old'], 'next')); await loading
  browser.source.selected = { work: work('old') }
  const folders = browser.loadFolders(), folderRequest = take()
  const works = browser.loadWorks(), worksRequest = take()
  browser.consume(status('douyin', 'two'))
  assert.equal(folderRequest.signal.aborted, true); assert.equal(worksRequest.signal.aborted, true)
  assert.equal(browser.query().items.length, 0); assert.equal(browser.source.selected, null)
  folderRequest.resolve({ items: [{ id: 'old-folder' }], cursor: null }); worksRequest.resolve(page(['late']))
  await Promise.all([folders, works]); assert.equal(browser.source.folders.length, 0); assert.equal(browser.query().items.length, 0)
  loading = browser.refresh(); take().resolve(refresh(['two-item'], null, { status: status('douyin', 'two') })); await loading
  assert.equal(browser.query().items[0].id, 'two-item')
  loading = browser.refresh(); take().resolve(refresh(['three-item'], null, { status: status('douyin', 'three') })); await loading
  assert.equal(browser.source.accountId, 'three'); assert.equal(browser.query().items[0].id, 'three-item')
}
{
  const { browser, take } = fixture()
  let loading = browser.refresh(); take().resolve(refresh(['a'], 'next')); await loading
  browser.source.selected = { work: work('a') }; const selected = browser.source.selected
  loading = browser.refresh(); take().resolve(refresh([], null, { folders: { items: [], error: { message: '分类失败' } }, works: { items: [], error: { message: '作品失败' } } })); await loading
  assert.equal(browser.source.folderError, '分类失败'); assert.equal(browser.query().error, '作品失败')
  assert.equal(browser.query().items[0].id, 'a'); assert.equal(browser.source.folders.length, 1); assert.equal(browser.query().cursor, 'next'); assert.equal(browser.source.selected, selected)
  const folders = browser.loadFolders(), folderRequest = take()
  const works = browser.loadWorks(), worksRequest = take()
  folderRequest.resolve({ items: [{ id: 'another', name: '另外' }], cursor: null }); worksRequest.resolve(page(['b']))
  await Promise.all([folders, works]); assert.equal(browser.source.folderError, ''); assert.equal(browser.query().items.length, 2)
  browser.consume(status('douyin', 'one', 'paused')); await browser.loadWorks(); assert.equal(browser.controllers.size, 0)
}
{
  const { browser, take } = fixture()
  let loading = browser.refresh(); take().resolve(refresh(['a'], 'next', { folders: { items: [{ id: 'folder' }], cursor: 'folder-next' } })); await loading
  loading = browser.refresh(); take().resolve(refresh(['a'], 'next', { folders: { items: [], error: { message: '首批分类失败' } } })); await loading
  loading = browser.loadFolders(); const retry = take(); assert.equal(retry.payload.cursor, undefined, 'retry repeats the failed first folder page')
  retry.resolve({ items: [{ id: 'reloaded' }], cursor: 'fresh' }); await loading
  assert.deepEqual(browser.source.folders.map(folder => folder.id), ['reloaded'])
  const previous = browser.loadWorks(), stale = take(); browser.suspend()
  const resumed = browser.loadWorks(), current = take()
  stale.resolve(page(['stale'])); await previous
  assert.equal(browser.query().loading, true, 'cancelled completion cannot clear the resumed loading state')
  current.resolve(page(['b'])); await resumed
  assert.deepEqual(browser.query().items.map(work => work.id), ['a', 'b'])
}
{
  const { browser, take } = fixture()
  const connecting = browser.control('connect'), old = take()
  const closing = browser.closeAuth(), cancel = take()
  cancel.resolve([status('douyin', 'one', 'saved')]); await closing
  old.resolve([status()]); await connecting
  assert.equal(browser.source.qrOpen, false); assert.equal(browser.source.status.state, 'saved')
  const other = browser.control('connect'), pending = take()
  browser.switchPlatform('xiaohongshu'); const cancellation = take()
  assert.equal(cancellation.method, 'social/cancel-auth')
  pending.resolve([status('douyin', 'one', 'authorizing')]); cancellation.resolve([status('douyin', 'one', 'saved')]); await other
  await Promise.resolve(); assert.equal(browser.sources.get('douyin').qrOpen, false)
  browser.source.qrOpen = true; browser.dispose(); assert.equal(take().method, 'social/cancel-auth')
  assert.equal(browser.disposed, true)
}
{
  const { browser, take } = fixture()
  const connecting = browser.control('connect'), old = take()
  const closing = browser.closeAuth(); take().resolve([status('douyin', 'one', 'saved')]); await closing
  old.reject(Object.assign(new Error('旧扫码错误'), { details: { status: status('douyin', 'one', 'authorizing') } })); await connecting
  assert.equal(browser.source.status.state, 'saved'); assert.equal(browser.source.authError, '')
}
{
  const { browser, take, requests } = fixture()
  const firstConnect = browser.control('connect'), oldConnect = take()
  const closing = browser.closeAuth(), cancel = take()
  await browser.control('connect'); assert.equal(requests.length, 0, 'wait for cancellation acknowledgement before generating another ticket')
  cancel.resolve([status('douyin', 'one', 'saved')]); await closing
  const secondConnect = browser.control('connect'), newConnect = take()
  oldConnect.resolve([status()]); await firstConnect
  assert.equal(browser.source.busy, 'connect', 'old completion must retain the new authentication loading state')
  assert.equal(browser.source.status.state, 'saved'); assert.equal(browser.source.qrOpen, true)
  newConnect.resolve([status('douyin', 'one', 'authorizing')]); await secondConnect
  assert.equal(browser.source.busy, ''); assert.equal(browser.source.status.state, 'authorizing')
  const firstCancel = browser.closeAuth(), oldCancel = take()
  const secondCancel = browser.closeAuth(), newCancel = take()
  newCancel.resolve([status('douyin', 'one', 'saved')]); await secondCancel
  oldCancel.reject(new Error('旧取消失败')); await firstCancel
  assert.equal(browser.source.notice, '', 'an earlier cancellation failure cannot overwrite the latest authentication state')
}
{
  // Works render as soon as the refresh returns; Douyin folders follow in their own request.
  const { browser, take, requests } = fixture()
  const reading = browser.refresh()
  const first = take()
  assert.equal(first.method, 'social/refresh')
  first.resolve(refresh(['a'], null, { folders: null }))
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(browser.query().items.map(item => item.id), ['a'], 'works show before the folders arrive')
  assert.equal(browser.query().loading, false)
  const folders = take()
  assert.equal(folders.method, 'social/folders'); assert.equal(folders.payload.cursor, undefined, 'folders start from the first page')
  folders.resolve({ items: [{ id: 'folder', name: '分类' }], cursor: null }); await reading
  assert.deepEqual(browser.source.folders.map(folder => folder.id), ['folder'])
  assert.equal(requests.length, 0)
}
console.log('content query state passed: append fences, cursor stalls, cache restoration, partial refresh, account isolation and auth cancellation')
