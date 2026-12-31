/**
 * Build what is generated from sources but not by the application build: 内容运营's download service for this platform
 * (`--check` leaves it alone; packing builds every platform's) and the settings fields of the context rules.
 */
import process from 'node:process'
import { PARSE_TARGETS, buildParseBinaries } from '../packages/app-content/native/build-parse.mjs'
import { buildContextModules } from './build-context-modules.mjs'

const check = process.argv.includes('--check')
const target = process.platform + '-' + process.arch
if (!check && PARSE_TARGETS[target]) await buildParseBinaries({ targets: [target] })
await buildContextModules({ check })
