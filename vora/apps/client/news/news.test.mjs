/** Check the standalone Vora news build and the desktop-only operation list. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'
import { resolve } from 'node:path'
import { checkSource } from '../../../independent/client.mjs'
import { newsOperations, newsExamples } from '../../../packages/client-api/news.mjs'
import { adaptTokens, newsClientPlugin } from './build.mjs'

test('news routes keep the original pages and scoped CSS without shell registration', async () => {
  const sources = new Map()
  const result = await build({
    absWorkingDir: resolve(import.meta.dirname, '../../..'),
    entryPoints: ['apps/client/news/index.jsx'], jsx: 'automatic', outdir: 'output/test',
    write: false, bundle: true, format: 'esm', target: 'chrome140',
    plugins: [newsClientPlugin((file, contents) => {
      checkSource(file, contents)
      sources.set(file, contents)
    })],
  })
  for (const file of ['home', 'all', 'hot', 'report-latest', 'topics', 'starred', 'admin/sources', 'admin/dsh']) {
    assert(sources.has('packages/dsh-news/client/routes/' + file + '.tsx'), file)
  }
  assert(result.outputFiles.some(file => file.path.endsWith('.css') && file.text.includes('.vora-news-root')))
  assert.equal(adaptTokens('sample', 'var(--dsw-alias-border-l1) var(--dsw-alias-border-l2)'), 'var(--vora-border-l1) var(--vora-border-l2)')
  const tokensCss = readFileSync(new URL('../../../packages/design-tokens/index.css', import.meta.url), 'utf8')
  assert.match(tokensCss, /--vora-border-l1:\s*#0000000f;/iu)
  assert.match(tokensCss, /--vora-border-l2:\s*#0000001a;/iu)
  assert.match(tokensCss, /--vora-border-l1:\s*#ffffff0f;/iu)
  assert.match(tokensCss, /--vora-border-l2:\s*#ffffff1c;/iu)
  assert.throws(() => adaptTokens('sample', 'var(--dsw-unknown)'), /Unknown product token/)
})

test('news restricts page namespaces, malformed writes, duplicate billing and unknown fields', () => {
  for (const [name, validate] of Object.entries(newsOperations)) {
    assert(validate(newsExamples[name]), name)
    assert(!validate({ ...newsExamples[name], unsafe: true }), name)
  }
  for (const path of ['/api/admin/me', '/api/site/../admin/me', '/api/site/%2e%2e/admin/me', 'https://example.invalid/']) {
    assert(!newsOperations['dsh-news/site/get']({ path }))
  }
  assert(!newsOperations['dsh-news/admin/get']({ path: '/api/site/topics' }))
  assert(!newsOperations['dsh-news/receipt/retry']({ id: 1, possibleDuplicateCharge: false }))
  assert(!newsOperations['dsh-news/bookmark/save']({ id: 'item' }))
  assert(!newsOperations['dsh-news/settings/save']({ revision: '0'.repeat(64), patch: { wrong: [] } }))
})
