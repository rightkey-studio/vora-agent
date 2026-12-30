import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { temporary } from '../groups/test-kit.mjs'
import { PromptEdits, shippedPrompt } from './shipped.js'

const words = text => ({ zh: text, en: text })
const greeting = shippedPrompt({ id: 'test-greeting', group: 'chat', label: words('问候'), description: words(''), slots: { name: words('名字') }, text: '你好，{{name}}。' })
const plain = shippedPrompt({ id: 'test-plain', group: 'chat', label: words('原样'), description: words(''), text: '原样' })
const shown = (edits, id) => { const { text, shipped } = edits.list().find(prompt => prompt.id === id); return [text, shipped] }

test('a rewritten prompt is used until another version of the app runs', t => {
  const path = join(temporary(t, 'prompts-'), 'prompt-edits.json')
  const edits = new PromptEdits(path, '0.1.14')
  // What goes into a slot is data: neither a slot nor a replacement pattern of its own.
  assert.equal(greeting({ name: '$& {{name}}' }), '你好，$& {{name}}。')
  edits.set('test-greeting', '早，{{name}}')
  assert.deepEqual([greeting({ name: '林舟' }), plain()], ['早，林舟', '原样'])
  assert.deepEqual(shown(new PromptEdits(path, '0.1.14'), 'test-greeting'), ['早，{{name}}', '你好，{{name}}。'])
  new PromptEdits(path, '0.1.15')
  assert.equal(greeting({ name: '林舟' }), '你好，林舟。')
})

test('a prompt goes back to the text of the app, and one that lost a slot is refused', t => {
  const path = join(temporary(t, 'prompts-'), 'prompt-edits.json')
  const edits = new PromptEdits(path, '0.1.14')
  edits.set('test-plain', '改过')
  assert.throws(() => edits.set('test-greeting', '早'), { code: 'invalid-prompt', message: '少了 {{name}}（名字），补上再保存' })
  assert.throws(() => edits.set('test-greeting', '{{name}}{{other}}'), /没有 \{\{other\}\} 这个占位/)
  assert.throws(() => edits.set('test-plain', '  '), { code: 'invalid-prompt' })
  assert.throws(() => edits.set('gone', 'x'), { code: 'not-found' })
  assert.equal(plain(), '改过')
  edits.set('test-plain', null)
  assert.equal(plain(), '原样')
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).texts, {})
  writeFileSync(path, '{"version":"0.1.14","texts":{"test-greeting":"早","gone":"x"}}')
  assert.deepEqual(shown(new PromptEdits(path, '0.1.14'), 'test-greeting'), ['你好，{{name}}。', '你好，{{name}}。'], 'a text that could not be saved is not read either')
})

test('a prompt says which slots its text has', () => {
  assert.throws(() => shippedPrompt({ id: 'test-wrong', group: 'chat', label: words(''), description: words(''), text: '{{name}}' }), TypeError)
})
