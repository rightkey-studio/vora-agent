import { appearanceExamples } from './appearance.mjs'
import { pluginExamples } from './plugins.mjs'
import { executionExamples } from './execution.mjs'
/** Every public operation crosses the same validation, deadline and cancellation boundaries. */
import { contentExamples } from './content.mjs'
import { winAigcExamples } from './win-aigc.mjs'
import { canvasExamples } from './canvas.mjs'
import { voiceExamples } from './voice.mjs'
import { examples as workspace } from './workspace.mjs'
import { examples as automation } from './automation.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClient, operations, validate } from './index.mjs'
import { isDraft, isServiceUrl, joinCommand, parseEnvironment, readMcpConfig, splitCommand } from './connectors.mjs'

const chat = { chatId: 'chat' }
const queued = { ...chat, inputId: 'input' }
const model = { ...chat, provider: 'example', model: 'model' }
const owner = { ...chat, workspaceId: 'project' }
const terminal = { ...owner, terminalId: 'pty' }
const partner = { partnerId: 'p' }
const group = { groupId: 'g' }
const memoryEntry = { ...partner, filename: 'entry.md', expectedUpdatedAt: '2026-12-17T00:00:00Z' }
const examples = {
  ...workspace, ...automation, ...contentExamples, ...winAigcExamples, ...canvasExamples, ...voiceExamples, ...pluginExamples, ...appearanceExamples, ...executionExamples,
  'preferences/plugins': {},
  'preferences/changes': {},
  'preferences/presets': {},
  'preferences/models': {},
  'preferences/default-model': {},
  'preferences/deepseek/start': {},
  'preferences/deepseek/details': {},
  'preferences/deepseek/authorize': {},
  'preferences/deepseek/cancel': {},
  'preferences/deepseek/sign-out': {},
  'preferences/preset/read': { id: 'standard' },
  'preferences/preset/default': { id: 'standard' },
  'preferences/configure': { plugin: 'assistant', revision: 'a', config: {} },
  'preferences/key': { key: null },
  'preferences/provider/add': { name: 'sample', url: 'https://example.org', api: 'openai-completions', key: 'sample', models: ['a'], revision: 0 },
  'preferences/provider/remove': { name: 'sample', revision: 0 },
  'preferences/provider/engine': { name: 'sample', engine: 'pi' },
  'preferences/model/select': { engine: 'dsh', provider: 'sample', model: 'a' },
  'partners/engines/codex/disconnect': {},
  'partners/engines/codex/own-config': { enabled: false },
  'account/avatar': { ticket: 'ad7e9eef-eb89-4b75-b455-1bf799576561' },
  'account/session/get': {},
  'account/session/send-code': { email: 'test@example.org' },
  'account/session/sign-in': { method: 'browser' },
  'account/session/skip': {},
  'account/session/cancel': {},
  'account/session/reopen': {},
  'account/session/sign-out': {},
  'tools/mcp': chat, 'feedback/get': { ...chat, seq: 2 },
  'feedback/set': { ...chat, seq: 2, rating: 'positive', version: null },
  'host/status': {}, 'partners/list': {}, 'partners/create': { name: '伙伴' }, 'partners/chat': chat,
  'partners/status': { ...chat, clientId: 'a' }, 'partners/send': { ...chat, clientId: 'a', text: '你好', taskId: 't' },
  'partners/respond': { ...chat, interactionId: 'approval', answer: { decision: 'reject' } },
  'partners/request/answer': { requestId: 'r', decision: 'once' },
  'partners/first-talk/begin': { chatId: 'c', lang: 'zh' },
  'partners/first-talk/set': { chatId: 'c', call: '小堡' },
  'partners/events': { ...chat, cursor: { seq: 0, epoch: 'e' } },
  'partners/file': { ...chat, id: 'a'.repeat(64) },
  'partners/attachment': { ...chat, id: 'a', mediaType: 'image/png' },
  'partners/warm': chat, 'partners/interrupt': chat, 'partners/compact': chat, 'partners/clear': chat, 'partners/continue': chat, 'partners/queue/resume': chat,
  'partners/queue/remove': queued, 'partners/queue/edit': { ...queued, text: '补充' },
  'partners/queue/hold': queued, 'partners/queue/release': queued, 'partners/queue/steer': queued,
  'partners/model': chat, 'partners/model/describe': model, 'partners/model/set': model,
  'partners/permission/set': { ...chat, mode: 'ask' }, 'partners/folders': chat,
  'partners/steer': { ...chat, clientId: 'a', text: '提醒' },
  'partners/suggestion': chat,
  'partners/context': { ...chat, messageId: 'message' }, 'partners/context/lanes': chat, 'partners/context/latest': {}, 'skills/list': {}, 'skills/read': { dir: '/skills/one' }, 'skills/save': { dir: '/skills/one', text: '# One', revision: 'r1' },
  'partners/skills': chat,
  'partners/folders/files': chat,
  'partners/projects/set': { ...partner, projectId: 'project', linked: true },
  'partners/skills/set': { ...partner, names: ['test'], enabled: true },
  'partners/skills/remove': { ...partner, name: 'test' },
  'partners/avatar/upload': { ...partner, expectedVersion: 1, data: 'Zm8=', mediaType: 'image/png' },
  'partners/memory/update': { ...memoryEntry, body: '更新' },
  'partners/memory/remove': memoryEntry,
  'groups/list': {}, 'groups/create': { members: ['a', 'b'], answers: 'one', answererId: 'a', projectIds: ['p', 'q'] },
  'groups/open': group, 'groups/events': { ...group, cursor: { seq: 0, epoch: 'e' } },
  'groups/send': { ...group, clientId: 'a', text: '@周明澈 看一下', quote: { messageId: 'm' } },
  'groups/stop': group, 'groups/continue': group, 'groups/work/stop': { ...group, workId: 'w' },
  'groups/update': { ...group, waitMinutes: 2, maxSpeakers: 3, projectIds: [] }, 'groups/delete': group,
  'groups/avatar': group, 'groups/avatar/upload': { ...group, data: 'Zm8=', mediaType: 'image/png' },
  'groups/read/wrong': { ...group, messageId: 'm', partnerId: 'p', wrong: true },
  'groups/search': { ...group, kind: 'image' }, 'groups/around': { ...group, messageId: 'm' },
  'groups/context': { ...group, partnerId: 'p', messageId: 'm' }, 'groups/context/lanes': group,
  'groups/attachment': { ...group, id: 'a'.repeat(64), mediaType: 'image/png' }, 'groups/file': { ...group, id: 'a'.repeat(64) },
  'schedules/list': {}, 'schedules/events': { cursor: { seq: 0, epoch: 'e' } }, 'schedules/update': { taskId: 't', rule: { repeat: 'week', time: '17:00', days: [1, 5] } },
  'schedules/delete': { taskId: 't' }, 'schedules/restore': { taskId: 't' }, 'schedules/run': { taskId: 't' },
  'board/list': {}, 'board/events': { cursor: { seq: 0, epoch: 'e' } }, 'board/add': { title: '给域名续费', dueAt: 1 },
  'board/update': { taskId: 't', owner: { kind: 'partner', id: 'p', name: '陈野' }, projectId: null }, 'board/move': { taskId: 't', beforeId: null },
  'board/open': { taskId: 't' }, 'board/start': { taskId: 't' }, 'board/accept': { taskId: 't' }, 'board/return': { taskId: 't', text: '还没好' }, 'board/carry-on': { taskId: 't' },
  'board/drop': { taskId: 't' }, 'board/reopen': { taskId: 't' }, 'board/delete': { taskId: 't' },
  'board/plan/start': { planId: 'n', rows: [{ id: 'r', on: true, owner: { kind: 'user' } }, { id: 's', on: false, owner: null }] }, 'board/plan/dismiss': { planId: 'n' },
  'partners/user': {},
  'partners/user/set': { name: '昵称' }, 'partners/prompts': {}, 'partners/prompts/set': { id: 'quick', text: null },
  'partners/user/learned/enabled': { enabled: false },
  'partners/user/learned/set': { id: 'line', text: '用户先看结论。' },
  'partners/user/learned/remove': { id: 'line' },
  'partners/model/favorite': { provider: 'vendor', model: 'model', engine: 'dsh', favorite: true },
  'partners/quick-model/set': { ...partner, enabled: true, route: { engine: 'codex', provider: 'vendor', model: 'model', reasoningEffort: null } },
  'partners/work-mode/set': { ...partner, preset: 'test' },
  'partners/apps': partner,
  'partners/apps/set': { ...partner, apps: ['content'], enabled: false },
  'partners/connectors': partner,
  'partners/connectors/set': { ...partner, connectors: ['vora'], enabled: false },
  'connectors/list': {},
  'connectors/add': { connectors: [{ name: 'Notion', url: 'https://mcp.example.org/mcp', key: 'sample' }] },
  'connectors/update': { id: 'ad7e9eef-eb89-4b75-b455-1bf799576561', connector: { name: '浏览器', command: 'npx -y pkg', env: [{ name: 'API_KEY', value: null }] } },
  'connectors/connect': { id: 'vora' }, 'connectors/disconnect': { id: 'vora' }, 'connectors/remove': { id: 'ad7e9eef-eb89-4b75-b455-1bf799576561' },
  'partners/avatar': partner,
  'partners/memory': partner,
  'partners/folder': partner,
  'partners/folder/open': partner,
  'partners/quick-model': partner, 'partners/work/stop': { ...chat, workId: 'work' },
  'partners/delete': partner,
  'partners/memory/enabled': { ...partner, enabled: true },
  'partners/pause': { ...partner, paused: true },
  'partners/hide': { ...partner, hidden: true },
  'partners/plan/set': { ...chat, on: true },
  'partners/plan/start': { ...chat, planId: 'p' },
  'partners/pin': { ...partner, pinned: true },
  'partners/engines/codex/restore': {},
  'partners/engines/codex/open-app': {},
  'partners/engines/antigravity/disconnect': {},
  'partners/engines/antigravity/restore': {},
  'partners/engines/antigravity/own-config': { enabled: true },
  'partners/engines/opencode/disconnect': {},
  'partners/engines/opencode/restore': {},
  'partners/engines/opencode/own-config': { enabled: true },
  'partners/profile': { partnerId: 'p' }, 'partners/profile/update': { partnerId: 'p', expectedVersion: 1, name: '测试' },
  'partners/history/search': { partnerId: 'p', query: '关键词' }, 'partners/engines': {},
  'partners/engines/antigravity': {}, 'partners/engines/antigravity/start': { task: 'install' }, 'partners/engines/antigravity/cancel': {},
  'partners/engines/opencode': {}, 'partners/engines/opencode/start': { task: 'install' }, 'partners/engines/opencode/cancel': {},
  'partners/engines/pi': {}, 'partners/engines/pi/start': { task: 'install' }, 'partners/engines/pi/cancel': {},
  'projects/list': {}, 'projects/create': { name: '项目', folders: [], partners: ['p'] },
  'projects/update': { projectId: 'p', pinned: true }, 'projects/delete': { projectId: 'p' },
  'conversations/search': { query: '弹窗', except: 'a', limit: 20 }, 'conversations/get': chat, 'conversations/markdown': chat,
  'tasks/list': {}, 'tasks/draft': {}, 'tasks/assign': { sessionId: 's', partnerId: null }, 'tasks/rename': { sessionId: 's', title: '任务' }, 'tasks/archive': { sessionId: 's', archived: true }, 'tasks/delete': { sessionId: 's' },
  'navigation/get': {}, 'navigation/set': { collapsed: { partners: false, projects: false, dialogues: false }, apps: { order: [], placement: {} } },
  'draft/get': chat, 'draft/save': { ...chat, text: '', revision: 0 }, 'models/list': {}, 'settings/list': {},
  'plugins/list': {}, 'workspaces/list': {}, 'dsh-vora/session/get': {},
  'reply-files/locate': { ...chat, messageId: 'm', href: 'a.png' }, 'reply-files/shrink': { path: '/a.png', edge: 960 },
  'files/list': { projectId: 'p' }, 'files/upload': { projectId: 'p', fileId: 'f', name: 'a' },
  'files/download': { projectId: 'p', name: 'a' }, 'files/read': { fileId: 'f', offset: 0, length: 1 },
  'terminal/open': owner, 'terminal/send': { ...terminal, text: 'hello', submit: true },
  'terminal/read': terminal, 'terminal/close': terminal,
}

