/** What counts as a source of an answer, and what it is called. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { CodexTranslator } from '../../../packages/partners/core/codex/translator.js'
import { conversationLink } from '../../../packages/partners/core/conversations/link.js'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { sourcesOf } from './sources.mjs'

const OTHER = '01a2b3a4-0a0c-4313-9f20-5ed010eb80e0', SELF = '01a2b3a4-0a0c-4313-9f20-5ed010eb80e1'
let seq = 0
const call = (name, args, text = '', more) => { const id = 'c' + ++seq; return [
  { id: 'use-' + id, seq, role: 'tool_use', toolUseId: id, content: { name, arguments: args } }, { id: 'result-' + id, seq: ++seq, role: 'tool_result', toolUseId: id, content: { text, isError: false, ...more } }] }
const found = (rows, place) => sourcesOf(buildTimeline(rows).flatMap(item => item.steps ?? []), { chatId: SELF, ...place })

test('a page opened is a source under its own title, a page only found is none', () => {
  const rows = found([...call('web_search', { query: 'avif' }, '1. https://caniuse.com/avif'), ...call('web_fetch', { url: 'https://caniuse.com/avif#top' }, 'Fetched\n\n# [AVIF](/x) image *format*\n'), ...call('web_fetch', { url: 'https://caniuse.com/avif' }, 'again'),
    ...call('web_fetch', { url: 'https://www.example.org/a/b' }, 'plain words'), ...call('web_fetch', { url: 'https://down.example' }, 'no', { isError: true })])
  assert.deepEqual(rows.map(row => [row.kind, row.title, row.note]), [['web', 'AVIF image format', 'caniuse.com'], ['web', 'example.org/a/b', 'example.org']])
})

test('a file read is a source unless the turn changed it; one the user sent keeps its name', () => {
  const rows = found([...call('read', { file_path: '/work/site/src/a.ts' }), ...call('read', { path: '/work/site/b.ts' }), ...call('edit', { file_path: '/work/site/b.ts', old_string: 'a', new_string: 'b' }), ...call('read', { path: '/home/files/f1' }), ...call('read', { path: '/home/files/f2' })],
    { folder: '/work/site', sent: [{ id: 'f1', name: '方案.docx' }, { id: 'f2', name: '对话记录.md', conversation: { id: OTHER, title: '压图' } }] })
  assert.deepEqual(rows.map(row => [row.kind, row.title, row.note]), [['file', 'a.ts', 'src'], ['file', '方案.docx', ''], ['talk', '压图', '']])
  assert.deepEqual([rows[0].href, rows[0].messageId.startsWith('use-')], ['/work/site/src/a.ts', true])
  assert.equal(found(call('read', { path: 'C:\\work\\src\\a.ts' }), { folder: 'C:\\work' })[0].note, 'src')
})

test('another conversation looked through is a source; this one and a mere hit are none', () => {
  const hits = JSON.stringify({ hits: [{ sessionId: 's1', link: conversationLink(OTHER) }, { sessionId: 's2', link: conversationLink(SELF) }] })
  assert.deepEqual(found(call('history_search', { query: 'a' }, hits)), [])
  assert.deepEqual(found([...call('history_search', { query: 'a' }, hits), ...call('history_read', { sessionId: 's1', seq: 1 }), ...call('history_read', { sessionId: 's2', seq: 1 }), ...call('conversation_read', { link: conversationLink(OTHER) })]).map(row => [row.kind, row.id]), [['talk', OTHER]])
})

test('Codex tells the files a command reads and the page it opened', () => {
  const rows = [], turn = new CodexTranslator({ threadId: 't', model: () => null, emit: event => { if (event.type === 'message') rows.push({ id: event.clientId, seq: rows.length + 1, ...event }) } })
  const item = value => { turn.notify('item/started', { item: { ...value, action: null } }); turn.notify('item/completed', { item: value }) }
  item({ type: 'commandExecution', id: 'a', command: 'sed -n 1,9p src/a.ts', cwd: '/work', commandActions: [{ type: 'read', path: '/work/src/a.ts' }, { type: 'search', path: '/work' }], status: 'completed', aggregatedOutput: 'x', exitCode: 0 })
  item({ type: 'webSearch', id: 'b', query: 'avif', action: { type: 'search', query: 'avif' } })
  item({ type: 'webSearch', id: 'c', query: '', action: { type: 'openPage', url: 'https://caniuse.com/avif' } })
  assert.deepEqual(found(rows, { folder: '/work' }).map(row => [row.kind, row.title]), [['file', 'a.ts'], ['web', 'caniuse.com/avif']])
})
