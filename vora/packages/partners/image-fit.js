import { IMAGE_EDGE } from './core/engine/turn-input.js'
import { EngineError } from './core/engine/interface.js'
import { AVATAR_MAX_BYTES } from './core/partners/avatars.js'
import { PartnerError } from './core/partners/errors.js'

// Pictures made smaller by DSH's attachment store, as the version it would
// send a model (its own encoder): an avatar needs no more than a 1024-pixel
// long edge within half the avatar limit; a picture for an engine that
// runs a local program keeps Cindy's long edge (KB-253).
//
// `readImageRequest` takes its target in two shapes: Web 0.1.5 a pixel budget
// (`maxPixels`), Desktop 0.2 a box the long edge is fitted to (`width`,
// `height`). Each line checks only its own fields, so the target carries both;
// on Web the edge becomes the same pixel budget, so a wide picture may keep a
// longer edge with no more pixels.
const fitWithin = (edge, maxBytes) => Object.freeze({ width: edge, height: edge, maxPixels: edge * edge, maxBytes })
export const AVATAR_FIT = fitWithin(1024, AVATAR_MAX_BYTES / 2)
export const ENGINE_IMAGE_FIT = fitWithin(IMAGE_EDGE, 2 * 1024 * 1024)

const canReencode = attachments => typeof attachments?.saveImage === 'function' && typeof attachments.readImageRequest === 'function'

async function reencode(attachments, { mediaType, data }, target) {
  const fitted = await attachments.readImageRequest(await attachments.saveImage({ data: Buffer.from(data, 'base64'), mediaType }), target)
  return { mediaType: fitted.mediaType, data: Buffer.from(fitted.data).toString('base64') }
}

/** An avatar picture over the stored limit, made to fit; refused when the host cannot. */
export async function fitAvatar(attachments, image) {
  if (!canReencode(attachments)) throw new PartnerError('avatar-too-large', `这台电脑的 DeepSeek Harness 不能缩小图片，头像图片不能超过 ${AVATAR_MAX_BYTES / 1024 / 1024} MB`)
  try {
    return await reencode(attachments, image, AVATAR_FIT)
  } catch (error) {
    if (attachments.isAttachmentError?.(error)) throw new PartnerError('invalid-avatar', `这张图片不能用作头像：${error.message}`)
    throw error
  }
}

/** A large picture for a local program's engine, shrunk; without the attachment store it goes as it is, as Cindy does when it cannot shrink one. */
export async function shrinkForEngine(attachments, image) {
  if (!canReencode(attachments)) return image
  try {
    return await reencode(attachments, image, ENGINE_IMAGE_FIT)
  } catch (error) {
    if (attachments.isAttachmentError?.(error)) throw new EngineError('invalid-image', `图片无法发送：${error.message}`)
    throw error
  }
}
