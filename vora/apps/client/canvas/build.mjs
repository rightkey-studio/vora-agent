/** Development switch of the 画布 mode. Without it the client holds none of the mode's code. */
import { join } from 'node:path'

/** @returns {boolean} Whether this build was asked for the mode: `VORA_CANVAS=1`. Releases never set it. */
export const canvasEnabled = () => process.env.VORA_CANVAS === '1'

/** @param {boolean} enabled Resolve the shell's `vora-canvas` import to the mode, or to nothing. */
export function canvasClientPlugin(enabled) {
  return { name: 'vora-canvas', setup(build) {
    build.onResolve({ filter: /^vora-canvas$/ }, () => ({ path: join(import.meta.dirname, enabled ? 'index.jsx' : 'off.mjs') }))
  } }
}
