import assert from 'node:assert/strict'
import fs from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { startFixture } from './desktop/fixture.mjs'
import { desktopRuntime } from './desktop/runtime.mjs'

// Pictures shrunk by DSH's attachment store on the official application's own
// runtime, whose `readImageRequest` takes another target than Web 0.1.5's
// (KB-253): an avatar over the limit uploaded in the settings becomes one
// within it, and a large picture for Codex comes back with Cindy's long edge.
//   ELECTRON_RUN_AS_NODE=1 "<App>/Contents/MacOS/<executable>" scripts/check-desktop-image-fit.mjs <App.app> [--gate]
// `--gate` takes whatever release the application ships (scripts/upgrade-gate.mjs).
const gate = process.argv.includes('--gate')
const [app] = process.argv.slice(2).filter(arg => arg !== '--gate')
const fixture = gate ? { version: null } : {}
const home = await mkdtemp(join(tmpdir(), 'dsh-desktop-image-fit-'))
const application = await startFixture(app, home, 19398, { plugins: ['@dsh-plugins/dsh-assistant'], ...fixture })
try {
  const { ctx } = application
  const requireDSH = createRequire(join(desktopRuntime(app, fixture), 'node_modules/@deepseek-ai/dsh/package.json'))
  const sharp = (await import(pathToFileURL(requireDSH.resolve('sharp')))).default
  const { AVATAR_MAX_BYTES } = await import('../packages/dsh-assistant/core/partners/avatars.js')
  const { CODEX_IMAGE_EDGE } = await import('../packages/dsh-assistant/core/codex/engine.js')
  const { shrinkForCodex } = await import('../packages/dsh-assistant/dsh/image-fit.js')
  // Noise does not compress, so a modest raster is already megabytes as PNG.
  const noise = async (width, height) => (await sharp(Buffer.from(Array.from({ length: width * height * 3 }, () => Math.floor(Math.random() * 256))), { raw: { width, height, channels: 3 } }).png().toBuffer())
  const large = await noise(2000, 1200)
  assert.ok(large.length > AVATAR_MAX_BYTES, `the sample is over the avatar limit (${large.length} bytes)`)

  const { registry, settings } = ctx.get('assistantPartners')
  const partner = registry.create({ name: 'hx-test-桌面大头像' })
  await settings.uploadAvatar(partner.id, { mediaType: 'image/png', data: large.toString('base64') }, registry.get(partner.id).version)
  const { mediaType, data } = registry.home(partner.id).avatars.read(registry.get(partner.id).avatar)
  const avatar = Buffer.from(data, 'base64')
  const avatarSize = await sharp(avatar).metadata()
  assert.ok(avatar.length <= AVATAR_MAX_BYTES / 2, `the avatar is within half the limit (${avatar.length} bytes)`)
  assert.ok(Math.max(avatarSize.width, avatarSize.height) <= 1024 && Math.abs(avatarSize.width / avatarSize.height - 2000 / 1200) < 0.02, `a 1024-pixel long edge at most, the shape kept (${avatarSize.width}×${avatarSize.height} ${mediaType})`)

  const forCodex = await shrinkForCodex(ctx.get('attachments'), { mediaType: 'image/png', data: large.toString('base64') })
  const codexSize = await sharp(Buffer.from(forCodex.data, 'base64')).metadata()
  assert.equal(Math.max(codexSize.width, codexSize.height), CODEX_IMAGE_EDGE, `Cindy's long edge for Codex (${codexSize.width}×${codexSize.height})`)
  console.log(`Desktop image fit: an avatar over ${AVATAR_MAX_BYTES / 1024 / 1024} MB stored within half of it on a 1024-pixel long edge, and a large picture for Codex shrunk to a ${CODEX_IMAGE_EDGE}-pixel long edge, both by the attachment store, passed`)
} finally {
  await application.shutdown.shutdown(0)
  fs.rmSync(home, { recursive: true, force: true })
}
