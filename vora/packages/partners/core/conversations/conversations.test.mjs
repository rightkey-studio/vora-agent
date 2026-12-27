// Conversations of every kind: found, handed on by link or as Markdown, and brought along with a message.
import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { temporary } from '../groups/test-kit.mjs'
import { PartnerAttachments } from '../partners/attachments.js'
import { PartnerRegistry } from '../partners/registry.js'
import { GroupStore } from '../groups/store.js'
import { partnerTools } from '../engine/tools.js'
import { Conversations } from './index.js'
import { conversationLink, conversationsIn, linkedConversation } from './link.js'
import { transcript } from './transcript.js'

function setup(t) {
  const root = temporary(t)
  let now = Date.UTC(2026, 11, 26, 6)
  const registry = new PartnerRegistry(root, { now: () => (now += 1000) })
  t.after(() => registry.close())
  const conversations = new Conversations(registry)
  const groups = new GroupStore(registry)
  conversations.attachGroups(groups)
  const [lin, qiao] = ['林舟', '老乔'].map(name => registry.create({ name }))
  const project = registry.createProject({ name: '官网', folders: [join(root, 'site')], partners: [lin.id] })
  const task = registry.createTask({ kind: 'project', projectId: project.id, route: { engine: 'codex' } })
  registry.renameTask(task.id, '排查登录页')
  const say = (sessionId, role, text, extra = {}) => registry.appendMessage(sessionId, { role, content: { text, ...extra }, source: role === 'user' ? 'user' : 'codex' })
  say(task.id, 'user', '登录按钮点了没反应')
  registry.appendMessage(task.id, { role: 'thinking', content: { text: '内部推理' }, source: 'codex' })
  say(task.id, 'assistant', '原因是表单校验抛错，已修好。')
  return { registry, conversations, groups, lin, qiao, project, task, say, root }
}

test('a link names one conversation, alone or within a text', () => {
  const id = '01a2b3a4-0a0c-4313-9f20-5ed010eb80e0'
  assert.equal(linkedConversation(` ${conversationLink(id)}\n`), id)
  assert.deepEqual([linkedConversation(conversationLink(id) + ' 接着做'), linkedConversation('https://example.org'), linkedConversation(null)], [null, null, null])
  assert.deepEqual(conversationsIn(`看 ${conversationLink(id)}，和[它](${conversationLink(id.toUpperCase())})`), [id])
})

