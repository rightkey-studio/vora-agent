import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, lstat, readdir, rm, symlink, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { setupCallLocal as install, parseSetupOptions } from './setup-call-local.mjs'
import { KWS_MODEL, KWS_FILES, KWS_ARCHIVE_SHA256 } from '../packages/dsh-call/dsh/local-assets.js'

import { nativeSourceHash } from '../packages/dsh-call/dsh/native-build.js'
import { buildCallEcho } from './build-call-echo.mjs'
const setupCallLocal = options => install({ ...options, buildEcho: async directory => join(directory, 'fixture-echo.a') })

const hash = value => createHash('sha256').update(value).digest('hex')
const root = await mkdtemp(join(tmpdir(), 'dsh-audio-install-test-'))
const snapshot = async path => {
  const stat = await lstat(path, { bigint: true })
  return { bytes: (await readFile(path)).toString('base64'), mtime: stat.mtimeNs, inode: stat.ino }
}
const fixture = async name => {
  const directory = join(root, name), modelHashes = {}
  await mkdir(join(directory, KWS_MODEL), { recursive: true })
  for (const file of KWS_FILES) {
    const data = Buffer.from('fixture model ' + file)
    await writeFile(join(directory, KWS_MODEL, file), data); modelHashes[file] = hash(data)
  }
  await writeFile(join(directory, 'audio-bridge'), 'previous audio bridge')
  const build = { sourceHash: 'previous source', binaryHash: hash('previous audio bridge'), modelHashes, arch: process.arch, model: KWS_MODEL, archiveSha256: KWS_ARCHIVE_SHA256, retainedField: { value: 'preserve' } }
  await writeFile(join(directory, 'build.json'), JSON.stringify(build) + '\n')
  return { directory, build }
}
const fakeTools = (calls, fail) => async (command, args) => {
  calls.push(command)
  assert.ok(['xcrun', 'codesign'].includes(command), 'audio-only must not download or unpack a model')
  if (command === fail) throw new Error('fixture ' + fail + ' failure')
  if (command === 'xcrun') await writeFile(args[args.indexOf('-o') + 1], 'compiled audio bridge')
  if (command === 'codesign') await writeFile(args.at(-1), 'signed audio bridge')
}
try {
  assert.deepEqual(parseSetupOptions([]), {})
  assert.deepEqual(parseSetupOptions(['--audio-only', '--directory', '/fixture']), { audioOnly: true, directory: '/fixture' })
  assert.throws(() => parseSetupOptions(['--audio-only', '--archive', '/fixture']), /不能与/)
  assert.throws(() => parseSetupOptions(['--audio-onyl']), /未知安装参数/)
  assert.throws(() => parseSetupOptions(['--directory', '--audio-only']), /缺少路径/)

  const good = await fixture('success'), calls = []
  const beforeModels = await Promise.all(KWS_FILES.map(file => snapshot(join(good.directory, KWS_MODEL, file))))
  const result = await setupCallLocal({ directory: good.directory, audioOnly: true, run: fakeTools(calls) })
  assert.deepEqual(calls, ['xcrun', 'codesign'])
  assert.deepEqual(await Promise.all(KWS_FILES.map(file => snapshot(join(good.directory, KWS_MODEL, file)))), beforeModels, 'model bytes, modification times and inodes remain unchanged')
  const expectedSource = await nativeSourceHash()
  const after = JSON.parse(await readFile(join(good.directory, 'build.json'), 'utf8'))
  assert.deepEqual(after, { ...good.build, sourceHash: expectedSource, binaryHash: hash('signed audio bridge') })
  assert.equal(result.sourceHash, expectedSource); assert.equal(await readFile(join(good.directory, 'audio-bridge'), 'utf8'), 'signed audio bridge')
  assert.deepEqual((await readdir(good.directory)).sort(), [KWS_MODEL, 'audio-bridge', 'build.json'].sort(), 'the only lasting changed targets are the bridge and build record')

  for (const fail of ['xcrun', 'codesign', 'commit']) {
    const { directory } = await fixture(fail)
    const bridge = await snapshot(join(directory, 'audio-bridge')), build = await snapshot(join(directory, 'build.json'))
    await assert.rejects(setupCallLocal({ directory, audioOnly: true, run: fakeTools([], fail), replace: async (from, to) => {
      if (fail === 'commit' && to.endsWith('/build.json')) throw new Error('fixture manifest commit failure')
      await rename(from, to)
    } }), /fixture/)
    assert.deepEqual(await snapshot(join(directory, 'audio-bridge')), bridge, 'failed ' + fail + ' preserves the original bridge, including rollback inode')
    assert.deepEqual(await snapshot(join(directory, 'build.json')), build)
    assert.ok((await readdir(directory)).every(file => !file.startsWith('.audio-install-')))
  }

  for (const issue of ['missing', 'corrupt', 'architecture', 'model', 'archive', 'missing-hash', 'symlink']) {
    const { directory, build } = await fixture(issue), target = join(directory, KWS_MODEL, KWS_FILES[0])
    if (issue === 'missing') await rm(target)
    if (issue === 'corrupt') await writeFile(target, 'damaged')
    if (issue === 'architecture') build.arch = 'wrong'
    if (issue === 'model') build.model = 'wrong'
    if (issue === 'archive') build.archiveSha256 = 'wrong'
    if (issue === 'missing-hash') delete build.modelHashes[KWS_FILES[0]]
    if (issue === 'symlink') { await rename(target, target + '.original'); await symlink(target + '.original', target) }
    await writeFile(join(directory, 'build.json'), JSON.stringify(build) + '\n')
    const before = await snapshot(join(directory, 'audio-bridge')), calls = []
    await assert.rejects(setupCallLocal({ directory, audioOnly: true, run: fakeTools(calls) }))
    assert.equal(calls.length, 0, 'invalid existing models fail before any compiler or network process')
    assert.deepEqual(await snapshot(join(directory, 'audio-bridge')), before)
  }

  const concurrent = await fixture('concurrent-model'), beforeBridge = await snapshot(join(concurrent.directory, 'audio-bridge'))
  await assert.rejects(setupCallLocal({ directory: concurrent.directory, audioOnly: true, run: async (...args) => {
    await fakeTools([])(...args)
    if (args[0] === 'codesign') await writeFile(join(concurrent.directory, KWS_MODEL, KWS_FILES[0]), 'changed during compile')
  } }), /校验失败/)
  assert.deepEqual(await snapshot(join(concurrent.directory, 'audio-bridge')), beforeBridge)

  const archive = join(root, 'bad-archive'); await writeFile(archive, 'invalid archive')
  await assert.rejects(buildCallEcho(root, async () => { throw Error('unverified archive executed') }, archive), /回声消除源码校验失败/, 'AEC archives are verified before unpacking or compiling')
  assert.deepEqual(parseSetupOptions(['--audio-only', '--aec-archive', '/echo']), { audioOnly: true, aecArchive: '/echo' })
  await assert.rejects(setupCallLocal({ directory: join(root, 'full'), archive, run: async () => { throw new Error('unexpected process') } }), /唤醒模型校验失败/, 'default full installation still verifies its supplied archive')
  let fullDownload = false
  await assert.rejects(setupCallLocal({ directory: join(root, 'full-download'), run: async command => { assert.equal(command, 'curl'); fullDownload = true; throw new Error('fixture download stopped') } }), /fixture download stopped/)
  assert.equal(fullDownload, true, 'default full installation retains its model download path')
  console.log('audio-only installer checks passed: no model writes/downloads, preserved model metadata, compile/sign failures, commit rollback, invalid models and default full-install boundaries')
} finally { await rm(root, { recursive: true, force: true }) }
