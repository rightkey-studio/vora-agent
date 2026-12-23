/** Bundle player.ts with the Live2D engine into player.js: `node packages/theme/live2d/build.mjs`. Needs the live2d-studio checkout beside this repository. */
import { build } from 'esbuild'
import { join } from 'node:path'

const at = name => join(import.meta.dirname, name)
await build({
  entryPoints: [at('player.ts')], outfile: at('player.js'), bundle: true, format: 'esm', target: 'chrome140', legalComments: 'none',
  banner: { js: '// Built from player.ts by build.mjs; do not edit. Contains the rendering engine of live2d-studio (MIT, Copyright (c) 2026 LobeHub; see LICENSE).' },
})
