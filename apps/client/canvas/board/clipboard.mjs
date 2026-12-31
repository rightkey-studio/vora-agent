/** A still picture as other programs paste it. */
/** @returns {Promise<Uint8Array>} The picture as PNG, the one kind every program takes. */
export async function pngOf(src) {
  const response = await fetch(src)
  if (!response.ok) throw new Error('unreadable')
  const blob = await response.blob()
  if (blob.type === 'image/png') return new Uint8Array(await blob.arrayBuffer())
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    canvas.getContext('2d').drawImage(bitmap, 0, 0)
    return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
  } finally { bitmap.close() }
}
