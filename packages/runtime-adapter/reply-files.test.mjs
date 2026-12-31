/** What the window may do with the files an answer names, against real folders. */
import assert from 'node:assert/strict'
import { chmodSync, linkSync, mkdirSync, mkdtempDisposableSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createWorkspace } from './index.mjs'
import { createReplyFiles } from './reply-files.mjs'

const windows = process.platform === 'win32'

function setup(t) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-reply-'))
  const root = join(realpathSync.native(temp.path), 'project'), outside = join(realpathSync.native(temp.path), 'outside')
  for (const path of [join(root, 'src'), outside]) mkdirSync(path, { recursive: true })
  const workspace = createWorkspace()
  t.after(() => { workspace.close(); temp[Symbol.dispose]() })
  const acts = [], answers = new Map()
  const files = createReplyFiles({
    workspace,
    locate: async ({ href, image }) => answers.get(href ?? image.id) ?? { path: href, line: null, folders: [{ id: 'one', path: root }] },
    shell: async () => ({ showItemInFolder: path => acts.push(['reveal', path]), openPath: async path => { acts.push(['open', path]); return '' } }),
    save: async (fileId, name) => { acts.push(['save', name, workspace.fileName(fileId)]); return null },
  })
  const signal = new AbortController().signal
  const call = (action, href, extra) => files.request('reply-files/' + action, { chatId: 'c', messageId: 'm', href, ...extra }, signal)
  const put = (folder, name, content = 'x') => { const path = join(folder, name); writeFileSync(path, content); return path }
  return { root, outside, workspace, files, acts, answers, call, put, signal }
}

test('each file is what it can be shown as, with its place in the project it belongs to', async t => {
  const { root, outside, call, put } = setup(t)
  const kinds = { 'a.PNG': 'image', 'a.mp4': 'video', 'a.mp3': 'audio', 'a.html': 'page', 'a.pdf': 'document', 'a.ts': 'text', 'Makefile': 'text', 'a.zip': 'other' }
  for (const [name, kind] of Object.entries(kinds)) {
    const info = await call('look', put(root, name, name === 'a.zip' ? 'PK\0' : 'x'))
    assert.equal(info.kind, kind, name)
    assert.deepEqual([info.workspaceId, info.path, info.shown], ['one', name, name])
    assert.equal(Boolean(info.fileId), ['image', 'video', 'audio'].includes(kind))
  }
  assert.equal((await call('look', put(root, 'big.txt', 'x'.repeat(1024 * 1024 + 1)))).kind, 'other')
  assert.equal((await call('look', put(root, 'latin.txt', Buffer.from([0x63, 0xe9, 0x20])))).kind, 'other')
  // A character cut in two where the first bytes end does not make it anything but text.
  assert.equal((await call('look', put(root, 'cut.txt', 'x'.repeat(4095) + '图'))).kind, 'text')
  assert.equal((await call('look', join(root, 'src'))).kind, 'directory')
  const far = await call('look', put(outside, 'note.md'))
  assert.deepEqual([far.kind, far.workspaceId, far.shown], ['text', undefined, join(outside, 'note.md')])
  await assert.rejects(call('look', join(root, 'none.txt')), { code: 'not-found' })
})

test('text outside the project is only read, and what holds keys is not even looked at', async t => {
  const { root, outside, call, put } = setup(t)
  assert.equal((await call('read', put(outside, 'note.md', 'words'))).text, 'words')
  await assert.rejects(call('read', put(outside, 'a.png')), { code: 'unsupported-operation' })
  for (const name of ['.env', 'id_rsa', 'server.pem', '.git-credentials', 'id_ecdsa', '.zsh_history', 'auth.json']) for (const action of ['look', 'read', 'open', 'reveal', 'save']) {
    await assert.rejects(call(action, put(outside, name)), { code: 'access-denied' }, name)
  }
  if (windows) return
  // Another name for a protected file does not get around that.
  symlinkSync(join(outside, '.env'), join(root, 'plain.txt'))
  await assert.rejects(call('look', join(root, 'plain.txt')), { code: 'access-denied' })
  linkSync(join(outside, '.env'), join(root, 'hard.txt'))
  assert.equal((await call('look', join(root, 'hard.txt'))).kind, 'other')
  await assert.rejects(call('read', join(root, 'hard.txt')), { code: 'unsupported-operation' })
})

test('only files that hold no program open in an application', async t => {
  const { root, acts, call, put } = setup(t)
  const pdf = put(root, 'a.pdf')
  await call('open', pdf)
  assert.deepEqual(acts, [['open', pdf]])
  for (const name of ['a.command', 'a.sh', 'a.zip']) await assert.rejects(call('open', put(root, name)), { code: 'access-denied' })
  if (windows) return
  chmodSync(pdf, 0o755)
  assert.equal((await call('look', pdf)).external, false)
  await assert.rejects(call('open', pdf), { code: 'access-denied' })
})

