import { mkdtemp, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { buildCallEcho } from './build-call-echo.mjs'
import { NATIVE_FILES, nativeDirectory } from '../packages/dsh-call/dsh/native-build.js'
const run = promisify(execFile), directory = await mkdtemp(join(tmpdir(), 'dsh-echo-check-'))
try {
  for (const file of NATIVE_FILES) await copyFile(new URL(file, nativeDirectory), join(directory, file))
  const library = await buildCallEcho(directory, run, process.argv[2])
  await run('xcrun', ['clang++', '-std=c++20', '-O2', new URL('./check-dsh-call-echo-native.cc', import.meta.url).pathname, library, '-framework', 'CoreFoundation', '-o', join(directory, 'check-echo')])
  const result = await run(join(directory, 'check-echo'), [], { timeout: 30000 })
  console.log(result.stdout.trim())
} finally { await rm(directory, { recursive: true, force: true }) }
