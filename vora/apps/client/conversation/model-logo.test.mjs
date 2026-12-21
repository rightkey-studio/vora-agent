/** Keyless rendering checks for the composer and model menu's shared brand mark. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ModelLogo } from '../../../packages/partners/ui/icons.js'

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
