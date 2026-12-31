/** Tests for the packaged application. No global shortcuts, keyboard injection or protocol registration. */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { isAbsolute, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setImmediate as nextTurn } from 'node:timers/promises'

/**
 * @param {object} bounds Current native bounds.
 * @param {object} area Current display's work area.
 * @returns {object} A distinct position inside the display, shrinking only when necessary.
 */
export function moveTarget(bounds, area) {
  const width = Math.min(bounds.width, area.width - 20)
  const height = Math.min(bounds.height, area.height - 20)
  return { width, height, x: area.x + (bounds.x === area.x ? 16 : 0), y: area.y + 8 }
}

async function until(read, code) {
  const deadline = Date.now() + 8000
  do {
    const result = read()
    if (result) return result
    await nextTurn()
  } while (Date.now() < deadline)
  throw Object.assign(new Error(code), { code })
}

async function verifyEvent(window, expected, trigger) {
  const run = code => window.webContents.executeJavaScript(code)
  await run(`void (window.nativeEvent = new Promise(resolve => {
    const unsubscribe = window.vora.subscribe(event => {
      if ((event.type === 'desktop.command' && event.command === 'settings' && '${expected}' === 'settings') ||
        (event.type === 'desktop.link' && event.action === 'open' && '${expected}' === 'open')) {
        unsubscribe()
        resolve(true)
      }
    })
  }))`)
  await trigger()
  let timeout
  try {
    assert(await Promise.race([run('window.nativeEvent'), new Promise((_, reject) => {
      timeout = setTimeout(() => reject(Object.assign(new Error(expected), { code: 'native-event-timeout' })), 8000)
    })]))
  } finally {
    clearTimeout(timeout)
  }
}

async function secondInstance(window) {
  window.hide()
  await verifyEvent(window, 'open', async () => {
    const child = spawn(process.execPath, ['vora-agent://open'], {
      env: { ...process.env, VORA_INSTANCE_PROBE: '1' }, stdio: 'ignore', timeout: 12000,
    })
    const [code] = await once(child, 'close')
    assert.equal(code, 0)
  })
  assert(window.isVisible())
}

function appKit() {
  const probe = createRequire(import.meta.url)('./native-test.node')
  return {
    shortcut() { assert(probe.shortcut(), 'Menu shortcut was not handled') },
    cancel() { return until(() => probe.cancelPanel(), 'missing-sheet') },
  }
}

/**
 * @param {object} api Window inspection callbacks for the current process.
 * @param {bigint} parent Owned window handle.
 * @param {number} pid Expected owner process.
 * @returns {bigint|null} Visible dialog owned by this window and this process.
 */
export function ownedDialog(api, parent, pid = process.pid) {
  const candidate = api.popup(parent)
  if (!candidate || candidate === parent || api.pid(candidate) !== pid ||
      api.owner(candidate) !== parent || !api.visible(candidate) || api.className(candidate) !== '#32770') return null
  return candidate
}

// This process never receives a native window pointer. A plain Node helper resolves the test title.
function win32(window) {
  return {
    shortcut() {
      for (const type of ['keyDown', 'keyUp']) {
        window.webContents.sendInputEvent({ type, keyCode: ',', modifiers: ['control'] })
      }
    },
    async cancel(title) {
      const binary = process.env.VORA_NODE_BINARY
      assert(binary && isAbsolute(binary))
      const child = spawn(binary, [join(import.meta.dirname, 'native-dialog-win.mjs'), title], {
        env: process.env, windowsHide: true, stdio: 'inherit', timeout: 10000,
      })
      const [code] = await once(child, 'close')
      assert.equal(code, 0)
    },
  }
}

/**
 * @param {object} context Primary window and isolated acceptance report.
 * @returns {Promise<void>} Resolves after each requested native action is observed.
 */
export async function runNative({ window, report }) {
  const { app, dialog, screen } = await import('electron')
  const root = realpathSync(process.env.VORA_DESKTOP_TEST)
  assert.equal(readFileSync(join(root, '.vora-desktop-test'), 'utf8'), 'isolated\n')
  assert.equal(realpathSync(app.getPath('userData')), realpathSync(join(root, 'desktop')))
  assert(!process.env.VORA_INSTANCE_PROBE && app.hasSingleInstanceLock())
  const check = async (name, action) => {
    report.phase = name
    await action()
    report.checks.push(name)
  }
  await check('native-move', async () => {
    const original = window.getBounds()
    const target = moveTarget(original, screen.getDisplayMatching(original).workArea)
    try {
      window.setBounds(target, false)
      await until(() => window.getBounds().x !== original.x, 'window-not-moved')
    } finally {
      window.setBounds(original, false)
    }
  })
  await check('native-second-instance', () => secondInstance(window))
  if (process.env.VORA_NATIVE_CI !== '1') return
  const native = process.platform === 'darwin' ? appKit() : win32(window)
  await check('native-shortcut', async () => {
    window.focus()
    await until(() => window.isFocused(), 'missing-focus')
    await verifyEvent(window, 'settings', () => native.shortcut())
  })
  await check('native-file-dialog-cancel', async () => {
    const file = join(mkdtempSync(join(root, 'picker-')), 'sample.txt')
    writeFileSync(file, 'Vora Desktop\n', { flag: 'wx' })
    const originalTitle = window.getTitle()
    const title = 'Vora-' + randomUUID()
    if (process.platform === 'win32') window.setTitle(title)
    const result = dialog.showOpenDialog(window, { defaultPath: file, properties: ['openFile'] })
    let deadline
    const limit = new Promise((_, reject) => {
      deadline = setTimeout(() => reject(Object.assign(new Error('File dialog timeout'), { code: 'file-dialog-timeout' })), 14000)
    })
    try {
      const [selection] = await Promise.race([Promise.all([result, native.cancel(title)]), limit])
      assert(selection.canceled)
      assert.deepEqual(selection.filePaths, [])
    } finally {
      clearTimeout(deadline)
      if (process.platform === 'win32') window.setTitle(originalTitle)
    }
  })
}
