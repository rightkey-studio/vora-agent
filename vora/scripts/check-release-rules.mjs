// release.json rules (vora/docs/release.md「两种发布」): building installers and the shell requirement are separate.
import assert from 'node:assert/strict'
import { parseRelease, productRelease } from './plugin-release.mjs'

const parse = fields => parseRelease({ version: '1.2.3', shell: '1.2.0', ...fields })
assert.equal(parse({}).kind, 'plugins', 'without the field, an older shell is a plugins-only release')
assert.equal(parse({ shell: '1.2.3' }).kind, 'installer', 'without the field, shell == version builds installers')
assert.deepEqual(parse({ installers: true }), { version: '1.2.3', shell: '1.2.0', required: false, installers: true, kind: 'installer' },
  'installers can ship while installed copies at the older shell still hot-update')
assert.throws(() => parse({ shell: '1.2.3', installers: false }), /must build installers/)
assert.throws(() => parse({ shell: '1.3.0' }), /newer than version/)
assert.throws(() => parse({ installers: 'yes' }), /installers must be true or false/)
productRelease()
console.log('release rules passed')