test('the sidebar keeps whether the groups are folded; a record from before there were groups stays valid', () => {
  const { collapsed, apps } = examples['navigation/set']
  for (const folded of [true, false]) validate('navigation/set', { collapsed: { ...collapsed, groups: folded }, apps })
  assert.throws(() => validate('navigation/set', { collapsed: { ...collapsed, groups: 'yes' }, apps }), { code: 'invalid-argument' })
  assert.throws(() => validate('navigation/set', { collapsed: { ...collapsed, rooms: true }, apps }), { code: 'invalid-argument' })
})

test('only explicit operations and fields cross IPC', () => {
  assert.deepEqual(Object.keys(examples).sort(), [...operations].sort())
  assert.throws(() => validate('account/avatar', { ticket: 'https://example.org/picture' }), { code: 'invalid-argument' })
  assert.throws(() => validate('partners/engines/antigravity/start', { task: 'uninstall' }), { code: 'invalid-argument' })
  for (const op of ['__proto__', 'constructor', 'raw/fetch']) assert.throws(() => validate(op, {}), { code: 'unsupported-operation' })
  assert.throws(() => validate('partners/respond', { ...examples['partners/respond'], answer: { decision: 'grant-all' } }))
  assert.throws(() => validate('partners/request/answer', { requestId: 'r', decision: 'yes' }))
  assert.throws(() => validate('partners/profile/update', { partnerId: 'p', expectedVersion: 1, system: { groups: 'yes' } }))
  assert.doesNotThrow(() => validate('partners/profile/update', { partnerId: 'p', expectedVersion: 1, system: { groups: 'off' } }))
  for (const rule of [{ repeat: 'day', time: '9:00' }, { repeat: 'week', time: '09:00', days: [] }, { repeat: 'once', time: '09:00' }, { repeat: 'day', time: '09:00', days: [1] }]) assert.throws(() => validate('schedules/update', { taskId: 't', rule }), JSON.stringify(rule))
  assert.throws(() => validate('partners/events', { ...chat, cursor: { seq: -1, epoch: 'x' } }))
})

