/** Which files an answer names, where they are, and the copies that outlive them. */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { movedPath } from '../../packages/data-home/index.mjs'
import { createReplyFiles, names, readings } from './reply-files.mjs'

test('only an address an answer gives as a whole is a file of the conversation', () => {
  const answer = text => ({ role: 'assistant', content: { text } })
  assert(names(answer('![a](<.media/a b.png>)'), '.media/a%20b.png'))
  assert(names(answer('[a](/work/图.png)'), '/work/%E5%9B%BE.png'))
  assert(!names(answer('[a](/work/a.png)'), '/work'))
  assert(!names(answer('[a](/work/a.png)'), 'a.png'))
  assert(!names({ role: 'user', content: { text: '[a](/work/a.png)' } }, '/work/a.png'))
  assert(!names(null, '/work/a.png'))
  // Written with backslashes, read with slashes: Markdown would drop the one before the dot.
  assert(names(answer('![a](C:\\me\\.codex\\a.png)'), 'C:/me/.codex/a.png'))
  assert(names(answer('[a][1]\n\n[1]: <C:\\me\\_out\\b c.png>'), 'C:/me/_out/b%20c.png'))
  const present = { role: 'tool_use', content: { name: 'present', arguments: JSON.stringify({ files: [{ path: 'a.md' }] }) } }
  assert(names(present, 'a.md') && !names(present, 'b.md'))
  const called = (name, args) => ({ role: 'tool_use', content: { name, arguments: args } })
  assert(names(called('read', { path: '/work/a.md' }), '/work/a.md') && names(called('exec', { command: 'cat a.md', reads: ['/work/a.md'] }), '/work/a.md'))
  assert(!names(called('exec', { command: 'cat /work/a.md' }), '/work/a.md') && !names(called('write', { path: '/work/a.md' }), '/work/a.md'))
})

test('line numbers, headings, home and file URLs are read from an address', () => {
  assert.deepEqual(readings('src/a.ts:12'), [{ path: 'src/a.ts:12' }, { path: 'src/a.ts', line: 12 }])
  assert.deepEqual(readings('src/a.ts:12:4-20')[1], { path: 'src/a.ts', line: 12 })
  assert.equal(readings('a.md#L7-L9')[1].line, 7)
  assert.deepEqual(readings('a.md#usage').at(-1), { path: 'a.md' })
  assert.equal(readings('~/a.md')[0].path, join(homedir(), 'a.md'))
  const path = join(tmpdir(), 'a b.md')
  assert.deepEqual(readings(pathToFileURL(path).href + '#L3')[1], { path, line: 3 })
  assert.deepEqual(readings('file:///a%2Fb'), [])
  assert.deepEqual(readings('file://evil.example/s/a.png'), [])
})

test('pictures from outside the project are kept with the conversation; the project keeps its own', async t => {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-kept-'))
  t.after(() => temp[Symbol.dispose]())
  const top = realpathSync.native(temp.path)
  const root = join(top, 'project'), outside = join(top, 'outside'), home = join(top, 'home')
  for (const path of [root, outside, home]) mkdirSync(path)
  writeFileSync(join(root, 'in.png'), 'in')
  writeFileSync(join(outside, 'cat.png'), 'cat')
  writeFileSync(join(outside, 'note.md'), 'note')
  const cat = join(outside, 'cat.png').replaceAll('\\', '/'), note = join(outside, 'note.md').replaceAll('\\', '/')
  const rows = new Map([['m', { id: 'm', role: 'assistant', content: { text: `![](${cat}) ![](in.png) [n](${note}) [w](https://example.org/a.png) [p](project/in.png)` } }]])
  const files = createReplyFiles({
    chat: () => ({ workingDir: root, folders: [root], attachments: () => ({ home, path: id => join(home, id) }) }),
    message: (_chatId, id) => rows.get(id) ?? null,
    workspaces: () => [{ id: 'one', path: root }, { id: 'two', path: outside }],
    report: error => assert.fail(error),
  })
  const locate = (href, messageId = 'm') => files.locate({ chatId: 'c', messageId, href })
  files.keep('c', rows.get('m'))
  const found = await locate(cat)
  assert.equal(readFileSync(found.kept, 'utf8'), 'cat')
  assert.deepEqual(found.folders, [{ id: 'one', path: root }])
  assert.equal(readdirSync(join(home, 'kept')).length, 1)
  assert.equal((await locate('in.png')).kept, undefined)
  assert.equal((await locate('project/in.png')).path, join(root, 'in.png'))
  // Written over, then gone: the answer still shows what it was about.
  writeFileSync(join(outside, 'cat.png'), 'dog')
  assert.equal(readFileSync((await locate(cat)).kept, 'utf8'), 'cat')
  rmSync(join(outside, 'cat.png'))
  assert(existsSync((await locate(cat)).kept))
  rmSync(join(outside, 'note.md'))
  assert.equal((await locate(note)).path, null)
  // A relative address, a definition and a file handed over are kept as well; another computer is never asked.
  for (const name of ['up.png', 'ref.png', 'given.png']) writeFileSync(join(outside, name), name)
  rows.set('n', { id: 'n', role: 'assistant', content: { text: `![](../outside/up.png) ![r][1] ![](//evil.example/s/a.png)\n\n[1]: ../outside/ref.png` } })
  rows.set('p', { id: 'p', role: 'tool_use', content: { name: 'present', arguments: { files: [{ path: '../outside/given.png' }] } } })
  for (const id of ['n', 'p']) files.keep('c', rows.get(id))
  for (const [id, name] of [['n', 'up.png'], ['n', 'ref.png'], ['p', 'given.png']]) {
    await locate('../outside/' + name, id)
    rmSync(join(outside, name))
    assert.equal(readFileSync((await locate('../outside/' + name, id)).kept, 'utf8'), name)
  }
  assert.equal((await locate('//evil.example/s/a.png', 'n')).path, null)
  await assert.rejects(locate('/etc/hosts'), { code: 'access-denied' })
  await assert.rejects(locate(cat, 'other'), { code: 'access-denied' })
})

