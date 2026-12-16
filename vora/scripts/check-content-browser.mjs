import assert from 'node:assert/strict'
import { createCipheriv, pbkdf2Sync, createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BINARY, BUNDLES, adoptPreviousStores, launchConnection, clearConnection, legacyCookies, storeDirectory, storeIdentifier, verifyBrowserBundle, verifyWindowsBrowser } from '../packages/dsh-content/dsh/social-browser.js'
import { SocialLibrary } from '../packages/dsh-content/dsh/social-library.js'

const root = await mkdtemp(join(tmpdir(), 'content-browser-'))
try {
  // Stores are stable per platform and valid UUIDs, so the system keeps one directory per platform.
  const douyin = storeIdentifier('douyin')
  assert.match(douyin, /^[0-9A-F]{8}-[0-9A-F]{4}-5[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/)
  assert.equal(storeIdentifier('douyin'), douyin)
  assert.notEqual(storeIdentifier('xiaohongshu'), douyin)

  // Logins saved under the former 灵感来源 window move to the new program and store names; a store already in
  // use under the new name is never overwritten, and an emptied former directory is removed.
  {
    const webkit = join(root, 'webkit')
    const previousStore = (platform, binary = 'DSHInspirationBrowser') => {
      const hex = createHash('sha256').update('dsh-inspiration:' + platform).digest('hex').slice(0, 32)
      const id = [hex.slice(0, 8), hex.slice(8, 12), '5' + hex.slice(13, 16), ((parseInt(hex[16], 16) & 3) | 8).toString(16) + hex.slice(17, 20), hex.slice(20, 32)].join('-')
      return join(webkit, binary, 'WebsiteDataStore', id)
    }
    await mkdir(previousStore('douyin'), { recursive: true })
    await writeFile(join(previousStore('douyin'), 'Cookies'), 'douyin-login')
    adoptPreviousStores({ webkit })
    assert.equal(await readFile(join(storeDirectory(storeIdentifier('douyin'), BINARY, webkit), 'Cookies'), 'utf8'), 'douyin-login', 'the login moves with its store')
    assert.equal(existsSync(join(webkit, 'DSHInspirationBrowser')), false, 'the emptied former directory is removed')
    adoptPreviousStores({ webkit })
    await mkdir(previousStore('douyin'), { recursive: true })
    await writeFile(join(previousStore('douyin'), 'Cookies'), 'stale-login')
    await mkdir(previousStore('xiaohongshu'), { recursive: true })
    adoptPreviousStores({ webkit })
    assert.equal(await readFile(join(storeDirectory(storeIdentifier('douyin'), BINARY, webkit), 'Cookies'), 'utf8'), 'douyin-login', 'a store in use is never overwritten')
    assert.equal(await readFile(join(previousStore('douyin'), 'Cookies'), 'utf8'), 'stale-login', 'the former copy is left, not deleted')
    assert.ok(existsSync(storeDirectory(storeIdentifier('xiaohongshu'), BINARY, webkit)))
    adoptPreviousStores({ webkit: join(root, 'no-webkit') })
  }

  // A modified binary never starts.
  const tampered = join(root, 'tampered')
  await verifyWindowsBrowser()
  const windows = join(tampered, 'binaries', 'win32-x64')
  await cp(join(BUNDLES, 'win32-x64'), windows, { recursive: true })
  await cp(join(BUNDLES, '..', 'SocialBrowser.cs'), join(tampered, 'SocialBrowser.cs'))
  await writeFile(join(windows, 'WebView2Loader.dll'), 'corrupt')
  await assert.rejects(verifyWindowsBrowser(windows), /校验失败/)
  if (process.platform !== 'win32') {
    await cp(join(BUNDLES, 'darwin-' + process.arch), tampered, { recursive: true })
    await writeFile(join(tampered, BINARY), Buffer.from('not the shipped binary'))
    await assert.rejects(verifyBrowserBundle(tampered), /校验失败|签名/)
    await verifyBrowserBundle(join(BUNDLES, 'darwin-' + process.arch))
  }

  // Clearing a platform removes its WebKit store first; if that fails it stays signed in and says so.
  const cleared = []
  const clearRoot = join(root, 'clear')
  await mkdir(join(clearRoot, 'douyin'), { recursive: true, mode: 0o700 })
  const library = new SocialLibrary({ root: clearRoot, requestInterval: 0, launch: async () => { throw new Error('unused') }, clearConnectionData: async platform => { cleared.push(platform); throw new Error('store busy') } })
  await assert.rejects(library.dispatch('social/disconnect', { platform: 'douyin' }), error => error.code === 'clear-failed')
  assert.deepEqual(cleared, ['douyin'])
  assert.equal(library.status().find(row => row.platform === 'douyin').hasSavedSession, true, 'a failed clear keeps the platform reported as signed in')
  assert.ok(existsSync(join(clearRoot, 'douyin')))
  library.clearConnectionData = async platform => { cleared.push(platform) }
  assert.equal((await library.dispatch('social/disconnect', { platform: 'douyin' })).find(row => row.platform === 'douyin').state, 'disconnected')
  assert.equal(existsSync(join(clearRoot, 'douyin')), false)
  await library.dispose()

  if (process.platform === 'win32') {
    const profile = join(root, '抖音 profile')
    await mkdir(profile)
    const context = await launchConnection({ platform: 'douyin', path: profile })
    const page = context.pages()[0]
    try {
      assert.equal(await page.evaluate(async value => value + 1, 41), 42)
      assert.equal(await page.evaluate(() => '中文🦊'), '中文🦊')
      await assert.rejects(page.evaluate(() => { throw Error('page failure') }), /page failure/)
      await assert.rejects(page.goto('http://127.0.0.1/'), /invalid url/)
      await assert.rejects(page.goto('https://example.org/'), /invalid url/)
      assert.equal(await page.setVisible(true), true)
      const hidden = once(context, 'hidden', { signal: AbortSignal.timeout(10000) })
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        'if (!(Get-Process -Id ' + page.connection.child.pid + ').CloseMainWindow()) { throw "window not found" }'], { windowsHide: true })
      await hidden
      assert.equal(await page.evaluate(() => 42), 42, 'closing the login window keeps its WebView alive')
      assert.equal(await page.setVisible(true), true)
      assert.equal(await page.setVisible(false), true)
      const pending = page.evaluate(() => new Promise(resolve => { window.finishRead = resolve }))
      await page.evaluate(() => window.finishRead(7))
      assert.equal(await pending, 7)
    } finally { await context.close() }
    assert.equal(page.isClosed(), true)
    assert.ok(existsSync(join(profile, 'WebView2')))
  }

  if (process.platform === 'darwin') {
    // A Chrome profile of the previous connector: cookies encrypted as Chrome does under Playwright's mock
    // keychain, with the host digest prefix of database version 24.
    const profile = join(root, 'profile')
    await mkdir(join(profile, 'Default'), { recursive: true, mode: 0o700 })
    await writeFile(join(profile, 'dsh-auth-state.json'), '{}', { mode: 0o600 })
    await writeFile(join(profile, 'Preferences'), '{}')
    const key = pbkdf2Sync('mock_password', 'saltysalt', 1003, 16, 'sha1')
    const encrypt = (host, value) => {
      const cipher = createCipheriv('aes-128-cbc', key, Buffer.alloc(16, 0x20))
      return Buffer.concat([Buffer.from('v10'), cipher.update(Buffer.concat([createHash('sha256').update(host).digest(), Buffer.from(value)])), cipher.final()]).toString('hex')
    }
    const expires = (Date.now() / 1000 + 86400 + 11644473600) * 1e6
    execFileSync('/usr/bin/sqlite3', [join(profile, 'Default', 'Cookies'), [
      'create table meta(key text, value text); insert into meta values("version","24");',
      'create table cookies(host_key text, name text, encrypted_value blob, path text, expires_utc integer, is_secure integer, is_httponly integer);',
      `insert into cookies values(".douyin.com","fixture_session",X'${encrypt('.douyin.com', 'migrated-value')}',"/",${Math.round(expires)},1,1);`,
      `insert into cookies values(".example.com","foreign",X'${encrypt('.example.com', 'never')}',"/",${Math.round(expires)},1,1);`,
    ].join('')])

    const migrated = await legacyCookies(profile, 'douyin.com')
    assert.deepEqual(migrated.map(cookie => [cookie.domain, cookie.name, cookie.value, cookie.secure, cookie.httpOnly]), [['.douyin.com', 'fixture_session', 'migrated-value', true, true]], 'only the platform cookies move, decrypted')
    assert.ok(Math.abs(migrated[0].expires - (Date.now() / 1000 + 86400)) < 5)
    assert.equal(await legacyCookies(join(root, 'no-profile'), 'douyin.com'), null)

    // The real connection window against a temporary store: handshake, page scripts, migration, blocking of
    // non-web schemes and clearing, all without touching the network.
    const store = '0E0E0E0E-2222-4333-8444-555555555555'
    const context = await launchConnection({ platform: 'douyin', path: profile, store })
    assert.deepEqual(await readdir(profile), ['dsh-auth-state.json'], 'the migrated Chrome profile keeps only the plugin state')
    const page = context.pages()[0]
    assert.equal(await page.evaluate(value => value.a + 1, { a: 41 }), 42)
    assert.equal(await page.evaluate(() => JSON.parse('{"id":7123456789012345678}', (_k, v, c) => typeof v === 'number' && !Number.isSafeInteger(v) ? c.source : v).id), '7123456789012345678', 'large ids keep their digits')
    await assert.rejects(page.evaluate(() => { throw new Error('page-side failure') }), /page-side failure/)
    await page.evaluate(() => { location.href = 'bitbrowser://cc/' })
    await new Promise(resolve => setTimeout(resolve, 500))
    assert.equal(await page.evaluate(() => location.protocol), 'about:', 'a custom scheme never leaves the window')
    await assert.rejects(page.goto('http://127.0.0.1/'), /invalid url/, 'only https pages load')
    assert.equal(await page.setVisible(false), true, 'a hidden window is off every screen (macOS pulls titled windows back on screen unless told not to)')
    await context.close()
    assert.equal(page.isClosed(), true)
    await clearConnection('douyin', store)
    assert.equal(existsSync(storeDirectory(store)), false, 'clearing deletes the store')
  }
  console.log('content connection window checks passed on ' + process.platform)
} finally {
  await rm(root, { recursive: true, force: true, maxRetries: 10 })
}
