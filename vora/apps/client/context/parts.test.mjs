import assert from 'node:assert/strict'
import test from 'node:test'
import { carries, contextTree, findings, tokensIn } from './parts.mjs'
import { copies } from './words.mjs'

const t = copies.zh
const row = (kind, text, more) => ({ section: 'now', kind, text, source: ['base', 'engine-skills', 'input'].includes(kind) ? 'engine' : 'vora', ...more })
const tree = (rows, { usage = null, sources = null, complete = true } = {}) => contextTree({ context: { rows, complete }, usage, sources, t })
const names = rows => rows.map(node => node.children ? [node.name, names(node.children)] : node.name)

test('the parts stand in the order the model reads them, and the talk under the messages it belongs to', () => {
  const { parts } = tree([
    row('soul', 'SOUL'), row('base', 'You are'), row('tool', 'runs', { name: 'bash', source: 'engine' }), row('tool', 'later', { name: 'memory_read', deferred: true }),
    row('clock', '早上', { section: 'before' }), row('input', '早先\n第二行', { section: 'before' }), row('assistant', '好', { section: 'before' }), row('input', '再来', { section: 'before' }), row('assistant', '好了', { section: 'before' }),
    row('clock', '现在'), row('input', '这次'), row('tool-call', 'ls', { name: 'bash', section: 'after' }),
  ])
  assert.deepEqual(names(parts), [
    ['引擎', ['基础提示词']], ['工具', [['引擎自带的工具', ['bash']], ['Vora 的工具', ['memory_read']]]], ['伙伴', ['人格']],
    ['聊天记录', [['早先', ['时间', '早先', '回答']], ['再来', ['再来', '回答']], ['回答这条消息时', ['调用 bash']]]], ['这条消息', ['时间', '这次']],
  ])
  const mine = parts[1].children[1]
  assert.deepEqual([mine.tokens, mine.off, mine.children[0].off], [0, '未计入', '按需加载'], 'what was not read weighs nothing')
})

test('what is over the estimate is said to be unclassified, and the parts never say more than was counted', () => {
  const rows = [row('soul', 'a'.repeat(4000)), row('input', 'b'.repeat(4000))]
  const over = tree(rows, { usage: { used: 2600, window: 10_000 } })
  assert.deepEqual([over.used, over.rest, over.parts.map(part => part.tokens)], [2600, 600, [1000, 1000]])
  const under = tree(rows, { usage: { used: 1000, window: 10_000 } })
  assert.deepEqual([under.rest, under.parts.map(part => part.tokens)], [0, [500, 500]])
  const uncounted = tree(rows, { complete: false })
  assert.deepEqual([uncounted.used, uncounted.counted, uncounted.unseen], [2000, false, true])
  assert.equal(tree([row('soul', 'a'.repeat(400), { length: 4000 })]).parts[0].tokens, 1000, 'a cut text weighs what all of it did')
})

test('of what the engine keeps again after a change only the newest counts', () => {
  const said = section => row('input', '说', { section })
  const { parts } = tree([row('identity', '甲', { section: 'before', stale: true }), row('soul', 'S', { section: 'before' }), said('before'), row('identity', '乙', { section: 'before' }), row('soul', 'S', { section: 'before' }), said('now')])
  const partner = parts.find(part => part.id === 'partner').children
  assert.deepEqual(names(partner), ['身份与边界', '人格', ['历史副本（1 份）', ['第 1 份']]])
  assert.equal(partner[0].text, '乙')
  assert.match(partner[2].children[0].text, /甲[\s\S]*S/)
})

test('a part that can be changed shows what is set now, and says when that was not sent yet', () => {
  const save = async () => {}
  const source = (id, text) => ({ id, name: id, text, change: 'set', save })
  const sources = { soul: [[source('soul', '新的')]], 'task-rules': [[source('board', '看板')], [source('method', '方法'), source('records', '去向')]], profile: [[source('name', '小周'), source('about', '')]] }
  const { parts } = tree([row('soul', '<soul>\n旧的\n</soul>'), row('task-rules', '看板'), row('task-rules', '方法\n去向'), row('profile', '称呼用户为「小周」。')], { sources })
  const [partner, you] = parts.map(part => part.children)
  assert.deepEqual(partner.map(node => [node.id, node.next]), [['soul', true], ['board', false], ['method', false], ['records', false]])
  assert.equal(partner[0].text, '新的')
  assert.deepEqual(you.map(node => node.id), ['name'], 'what is empty is not sent')
  assert.equal(carries('一群人：甲、乙。请说话', '一群人：{{members}}。请说话'), true)
  assert.equal(carries('请说话', '一群人：{{members}}。请说话'), false)
})

test('where a partner comes from stands among what it is, and cannot be changed', () => {
  const [partner] = tree([row('name', '阿沃'), row('origin', '你是「Vora」建的伙伴。'), row('soul', 'S')]).parts
  assert.deepEqual([partner.id, names(partner.children)], ['partner', ['名字', '来历', '人格']])
  assert.deepEqual(partner.children.map(node => node.change), ['set', 'auto', 'set'])
})

test('a skill in the engine\'s list is not counted twice', () => {
  const list = '可用技能\n- design: 先看参考再动手 (file: /a/SKILL.md)\n- pdf: 读取 PDF (file: /b/SKILL.md)'
  const { parts } = tree([row('engine-skills', list), row('skill', '先看参考再动手', { name: 'design' }), row('skill', '别处没有', { name: 'own' })])
  assert.deepEqual(names(parts[0].children), [['技能清单', ['design', 'pdf', '技能清单']], ['技能清单', ['own']]])
  assert.equal(parts[0].children[0].children[0].path, '/a/SKILL.md')
})

test('only what can be counted is pointed out', () => {
  const turn = (words, size) => [row('input', words, { section: 'before' }), row('tool-result', 'x'.repeat(size), { section: 'before' })]
  const shown = tree([...turn('一', 40), ...turn('二', 8000), ...turn('三', 40), row('input', '四')])
  const usage = (input, cached) => ({ input, cached })
  const found = findings(shown, [{ id: 'a', number: 1, usage: usage(30_000, 0) }, { id: 'b', number: 2, usage: usage(60_000, 30_000) }, { id: 'c', number: 3, usage: usage(61_000, 60_500) }])
  assert.deepEqual(found.map(({ id, name, files, numbers, tokens }) => ({ id, name, files, numbers, tokens })), [
    { id: 'turn', name: '二', files: true, numbers: undefined, tokens: 2002 - 1 }, { id: 'missed', name: undefined, files: undefined, numbers: [2], tokens: 30_000 },
  ])
  assert.deepEqual(findings(tree([row('input', '一')]), [{ id: 'a', number: 1, usage: null }]), [])
  assert.equal(tokensIn('你好吗好'), 3)
})