for (const [op, input] of Object.entries(examples)) test(op + ' supports success, invalid input, abort and timeout', async () => {
  const client = createClient((operation, payload) => ({ operation, payload }))
  assert.deepEqual(await client.request(op, input), { operation: op, payload: input })
  await assert.rejects(client.request(op, { ...input, secret: 'invalid' }), { code: 'invalid-argument' })
  const signals = []
  const pending = createClient((_, __, { signal }) => {
    signals.push(signal)
    return new Promise(() => {})
  })
  const abort = new AbortController()
  const result = pending.request(op, input, { signal: abort.signal })
  abort.abort()
  await assert.rejects(result, { code: 'cancelled' })
  await assert.rejects(pending.request(op, input, { timeoutMs: 1 }), { code: 'timeout' })
  assert.deepEqual(signals.map(s => s.aborted), [true, true])
})

test('a partner that does not exist yet names an engine instead of a chat', () => {
  validate('partners/model', {})
  validate('partners/skills', { engine: 'codex' })
  validate('partners/model/describe', { engine: 'codex', provider: 'vendor', model: 'model' })
  for (const [operation, payload] of [['partners/skills', {}], ['partners/model/describe', { provider: 'vendor', model: 'model' }]]) {
    assert.throws(() => validate(operation, payload), { code: 'invalid-argument' })
  }
})