test('a plan’s file is reached by its row alone, wherever the app keeps it', async () => {
  const rows = new Map([['p', { id: 'p', role: 'plan', content: { path: '/data/plans/a.md' } }], ['m', { id: 'm', role: 'assistant', content: { text: '[a](/data/plans/a.md)', path: '/etc/passwd' } }]])
  const files = createReplyFiles({ chat: () => ({ workingDir: '/work', folders: [], attachments: () => null }), message: (_chatId, id) => rows.get(id) ?? null, workspaces: () => [], report: error => assert.fail(error) })
  assert.equal((await files.locate({ chatId: 'c', planId: 'p' })).path, '/data/plans/a.md')
  for (const planId of ['m', 'gone']) await assert.rejects(files.locate({ chatId: 'c', planId }), { code: 'access-denied' })
})

test('a group opens only what the very message brings', async () => {
  const [picture, file] = ['a'.repeat(64), 'b'.repeat(64)]
  const rows = {
    m: { groupId: 'g', content: { images: [{ id: picture, mediaType: 'image/png', name: '登录页.png' }], files: [{ id: file, name: '用例.md' }, { path: '/work/结果.md', name: '结果.md' }, { path: '//else.where/share/a.md', name: 'a.md' }] } },
    n: { groupId: 'g', content: { text: '/work/结果.md' } },
    o: { groupId: 'other', content: { files: [{ id: file, name: '用例.md' }] } },
  }
  const files = createReplyFiles({
    chat: () => assert.fail('a group is no chat'), message: () => null, report: assert.fail,
    workspaces: () => [{ id: 'one', path: '/work' }, { id: 'two', path: '/else' }],
    groups: { message: id => rows[id] ?? null, folders: () => ['/work'], attachments: id => ({ path: (hash, type) => [id, hash, type].join(), filePath: hash => [id, hash].join() }) },
  })
  const locate = (attachment, messageId = 'm', groupId = 'g') => files.locate({ groupId, messageId, attachment })
  assert.deepEqual(await locate({ id: picture, mediaType: 'image/png' }), { path: `g,${picture},image/png`, name: '登录页.png', stored: true, folders: [] })
  assert.deepEqual(await locate({ id: file }), { path: 'g,' + file, name: '用例.md', stored: true, folders: [] })
  assert.deepEqual(await locate({ path: '/work/结果.md' }), { path: '/work/结果.md', name: '结果.md', folders: [{ id: 'one', path: '/work' }] })
  assert.equal((await locate({ path: '//else.where/share/a.md' })).path, null, 'another computer is not asked')
  const denied = { code: 'access-denied' }
  await assert.rejects(locate({ path: '/work/别的.md' }), denied)
  await assert.rejects(locate({ path: '/work/结果.md' }, 'n'), denied, 'words that look like a path bring no file')
  await assert.rejects(locate({ id: file }, 'n'), denied)
  await assert.rejects(locate({ id: file }, 'o'), denied, 'a message of another group')
  await assert.rejects(locate({ id: file, mediaType: 'image/png' }), denied)
  await assert.rejects(locate({ id: picture }), denied)
  await assert.rejects(locate({ id: file }, 'gone'), { code: 'not-found' })
})

test('an address in the data directory of earlier versions opens the file where it is now', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-moved-'))
  const former = join(temp.path, 'former'), current = join(temp.path, 'current')
  mkdirSync(current)
  writeFileSync(join(current, 'a.md'), 'a')
  const href = join(former, 'a.md').replaceAll('\\', '/')
  const row = { id: 'm', role: 'assistant', content: { text: `[a](${href})` } }
  const files = createReplyFiles({
    chat: () => ({ workingDir: current, folders: [], attachments: () => ({ home: temp.path }) }), message: () => row,
    workspaces: () => [], report: error => assert.fail(error), moved: path => movedPath(path, { former, current }),
  })
  assert.equal((await files.locate({ chatId: 'c', messageId: 'm', href })).path, join(current, 'a.md'))
})
