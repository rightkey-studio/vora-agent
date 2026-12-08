import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// A picture over the avatar limit becomes the avatar instead of being refused:
// the Host has DSH's attachment store re-encode it (KB-253), whether the user
// uploads it in the settings or the partner takes one from the conversation
// with self_profile_update. A real Web Host, so the store's own encoder runs.
const script = fileURLToPath(import.meta.url)

if (process.argv[2] === 'host') await host()
else {
  const isolation = createCheckEnvironment('check-partner-avatar-fit')
  try {
    const child = spawnSync(process.execPath, [script, 'host'], { stdio: 'inherit', env: process.env, timeout: 300_000 })
    assert.equal(child.status, 0, 'host phase failed')
    console.log('partner avatar fit passed: a picture over 2 MB uploaded in the settings and one the partner takes from its conversation are shrunk by DSH\'s attachment store to a real avatar within the limit, one over 10 MB and bytes that are no image are refused with the avatar unchanged; a large picture for Codex shrunk by the same store')
  } finally { isolation.remove() }
}

async function host() {
  const { startPartnerHost } = await import('./partner-host.mjs')
  const { requireDSH } = await import('./dsh-runtime.mjs')
  const { createPartnerRpc } = await import('../packages/dsh-assistant/dsh/partner-rpc.js')
  const { partnerTools } = await import('../packages/dsh-assistant/core/engine/tools.js')
  const { AVATAR_MAX_BYTES, AVATAR_SOURCE_MAX_BYTES, avatarMediaType } = await import('../packages/dsh-assistant/core/partners/avatars.js')
  const sharp = (await import(requireDSH.resolve('sharp'))).default
  const runtime = await startPartnerHost()
  try {
    const { registry, settings } = runtime
    const rpc = createPartnerRpc(runtime.ctx.get('assistantPartners'), { retiredSessionIds: () => [] })
    // Noise does not compress, so a modest raster is already megabytes as PNG.
    const noise = async side => (await sharp(Buffer.from(Array.from({ length: side * side * 3 }, () => Math.floor(Math.random() * 256))), { raw: { width: side, height: side, channels: 3 } }).png().toBuffer())
    const large = await noise(1100)
    assert.ok(large.length > AVATAR_MAX_BYTES && large.length < AVATAR_SOURCE_MAX_BYTES, `the sample is between the limits (${large.length} bytes)`)
    const stored = partner => {
      const { mediaType, data } = registry.home(partner.id).avatars.read(registry.get(partner.id).avatar)
      return { mediaType, bytes: Buffer.from(data, 'base64') }
    }
    const assertFitted = async (partner, label) => {
      const { mediaType, bytes } = stored(partner)
      assert.match(registry.get(partner.id).avatar, /^upload:[0-9a-f]{64}\.(png|jpg|webp)$/, label)
      assert.equal(avatarMediaType(bytes), mediaType, `${label}: the file is the type it is stored as`)
      assert.ok(bytes.length <= AVATAR_MAX_BYTES / 2, `${label}: within the limit (${bytes.length} bytes)`)
      const { width, height } = await sharp(bytes).metadata()
      assert.ok(width * height <= 1024 * 1024 && width === height, `${label}: a megapixel at most, the shape kept (${width}×${height})`)
    }

    // The settings' upload.
    const uploaded = registry.create({ name: 'hx-test-大头像' })
    await rpc('partners/avatar/upload', { partnerId: uploaded.id, expectedVersion: registry.get(uploaded.id).version, mediaType: 'image/png', data: large.toString('base64') })
    await assertFitted(uploaded, 'an upload over the limit')
    const kept = registry.get(uploaded.id).avatar
    const huge = Buffer.concat([large, Buffer.alloc(AVATAR_SOURCE_MAX_BYTES)])
    await assert.rejects(rpc('partners/avatar/upload', { partnerId: uploaded.id, expectedVersion: registry.get(uploaded.id).version, mediaType: 'image/png', data: huge.toString('base64') }), { code: 'avatar-too-large' })
    const broken = Buffer.concat([large.subarray(0, 64), Buffer.alloc(AVATAR_MAX_BYTES)])
    await assert.rejects(rpc('partners/avatar/upload', { partnerId: uploaded.id, expectedVersion: registry.get(uploaded.id).version, mediaType: 'image/png', data: broken.toString('base64') }), { code: 'invalid-avatar' })
    assert.equal(registry.get(uploaded.id).avatar, kept, 'a refused picture leaves the avatar as it was')

    // The partner's own change, from the newest image in its conversation.
    const generated = registry.create({ name: 'hx-test-生成的图' })
    const sessionId = registry.restoreCanonical(generated.id).session.id
    const image = registry.home(generated.id).attachments.save({ mediaType: 'image/png', data: large.toString('base64') })
    registry.appendMessage(sessionId, { role: 'user', source: 'user', content: { text: 'hx 用这张', images: [image] } })
    const tools = Object.fromEntries(partnerTools(registry, generated.id, () => [], () => {}, settings).map(tool => [tool.name, tool]))
    const result = await tools.self_profile_update.execute({ version: registry.get(generated.id).version, avatar: 'latest-image' })
    assert.deepEqual(result.applied, ['头像'])
    await assertFitted(generated, 'the newest image in the conversation')

    // The same store shrinks a large picture for Codex (B-003): this line by
    // the pixel budget of Cindy's long edge, Desktop by the edge itself
    // (check-desktop-image-fit).
    const { shrinkForCodex } = await import('../packages/dsh-assistant/dsh/image-fit.js')
    const { CODEX_IMAGE_EDGE } = await import('../packages/dsh-assistant/core/codex/engine.js')
    const big = await sharp(Buffer.from(Array.from({ length: 2400 * 1600 * 3 }, () => Math.floor(Math.random() * 256))), { raw: { width: 2400, height: 1600, channels: 3 } }).png().toBuffer()
    const forCodex = await sharp(Buffer.from((await shrinkForCodex(runtime.ctx.get('attachments'), { mediaType: 'image/png', data: big.toString('base64') })).data, 'base64')).metadata()
    assert.ok(forCodex.width * forCodex.height <= CODEX_IMAGE_EDGE * CODEX_IMAGE_EDGE && forCodex.width < 2400, `a picture for Codex within the budget of Cindy's long edge (${forCodex.width}×${forCodex.height})`)
  } finally {
    await runtime.stop()
  }
}
