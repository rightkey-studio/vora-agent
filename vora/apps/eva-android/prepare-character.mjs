import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { characterBundle } from '../../packages/dsh-call/mobile/assets.js'
const { manifest } = await characterBundle({ snapshot: () => ({ view: { model: 'eva', theme: 'light', motion: true, tracking: true, action: 'idle' } }) })
await writeFile(join(process.argv[2], 'preview-character.json'), JSON.stringify(manifest))