test('conversation input keeps stored references separate from raw attachment bytes', () => {
  const file = { id: '0'.repeat(64), name: 'notes.txt' }
  const image = { id: '1'.repeat(64), mediaType: 'image/png', name: 'a.png' }
  const good = { ...queued, quote: { messageId: 'm' }, files: [file], images: [image] }
  validate('partners/queue/edit', good)
  for (const bad of [{ ...file, data: 'QQ==' }, { ...file, name: '../test.txt' }, { ...file, id: '../../secret' }]) {
    assert.throws(() => validate('partners/queue/edit', { ...good, files: [bad] }), { code: 'invalid-argument' })
  }
  validate('partners/queue/edit', { ...good, files: [{ ...file, conversation: { id: 'c', title: '排查' } }, { conversation: 'c' }] })
  assert.throws(() => validate('partners/queue/edit', { ...good, files: [{ conversation: 'c', name: 'c.md' }] }))
  assert.throws(() => validate('partners/queue/edit', { ...good, images: Array(5).fill(image) }))
  assert.throws(() => validate('partners/file', { ...chat, id: '../files' }))
  assert.throws(() => validate('partners/memory/remove', { ...memoryEntry, filename: '../another.md' }))
  const payload = { ...chat, interactionId: 'question', answer: { answers: [{ id: 'q', selected: ['Label'], custom: 'Notes' }] } }
  validate('partners/respond', payload)
  assert.throws(() => validate('partners/respond', { ...payload, answer: { answers: [{ id: 'q', custom: {} }] } }))
})