test('a conversation as Markdown holds what was said and none of the steps, and names no folder unless asked', t => {
  const { conversations, task, project } = setup(t)
  const { title, markdown } = conversations.markdown(task.id)
  assert.equal(title, '排查登录页')
  assert.match(markdown, /^# 排查登录页\n\n- 项目：官网\n/)
  assert.match(markdown, /\*\*用户\*\* · 2026-12-26 .+\n\n登录按钮点了没反应\n\n\*\*Vora Agent\*\* · .+\n\n原因是表单校验抛错/)
  assert.ok(markdown.includes(conversationLink(task.id)) && !/内部推理/.test(markdown) && !markdown.includes(project.folders[0]))
  assert.ok(conversations.markdown(task.id, { folders: true }).markdown.includes(project.folders[0]))
  assert.throws(() => conversations.markdown('nobody'), { code: 'not-found' })
})

test('a conversation too long loses its oldest messages and says so', () => {
  const said = Array.from({ length: 5 }, (_, index) => ({ by: index % 2 ? '林舟' : '用户', at: index, text: `第${index}句` + '字'.repeat(80) }))
  const text = transcript({ id: 'a', title: 'x', about: [], said }, 250)
  assert.ok(text.includes('更早的 3 段没有列出') && text.includes('第4句') && !text.includes('第2句'))
  assert.ok(transcript({ id: 'a', title: 'x', about: [], said }, 10).includes('第4句'), 'the newest stays')
})

test('conversations are found by title, project, partner and words; those named so come first', t => {
  const { registry, conversations, groups, lin, qiao, task, say } = setup(t)
  const other = registry.createTask({ kind: 'dialogue', route: { engine: 'dsh' } })
  registry.renameTask(other.id, '周报')
  assert.deepEqual(conversations.search().map(row => row.id), [task.id], 'nothing was said in the others')
  say(other.id, 'user', '把登录页的事写进周报')
  say(lin.canonicalSessionId, 'user', '你好')
  const group = groups.create({ name: '上线小组', members: [lin.id, qiao.id] })
  groups.append(group.id, { clientId: 'a', text: '谁来盯登录页' })
  const found = conversations.search({ query: '登录页' })
  assert.equal(found[0].id, task.id)
  assert.deepEqual([found[0].excerpt, found[0].project], [null, '官网'])
  assert.deepEqual(new Set(found.slice(1).map(row => row.id)), new Set([other.id, group.id]))
  assert.ok(found.slice(1).every(row => row.excerpt.includes('登录页')))
  assert.deepEqual(conversations.search({ query: '林舟' }).map(row => [row.kind, row.id]), [['partner', lin.id]])
  assert.deepEqual(conversations.search({ query: '官网 登录' }).map(row => row.id), [task.id])
  assert.ok(!conversations.search({ except: task.id }).some(row => row.id === task.id))
  assert.equal(conversations.search({ limit: 2 }).length, 2)
  assert.deepEqual(conversations.search({ query: "%' OR 1" }), [])
})

test('a message keeps the record of what it refers to as it is now, once for each conversation', t => {
  const { conversations, lin, task, say } = setup(t)
  const attachments = new PartnerAttachments(temporary(t, 'attachments-'))
  const kept = conversations.files({ text: `接着 ${conversationLink(task.id)} 做`, files: [{ conversation: task.id }] }, () => attachments, lin.id)
  assert.equal(kept.length, 1)
  assert.deepEqual([kept[0].name, kept[0].conversation], ['对话记录 排查登录页.md', { id: task.id, title: '排查登录页' }])
  const record = attachments.readFile(kept[0]).toString()
  assert.match(record, /以用户这次的消息为准/)
  say(task.id, 'user', '后来又坏了')
  assert.ok(!attachments.readFile(kept[0]).toString().includes('后来又坏了'))
  assert.deepEqual(conversations.files({ text: '', files: kept }, () => attachments, lin.id), kept, 'sent back from an edit, it is the same record')
  assert.equal(conversations.files({ text: conversationLink(task.id), files: [] }, () => attachments, task.id).length, 0, 'a chat is no reference of its own')
  assert.throws(() => conversations.files({ text: '', files: [{ conversation: 'gone' }] }, () => attachments, lin.id), { code: 'not-found' })
})

test('a partner reads a conversation it was given the link of, and its own history comes with links', async t => {
  const { registry, conversations, qiao, task, say } = setup(t)
  const tools = Object.fromEntries(partnerTools(registry, qiao.id, () => {}, null, conversations).map(tool => [tool.name, tool]))
  const read = await tools.conversation_read.execute({ link: conversationLink(task.id) })
  assert.deepEqual([read.title, read.page, read.pages], ['排查登录页', 1, 1])
  assert.match(read.text, /已修好/)
  await assert.rejects(tools.conversation_read.execute({ link: task.id }), { code: 'invalid-link' })
  await assert.rejects(tools.conversation_read.execute({ link: conversationLink('01a2b3a4-0a0c-4313-9f20-5ed010eb80e0') }), { code: 'not-found' })
  say(qiao.canonicalSessionId, 'user', '记得蓝鲸')
  assert.equal((await tools.history_search.execute({ query: '蓝鲸' })).hits[0].link, conversationLink(qiao.id))
  assert.deepEqual((await tools.history_search.execute({ query: '登录' })).hits, [])
})
