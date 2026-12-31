/** H11 keyless event replay through the Vora registry, client transport and expandable cards. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { build } from 'esbuild'
import React from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { PartnerRegistry } from '../../../packages/partners/core/partners/registry.js'
import { eventRows } from '../../../packages/partners/session-events.js'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { displayChat, displayGroup, maskText } from '../../../packages/client-api/tool-details.mjs'
import { createWorkspaceChanges } from '../../../packages/runtime-adapter/index.mjs'
import { TooltipProvider } from '../../../packages/partners/ui/controls.js'
import { WorkItem, WorkspaceChangesCard } from './Cards.mjs'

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

test('a DSH result carries the pictures its tool made, not the ones the model only looked at', () => {
  const attachment = { attachmentId: 'sha256:one', mediaType: 'image/png', bytes: 1, width: 1, height: 1 }
  const picture = [{ type: 'text', text: 'done' }, { type: 'image', attachment }]
  const rowOf = (name, message) => {
    const context = {}
    const calls = [{ type: 'tool-call', id: 'c', name, arguments: '{}' }]
    eventRows({ type: 'assistant/message', seq: 1, data: { message: { id: 'a', content: calls } } }, 'native', context)
    return eventRows({ type: 'tool/result', seq: 2, data: { message: { id: 'r', ...message } } }, 'native', context)[0]
  }
  const flat = { toolCallId: 'c', content: picture }
  assert.deepEqual(rowOf('draw', flat).attachments, [attachment])
  assert.deepEqual(rowOf('draw', { content: [{ type: 'tool-result', toolCallId: 'c', content: picture }] }).attachments, [attachment])
  assert.equal(rowOf('draw', flat).content.text, 'done')
  assert.equal(rowOf('read_image', flat).attachments, undefined)
})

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
  assert.equal(displayChat({ messages: [{ role: 'thinking', content: { text: reason } }] }).messages[0].content.text, 'Authorization: [redacted]')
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

test('what the work of a group asks the user is masked in the group as in the chat', () => {
  const interactions = [{ id: 'i', kind: 'approval', toolName: 'bash', reason: 'API_KEY=' + secret, call: { name: 'bash', arguments: { command: 'curl -H "Authorization: Bearer ' + secret + '"', api_key: secret } } }]
  const attention = { chatId: 'c', interactions, plan: null, held: null }
  const answered = [{ ...interactions[0], outcome: 'allowed' }, { id: 'p', kind: 'plan', title: '先看再测' }]
  const page = { work: [{ id: 'w', attention, answered }, { id: 'v', attention: null, answered }], messages: [{ id: 'm', content: { text: 'hi' } }] }
  const events = { cursor: { seq: 2 }, events: [{ seq: 1, event: { type: 'attention', workId: 'w', attention, answered } }, { seq: 2, event: { type: 'message', message: page.messages[0] } }] }
  for (const answer of [page, events]) {
    const safe = displayGroup(answer)
    assert(!JSON.stringify(safe).includes(secret))
    assert(JSON.stringify(safe).includes('curl -H'))
  }
  assert.equal(displayGroup(events).events[1], events.events[1])
  assert.equal(interactions[0].call.arguments.api_key, secret)
  assert.deepEqual(displayGroup({ reset: true }), { reset: true })
})

test('workspace-changes adapter enforces authorization, redacts diff secrets and bounds oversized hunks', async () => {
  let authorized = true
  const session = {
    id: 'native-1',
    snapshotEvents: () => [
      { seq: 1, type: 'turn/start', data: { turn: 1 } },
      { seq: 2, type: 'user/message', data: { id: 'u1' } },
      { seq: 3, type: 'assistant/message', data: { message: { id: 'a1', content: [{ type: 'text', text: 'done' }] } } },
      { seq: 4, type: 'workspace/changes', data: { turn: 1 } },
      { seq: 5, type: 'workspace/changes', data: { turn: 1 } },
    ],
  }
  const summary5 = {
    turn: 1, cwd: '/private/host/path', snapshot: { before: 'aaa', after: 'bbb' },
    files: [
      { path: 'app.js', display: 'app.js', added: 4, deleted: 1 },
      { path: 'bin.dat', display: 'bin.dat', added: 0, deleted: 0, binary: true },
      { path: 'huge.log', display: 'huge.log', added: 0, deleted: 0, oversized: true },
    ],
    total: 3, added: 4, deleted: 1,
  }
  const service = {
    summary: (id, seq) => (id === 'native-1' && seq === 5 ? summary5 : undefined),
    async diff(id, seq, index) {
      if (id !== 'native-1' || seq !== 5) return undefined
      if (index === 0) {
        return {
          kind: 'text', path: 'app.js', display: 'app.js', before: true, after: true, coarse: false,
          hunks: [{
            oldStart: 1, oldLines: 1, newStart: 1, newLines: 6,
            lines: [
              '-const old = 1',
              '+Authorization: Bearer ' + secret,
              '+-----BEGIN PRIVATE KEY-----',
              '+' + secret + '-pem-body',
              '+-----END PRIVATE KEY-----',
              '+const longLine = "' + 'x'.repeat(2500) + '"',
            ],
          }],
        }
      }
      if (index === 1) return { kind: 'binary', path: 'bin.dat', display: 'bin.dat' }
      if (index === 2) return { kind: 'oversized', path: 'huge.log', display: 'huge.log' }
      return undefined
    },
  }
  const messages = new Map([['u1', { seq: 10 }], ['native-1:3:text', { seq: 11 }]])
  const adapter = createWorkspaceChanges({
    ctx: { get: key => (key === 'workspaceChanges' ? service : undefined) },
    resolveSession(chatId) {
      if (!authorized || chatId !== 'chat-1') throw new ApiError('access-denied')
      return { session, findMessage: id => messages.get(id) ?? null }
    },
  })

  const listed = await adapter.request('workspace/changes', { chatId: 'chat-1' })
  assert.equal(listed.turns.length, 1)
  assert.equal(listed.turns[0].seq, 5)
  assert.equal(listed.turns[0].anchorSeq, 11)
  assert.equal('cwd' in listed.turns[0], false)
  assert.equal('snapshot' in listed.turns[0], false)

  const diff = await adapter.request('workspace/changes/diff', { chatId: 'chat-1', seq: 5, index: 0 })
  assert.equal(diff.kind, 'text')
  assert.equal(diff.truncated, true)
  const joined = diff.hunks[0].lines.join('\n')
  assert(!joined.includes(secret))
  assert(joined.includes('+Authorization: [redacted]'))
  assert(joined.includes('+[redacted]'))
  assert(diff.hunks[0].lines.at(-1).endsWith('…'))

  assert.deepEqual(await adapter.request('workspace/changes/diff', { chatId: 'chat-1', seq: 5, index: 1 }), { kind: 'binary', path: 'bin.dat', display: 'bin.dat' })
  assert.deepEqual(await adapter.request('workspace/changes/diff', { chatId: 'chat-1', seq: 5, index: 2 }), { kind: 'oversized', path: 'huge.log', display: 'huge.log' })
  await assert.rejects(adapter.request('workspace/changes/diff', { chatId: 'chat-1', seq: 4, index: 0 }), { code: 'not-found' })
  await assert.rejects(adapter.request('workspace/changes/diff', { chatId: 'chat-1', seq: 5, index: 9 }), { code: 'not-found' })

  authorized = false
  await assert.rejects(adapter.request('workspace/changes', { chatId: 'chat-1' }), { code: 'access-denied' })
  await assert.rejects(adapter.request('workspace/changes/diff', { chatId: 'chat-1', seq: 5, index: 0 }), { code: 'access-denied' })
})

async function until(condition) {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (condition()) return
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  assert.fail(String(condition))
}

test('WorkspaceChangesCard renders per-turn snapshot files and loads per-file diffs on demand', async () => {
  const dom = new JSDOM('<main></main>')
  const { window: oldWindow, document: oldDocument } = globalThis
  Object.assign(globalThis, { window: dom.window, document: dom.window.document })
  const main = document.querySelector('main')
  const view = createRoot(main)
  const requests = []
  const summary = {
    turn: 2, seq: 9, anchorSeq: 4, total: 2, added: 3, deleted: 1,
    files: [
      { path: 'src/app.js', display: 'src/app.js', added: 3, deleted: 1 },
      { path: 'logo.png', display: 'logo.png', added: 0, deleted: 0, binary: true },
    ],
  }
  const loadDiff = async (seq, index) => {
    requests.push([seq, index])
    if (index === 0) {
      return {
        kind: 'text', path: 'src/app.js', display: 'src/app.js', before: true, after: true, coarse: false,
        hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 2, lines: ['-old()', '+next()', '+extra()'] }],
      }
    }
    return { kind: 'binary', path: 'logo.png', display: 'logo.png' }
  }
  try {
    flushSync(() => view.render(React.createElement(TooltipProvider, null,
      React.createElement(WorkspaceChangesCard, { summary, chatId: 'c1', lang: 'en', loadDiff }))))
    assert.match(main.textContent, /Workspace changes · 2 files \(\+3 \/ -1\)/)
    assert.equal(main.querySelectorAll('[data-kind="workspace-file"]').length, 0)
    flushSync(() => main.querySelector('.pc-work-head').click())
    const rows = main.querySelectorAll('[data-kind="workspace-file"] .pc-step-head')
    assert.equal(rows.length, 2)
    flushSync(() => rows[0].click())
    await until(() => main.querySelector('.general-after'))
    assert.deepEqual(requests, [[9, 0]])
    assert.match(main.textContent, /@@ -1,1 \+1,2 @@/)
    assert.equal(main.querySelector('.general-before')?.textContent.trim(), '-old()')
    assert.equal(main.querySelector('.general-after')?.textContent.trim(), '+next()')
    flushSync(() => rows[1].click())
    await until(() => /Binary file; text diff unavailable/.test(main.textContent))
  } finally {
    flushSync(() => view.unmount())
    dom.window.close()
    Object.assign(globalThis, { window: oldWindow, document: oldDocument })
  }
})

test('Timeline displays workspace snapshot changes only when codeView is active in detailed or verbose mode', async () => {
  const built = await build({
    stdin: {
      resolveDir: import.meta.dirname,
      loader: 'jsx',
      contents: `
        import React from 'react'
        import { createRoot } from 'react-dom/client'
        import { flushSync } from 'react-dom'
        import { UIProvider } from '../../../packages/ui/index.jsx'
        import { GeneralProvider, generalSettings } from '../general/index.jsx'
        import { Timeline } from './Timeline.jsx'
        const root = createRoot(document.getElementById('root'))
        const chat = {
          partner: { id: 'p1', name: 'Alpha' },
          messages: [
            { id: 'u1', seq: 1, role: 'user', content: { text: 'run build' } },
            { id: 'a1', seq: 2, role: 'assistant', content: { text: 'done' } },
          ],
          queue: { inputs: [], paused: false },
          interactions: [],
          streaming: { text: '', reasoning: '' },
        }
        const t = { open: 'Open', reveal: 'Reveal', download: 'Download', missing: 'Missing', image: 'Image', cancel: 'Cancel', interrupted: 'Interrupted', retry: 'Retry', replying: 'Replying' }
        window.renderMode = patch => {
          const preferences = { lang: 'en', ...generalSettings(patch) }
          flushSync(() => root.render(
            <UIProvider>
              <GeneralProvider notify={() => {}} preferences={preferences} update={() => {}}>
                <Timeline chat={chat} chatId="chat-1" store={{}} onQuote={() => {}} onJump={() => {}} onRetry={() => {}} t={t} lang="en" notify={() => {}} live={false} />
              </GeneralProvider>
            </UIProvider>
          ))
        }
        window.dispose = () => root.unmount()
      `,
    },
    bundle: true, write: false, format: 'iife', outdir: 'test',
    loader: { '.css': 'empty', '.woff2': 'empty', '.ttf': 'empty' },
  })
  const dom = new JSDOM('<div id="root"></div>', { runScripts: 'outside-only', url: 'https://vora.test/' })
  const calls = []
  dom.window.vora = {
    subscribe: () => () => {},
    async request(op, payload) {
      calls.push([op, payload])
      if (op === 'host/status') return { state: 'starting' }
      if (op === 'workspace/changes') {
        return {
          turns: [{
            turn: 1, seq: 7, anchorSeq: 2, total: 1, added: 2, deleted: 0,
            files: [{ path: 'generated.txt', display: 'generated.txt', added: 2, deleted: 0 }],
          }],
        }
      }
      if (op === 'workspace/changes/diff') {
        return {
          kind: 'text', path: 'generated.txt', display: 'generated.txt', before: false, after: true, coarse: false,
          hunks: [{ oldStart: 1, oldLines: 0, newStart: 1, newLines: 2, lines: ['+from-external-cmd', '+line-2'] }],
        }
      }
      return null
    },
  }
  try {
    dom.window.eval(built.outputFiles[0].text)
    dom.window.renderMode({ codeView: false, transcript: 'detailed' })
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.equal(calls.filter(([op]) => op === 'workspace/changes').length, 0)
    assert.ok(!dom.window.document.querySelector('[data-kind="workspace-changes"]'))

    dom.window.renderMode({ codeView: true, transcript: 'compact' })
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.equal(calls.filter(([op]) => op === 'workspace/changes').length, 0)

    dom.window.renderMode({ codeView: true, transcript: 'verbose' })
    await until(() => dom.window.document.querySelector('[data-kind="workspace-changes"]'))
    assert.equal(calls.filter(([op]) => op === 'workspace/changes').length, 1)
    const card = dom.window.document.querySelector('[data-kind="workspace-changes"]')
    assert.match(card.textContent, /generated\.txt/)
    card.querySelector('[data-kind="workspace-file"] .pc-step-head').click()
    await until(() => /\+from-external-cmd/.test(card.textContent))
  } finally {
    dom.window.dispose?.()
    dom.window.close()
  }
})
