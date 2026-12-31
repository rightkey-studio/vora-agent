/** Wording, grouping and turn edges of the conversation's work rows. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { activity, bareCommand, ageText, describeTool, durationText, exploreText, groupSteps, turnEdges, workLabel } from './work-text.mjs'

const row = (seq, role, content, toolUseId) => ({ id: 'm' + seq, seq, role, content, toolUseId, createdAt: seq * 1000 })
const use = (seq, name, args) => row(seq, 'tool_use', { name, arguments: args }, 't' + seq)
const result = (seq, of, isError = false) => row(seq, 'tool_result', { text: 'ok', isError }, 't' + of)

test('a call reads as what it does and to what, falling back to the tool name', () => {
  const tool = (name, args) => ({ kind: 'tool', use: use(1, name, args) })
  assert.deepEqual(describeTool(tool('bash', '{"command":"ls\\n -la","description":"List files"}'), false), { verb: '已运行', target: 'List files' })
  assert.deepEqual(describeTool(tool('exec', { command: 'ls\n -la' }), true, 'en'), { verb: 'Running', target: 'ls -la' })
  assert.deepEqual(describeTool(tool('read', { file_path: '/a/b/c.md' }), false), { verb: '已读取', target: 'c.md' })
  assert.deepEqual(describeTool(tool('file_change', { changes: [{ path: 'a/x.js' }, { path: 'y.js' }] }), false), { verb: '已编辑', target: 'x.js、y.js' })
  assert.deepEqual(describeTool(tool('mcp:demo:go', 'not json'), false), { verb: '已使用', target: 'mcp:demo:go' })
  assert.deepEqual(describeTool(tool('constructor', {}), false), { verb: '已使用', target: 'constructor' })
  assert.deepEqual(describeTool({ kind: 'tool', result: result(2, 1) }, false), { verb: '已使用', target: '工具' })
})

test('neighbouring lookups fold together, everything else keeps its own row', () => {
  const [item] = buildTimeline([
    use(1, 'read', {}), result(2, 1), use(3, 'grep', {}), result(4, 3), use(5, 'read', {}), result(6, 5),
    use(7, 'bash', {}), result(8, 7), use(9, 'read', {}), result(10, 9),
  ])
  const groups = groupSteps(item.steps)
  assert.deepEqual(groups.map(step => step.kind), ['explore', 'tool', 'tool'])
  assert.equal(exploreText(groups[0].steps, false), '已查看 2 个文件、1 次搜索')
  assert.equal(exploreText(groups[0].steps, true, 'en'), 'Exploring 2 files, 1 search')
})

test('a command is named without the shell Codex runs it through', () => {
  assert.equal(bareCommand(`/bin/zsh -lc 'ls -la'`), 'ls -la')
  assert.equal(bareCommand('/bin/zsh -lc sw_vers'), 'sw_vers')
  assert.equal(bareCommand('/bin/zsh -lc'), '/bin/zsh -lc')
  assert.equal(bareCommand(`/bin/zsh -lc "printf '%s\\\\n' 1 >> \\"a b\\""`), `printf '%s\\n' 1 >> "a b"`)
  assert.equal(bareCommand('npm test'), 'npm test')
  assert.equal(bareCommand(['ls']), '')
})

test('finished work states its duration, live work its current step', () => {
  const steps = buildTimeline([row(2, 'thinking', { text: 'x' }), use(3, 'bash', { command: 'ls' }), result(23, 3)])[0].steps
  assert.equal(workLabel(steps, 1000), '工作了 22 秒')
  assert.equal(workLabel(steps.slice(0, 1), 1000, 'en'), 'Thought for 1s')
  assert.equal(workLabel(steps, NaN), '思考，调用 1 个工具')
  assert.equal(durationText(125000), '2 分 5 秒')
  assert.equal(durationText(3600000, 'en'), '1h')
  assert.deepEqual(activity([{ ...steps[1], result: null }], false), { verb: '正在运行', target: 'ls' })
  assert.equal(activity(steps, true).verb, '正在思考')
  const now = Date.UTC(2026, 11, 22)
  assert.deepEqual([10e3, 5 * 60e3, 3 * 3600e3, 2 * 86400e3].map(ms => ageText(now - ms, 'zh', now)), ['刚刚', '5 分钟前', '3 小时前', '2 天前'])
})

test('a turn starts with one face and ends with one row of actions, held back while it runs', () => {
  const items = buildTimeline([
    row(1, 'user', { text: 'a' }), row(2, 'thinking', {}), row(3, 'assistant', { text: 'one' }), row(4, 'thinking', {}), row(5, 'assistant', { text: 'two' }),
    row(6, 'user', { text: 'b' }), row(7, 'assistant', { text: 'three' }),
  ])
  const done = turnEdges(items, false, new Set())
  assert.deepEqual([...done.first], ['work:m2', 'm7'])
  assert.deepEqual([...done.last], ['m5', 'm7'])
  assert.deepEqual([...turnEdges(items, true, new Set()).last], ['m5'])
  assert.deepEqual([...turnEdges(items, false, new Set(['work:m2'])).first], ['m3', 'm7'])
  assert.equal(turnEdges(items.slice(0, 1), true, new Set()).open, false)
})

test('a steered message does not end the turn: only the turn\'s last reply takes the actions', () => {
  const said = [row(1, 'user', { text: 'a' }), row(2, 'assistant', { text: 'half' }), row(3, 'user', { text: 'b', steer: true })]
  const answered = buildTimeline([...said, row(4, 'assistant', { text: 'whole' })])
  assert.deepEqual([...turnEdges(answered, true, new Set()).last], [])
  assert.deepEqual([...turnEdges(answered, false, new Set()).last], ['m4'])
  assert.deepEqual([...turnEdges(buildTimeline(said), false, new Set()).last], ['m2'], 'a turn stopped before it answers again')
})
