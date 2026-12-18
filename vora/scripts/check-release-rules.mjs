// release.json rules (vora/docs/release.md「发版规则」): minimumVersion is required and never moves backwards.
import assert from 'node:assert/strict'
import { parseEntry } from '../packages/dsh-hub/dsh/changelog.js'
import { checkMinimumVersion, parseRelease, productRelease } from './release-rules.mjs'

const upstream = { tag: 'dsh-v1', commit: 'abc' }
const parse = fields => parseRelease({ version: '1.2.3', minimumVersion: '1.2.0', upstream, ...fields })
assert.deepEqual(parse({}), { version: '1.2.3', minimumVersion: '1.2.0', upstream })
assert.throws(() => parse({ minimumVersion: undefined }), /minimumVersion is missing/)
assert.throws(() => parse({ minimumVersion: '1.2' }), /minimumVersion must be x\.y\.z/)
assert.throws(() => parse({ minimumVersion: '1.3.0' }), /newer than version/)
assert.throws(() => parse({ shell: '1.2.0' }), /unknown fields shell/)
assert.throws(() => parse({ required: false, installers: true }), /unknown fields required, installers/)

const release = parse({})
assert.doesNotThrow(() => checkMinimumVersion(release, { previous: undefined, reason: undefined }), 'a release before the field sets no floor')
assert.doesNotThrow(() => checkMinimumVersion(release, { previous: '1.2.0', reason: undefined }), 'keeping the previous value needs no reason')
assert.throws(() => checkMinimumVersion(release, { previous: '1.2.1', reason: 'x' }), /never moves backwards/)
assert.throws(() => checkMinimumVersion(release, { previous: '1.1.0', reason: undefined }), /minimumVersionReason/)
assert.doesNotThrow(() => checkMinimumVersion(release, { previous: '1.1.0', reason: '旧版本的登录接口已下线' }))

// The reason lives in the version's changelog front matter.
const entry = extra => parseEntry(`---\nversion: 1.2.3\ndate: 2026-12-18\ntime: 10:00:00\ntype: fix\ntitle: 标题\n${extra}---\n正文`, '1.2.3.md')
assert.equal(entry('minimumVersionReason: 旧接口下线\n').minimumVersionReason, '旧接口下线')
assert.equal(entry('').minimumVersionReason, undefined)
assert.throws(() => entry('minimumVersionReason:\n'), /minimumVersionReason must not be empty/)
productRelease()
console.log('release rules passed')
