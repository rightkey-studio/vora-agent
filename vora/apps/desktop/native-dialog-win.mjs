/** Plain Node child of the Windows test binary. The target is always the direct parent's modal dialog. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { ownedDialog } from './native-test.mjs'

assert.equal(process.platform, 'win32')
assert.equal(process.env.VORA_NATIVE_CI, '1')
assert.equal(readFileSync(join(process.env.VORA_DESKTOP_TEST, '.vora-desktop-test'), 'utf8'), 'isolated\n')
const title = process.argv[2]
assert.match(title, /^Vora-[a-f0-9-]{36}$/u)
const pid = process.ppid
assert(pid > 1)
const koffi = createRequire(resolve(import.meta.dirname, '../../../runtime/package.json'))('koffi')
const lib = koffi.load('user32.dll')
const ptr = 'void *'
const find = lib.func('FindWindowW', ptr, ['str16', 'str16'])
const getPid = lib.func('GetWindowThreadProcessId', 'uint32', [ptr, ptr])
const getOwner = lib.func('GetWindow', ptr, [ptr, 'uint'])
const getClass = lib.func('GetClassNameW', 'int', [ptr, ptr, 'int'])
const post = lib.func('PostMessageW', 'int', [ptr, 'uint', 'uintptr_t', 'intptr_t'])
const api = {
  popup: lib.func('GetLastActivePopup', ptr, [ptr]),
  visible: lib.func('IsWindowVisible', 'int', [ptr]),
  pid(handle) {
    const bytes = Buffer.alloc(4)
    return getPid(handle, bytes) && bytes.readUInt32LE()
  },
  owner: handle => getOwner(handle, 4),
  className(handle) {
    const bytes = Buffer.alloc(128)
    const length = getClass(handle, bytes, 64)
    return bytes.toString('utf16le', 0, length * 2)
  },
}
const owner = find(null, title)
assert(owner && api.pid(owner) === pid)
const deadline = Date.now() + 8000
while (!ownedDialog(api, owner, pid)) {
  assert(Date.now() < deadline, 'The owned dialog did not appear')
  await wait(25)
}
const dialog = ownedDialog(api, owner, pid)
assert(dialog && api.pid(owner) === pid && process.ppid === pid)
assert(post(dialog, 0x0111, 2, 0)) // WM_COMMAND, IDCANCEL
