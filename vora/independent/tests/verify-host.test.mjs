import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkModule, checkTools } from './verify-host.mjs'

test('Host uses Connection and file upload while rejecting UI entries and loaded modules', () => {
  checkModule('@deepseek-ai/dsh-client-connection')
  checkModule('node_modules/@deepseek-ai/dsh-client-file-upload/lib/index.js')
  for (const name of ['client-ui-renderer', 'client-modules', 'web-app', 'host-frontend-static', 'host-directory-picker-browse', 'cordis-client-runner']) {
    const specifier = '@deepseek-ai/dsh-' + name
    assert.throws(() => checkModule(specifier))
    assert.throws(() => checkModule('node_modules/' + specifier + '/lib/index.js'))
    assert.throws(() => checkModule('node_modules\\' + specifier.replace('/', '\\') + '\\lib\\index.js'))
  }
})

test('Each tool is inherited once or provided by the preset once', () => {
  const shared = { name: 'read' }
  const inherited = new Map([[shared.name, shared]])
  assert.deepEqual([...checkTools([shared, { name: 'write' }], inherited)], ['read', 'write'])
  assert.throws(() => checkTools([shared, shared], inherited), /duplicate tool: read/)
  assert.throws(() => checkTools([{ name: 'read' }], inherited), /duplicate inherited tool: read/)
})
