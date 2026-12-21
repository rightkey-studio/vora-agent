/** Tests for reconciling persisted desktop profile bundles with the packaged base. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

// `extension-policy.mjs` runs from the built runtime root where `yaml` is installed;
// these tests do not invoke `snapshot()`, so stub `yaml` for source-tree execution.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'yaml') return { shortCircuit: true, url: 'data:text/javascript,export const parseDocument = () => { throw new Error("unused") }' }
    return nextResolve(specifier, context)
  },
})
const { reconcileBaseLayers, verifiedLayers } = await import('./extension-policy.mjs')

const BASE = ['@deepseek-ai/dsh-base', '@dsh-plugins/vora-host']
const MANIFEST = {
  dsh: { profile: { bundles: BASE } },
  dependencies: { '@deepseek-ai/dsh': '0.0.0' },
}

function makeProfile(t, profile) {
  const dir = mkdtempSync(join(tmpdir(), 'vora-ext-policy-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  const file = join(dir, 'package.json')
  writeFileSync(file, JSON.stringify(profile, null, 2) + '\n')
  return { dir, file }
}

test('reconcileBaseLayers drops retired built-in bundles so verifiedLayers passes', t => {
  const { dir, file } = makeProfile(t, {
    name: 'vora-desktop',
    private: true,
    dependencies: {},
    dsh: {
      profile: {
        bundles: [
          '@deepseek-ai/dsh-base',
          '@dsh-plugins/vora-host',
          '@dsh-plugins/dsh-hub',
          '@dsh-plugins/dsh-theme',
          '@dsh-plugins/dsh-assistant',
          '@dsh-plugins/dsh-call',
          '@dsh-plugins/dsh-vora',
        ],
      },
    },
  })

  assert.throws(() => verifiedLayers(dir, MANIFEST), error => error.reason === 'bundles')
  reconcileBaseLayers(dir, MANIFEST)
  const written = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(written.dsh.profile.bundles, BASE)
  assert.deepEqual(verifiedLayers(dir, MANIFEST), BASE)
})

test('reconcileBaseLayers leaves an up-to-date profile byte-identical', t => {
  const { dir, file } = makeProfile(t, {
    name: 'vora-desktop',
    private: true,
    dependencies: {},
    dsh: { profile: { bundles: BASE } },
  })
  const before = readFileSync(file)
  reconcileBaseLayers(dir, MANIFEST)
  const after = readFileSync(file)
  assert.ok(before.equals(after))
})

test('reconcileBaseLayers keeps approved extensions in place while dropping retired built-ins', t => {
  const { dir, file } = makeProfile(t, {
    name: 'vora-desktop',
    private: true,
    dependencies: { '@dsh-plugins/user-ext': '1.0.0' },
    voraApproved: [{ name: '@dsh-plugins/user-ext', version: '1.0.0', id: 'user-ext', digest: '0'.repeat(64) }],
    dsh: {
      profile: {
        bundles: [
          '@deepseek-ai/dsh-base',
          '@dsh-plugins/vora-host',
          '@dsh-plugins/dsh-hub',
          '@dsh-plugins/user-ext',
        ],
      },
    },
  })

  reconcileBaseLayers(dir, MANIFEST)
  const written = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(written.dsh.profile.bundles, [...BASE, '@dsh-plugins/user-ext'])
})
