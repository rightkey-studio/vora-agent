/** Test native editor requests against isolated profiles without launching an editor. */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { chmodSync, linkSync, mkdirSync, mkdtempDisposableSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { openSettingsDocument } from './settings-document.mjs'

function fixture() {
  const root = mkdtempDisposableSync(join(tmpdir(), 'Vora test & settings-'))
  const directory = join(root.path, 'profiles', 'vora-desktop')
  mkdirSync(directory, { recursive: true })
  const calls = []
  function open(platform, signal = new AbortController().signal, status = 0) {
    return openSettingsDocument(root.path, signal, {
      platform, systemRoot: 'C:\\Windows',
      launch(file, args, options) {
        calls.push({ file, args, options })
        const child = new EventEmitter()
        child.unref = () => {}
        queueMicrotask(() => { child.emit('spawn'); child.emit('exit', status) })
        return child
      },
    })
  }
  return { root, calls, open, file: join(directory, 'cordis.patch.yml'), [Symbol.dispose]: () => root.remove() }
}

test('only the active user patch reaches TextEdit or Notepad as a single argument', async () => {
  using f = fixture()
  assert.deepEqual(await f.open('darwin'), { opened: true })
  assert.equal(readFileSync(f.file, 'utf8'), '[]\n')
  assert.equal(f.calls[0].file, '/usr/bin/open')
  assert.deepEqual(f.calls[0].args, ['-a', '/System/Applications/TextEdit.app', f.file])
  const existing = '# synthetic private setting\n[]\n'
  writeFileSync(f.file, existing)
  assert.deepEqual(await f.open('win32'), { opened: true })
  assert.equal(readFileSync(f.file, 'utf8'), existing)
  assert.equal(f.calls[1].file, 'C:\\Windows\\System32\\notepad.exe')
  assert.deepEqual(f.calls[1].args, [f.file])
  assert(f.calls.every(({ options }) => options.shell === false && options.stdio === 'ignore'))
  await assert.rejects(f.open('darwin', undefined, 1), { code: 'request-failed' })
})

test('cancelled and unsupported requests cannot launch a text editor', async () => {
  using f = fixture()
  await assert.rejects(f.open('darwin', AbortSignal.abort()), { code: 'cancelled' })
  await assert.rejects(f.open('linux'), { code: 'access-denied' })
  assert.equal(f.calls.length, 0)
})

test('a hard link cannot redirect editing to another document', async () => {
  using f = fixture()
  const other = join(f.root.path, 'other')
  writeFileSync(other, 'private')
  linkSync(other, f.file)
  await assert.rejects(f.open('darwin'), { code: 'access-denied' })
  assert.equal(readFileSync(other, 'utf8'), 'private')
  assert.equal(f.calls.length, 0)
})

test('a symbolic link or executable patch is refused', { skip: process.platform === 'win32' }, async () => {
  using symlink = fixture()
  symlinkSync(join(symlink.root.path, 'other'), symlink.file)
  await assert.rejects(symlink.open('darwin'), { code: 'access-denied' })
  assert.equal(symlink.calls.length, 0)
  using executable = fixture()
  writeFileSync(executable.file, '[]')
  chmodSync(executable.file, 0o700)
  await assert.rejects(executable.open('darwin'), { code: 'access-denied' })
  assert.equal(executable.calls.length, 0)
})
