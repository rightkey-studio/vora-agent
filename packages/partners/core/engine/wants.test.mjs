/** What an approval is told to be about, what "always allow" covers, and how much of a change a row keeps. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { describeCall as antigravity } from '../antigravity/translator.js'
import { describeCall as opencode } from '../opencode/translator.js'
import { describeCall as pi } from '../pi/translator.js'
import { deletesIn, diffOf, filesOf, keptChanges, scopeOf, wantOf } from './wants.js'

const run = (command, more) => ({ toolName: 'exec', call: { name: 'exec', arguments: { command } }, ...more })
const change = (changes, more) => ({ toolName: 'file_change', call: { name: 'file_change', arguments: { changes } }, ...more })

test('a command is told bare, with the words and the reason the agent gave', () => {
  const want = wantOf(run(`/bin/zsh -lc 'npm test'`, { aim: '跑一遍测试', reason: `来自子 Agent「阿冲」\n跑一遍测试\n命令：/bin/zsh -lc 'npm test'` }))
  assert.deepEqual([want.want, want.what, want.aim, want.why, want.from, want.deletes], ['command', 'npm test', '跑一遍测试', '', '来自子 Agent「阿冲」', false])
  const dsh = wantOf({ toolName: 'bash', reason: 'escalate sandbox to off: 要联网', call: { name: 'bash', arguments: JSON.stringify({ command: 'npm i', description: '安装依赖' }) } })
  assert.deepEqual([dsh.aim, dsh.why, dsh.escapes], ['安装依赖', '要联网', true])
  // An older row has only its reason.
  assert.deepEqual([wantOf({ reason: '命令：npm test' }).want, wantOf({ reason: '命令：npm test' }).what], ['command', 'npm test'])
  const other = wantOf({ toolName: 'n__create', reason: '通过连接器「Notion」执行 新建：{}', call: { name: 'n__create', arguments: { title: '周报' } }, connector: { name: 'Notion', title: '新建' } })
  assert.deepEqual([other.want, other.what, other.why], ['other', '{\n  "title": "周报"\n}', ''])
})

test('a key sent to a program has a name, and what says nothing in a word is shown whole', () => {
  assert.equal(wantOf({ toolName: 'shell', reason: 'Send "\u0003" to the session?' }).why, 'Send "Ctrl+C" to the session?')
  assert.equal(wantOf({ toolName: 'mcp__site__publish', reason: '', call: { name: 'mcp__site__publish', arguments: { site: '预发' } } }).what, 'mcp__site__publish\n{\n  "site": "预发"\n}')
})

test('always allow covers one program, and only the very command where the program could run anything', () => {
  const of = command => { const scope = scopeOf(run(command)); return scope && [scope.kind, scope.keys[0]] }
  assert.deepEqual(of('npm test -- --watch=false'), ['program', 'program:npm'])
  assert.deepEqual(of(`/bin/zsh -lc 'git status'`), ['program', 'program:git'])
  for (const command of ['npm test && curl x.cn', 'npm test; ls', 'npm run $(cat a)', 'python3 a.py', 'bash a.sh', 'sudo npm i', 'FOO=1 npm test', './deploy', 'ssh host ls', 'npm test > a.txt', 'npm test\nls']) {
    assert.deepEqual(of(command), ['command', 'command:' + command], command)
  }
  for (const command of ['rm -rf build', 'npm run build && rm a', 'rsync -a --delete a b', 'git clean -fd', 'find . -delete', 'del /q a.txt', 'Remove-Item a']) assert.equal(of(command), null, command)
  assert.equal(deletesIn('npm run format'), false)
})

test('always allow for files is the folder, or a file by itself outside of it or when it holds settings', () => {
  const edit = path => ({ path, kind: 'update' })
  assert.deepEqual(scopeOf(change([edit('a.js'), edit('b.js')])), { keys: ['folder'], kind: 'folder' })
  assert.deepEqual(scopeOf(change([edit('/x/a.js')], { outside: ['/x/a.js'] })), { keys: ['file:/x/a.js'], kind: 'file' })
  assert.deepEqual(scopeOf(change([edit('.env')], { hidden: ['.env'] })), { keys: ['file:.env'], kind: 'file' })
  assert.deepEqual(scopeOf(change([edit('a.js'), edit('/x/a.js')], { outside: ['/x/a.js'] })), { keys: ['folder', 'file:/x/a.js'], kind: 'files' })
  assert.equal(scopeOf(change([edit('a.js'), { path: 'b.js', kind: 'delete' }])), null)
})

test('other acts: a site, a tool, and none for what the user must decide every time', () => {
  assert.deepEqual(scopeOf({ toolName: 'web_fetch', call: { name: 'web_fetch', arguments: { url: 'https://a.cn/x?y' } } }), { keys: ['site:a.cn'], kind: 'site', name: 'a.cn' })
  assert.deepEqual(scopeOf({ toolName: 'n__create', call: { name: 'n__create', arguments: { a: 1 } }, connector: { name: 'Notion', title: '新建' } }), { keys: ['tool:n__create'], kind: 'tool', name: '新建' })
  for (const asked of [{ toolName: 'permissions', reason: '权限：{}' }, { toolName: 'chat_clear', confirm: 'clear' }, { toolName: 'exec' }, { toolName: 'file_change', reason: '' }]) assert.equal(scopeOf(asked), null)
})

test('a change is what replaced what, whichever engine made it', () => {
  assert.equal(diffOf('a\nb\nc\nd\ne\n', 'a\nb\nx\nd\ne\n'), ' a\n b\n-c\n+x\n d\n e')
  const files = call => filesOf(call).map(({ path, kind, diff, added, removed }) => [path, kind, diff, added, removed])
  assert.deepEqual(files({ name: 'edit', arguments: JSON.stringify({ file_path: 'a', old_string: 'x', new_string: 'y' }) }), [['a', 'update', '-x\n+y', 1, 1]])
  assert.deepEqual(files({ name: 'write', arguments: { file_path: 'a', content: 'x\ny\n' } }), [['a', 'write', '+x\n+y', 2, 0]])
  assert.deepEqual(files(pi({ name: 'edit', input: { path: 'a', edits: [{ oldText: 'x', newText: 'y' }, { oldText: 'p', newText: '' }] } })), [['a', 'update', '-x\n+y\n@@\n-p', 1, 2]])
  assert.deepEqual(files(antigravity({ name: 'write_file', args: { Path: 'a', Content: 'x' } })), [['a', 'write', '+x', 1, 0]])
  const patchText = '*** Begin Patch\n*** Add File: a\n+x\n*** Update File: b\n@@\n-p\n+q\n*** Delete File: c\n*** End Patch'
  assert.deepEqual(files(opencode({ name: 'patch', rawInput: { patchText } })), [['a', 'add', '+x', 1, 0], ['b', 'update', '@@\n-p\n+q', 1, 1], ['c', 'delete', undefined, undefined, undefined]].map(row => row[0] === 'a' ? ['a', 'write', ...row.slice(2)] : row))
})

test('a row keeps a part of a long change and the count of all of it', () => {
  const long = Array.from({ length: 3000 }, (_, at) => '+line ' + at).join('\n')
  const [row, ...rest] = keptChanges(Array.from({ length: 8 }, (_, at) => ({ path: 'f' + at, kind: 'update', diff: long })))
  assert.deepEqual([row.diff.length, row.added, row.cut], [8000, 3000, true])
  assert.equal([row, ...rest].reduce((sum, { diff = '' }) => sum + diff.length, 0), 40_000)
  assert.deepEqual([rest.at(-1).diff, rest.at(-1).added, rest.at(-1).cut], [undefined, 3000, true])
  assert.equal(keptChanges([{ path: 'a', kind: 'update', diff: '--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y' }])[0].diff, '@@ -1 +1 @@\n-x\n+y')
})
