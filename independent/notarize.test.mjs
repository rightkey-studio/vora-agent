import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createBuilderConfig } from './builder-config.mjs'
import { notarizeDiskImage, notaryCredentials, verifyNotarized } from './notarize.mjs'
import { packageTarget } from './package.mjs'

function credentials(t) {
  const dir = mkdtempSync(join(tmpdir(), 'vora-notarize-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const key = join(dir, 'key.p8')
  writeFileSync(key, 'key')
  return { APPLE_API_KEY: key, APPLE_API_KEY_ID: 'ID', APPLE_API_ISSUER: 'issuer' }
}

test('notarization names every missing credential and a key file that is not there', t => {
  const env = credentials(t)
  assert.deepEqual(notaryCredentials(env), { appleApiKey: env.APPLE_API_KEY, appleApiKeyId: 'ID', appleApiIssuer: 'issuer' })
  assert.throws(() => notaryCredentials({ APPLE_API_KEY_ID: 'ID' }), /requires APPLE_API_KEY, APPLE_API_ISSUER$/)
  assert.throws(() => notaryCredentials({ ...env, APPLE_API_KEY: env.APPLE_API_KEY + '.gone' }), /existing \.p8 file/)
})

test('a signed macOS build stops before any work when it could not be notarized', async () => {
  await assert.rejects(packageTarget({ target: 'mac-arm64', signed: true, env: { VORA_MACOS_SIGNING_IDENTITY: 'Test (TEAM)' } }), /requires APPLE_API_KEY/)
  await assert.rejects(packageTarget({ target: 'mac-arm64', signed: true, env: {} }), /VORA_MACOS_SIGNING_IDENTITY/)
})

test('the DMG is submitted with the credentials, and only signed macOS builds submit it', async t => {
  const env = credentials(t)
  const sent = []
  await notarizeDiskImage('/out/a.dmg', env, async options => { sent.push(options) })
  assert.deepEqual(sent, [{ appPath: '/out/a.dmg', ...notaryCredentials(env) }])

  const config = options => createBuilderConfig({ target: 'mac-arm64', version: '0.1.8', appDir: '/app', runtimeDir: '/runtime', outputDir: '/out',
    env: { VORA_MACOS_SIGNING_IDENTITY: 'Test (TEAM)' }, ...options })
  assert.equal(config({ signed: false }).artifactBuildCompleted, undefined)
  assert.equal(config({ signed: true, skipNotarization: true }).artifactBuildCompleted, undefined)
  const { artifactBuildCompleted } = config({ signed: true })
  await artifactBuildCompleted({ file: '/out/a.zip' })
  await assert.rejects(async () => artifactBuildCompleted({ file: '/out/a.dmg' }), /requires APPLE_API_KEY/)
})

test('a package passes only with a stapled ticket and a notarized source', () => {
  const runner = (stapled, verdict) => command => command.endsWith('xcrun') ? { ok: stapled, output: 'ticket' } : verdict
  const accepted = { ok: true, output: 'a.app: accepted\nsource=Notarized Developer ID\norigin=Developer ID Application: Test' }
  verifyNotarized('/out/a.app', runner(true, accepted))
  verifyNotarized('/out/a.dmg', runner(true, accepted))
  assert.throws(() => verifyNotarized('/out/a.app', runner(false, accepted)), /no stapled ticket/)
  // What a Mac with Gatekeeper turned off says about an ad-hoc signed app.
  assert.throws(() => verifyNotarized('/out/a.app', runner(true, { ok: true, output: 'a.app: accepted\noverride=security disabled' })), /does not accept/)
  assert.throws(() => verifyNotarized('/out/a.app', runner(true, { ok: true, output: 'a.app: accepted\nsource=Developer ID' })), /does not accept/)
})
