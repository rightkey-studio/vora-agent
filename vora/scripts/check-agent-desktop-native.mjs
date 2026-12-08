import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NATIVE_ROOT, resolveNative } from '../packages/dsh-agent-desktop/native/runtime.js'

const root = await mkdtemp(join(tmpdir(), 'agent-desktop-native-check-'))
try {
  for (const arch of ['arm64', 'x64']) await resolveNative(arch)
  const fixture = join(root, 'bridge-test')
  execFileSync('clang', ['-fobjc-arc', '-Wall', '-Wextra', '-Werror', '-framework', 'AppKit', join(NATIVE_ROOT, 'appkit_bridge_test.m'), '-o', fixture], { stdio: 'inherit' })
  execFileSync(fixture, [], { stdio: 'inherit' })
  await cp(NATIVE_ROOT, join(root, 'native'), { recursive: true })
  const copy = join(root, 'native')
  const runtime = await resolveNative('arm64', copy)
  await writeFile(runtime.binary, 'tampered')
  await assert.rejects(resolveNative('arm64', copy), /校验失败/)
  await writeFile(join(copy, 'appkit_bridge.m'), 'different source')
  await assert.rejects(resolveNative('x64', copy), /源码不一致/)
  await assert.rejects(resolveNative('../arm64'), /架构无效/)
  const manifest = JSON.parse(await readFile(join(copy, 'binaries/darwin-x64/manifest.json'), 'utf8'))
  assert.equal(manifest.version, '0.9.4')
  console.log('Agent Desktop native artifacts: both architectures, source binding and tamper rejection passed')
} finally { await rm(root, { recursive: true, force: true }) }
