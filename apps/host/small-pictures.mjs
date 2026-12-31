/** Makes a picture small enough to travel to a phone. */
import { createRequire } from 'node:module'
import { join } from 'node:path'

const MOST_PIXELS = 100 * 1000 * 1000

/**
 * @param {string} runtime Folder of the installed runtime, which has the image library.
 * @returns {(payload: { path: string, edge: number }) => Promise<{ data: Uint8Array, mediaType: string }>} A still copy no longer than `edge` on
 *   either side, turned as the camera noted and without what else the camera wrote into it.
 */
export function createSmallPictures(runtime) {
  const require = createRequire(join(runtime, 'package.json'))
  // A large picture takes hundreds of megabytes while it is read, so one waits for the other.
  let before = Promise.resolve()
  function open(path) {
    const sharp = require('sharp')
    // The library keeps files it has read open, and Windows then refuses to delete or replace the user's picture.
    sharp.cache(false)
    return sharp(path, { limitInputPixels: MOST_PIXELS })
  }
  return ({ path, edge }) => {
    const made = before.then(() => open(path).rotate().resize(edge, edge, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer())
    before = made.catch(() => { /* Whoever asked for it hears of it. */ })
    return made.then(data => ({ data, mediaType: 'image/webp' }))
  }
}
