/** H11 keyless event replay through the Vora registry, client transport and expandable cards. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import React from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { PartnerRegistry } from '../../../packages/dsh-assistant/core/partners/registry.js'
import { eventRows } from '../../../packages/dsh-assistant/dsh/session-events.js'
import { buildTimeline } from '../../../packages/dsh-assistant/dsh/ui/timeline.js'
import { displayChat, maskText } from '../../../packages/client-api/tool-details.mjs'
import { WorkItem } from './Cards.mjs'

const secret = 'test-value-never-render'
const original = 'Original terminal output'
const call = (seq, name, args) => ({
  seq, type: 'assistant/message',
  data: { message: { id: 'assistant-' + seq, content: [{ type: 'tool-call', id: 'call-' + seq, name, arguments: args }] } },
})
const response = (seq, text, isError = false) => ({
  seq, type: 'tool/result', data: { message: {
    id: 'result-' + seq, toolCallId: 'call-' + (seq - 1), isError, content: [{ type: 'text', text }],
  } },
})

function writeFixture(root) {
  const registry = new PartnerRegistry(root)
  try {
    const task = registry.createTask({ kind: 'dialogue', title: 'Tools', route: { engine: 'dsh' } })
    const ok = response(2, original + '\nAuthorization: Bearer ' + secret)
    const rewritten = { ...response(3, 'Model-only summary'), surfaceOp: { op: 'replace' } }
    rewritten.data.message.id = ok.data.message.id
    rewritten.data.message.toolCallId = ok.data.message.toolCallId
    const events = [
      call(1, 'bash', JSON.stringify({ command: 'echo ' + original, headers: { Authorization: secret } })),
      ok, rewritten,
      call(4, 'cordis', { apiKey: secret, action: 'test' }),
      response(5, JSON.stringify({ error: 'Service denied', auth: { password: secret } }), true),
      call(6, 'unknown_extension', 'invalid JSON --token ' + secret),
      response(7, 'https://example.org/?access_token=' + secret + '&result=ok'),
    ]
    for (const event of events) {
      const rows = eventRows(event, 'native', {})
      if (event === rewritten) assert.equal(rows.length, 0)
      for (const row of rows) registry.appendMessage(task.id, { ...row, engine: 'dsh', source: 'dsh' })
    }
    return task.id
  } finally { registry.close() }
}

test('stored tool records restore once, with original output, per-call errors and unknown names', () => {
  const home = mkdtempSync(join(tmpdir(), 'vora-tool-cards-'))
  let page
  try {
    const id = writeFixture(home)
    const restored = new PartnerRegistry(home)
    try { page = restored.messagePage(id) } finally { restored.close() }
  } finally { rmSync(home, { recursive: true, force: true }) }
  const safe = displayChat(page)
  assert(JSON.stringify(page).includes(secret))
  assert(!JSON.stringify(safe).includes(secret))
  assert.deepEqual(displayChat(safe), safe)
  assert.equal(safe.messages.length, 6)
  const [item] = buildTimeline(safe.messages)
  assert.deepEqual(item.seqs, [1, 2, 3, 4, 5, 6])
  const dom = new JSDOM('<main></main>')
  const { window: oldWindow, document: oldDocument } = globalThis
  Object.assign(globalThis, { window: dom.window, document: dom.window.document })
  const main = document.querySelector('main')
  const view = createRoot(main)
  try {
    flushSync(() => view.render(React.createElement(WorkItem, { item, live: false })))
    assert(!main.querySelector('.pc-step-detail'))
    flushSync(() => main.querySelector('.pc-work-head').click())
    const steps = [...main.querySelectorAll('.pc-step')]
    assert.deepEqual(steps.map(node => node.dataset.state), ['done', 'failed', 'done'])
    for (const button of main.querySelectorAll('.pc-step-head')) flushSync(() => button.click())
    assert.equal(main.querySelectorAll('.pc-step-detail').length, 3)
    assert.equal(main.querySelectorAll('[data-error="true"]').length, 1)
    assert.match(main.textContent, /unknown_extension/)
    assert.match(main.textContent, /Service denied/)
    assert.match(main.textContent, /#1 → #2/)
    assert.match(main.textContent, /\[redacted\]/)
    assert(!main.innerHTML.includes(secret))
    assert(!main.innerHTML.includes('Model-only summary'))
    assert.equal([...main.querySelectorAll('pre')].filter(node => node.textContent.startsWith(original)).length, 1)
  } finally {
    flushSync(() => view.unmount())
    dom.window.close()
    Object.assign(globalThis, { window: oldWindow, document: oldDocument })
  }
})

test('live events and approval reasons are masked without altering raw rows, cursors or nonsecret values', () => {
  const reason = 'Authorization: Bearer ' + secret
  const interaction = { kind: 'approval', id: 'request', reason }
  const message = { role: 'tool_use', toolUseId: 'a', content: { name: 'read', arguments: { api_key: secret, lines: 7 } } }
  const page = { cursor: { epoch: 'e', seq: 2 }, events: [
    { seq: 1, event: { type: 'message', message } },
    { seq: 2, event: { type: 'interaction', interaction } },
  ] }
  const safe = displayChat(page)
  assert(!JSON.stringify(safe).includes(secret))
  assert.deepEqual(safe.cursor, page.cursor)
  assert.equal(safe.events[0].event.message.content.arguments.lines, 7)
  assert.equal(interaction.reason, reason)
  assert.equal(message.content.arguments.api_key, secret)
  assert.equal(displayChat({ messages: [], interactions: [interaction] }).interactions[0].reason, 'Authorization: [redacted]')
  for (const raw of [
    'https://user:' + secret + '@example.org',
    'API_KEY="' + secret + '"', 'some --api-key=' + secret, 'some --token ' + secret, 'X-API-Key: ' + secret,
    'sk-' + secret, 'ghp_' + secret, 'Cookie: one=x; token=' + secret,
    '-----BEGIN PRIVATE KEY-----\n' + secret + '\n-----END PRIVATE KEY-----',
  ]) assert(!maskText(raw).includes(secret), raw)
  assert.equal(maskText('count = 123, usage: 42 tokens'), 'count = 123, usage: 42 tokens')
})
