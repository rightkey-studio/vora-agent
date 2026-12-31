// release.json rules (docs/release.md「发版规则」): minimumVersion is required and never moves backwards; onboardingVersion stays or is this version.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MAX_CHANGES, MAX_MEDIA_BYTES } from '../apps/desktop/update-manifest.mjs'
import { parseEntry } from '../packages/changelog/index.mjs'
import { releaseChanges, releaseMedia } from './changelog.mjs'
import { checkGuideVersion, checkMinimumVersion, checkOnboardingVersion, parseRelease, productRelease, releaseAt } from './release-rules.mjs'

const upstream = { tag: 'dsh-v1', commit: 'abc' }
const parse = fields => parseRelease({ version: '1.2.3', minimumVersion: '1.2.0', onboardingVersion: '1.1.0', upstream, ...fields })
assert.deepEqual(parse({}), { version: '1.2.3', minimumVersion: '1.2.0', onboardingVersion: '1.1.0', upstream })
assert.throws(() => parse({ minimumVersion: undefined }), /minimumVersion is missing/)
assert.throws(() => parse({ minimumVersion: '1.2' }), /minimumVersion must be x\.y\.z/)
assert.throws(() => parse({ minimumVersion: '1.3.0' }), /newer than version/)
for (const wrong of [undefined, true, '1.2']) assert.throws(() => parse({ onboardingVersion: wrong }), /onboardingVersion must be x\.y\.z/)
assert.throws(() => parse({ onboardingVersion: '1.2.4' }), /newer than version/)
assert.throws(() => parse({ shell: '1.2.0' }), /unknown fields shell/)
assert.throws(() => parse({ required: false, installers: true }), /unknown fields required, installers/)

const release = parse({})
assert.doesNotThrow(() => checkMinimumVersion(release, { previous: undefined, reason: undefined }), 'a release before the field sets no floor')
assert.doesNotThrow(() => checkMinimumVersion(release, { previous: '1.2.0', reason: undefined }), 'keeping the previous value needs no reason')
assert.throws(() => checkMinimumVersion(release, { previous: '1.2.1', reason: 'x' }), /never moves backwards/)
assert.throws(() => checkMinimumVersion(release, { previous: '1.1.0', reason: undefined }), /minimumVersionReason/)
assert.doesNotThrow(() => checkMinimumVersion(release, { previous: '1.1.0', reason: '旧版本的登录接口已下线' }))

for (const [now, previous] of [['1.1.0', undefined], ['1.1.0', '1.1.0'], ['1.2.3', '1.1.0']]) assert.doesNotThrow(() => checkOnboardingVersion(parse({ onboardingVersion: now }), previous))
assert.throws(() => checkOnboardingVersion(parse({ onboardingVersion: '1.2.0' }), '1.1.0'), /must stay 1\.1\.0, or be 1\.2\.3/)
assert.throws(() => checkOnboardingVersion(parse({ onboardingVersion: '1.0.0' }), '1.1.0'), /must stay 1\.1\.0/)

for (const kept of ['1.2.3', '1.1.0']) assert.doesNotThrow(() => checkGuideVersion(release, kept), 'a release may keep the guide of an earlier one')
assert.throws(() => checkGuideVersion(release, '1.2.4'), /no newer than 1\.2\.3/)

// The previous release is read where its tag has it: `vora/` up to v0.1.16, the root after.
for (const path of ['release.json', 'vora/release.json']) {
  const at = releaseAt('v1.1.0', (tag, asked) => asked === path ? path + '\n' : '', (tag, asked) => JSON.stringify({ tag, asked }))
  assert.deepEqual(at, { tag: 'v1.1.0', asked: path })
}
assert.throws(() => releaseAt('v1.1.0', () => ''), /v1\.1\.0 has none/)

// The reason lives in the version's changelog front matter.
const entry = extra => parseEntry(`---\nversion: 1.2.3\ndate: 2026-12-18\ntime: 10:00:00\ntype: fix\ntitle: 标题\n${extra}---\n正文`, '1.2.3.md')
assert.equal(entry('minimumVersionReason: 旧接口下线\n').minimumVersionReason, '旧接口下线')
assert.equal(entry('').minimumVersionReason, undefined)
assert.throws(() => entry('minimumVersionReason:\n'), /minimumVersionReason must not be empty/)
const { version } = productRelease()

// What the update card shows: the newest entries, and at most one bounded highlight clip for the version.
const changes = releaseChanges()
assert.equal(changes[0].version, version)
assert.ok(changes.length <= MAX_CHANGES)
const clips = mkdtempSync(join(tmpdir(), 'vora-highlight-'))
try {
  assert.equal(releaseMedia(clips), null)
  writeFileSync(join(clips, `${version}.mp4`), 'clip')
  assert.deepEqual(releaseMedia(clips), { path: join(clips, `${version}.mp4`), extension: 'mp4', type: 'video/mp4', size: 4 })
  writeFileSync(join(clips, `${version}.webp`), 'clip')
  assert.throws(() => releaseMedia(clips), /keep one/)
  rmSync(join(clips, `${version}.webp`))
  writeFileSync(join(clips, `${version}.mp4`), Buffer.alloc(MAX_MEDIA_BYTES + 1))
  assert.throws(() => releaseMedia(clips), /must be/)
} finally {
  rmSync(clips, { recursive: true, force: true })
}
console.log('release rules passed')
