import { requireDSH } from './dsh-runtime.mjs'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm, stat, realpath, symlink, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { ensureContentRoot } from '../packages/dsh-content/dsh/config.js'
import { BINARY, storeDirectory, storeIdentifier } from '../packages/dsh-content/dsh/social-browser.js'
import { bindWorkbench, createContentRpcHandler } from '../packages/dsh-content/dsh/index.js'
import { SocialLibrary } from '../packages/dsh-content/dsh/social-library.js'
import { WorkbenchCoordinator } from '../packages/dsh-workbench/dsh/coordinator.js'
import { WorkbenchStore } from '../packages/dsh-workbench/dsh/model/store.js'
import { Workbench } from '../packages/dsh-workbench/dsh/model/workbench.js'
import { DESKTOP_APP, migrateOverrides, migrateProfile, profileCli } from './migrate-super-dsh.mjs'

const root = await realpath(await mkdtemp(join(tmpdir(), 'product-split-')))
try {
  const previous = join(root, 'inspiration'), webkit = join(root, 'webkit')
  const previousStore = join(webkit, 'DSHInspirationBrowser', 'WebsiteDataStore', '8c4ca134-c546-5e60-98a9-c5d421c91d81')
  await mkdir(previous, { recursive: true, mode: 0o700 })
  await writeFile(join(previous, 'login-fixture'), 'preserved-session')
  await mkdir(previousStore, { recursive: true })
  await writeFile(join(previousStore, 'Cookies'), 'douyin-login')
  const target = ensureContentRoot(root, { webkit })
  assert.equal(await readFile(join(target, 'login-fixture'), 'utf8'), 'preserved-session')
  assert.equal(await readFile(join(storeDirectory(storeIdentifier('douyin'), BINARY, webkit), 'Cookies'), 'utf8'), 'douyin-login', 'the former installation brings its login store along')
  assert.equal((await stat(target)).mode & 0o777, 0o700)
  assert.equal(ensureContentRoot(root, { webkit }), target, 'migration is idempotent')
  await mkdir(previous)
  assert.throws(() => ensureContentRoot(root, { webkit }), /同时存在/)
  assert.equal(await readFile(join(target, 'login-fixture'), 'utf8'), 'preserved-session')
  await rm(previous, { recursive: true })
  await symlink(target, previous)
  assert.throws(() => ensureContentRoot(root, { webkit }), /真实目录/)
  await rm(previous)
  // A directory without the former installation never reaches the WebKit stores, so an isolated run cannot move
  // the user's real logins.
  const isolated = join(root, 'isolated'), untouched = join(webkit, 'DSHInspirationBrowser', 'WebsiteDataStore', 'other')
  await mkdir(untouched, { recursive: true })
  ensureContentRoot(isolated, { webkit: join(root, 'unused-webkit') })
  assert.ok(existsSync(untouched))

  const store = new WorkbenchStore(join(root, 'workbench.sqlite'))
  const workbench = new Workbench(store)
  const space = workbench.createSpace({ key: 'INS', name: '灵感' }, { kind: 'human', ref: 'ui' }).space
  const workbenchProvider = (version = 2) => {
    const coordinator = new WorkbenchCoordinator({}, workbench)
    return { coordinator, plugin: ctx.plugin(scope => { scope.provide('workbenchCapture', { version, submit: value => coordinator.capture(value) }); scope.effect(() => () => coordinator.close()) }) }
  }
  const payload = { spaceId: space.id, originKind: 'connector', contentBlocks: [{ type: 'text', text: 'existing collection' }, { type: 'url', url: 'https://www.douyin.com/video/123' }], contextText: '抖音 · 作者', externalRefs: [{ platform: 'douyin', accountId: 'self', contentId: '123' }], idempotencyKey: 'social:douyin:self:123' }

  const { Context } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/cordis')))
  const ctx = new Context()
  const library = new SocialLibrary({ root: join(root, 'isolated-browser') })
  bindWorkbench(ctx, library)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(library.submitCapture, null)
  assert.equal((await library.dispatch('social/status', {})).length, 2, 'collection browsing is independent')
  const outdated = workbenchProvider(1).plugin
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(library.submitCapture, null, 'a version 1 provider, which filed into triage, is not bound')
  await outdated.dispose()
  const provider = workbenchProvider().plugin
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(typeof library.submitCapture, 'function')
  const capture = library.submitCapture(payload)
  assert.equal(capture.created, true)
  assert.deepEqual([capture.item.key, capture.item.status, capture.item.someday], ['INS-1', 'todo', true], 'deliveries land in the chosen space as「将来也许」')
  assert.equal(library.submitCapture(payload).created, false, 'cross-plugin retries retain the original idempotency key')
  const retained = library.submitCapture
  await provider.dispose(); await new Promise(resolve => setImmediate(resolve))
  assert.equal(library.submitCapture, null, 'disabled workbench cannot retain a stale storage callback')
  assert.throws(() => retained(payload), /工作台已停用/, 'a callback kept across disable fails explicitly instead of reporting success')
  assert.equal((await library.dispatch('social/status', {})).length, 2)
  const second = workbenchProvider().plugin
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(library.submitCapture(payload).item.id, capture.item.id)
  const handler = createContentRpcHandler(library)
  assert.equal((await handler('social/status', {})).ok, true)
  assert.equal((await handler('social/status', { cookie: 'private' })).error.code, 'bad-request')
  const signal = AbortSignal.abort()
  assert.equal((await handler('social/connect', { platform: 'douyin' }, signal)).error.code, 'aborted')
  assert.equal(library.sessions.size, 0)
  await library.dispose()
  assert.equal((await handler('social/status', {})).error.code, 'unavailable')
  await second.dispose(); await ctx.fiber.dispose(); store.close()
  const reopened = new WorkbenchStore(join(root, 'workbench.sqlite'))
  assert.equal(new Workbench(reopened).getItem({ itemId: capture.item.id }).item.id, capture.item.id)
  reopened.close()

  const patch = '- id: dsh-plugins-assistant\n  disabled: false\n- id: dsh-plugins-dsh-remote\n  disabled: true\n- id: third-party\n  disabled: true\n'
  const migrated = migrateOverrides(patch)
  assert.equal(migrated, patch.replace('dsh-plugins-assistant', 'dsh-assistant'))
  assert.equal(migrateOverrides(migrated), migrated)

  // Profile migration: the CLI belongs to the profile's runtime, Desktop must be quit, and an install the CLI only half
  // wrote (dependency without bundle, then "Already up to date") stops before the old package is removed, then repairs.
  assert.equal(profileCli('web', {}), 'dsh')
  assert.equal(profileCli('desktop', {}), join(DESKTOP_APP, 'Contents/Resources/runtime/cli/bin/dsh'))
  {
    const home = join(root, 'migrate-home'), profile = join(home, 'profiles', 'desktop'), log = join(root, 'cli.log')
    await mkdir(join(profile, 'node_modules', '@dsh-plugins'), { recursive: true })
    const manifest = { dependencies: { '@dsh-plugins/dsh-skin': 'link:/gone/dsh-skin' }, dsh: { profile: { bundles: ['@dsh-plugins/dsh-skin'] } } }
    await writeFile(join(profile, 'package.json'), JSON.stringify(manifest))
    await writeFile(join(profile, 'cordis.patch.yml'), '[]\n')
    const oldSource = join(root, 'old-dsh-skin')
    await mkdir(oldSource)
    await symlink(oldSource, join(profile, 'node_modules', '@dsh-plugins', 'dsh-skin'))
    const cli = join(root, 'fake-dsh')
    await writeFile(cli, `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path')
const [, , , , profile, verb, ...rest] = process.argv
const file = path.join(process.env.DSH_HOME, 'profiles', profile, 'package.json')
const manifest = JSON.parse(fs.readFileSync(file, 'utf8')), bundles = manifest.dsh.profile.bundles
fs.appendFileSync(process.env.FAKE_LOG, verb + ' ' + rest.map(item => path.basename(item)).join(' ') + '\\n')
for (const item of rest.filter(item => item !== '--offline')) {
  const name = verb === 'add' ? '@dsh-plugins/' + path.basename(item) : item
  if (verb === 'remove') { delete manifest.dependencies[name]; manifest.dsh.profile.bundles = bundles.filter(row => row !== name); continue }
  if (manifest.dependencies[name]) continue
  manifest.dependencies[name] = 'link:' + item
  if (process.env.FAKE_MODE !== 'partial') bundles.push(name)
}
fs.writeFileSync(file, JSON.stringify(manifest))
`, { mode: 0o755 })
    const env = mode => ({ ...process.env, DSH_HOME: home, FAKE_LOG: log, FAKE_MODE: mode })
    await assert.rejects(migrateProfile('desktop', { env: env('ok'), cli, running: () => true }), /正在运行/)
    await assert.rejects(migrateProfile('desktop', { env: { ...env('ok'), DSH_DESKTOP_APP: join(root, 'missing.app') }, running: () => false }), /找不到 Desktop 内置 CLI/)
    await assert.rejects(stat(log), { code: 'ENOENT' }, 'no CLI call before the preconditions hold')
    await assert.rejects(migrateProfile('desktop', { env: env('partial'), cli, running: () => false }), /未完整写入.*dsh-theme/)
    let state = JSON.parse(await readFile(join(profile, 'package.json'), 'utf8'))
    assert.ok(state.dependencies['@dsh-plugins/dsh-skin'] && state.dependencies['@dsh-plugins/dsh-theme'], 'the old package stays while the new one is incomplete')
    await migrateProfile('desktop', { env: env('ok'), cli, running: () => false })
    state = JSON.parse(await readFile(join(profile, 'package.json'), 'utf8'))
    assert.deepEqual(Object.keys(state.dependencies), ['@dsh-plugins/dsh-theme']); assert.deepEqual(state.dsh.profile.bundles, ['@dsh-plugins/dsh-theme'])
    assert.deepEqual((await readFile(log, 'utf8')).trim().split('\n'), ['add --offline dsh-theme', 'remove dsh-theme', 'add --offline dsh-theme', 'remove dsh-skin'], 'the half-written package is removed and added again')
  }
  {
    // A package renamed in this repository leaves its old source directory behind as a dangling link. The CLI resolves
    // every listed bundle on each change, so the old package goes first, then the new one is added.
    const home = join(root, 'renamed-home'), profile = join(home, 'profiles', 'desktop'), log = join(root, 'renamed.log')
    await mkdir(join(profile, 'node_modules', '@dsh-plugins'), { recursive: true })
    await writeFile(join(profile, 'package.json'), JSON.stringify({ dependencies: { '@dsh-plugins/dsh-skin': 'link:/gone/dsh-skin' }, dsh: { profile: { bundles: ['@dsh-plugins/dsh-skin'] } } }))
    await writeFile(join(profile, 'cordis.patch.yml'), '[]\n')
    await symlink('/gone/dsh-skin', join(profile, 'node_modules', '@dsh-plugins', 'dsh-skin'))
    await migrateProfile('desktop', { env: { ...process.env, DSH_HOME: home, FAKE_LOG: log, FAKE_MODE: 'ok' }, cli: join(root, 'fake-dsh'), running: () => false })
    assert.deepEqual((await readFile(log, 'utf8')).trim().split('\n'), ['remove dsh-skin', 'add --offline dsh-theme'])
    assert.deepEqual(JSON.parse(await readFile(join(profile, 'package.json'), 'utf8')).dsh.profile.bundles, ['@dsh-plugins/dsh-theme'])
    await assert.rejects(stat(join(profile, 'node_modules', '@dsh-plugins', 'dsh-skin')), { code: 'ENOENT' }, 'the dangling link of the removed package is pruned')
  }
  const layers = new Set(['platform', 'foundation', 'interaction', 'control', 'product'])
  for (const directory of await readdir(new URL('../packages/', import.meta.url))) {
    const pkg = JSON.parse(await readFile(new URL('../packages/' + directory + '/package.json', import.meta.url)))
    if (pkg.private && pkg.name === '@vora/' + directory && !pkg.dsh) continue
    assert.match(directory, /^dsh-[a-z0-9-]+$/)
    assert.equal(pkg.name, '@dsh-plugins/' + directory)
    assert.equal(pkg.dsh.meta.name, directory)
    assert.ok(layers.has(pkg.dsh.meta.layer))
  }
  console.log('product split passed: independent lifecycle, unavailable dependency, reconnect, persistent dedup, secure login migration, preset overrides and package naming')
} finally { await rm(root, { recursive: true, force: true }) }
