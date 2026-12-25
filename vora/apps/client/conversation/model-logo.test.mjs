/** Keyless rendering checks for the composer and model menu's shared brand mark. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ModelLogo, SourceMark } from '../../../packages/partners/ui/icons.js'

const mark = (model, name, provider) => renderToStaticMarkup(createElement(ModelLogo, { model, name, provider }))

test('model identity takes priority over the gateway and source', () => {
  const gpt = mark('gpt-6.3-astra')
  const deepseek = mark('deepseek-v4-flash')
  assert.match(gpt, /aria-hidden="true"/)
  assert.match(deepseek, /aria-hidden="true"/)
  assert.notEqual(gpt, deepseek)
  assert.equal(mark('router/openai/gpt-6.3-astra', 'Custom', 'mixed'), gpt)
  assert.equal(mark('alias', 'GPT-6.3-Astra', 'mixed'), gpt)
  assert.equal(mark('deepseek-v4-flash', 'Custom', 'openai'), deepseek)
  assert.equal(mark('alias', 'Custom', 'deepseek-account'), deepseek)
  assert.equal(mark('alias', 'Custom', 'openai-compatible'), '')
})

test('every model source has a mark, and a key for an unknown brand wears a key', () => {
  const drawn = html => html.replace(/ class="[^"]*"/u, '')
  const source = (engine, provider, name) => drawn(renderToStaticMarkup(createElement(SourceMark, { engine, provider, name })))
  assert.equal(source('dsh', 'deepseek-account', 'DeepSeek'), drawn(mark(null, null, 'deepseek-account')))
  assert.equal(source('codex', 'codex', 'ChatGPT'), drawn(mark('gpt')))
  assert.equal(source('pi', 'moonshot', 'moonshot'), drawn(mark('kimi')))
  // The program's own mark, whichever brand it reaches.
  assert.equal(source('opencode', 'anthropic', 'OpenCode · Anthropic'), source('opencode', 'opencode', 'OpenCode'))
  const key = source('dsh', 'my-provider', 'my-provider')
  assert.equal(source('pi', 'other', 'other'), key)
  assert.equal(new Set([key, source('dsh', 'deepseek-account', 'DeepSeek'), source('codex', 'codex', 'ChatGPT'), source('antigravity', 'antigravity', 'Antigravity'), source('opencode', 'opencode', 'OpenCode')]).size, 5)
})