test('the kept copy stands in for a picture that is gone, and saves under the name it had', async t => {
  const { outside, acts, answers, call, put, files, signal } = setup(t)
  const kept = put(outside, 'f00d.png'), original = put(outside, 'cat.png')
  answers.set('cat', { path: original, kept, line: null, folders: [] })
  await call('reveal', 'cat')
  rmSync(original)
  assert.equal((await call('look', 'cat')).name, 'cat.png')
  await call('save', 'cat')
  await call('reveal', 'cat')
  const id = 'a'.repeat(64)
  answers.set(id, { path: kept, folders: [] })
  await files.request('reply-files/save', { chatId: 'c', image: { id, mediaType: 'image/png' } }, signal)
  assert.deepEqual(acts, [['reveal', original], ['save', 'cat.png', 'f00d.png'], ['reveal', kept], ['save', 'image.png', 'f00d.png']])
})

test('a page reads its project, or its own folder outside one, and grants end with the window', async t => {
  const { root, outside, workspace, files, call, put, signal } = setup(t)
  const page = href => files.page({ chatId: 'c', messageId: 'm', href }, signal)
  assert.deepEqual(await page(put(join(root, 'src'), 'a.html')), { path: join(root, 'src', 'a.html'), root, prefix: '' })
  assert.equal((await page(put(outside, 'a.html'))).root, outside)
  await assert.rejects(page(put(root, 'a.txt')), { code: 'unsupported-operation' })
  const { fileId } = await call('look', put(root, 'a.png'))
  await assert.rejects(files.request('reply-files/release', { fileId: 'other' }, signal), { code: 'access-denied' })
  files.revoke()
  assert.throws(() => workspace.fileName(fileId))
  await assert.rejects(files.request('reply-files/look', { chatId: 'c', path: '/etc/hosts' }, signal), { code: 'invalid-argument' })
})

test('what a group keeps goes by the name it was sent under, and never shows where it lies', async t => {
  const { outside, workspace, acts, answers, put, files, signal } = setup(t)
  const act = (action, attachment) => files.request('reply-files/' + action, { groupId: 'g', messageId: 'm', attachment }, signal)
  const kept = createReplyFiles({ workspace, locate: async ({ attachment }) => answers.get(attachment.id), shell: async () => assert.fail('not opened by the system'),
    save: async (_fileId, name) => { acts.push(['save', name]); return null } })
  const look = (name, content) => {
    const id = String(answers.size).padStart(64, '0')
    answers.set(id, { path: put(outside, id, content), name, stored: true, folders: [] })
    return { id, run: action => kept.request('reply-files/' + action, { groupId: 'g', messageId: 'm', attachment: { id } }, signal) }
  }
  const video = await look('闪退.mp4', 'x').run('look')
  assert.deepEqual([video.kind, video.name, video.shown, video.stored, video.external], ['video', '闪退.mp4', '闪退.mp4', true, false])
  assert.equal((await workspace.media(video.fileId)).headers.get('Content-Type'), 'video/mp4')
  const photo = 'f'.repeat(64)
  answers.set(photo, { path: put(outside, photo + '.jpg', 'x'), name: 'photo.jfif', stored: true, folders: [] })
  const picture = await kept.request('reply-files/look', { groupId: 'g', messageId: 'm', attachment: { id: photo, mediaType: 'image/jpeg' } }, signal)
  assert.deepEqual([picture.kind, picture.name, (await workspace.media(picture.fileId)).headers.get('Content-Type')], ['image', 'photo.jfif', 'image/jpeg'])
  const page = look('a.html', '<p>')
  assert.equal((await page.run('look')).kind, 'text', 'a page would read what lies beside it')
  await assert.rejects(kept.page({ groupId: 'g', messageId: 'm', attachment: { id: page.id } }, signal), { code: 'unsupported-operation' })
  assert.equal((await page.run('read')).text, '<p>')
  const archive = look('a.zip', 'PK\0')
  assert.equal((await archive.run('look')).kind, 'other')
  for (const action of ['open', 'reveal']) await assert.rejects(archive.run(action), { code: 'access-denied' })
  await archive.run('save')
  assert.deepEqual(acts, [['save', 'a.zip']])
  for (const attachment of [{}, { path: '' }, { id: '../x' }, { id: archive.id, path: '/x' }, 'x']) await assert.rejects(act('look', attachment), { code: 'invalid-argument' })
})
