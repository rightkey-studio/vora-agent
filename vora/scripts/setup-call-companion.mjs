import { resolve, join } from 'node:path'
import { buildCompanionBundles } from '../packages/dsh-call/companion/build.js'
import { prepareCompanion, verifyCompanion } from '../packages/dsh-call/companion/artifact.js'
import { ROOT } from '../packages/dsh-call/dsh/config.js'

const supplied = process.argv.indexOf('--directory')
if (supplied >= 0 && !process.argv[supplied + 1]) throw Error('必须提供窗口组件目录')
if (process.platform !== 'darwin') throw Error('桌面悬浮组件构建需要 macOS')
const directory = resolve(supplied >= 0 ? process.argv[supplied + 1] : join(ROOT, 'companion'))
await buildCompanionBundles()
await prepareCompanion(join(directory, 'current'))
await verifyCompanion(join(directory, 'current'))
console.log('桌面悬浮组件已准备并校验：' + join(directory, 'current'))
