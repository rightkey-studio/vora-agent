import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'
import { verifyRuntime, verifyRuntimeAsync } from '../apps/host/runtime-check.mjs'
import { isMachO, signingPlan, signRuntime } from './sign-runtime.mjs'
import { computeRuntimeDigest } from './verify-installer.mjs'

const header = (...words) => {
  const buffer = Buffer.alloc(16)
  words.forEach((word, index) => buffer.writeUInt32BE(word, index * 4))
  return buffer
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'vora-sign-runtime-'))
  const runtime = join(root, 'runtime')
  const write = (rel, content) => {
    mkdirSync(join(runtime, rel, '..'), { recursive: true })
    writeFileSync(join(runtime, rel), content)
  }
  write('node_modules/a/bin/tool', header(0xcffaedfe, 0x0100000c))
  write('node_modules/a/lib/addon.node', header(0xcafebabe, 2))
  write('node_modules/a/Kit.app/Contents/Info.plist', '<plist/>')
  write('node_modules/a/Kit.app/Contents/Frameworks/Inner.framework/Inner', header(0xfeedfacf, 1))
  write('node_modules/a/classes/Main.class', header(0xcafebabe, 0x00000034))
  write('node_modules/a/index.js', 'export {}\n')
  write('runtime.json', JSON.stringify({ target: 'mac-arm64', sha256: 'stale' }) + '\n')
  return { root, runtime }
}

test('isMachO accepts thin and universal binaries and rejects Java classes and text', () => {
  const { root, runtime } = fixture()
  try {
    assert.equal(isMachO(join(runtime, 'node_modules/a/bin/tool')), true)
    assert.equal(isMachO(join(runtime, 'node_modules/a/lib/addon.node')), true)
    assert.equal(isMachO(join(runtime, 'node_modules/a/classes/Main.class')), false)
    assert.equal(isMachO(join(runtime, 'node_modules/a/index.js')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('signingPlan signs files before bundles and nested bundles before their parents', () => {
  const { root, runtime } = fixture()
  try {
    const plan = signingPlan(runtime)
    assert.deepEqual(plan.files.map(file => basename(file)).sort(), ['Inner', 'addon.node', 'tool'])
    assert.deepEqual(plan.bundles.map(bundle => basename(bundle)), ['Inner.framework', 'Kit.app'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('signRuntime signs a copy and records a digest the Host accepts after signing', async () => {
  const { root, runtime } = fixture()
  try {
    const before = computeRuntimeDigest(runtime)
    const calls = []
    const result = signRuntime({
      sourceDir: runtime,
      outputDir: join(root, 'signed'),
      identity: 'Developer ID Application: Test',
      signed: true,
      entitlements: '/tmp/entitlements.plist',
      codesign: args => {
        calls.push(args)
        const target = args.at(-1)
        if (!target.endsWith('.app') && !target.endsWith('.framework')) appendFileSync(target, 'signature')
        else writeFileSync(join(target, 'CodeResources'), 'seal')
      },
    })
    assert.equal(result.signedFiles, 3)
    assert.equal(result.signedBundles, 2)
    assert.deepEqual(calls[0].slice(0, 8), ['--force', '--sign', 'Developer ID Application: Test', '--timestamp', '--options', 'runtime', '--entitlements', '/tmp/entitlements.plist'])
    assert.ok(calls.at(-1).at(-1).endsWith('Kit.app'))
    assert.notEqual(result.sha256, before)
    assert.equal(result.sha256, computeRuntimeDigest(result.runtimeDir))
    assert.doesNotThrow(() => verifyRuntime(result.runtimeDir, result.sha256))
    await verifyRuntimeAsync(result.runtimeDir, result.sha256)
    assert.equal(JSON.parse(readFileSync(join(result.runtimeDir, 'runtime.json'), 'utf8')).codeSignature.identity, 'developer-id')
    assert.equal(computeRuntimeDigest(runtime), before, 'source runtime stays unchanged')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('ad-hoc signing omits hardened runtime and timestamp options', () => {
  const { root, runtime } = fixture()
  try {
    const calls = []
    signRuntime({ sourceDir: runtime, outputDir: join(root, 'signed'), identity: '-', codesign: args => calls.push(args) })
    assert.deepEqual(calls[0].slice(0, 3), ['--force', '--sign', '-'])
    assert.ok(calls.every(args => !args.includes('--timestamp') && !args.includes('--options')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
