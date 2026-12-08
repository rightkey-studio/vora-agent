import { createRequire } from 'node:module'
import { readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

export const DSH_VERSION = process.versions.electron ? '0.2.1-rc.3' : '0.1.5-rc.2'
export const NODE_VERSION = process.versions.electron ? 'v24.21.0' : 'v26.9.0'
if (process.version !== NODE_VERSION) throw new Error(`RC.2 verification requires Node ${NODE_VERSION}; got ${process.version}`)
const configured = process.env.DSH_RUNTIME_ROOT
if (!configured || !isAbsolute(configured)) throw new Error('DSH_RUNTIME_ROOT must name the absolute target @deepseek-ai/dsh package directory')
export const runtimeRoot = realpathSync(configured)
const manifest = JSON.parse(readFileSync(join(runtimeRoot, 'package.json'), 'utf8'))
if (manifest.name !== '@deepseek-ai/dsh' || manifest.version !== DSH_VERSION) throw new Error(`Expected DSH ${DSH_VERSION}; got ${manifest.name}@${manifest.version}`)
export const requireDSH = createRequire(join(runtimeRoot, 'package.json'))
export const runtimeBin = join(runtimeRoot, 'lib/bin.js')
