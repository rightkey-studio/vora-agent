/** Read local extension packages without importing their code, with the guard the packaged boot entry uses. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempDisposableSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

const root = realpathSync.native(process.argv[2])
const { beginExtensionStart, snapshot, verifiedLayers } = await import(pathToFileURL(join(root, 'extension-policy.mjs')))
const manifest = JSON.parse(readFileSync(join(root, 'profile/package.json')))

using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-extension-'))
const dir = realpathSync.native(temp.path)
const file = join(dir, 'package.json')
const name = '@dsh-plugins/example'
const folder = join(dir, 'node_modules', name)
const base = manifest.dsh.profile.bundles
const save = profile => writeFileSync(file, JSON.stringify(profile))
save({ dsh: { profile: { bundles: [...base, name] } } })
assert.throws(() => verifiedLayers(dir, manifest), { reason: 'bundles' })
save({ dsh: { profile: { bundles: base.toReversed() } } })
assert.throws(() => verifiedLayers(dir, manifest), { reason: 'bundles' })
mkdirSync(folder, { recursive: true })
save({ dsh: { profile: { bundles: base } } })
assert.throws(() => verifiedLayers(dir, manifest), { reason: 'bundles' })
const pkg = {
  name, version: '1.0.0', type: 'module', engines: { dsh: '>=0.2.1-rc.3' },
  exports: { '.': './index.js', './package.json': './package.json' },
  dsh: { bundle: { patch: './cordis.patch.yml' }, meta: { id: 'example' } },
}
const packageFile = join(folder, 'package.json')
const patch = join(folder, 'cordis.patch.yml')
const entry = join(folder, 'index.js')
writeFileSync(packageFile, JSON.stringify({ ...pkg, scripts: { postinstall: 'unreachable' } }))
assert.throws(() => snapshot(folder, manifest), { reason: 'dependencies' })
writeFileSync(packageFile, JSON.stringify({ ...pkg, exports: { ...pkg.exports, './client': './client.js' } }))
assert.throws(() => snapshot(folder, manifest), { reason: 'ui' })
writeFileSync(packageFile, JSON.stringify(pkg))
writeFileSync(entry, 'export function apply() {}')
writeFileSync(patch, '[{"insert":[{"id":"example","name":"@dsh-plugins/another"}]}]')
assert.throws(() => snapshot(folder, manifest), { reason: 'manifest' })
writeFileSync(patch, '[{"insert":[{"id":"example","name":"@dsh-plugins/example"}]}]')
const allowed = snapshot(folder, manifest).approval
assert.deepEqual([allowed.id, allowed.version], ['example', '1.0.0'])
save({ dsh: { profile: { bundles: [...base, name] } }, dependencies: { [name]: pkg.version },
  voraApproved: [{ ...allowed, state: 'pending' }] })
assert.deepEqual(beginExtensionStart(dir, manifest).expected, [...base, name])
assert.deepEqual(beginExtensionStart(dir, manifest).expected, base)
assert.equal(JSON.parse(readFileSync(file)).voraApproved[0].state, 'startup-interrupted')
writeFileSync(entry, 'export function apply() { throw Error() }')
assert.throws(() => verifiedLayers(dir, manifest), { reason: 'changed' })
console.log('Package limits, approval, startup interruption and integrity checks passed')
