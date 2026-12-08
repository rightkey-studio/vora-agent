import { publicKey, requireValue, thumbprint, verifyMessage } from './protocol.js'

export async function trustedServiceKey(pinned, metadata, serviceOrigin) {
  const current = publicKey(metadata.serviceKey)
  if (!pinned) return current
  let key = publicKey(pinned)
  if (await thumbprint(key) === await thumbprint(current)) return current
  const rotations = metadata.rotations
  requireValue(Array.isArray(rotations) && rotations.length <= 32, 'SERVICE_KEY_CHANGED')
  for (const rotation of rotations) {
    if (rotation.from !== await thumbprint(key)) continue
    const proof = await verifyMessage(rotation.proof, key, 'eva-key-rotation+jws')
    requireValue(proof.serviceOrigin === serviceOrigin && proof.previous === rotation.from, 'SERVICE_KEY_CHANGED')
    key = publicKey(proof.nextKey)
  }
  requireValue(await thumbprint(key) === await thumbprint(current), 'SERVICE_KEY_CHANGED')
  return current
}
