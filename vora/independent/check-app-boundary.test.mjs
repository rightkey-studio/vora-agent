import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { checkAppBoundary } from './check-app-boundary.mjs'

function withTempApp(files, fn) {
  const root = mkdtempSync(join(tmpdir(), 'vora-app-boundary-'))
  const appDir = join(root, 'packages', 'app-fixture')
  mkdirSync(appDir, { recursive: true })
  for (const [rel, content] of Object.entries(files)) {
    const full = join(appDir, rel)
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, content, 'utf8')
  }
  try {
    return fn({ root, appDir })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('passes for clean Vora App code and ignores comments', () => {
  withTempApp({
    'package.json': JSON.stringify({ name: '@vora/app-fixture', type: 'module', dependencies: {} }),
    'index.mjs': [
      '// Note: migrated away from @deepseek-ai/cordis and @deepseek-ai/dsh-llm',
      '/* assistantMain and ctx.connection are forbidden in code, allowed in comments */',
      'import { join } from "node:path"',
      'export function createFixtureApp({ pluginsRoot }) { return { root: join(pluginsRoot, "fixture") } }',
    ].join('\n'),
  }, ({ root }) => {
    const result = checkAppBoundary({ voraRoot: root })
    assert.equal(result.ok, true)
    assert.equal(result.checkedFiles, 2)
  })
})

test('rejects intentional failing fixture: static import of Cordis and DSH', () => {
  withTempApp({
    'bad-cordis.mjs': `import { Context } from '@deepseek-ai/cordis'\nexport const c = Context\n`,
    'bad-dsh.mjs': `import { BlockAssembler } from '@deepseek-ai/dsh-llm'\nexport const b = BlockAssembler\n`,
    'bad-reexport.mjs': `export { something } from '@deepseek-ai/dsh-core'\n`,
  }, ({ root }) => {
    assert.throws(
      () => checkAppBoundary({ voraRoot: root }),
      (error) => {
        assert.match(error.message, /App boundary violation/)
        assert.equal(error.violations.length, 3)
        assert.deepEqual(
          error.violations.map(v => v.detail).sort(),
          ['@deepseek-ai/cordis', '@deepseek-ai/dsh-core', '@deepseek-ai/dsh-llm'],
        )
        return true
      },
    )
  })
})

test('rejects intentional failing fixture: dynamic import and CJS require', () => {
  withTempApp({
    'bad-dynamic.mjs': `export const load = () => import('@deepseek-ai/cordis')\n`,
    'bad-cjs.mjs': `import { createRequire } from 'node:module'\nconst req = createRequire(import.meta.url)\nexport const x = req('@deepseek-ai/dsh-session')\nexport const y = createRequire(import.meta.url)('@deepseek-ai/dsh-llm')\n`,
    'bad-require.cjs': `const d = require('@deepseek-ai/dsh-agent')\nmodule.exports = d\n`,
  }, ({ root }) => {
    assert.throws(
      () => checkAppBoundary({ voraRoot: root }),
      (error) => {
        const details = error.violations.map(v => v.detail)
        assert.ok(details.includes('@deepseek-ai/cordis'))
        assert.ok(details.includes('@deepseek-ai/dsh-llm'))
        assert.ok(details.includes('@deepseek-ai/dsh-agent'))
        return true
      },
    )
  })
})

test('rejects intentional failing fixture: package.json Cordis/DSH dependency and ctx.connection calls', () => {
  withTempApp({
    'package.json': JSON.stringify({
      name: '@vora/app-bad',
      dependencies: { '@deepseek-ai/dsh-llm': '0.2.2-rc.5' },
      peerDependencies: { '@deepseek-ai/cordis': '^1.0.0' },
    }),
    'bad-service.mjs': `export function bad(ctx) { ctx.inject(['assistantMain'], () => {}); return ctx.connection.authenticatedUrl('http://127.0.0.1') }\n`,
  }, ({ root }) => {
    assert.throws(
      () => checkAppBoundary({ voraRoot: root }),
      (error) => {
        const rules = new Set(error.violations.map(v => v.rule))
        assert.ok(rules.has('manifest-dependencies'))
        assert.ok(rules.has('manifest-peerDependencies'))
        assert.ok(rules.has('cordis-service-call'))
        return true
      },
    )
  })
})

test('current repo vora/packages/app-* satisfies boundary check', () => {
  const result = checkAppBoundary()
  assert.equal(result.ok, true)
})
