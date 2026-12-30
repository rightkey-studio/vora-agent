/** What a partner's chat shows as a talk: bubbles, the work behind them, and keys that keep a bubble in its place. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { foldLists } from '../conversation/step-list.mjs'
import { bubblesOf, momentText, talkKeys, talkRows, toolAtWork } from './rows.mjs'

const MINUTE = 60_000
let seq = 0
const row = (role, content, more) => ({ id: 'm' + ++seq, seq, role, content, createdAt: seq * MINUTE, ...more })
const user = (text, clientId) => row('user', { text }, { clientId })
const said = text => row('assistant', { text })
const call = (name, args = {}) => row('tool_use', { name, arguments: JSON.stringify(args) }, { toolUseId: 't' + seq })
const result = use => row('tool_result', { text: 'ok' }, { toolUseId: use.toolUseId })
const talk = (messages, more) => talkRows({ items: foldLists(buildTimeline(messages)), inputs: [], paused: false, sending: [], live: false, interactions: [], lang: 'zh', ...more })
const kinds = ({ rows }) => rows.map(item => item.kind)

test('a reply is a few bubbles; what belongs together and documents stay whole', () => {
  assert.deepEqual(bubblesOf('好。\n\n我看看。'), ['好。', '我看看。'])
  assert.deepEqual(bubblesOf('有三个：\n\n- 甲\n- 乙\n\n选哪个？'), ['有三个：\n\n- 甲\n- 乙', '选哪个？'])
  // Code by itself, whether or not blank lines are around it; what looks like a heading in it is none.
  const code = '```sh\n# 装\nnpm i\n\nnpm test\n```'
  assert.deepEqual(bubblesOf('看这里：\n\n' + code + '\n\n完'), ['看这里：', code, '完'])
  assert.deepEqual(bubblesOf('看这里：\n' + code + '\n完'), ['看这里：', code, '完'])
  assert.deepEqual(bubblesOf(code), [code])
  const outer = '````md\n```js\na\n```\n````'
  assert.deepEqual(bubblesOf('给你\n' + outer), ['给你', outer])
  // Within a list, in a manual or not finished it stays where it is.
  for (const whole of ['1. 先装\n\n   ```sh\n   npm i\n   ```\n2. 再跑', '没写完：\n```js\na']) assert.deepEqual(bubblesOf(whole), [whole])
  const manual = [1, 2, 3].map(n => `第 ${n} 步：\n\n${code}`)
  assert.deepEqual(bubblesOf(manual.join('\n\n')), manual)
  assert.deepEqual(bubblesOf('给你\n\n![图](/a.png)\n\n怎么样'), ['给你', '![图](/a.png)', '怎么样'])
  // Files on lines of their own, whatever stands in the next line; what only repeats them goes.
  const five = [1, 2, 3, 4, 5]
  assert.deepEqual(bubblesOf(five.map(n => `**第 ${n} 张**\n![图](/w/${n}.webp)\n[文件](file:///w/${n}.webp)`).join('\n\n')), five.flatMap(n => [`**第 ${n} 张**`, `![图](/w/${n}.webp)`]))
  assert.deepEqual(bubblesOf('视频：\n[片子](/w/a.mp4)\n好了'), ['视频：', '[片子](/w/a.mp4)', '好了'])
  assert.deepEqual(bubblesOf('先看 ![图](/a.png) 再说'), ['先看 ![图](/a.png) 再说'])
  const report = '# 报告\n\n第一段\n\n第二段'
  assert.deepEqual(bubblesOf(report), [report])
  const cited = '见 [文][1]\n\n第二段\n\n[1]: https://example.com'
  assert.deepEqual(bubblesOf(cited), [cited])
  const long = Array.from({ length: 9 }, (_, index) => '第' + index + '段').join('\n\n')
  assert.equal(bubblesOf(long).length, 5)
  assert.equal(bubblesOf(long).join('\n\n'), long, 'nothing is lost or moved')
})

test('work stands behind the reply that follows it and not in the talk', () => {
  const use = call('read_file', { path: '/a' })
  const { rows } = talk([user('看一下', 'c1'), use, result(use), said('看完了。\n\n没问题。')])
  assert.deepEqual(rows.map(item => item.kind), ['time', 'mine', 'said', 'said'])
  assert.deepEqual([rows[1].key, rows[1].state], ['c1', 'read'])
  assert.equal(rows[2].work[0].steps.length, 1)
  assert.equal(rows[2].work, rows[3].work, 'either bubble shows it')
  assert.deepEqual(rows.map(item => item.id !== undefined), [false, true, true, false], 'one element per message')
})

test('what was done after the last words is seen from them, in that turn alone', () => {
  const before = call('read_file', { path: '/a' }), after = call('remember', { text: '用语音回复' })
  const { rows } = talk([user('以后用语音回我'), before, result(before), said('好。\n\n我记下来。'), after, result(after), user('谢谢'), said('不客气。')])
  assert.deepEqual(rows.map(item => item.kind), ['time', 'mine', 'said', 'said', 'mine', 'said'])
  assert.deepEqual(rows.map(item => item.work?.flatMap(row => row.steps).length), [undefined, undefined, 2, 2, undefined, 0])
})

test('work nobody spoke of can still be seen; mere thinking leaves nothing', () => {
  const use = call('read_file', { path: '/a' })
  assert.deepEqual(kinds(talk([user('看'), use, result(use)])), ['time', 'mine', 'work'])
  assert.deepEqual(kinds(talk([user('看'), row('thinking', { text: '嗯' })])), ['time', 'mine'])
})

test('while the partner is at it the talk says only what kind of thing it does', () => {
  const messages = [user('查一下'), call('web_search', { query: '天气' })]
  const busy = talk(messages, { live: true })
  assert.deepEqual(kinds(busy), ['time', 'mine'])
  assert.equal(busy.use.icon, 'globe')
  assert.match(busy.use.label, /天气/u)
  assert.equal(busy.work.length, 1)
  assert.equal(talk(messages).use, null)
})

test('a message on its way stands last; one that waits its turn does so elsewhere unless it failed', () => {
  const inputs = [{ id: 'q1', clientId: 'c1', content: { text: '走着' }, departing: 'staging' }, { id: 'q2', clientId: 'c2', content: { text: '排着' } }]
  const sending = [{ clientId: 'c3', at: 1, text: '刚发', quote: null, images: [], files: [], state: 'sending' }, { clientId: 'c4', at: 1, text: '要排', images: [], files: [], state: 'sending', queues: true }, { clientId: 'c5', at: 1, text: '没成', images: [], files: [], state: 'failed', queues: true }]
  const shown = list => list.rows.filter(item => item.kind === 'mine').map(item => [item.content.text, item.state])
  assert.deepEqual(shown(talk([], { inputs, sending, live: true })), [['走着', 'sent'], ['刚发', 'sending'], ['没成', 'failed']])
  assert.deepEqual(shown(talk([], { inputs: [inputs[1]] })), [['排着', 'sent']], 'alone in an idle queue it is about to go')
  assert.deepEqual(shown(talk([], { inputs: [inputs[1]], paused: true })), [])
})

test('the bubble that says typing becomes what is said next, also when asked twice', () => {
  const keys = talkKeys()
  const wait = { work: [], use: null }
  const place = (rows, waiting) => { const named = keys.name(rows, waiting); assert.deepEqual(keys.name(rows, waiting), named); keys.placed(named); return named.map(item => item.name) }
  const mine = { kind: 'mine', key: 'c1' }, one = { kind: 'said', key: 'a' }, two = { kind: 'said', key: 'a:1' }, three = { kind: 'said', key: 'b' }
  assert.deepEqual(place([mine], null), ['c1'])
  const [, typing] = place([mine], wait)
  assert.deepEqual(place([mine, one, two], null), ['c1', typing, 'a:1'])
  const next = place([mine, one, two], wait).at(-1)
  assert.notEqual(next, typing)
  assert.deepEqual(place([mine, one, two, three], wait).slice(1, 4), [typing, 'a:1', next])
  assert.deepEqual(place([{ kind: 'said', key: 'older' }, mine, one], null)[0], 'older', 'earlier words never take its place')
})

test('a pause is noted with when it was', () => {
  const now = new Date(2026, 11, 27, 15, 0).getTime()
  assert.equal(momentText(new Date(2026, 11, 27, 9, 5).getTime(), 'zh', now), '今天 09:05')
  assert.equal(momentText(new Date(2026, 11, 26, 23, 0).getTime(), 'zh', now), '昨天 23:00')
  assert.match(momentText(new Date(2025, 0, 2, 8, 0).getTime(), 'zh', now), /2025.*08:00/u)
  const times = talk([{ ...user('早'), createdAt: 0 + MINUTE }, { ...said('早'), createdAt: 5 * MINUTE }, { ...user('在？'), createdAt: 200 * MINUTE }]).rows.filter(item => item.kind === 'time')
  assert.equal(times.length, 2)
})

test('a scheduled task that began stands in the place of the time, and one that did not work can be done again', () => {
  const fired = more => row('notice', { kind: 'schedule-fired', taskId: 's', title: '整理反馈', dueAt: 1, late: false, ...more })
  const failing = messageId => [{ id: 's', runs: [{ id: 'r', state: 'failed', messageId, result: '打不开' }] }]
  const [first, answer, second, sorry] = [fired(), said('12 条'), fired(), said('反馈表打不开')]
  assert.deepEqual(kinds(talk([first, answer])), ['fired', 'said'])
  const { rows } = talk([first, answer, second, sorry], { scheduled: failing(second.id) })
  assert.deepEqual(rows.map(item => item.kind), ['fired', 'said', 'fired', 'said', 'failed'])
  assert.deepEqual([rows[4].task.id, rows[4].silent], ['s', false])
  assert.deepEqual(kinds(talk([first, answer, second, sorry, user('再试试', 'c')], { scheduled: failing(second.id) })), ['fired', 'said', 'fired', 'said', 'failed', 'mine'], 'it stays where it ended')
  const broke = row('error', { kind: 'turn-failed', code: 'x' })
  const { rows: errors } = talk([fired(), broke].map((item, index, all) => index ? item : all[0]), { scheduled: failing('none') })
  assert.equal(errors.at(-1).scheduled, undefined)
  const again = fired()
  assert.deepEqual(talk([again, broke], { scheduled: failing(again.id) }).rows.map(item => [item.kind, item.scheduled?.id]), [['fired', undefined], ['other', 's']], 'an error offers it itself')
  const missed = row('notice', { kind: 'schedule-missed', taskId: 's', title: '整理反馈', dueAt: 1, late: false })
  assert.deepEqual(talk([first, answer, missed], { scheduled: failing(missed.id) }).rows.map(item => [item.kind, item.silent]), [['fired', undefined], ['said', undefined], ['fired', undefined], ['failed', true]], 'nobody said why')
})

test('a partner says what it is at in its own words, its memory and the chat included', () => {
  const at = (name, args = {}) => toolAtWork([{ kind: 'work', steps: [{ kind: 'tool', key: 'k', use: { content: { name, arguments: args } }, result: null }] }], 'zh')
  assert.deepEqual(at('web_search', { query: '天气' }), { icon: 'globe', label: '正在搜索网页 天气', words: '正在搜索网页' })
  assert.deepEqual(['exec', 'read', 'file_change', 'memory_search', 'history_read', 'conversation_read', 'todo_add'].map(name => at(name).words),
    ['正在思考', '正在查阅文件', '正在修改文件', '正在回忆', '正在翻聊天记录', '正在翻聊天记录', '正在思考'])
  assert.deepEqual(at('exec', { command: 'rm -rf build' }), { icon: null, label: '正在思考', words: '正在思考' }, 'how it is done is for those who look')
})

test('a voice message is said once its sound is there, and what follows it in the turn waits for it', () => {
  const spoken = (phase, more) => row('assistant', { text: '在呢', spoken: { speaker: 'serena', language: 'zh' } }, { voice: { phase, ...more } })
  const [ask, after, next, answer] = [user('发条语音'), said('还想听什么？'), user('够了', 'c9'), said('好。')]
  const making = talk([ask, spoken('making'), after])
  assert.deepEqual(kinds(making), ['time', 'mine'])
  assert.equal(making.coming.text, '在呢')
  assert.deepEqual(kinds(talk([ask, spoken('making'), after, next, answer])), ['time', 'mine', 'mine', 'said'], 'the user goes on without it')
  const there = talk([ask, spoken('ready'), after])
  assert.deepEqual([kinds(there), there.coming], [['time', 'mine', 'said', 'said'], null])
  assert.deepEqual(kinds(talk([ask, spoken('making', { offered: true })])), ['time', 'mine', 'said'], 'where the download was offered it has its place')
  const use = call('send_voice', { text: '在呢' })
  assert.deepEqual(kinds(talk([user('再来'), use, spoken('making'), result(use)])), ['time', 'mine'], 'the work behind it waits as well')
})