test('a group takes only the settings it has and messages that say something', () => {
  for (const patch of [{ answers: 'nobody' }, { waitMinutes: 3 }, { maxSpeakers: 0 }, { maxSpeakers: 9 }, { halt: null }, { projectIds: 'p' }]) assert.throws(() => validate('groups/update', { ...group, ...patch }), { code: 'invalid-argument' })
  for (const patch of [{ text: ' ', quote: null }, { authorId: 'p' }, { files: [{ path: '/etc/passwd', name: 'passwd' }] }]) assert.throws(() => validate('groups/send', { ...group, clientId: 'a', ...patch }), { code: 'invalid-argument' })
})

test('model providers reject embedded credentials, reuse of reserved names and duplicate model IDs', () => {
  const operation = 'preferences/provider/add'
  for (const patch of [
    { name: 'constructor' }, { name: '__proto__' }, { name: 'remote/route' }, { url: 'http://example.org' },
    { url: 'https://user:pass@example.org' }, { url: 'https://example.org?key=value' }, { url: 'https://example.org/#id' },
    { models: [] }, { models: ['a', 'a'] }, { key: ' ' }, { revision: -1 }, { api: 'unregistered' },
  ]) assert.throws(() => validate(operation, { ...examples[operation], ...patch }), { code: 'invalid-argument' })
  assert.throws(() => validate('preferences/configure', { plugin: 'other', revision: 'id', config: {} }))
})

test('a start command splits into words and joins back', () => {
  assert.deepEqual(splitCommand('npx -y "@a/b" --dir "/My Files"'), ['npx', '-y', '@a/b', '--dir', '/My Files'])
  assert.deepEqual(splitCommand('C:\\tools\\run.exe ""'), ['C:\\tools\\run.exe', ''])
  assert.equal(splitCommand('node "open'), null)
  for (const words of [['node', '/a b/c.mjs'], ['x', ''], ['x', `it's`, 'say "hi"', `'"`], ['x', '{"a":"it\'s"}']]) assert.deepEqual(splitCommand(joinCommand(words)), words)
})

test('connector drafts keep keys off plain http and out of extra headers', () => {
  for (const url of ['https://mcp.example.org/mcp', 'http://localhost:3000/mcp', 'http://127.0.0.1:1/']) assert(isServiceUrl(url), url)
  for (const url of ['http://example.org/mcp', 'file:///etc/passwd', 'https://user:pass@example.org', 'example.org', '']) assert(!isServiceUrl(url), url)
  assert(!isDraft({ name: 'a', url: 'https://example.org', key: 'a\r\nX: 1' }))
  assert(!isDraft({ name: ' ', url: 'https://example.org' }))
  assert(!isDraft({ name: 'a', url: 'https://example.org', command: 'node' }))
  const env = [{ name: 'API_KEY', value: null }]
  assert(!isDraft({ name: 'a', command: 'node', env }))
  assert(isDraft({ name: 'a', command: 'node', env }, { keep: true }))
})

test('environment lines and mcpServers blocks become drafts or say what is wrong', () => {
  assert.deepEqual(parseEnvironment('# note\nA=1\nB="two=2"\n'), { rows: [{ name: 'A', value: '1' }, { name: 'B', value: 'two=2' }] })
  assert.equal(parseEnvironment('just words').error, 'env-line')
  assert.equal(parseEnvironment('A=1\nA=2').error, 'env-repeat')
  assert.deepEqual(readMcpConfig(JSON.stringify({ mcpServers: { web: { command: 'npx', args: ['-y', 'a b'], env: { K: 'v' } }, notes: { type: 'http', url: 'https://example.org/mcp', headers: { Authorization: 'Bearer x' } } } })), { found: [
    { name: 'web', command: 'npx -y "a b"', env: [{ name: 'K', value: 'v' }] },
    { name: 'notes', url: 'https://example.org/mcp', headers: [{ name: 'Authorization', value: 'Bearer x' }] },
  ] })
  assert.equal(readMcpConfig('{').error, 'json')
  assert.equal(readMcpConfig('{"a":1}').error, 'servers')
  assert.deepEqual(readMcpConfig('{"mcpServers":{"bad":{"url":"http://example.org"}}}'), { error: 'server', name: 'bad' })
})
