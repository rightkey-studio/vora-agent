/** Packaged Electron acceptance. Uses disposable grants and no operating-system protocol registration. */
import assert from 'node:assert/strict'
import { app, BrowserWindow, Menu } from 'electron'
import { mkdirSync, mkdtempSync, truncateSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { entry } from './security.mjs'

/**
 * @param {Electron.BrowserWindow} window Main window while the engine starts.
 * @returns {Promise<void>} Resolves when the window has a local status and no business API.
 */
export async function checkStartup(window) {
  assert(window.isVisible(), 'The startup window is hidden')
  assert(await window.webContents.executeJavaScript(`!window.vora &&
    document.querySelector('.app-shell .startup-panel .vora-loader svg')?.getBoundingClientRect().width > 0 &&
    document.querySelector('.startup-status > .vora-loader + span')?.textContent.trim().length > 0 &&
    !document.querySelector('.vora-stage-portrait, button, input')`), 'The startup page does not show its loading status')
}

function wave() {
  const buffer = Buffer.alloc(8044)
  buffer.write('RIFF')
  buffer.writeUInt32LE(buffer.length - 8, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(8000, 24)
  buffer.writeUInt32LE(16000, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(8000, 40)
  return buffer
}

/**
 * @param {string} root Test directory.
 * @returns {Function} Deterministic substitute for OS dialog selection.
 */
export function picker(root) {
  const dir = mkdtempSync(join(root, 'files-'))
  const project = join(dir, 'project')
  const audio = join(dir, 'sample.wav')
  const large = join(dir, 'large.bin')
  mkdirSync(project)
  writeFileSync(audio, wave())
  writeFileSync(large, 'test')
  truncateSync(large, 32 * 1024 * 1024)
  return async (_window, options) => ({
    canceled: false,
    filePaths: options.properties.includes('openDirectory') ? [project] : [audio, large],
  })
}

/**
 * @param {object} context Primary window, native callbacks and result collector.
 * @returns {Promise<void>} Resolves after the live renderer exercises the isolated broker.
 */
export async function run({ window, tray, root, report, openLink, bridge, saveState, loadState, testPid }) {
  const contents = window.webContents
  const run = code => contents.executeJavaScript(code, true)
  const check = async (name, action) => {
    report.phase = name
    await action()
    report.checks.push(name)
  }
  await check('ready', async () => {
    assert.equal(contents.getURL(), entry)
    assert(app.hasSingleInstanceLock())
    assert.equal(await run(`new Promise(resolve => {
      if (document.body.dataset.ready === 'yes') return resolve(true)
      const observer = new MutationObserver(() => {
        if (document.body.dataset.ready === 'yes') { observer.disconnect(); resolve(true) }
      })
      observer.observe(document.body, {attributes:true})
    })`), true)
    assert.equal(await run(`window.vora.request('host/status',{}).then(value => value.state)`), 'ready')
  })
  await check('sandbox', async () => {
    assert.equal(await run(`typeof require === 'undefined' && typeof process === 'undefined' &&
      Object.keys(window.vora).sort().join(',') === 'pageZoom,request,subscribe'`), true)
    const outsider = await bridge.request({ sender: {}, senderFrame: contents.mainFrame }, 'host/status', {})
    assert.equal(outsider.ok, false)
    const child = await bridge.request({ sender: contents, senderFrame: { url: entry } }, 'host/status', {})
    assert.equal(child.ok, false)
    assert(await run(`window.vora.request('files/list',{projectId:'ungranted'}).then(() => false, () => true)`))
    assert(await run(`window.vora.request('invalid/action',{}).then(() => false, () => true)`))
  })
  await check('window', async () => {
    assert.equal(window.getTitle().length > 0, true)
    assert(window.isMovable() && window.isResizable())
    assert(!tray.isDestroyed())
    window.close()
    assert(!window.isVisible())
    tray.emit('click')
    assert(window.isVisible())
    assert(!openLink('vora-agent://open?token=unexpected'))
    window.hide()
    assert(openLink('vora-agent://open'))
    assert(window.isVisible())
    saveState()
    assert.equal(loadState().width, window.getNormalBounds().width)
    const factor = contents.getZoomFactor()
    contents.setZoomFactor(1.2)
    assert(Math.abs(contents.getZoomFactor() - 1.2) < 0.01)
    contents.setZoomFactor(factor)
    const menu = Menu.getApplicationMenu()
    assert(menu.getMenuItemById('settings').accelerator)
    assert(menu.getMenuItemById('newChat').accelerator)
  })
  const waitFor = async expression => {
    const deadline = Date.now() + 18000
    while (Date.now() < deadline) {
      if (await run(expression)) return
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    report.waiting = expression
    throw Object.assign(new Error('Desktop check timed out'), { code: 'timeout' })
  }
  // Another application may take the foreground at any moment, and Chromium drops input sent to an unfocused page.
  const holdFocus = async () => {
    if (!contents.debugger.isAttached()) contents.debugger.attach('1.3')
    await contents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
  }
  await holdFocus()
  await check('account-guest', async () => {
    // A new installation: the welcome, four questions, 全能模式 (no account needed) and the engines, left for later.
    const press = async selector => {
      const button = `document.querySelector(${JSON.stringify(selector)})`
      await waitFor(`!!${button} && !${button}.hasAttribute('aria-disabled')`)
      await run(`${button}.click()`)
    }
    const next = '.setup-foot > .vora-button:last-child'
    await press('.setup-words:not(.setup-ghost) > .vora-button')
    for (let question = 1; question <= 4; question++) {
      await waitFor(`document.querySelectorAll('.setup-steps i[data-on]').length === ${question}`)
      await press('.setup-page:not(.setup-ghost) .setup-option')
      await press(next)
    }
    await press('.setup-page:not(.setup-ghost) .setup-mode:last-child')
    await press(next)
    await waitFor("document.querySelector('.setup-stage')?.dataset.page === 'engines'")
    await press(next)
    await waitFor("!document.querySelector('.setup') && !document.querySelector('.vora-stage')")
    // The tour of the window comes by itself and holds the shortcuts until it is over.
    await press('.tour-skip')
    await waitFor("!document.querySelector('.tour')")
  })
  await check('keyboard-reference', async () => {
    await waitFor("!!document.getElementById('draft')")
    window.focus()
    contents.focus()
    const modifiers = [process.platform === 'darwin' ? 'meta' : 'control']
    for (const type of ['keyDown', 'keyUp']) contents.sendInputEvent({ type, keyCode: '/', modifiers })
    await waitFor("document.activeElement.id === 'shortcuts-search'")
    report.phase = 'keyboard-menu'
    await run("window.offCommand = window.vora.subscribe(e => { if (e.type === 'desktop.command') window.escapedCommand = true }); true")
    Menu.getApplicationMenu().getMenuItemById('newChat').click()
    for (const type of ['keyDown', 'keyUp']) contents.sendInputEvent({ type, keyCode: 'Escape' })
    await waitFor("!document.querySelector('.vora-shortcuts')")
    assert(await run("window.offCommand(); !window.escapedCommand"))
  })
  await check('file-grants', async () => {
    await run(`(async () => {
      window.testFiles = await window.vora.request('desktop/pickFiles',{})
      window.testProject = await window.vora.request('desktop/pickDirectory',{})
    })()`)
    assert(await run(`testFiles.length === 2 && !testFiles.some(file => 'path' in file) &&
      testFiles[1].size === 33554432 && Boolean(testProject.projectId)`))
    const fake = await run(`window.vora.request('desktop/pickFiles',{path:'secret'}).then(() => false, () => true)`)
    assert(fake)
    const event = { sender: contents, senderFrame: contents.mainFrame }
    assert.equal(bridge.drop(event, ['relative']).ok, false)
  })
  await check('media-range', async () => {
    assert(await run(`(async () => {
      const url = '/media/' + testFiles[0].fileId
      const response = await fetch(url,{headers:{Range:'bytes=0-3'}})
      return response.status === 206 && await response.text() === 'RIFF'
    })()`))
  })
  await check('media-playback', async () => {
    const playback = await run(`(async () => {
      const audio = new Audio('/media/' + testFiles[0].fileId)
      audio.muted = true
      try { await audio.play() }
      catch (error) { return { failure: error.name, state: audio.readyState, code: audio.error?.code } }
      audio.pause()
      return audio.duration > 0
    })()`)
    if (playback !== true) report.playback = playback
    assert.equal(playback, true)
  })
  await check('transfer-cancel', async () => {
    assert(await run(`(async () => {
      const upload = window.vora.request('files/upload',{...testProject,fileId:testFiles[1].fileId,name:'stop.bin'},'cancel-me')
        .then(() => false,error => error.message.includes('cancelled'))
      const cancelled = await window.vora.request('desktop/cancel',{id:'cancel-me'})
      return cancelled && await upload
    })()`))
  })
  await check('transfer', async () => {
    assert(await run(`(async () => {
      const file = testFiles[1]
      await window.vora.request('files/upload',{...testProject,fileId:file.fileId,name:'complete.bin'})
      const saved = await window.vora.request('files/download',{...testProject,name:'complete.bin'})
      const bytes = await window.vora.request('files/read',{fileId:saved.fileId,offset:0,length:4})
      return saved.size === file.size && bytes[0] === 116
    })()`))
  })
  await check('window-isolation', async () => {
    const other = new BrowserWindow({
      show: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false,
        preload: join(import.meta.dirname, 'preload.cjs') },
    })
    try {
      await other.loadURL('data:text/html,<title>Test</title>')
      assert(await other.webContents.executeJavaScript("typeof window.vora === 'undefined'"))
      const outside = { sender: other.webContents, senderFrame: other.webContents.mainFrame }
      assert.equal((await bridge.request(outside, 'host/status', {})).ok, false)
      assert.equal(bridge.drop(outside, []).ok, false)
    } finally {
      other.destroy()
    }
  })
  // A new home has no usable model, and the composer refuses to send until one is chosen.
  await check('model-select', () => run("window.vora.request('preferences/model/select',{engine:'dsh',provider:'vora-offline',model:'vora-smoke'}).then(() => true)"))
  const editor = "document.getElementById('draft')"
  const focusDraft = async () => {
    await waitFor(editor + ' && !' + editor + '.disabled')
    window.focus()
    contents.focus()
    await run(editor + '.focus()')
    assert(await run('document.activeElement === ' + editor))
  }
  const stored = text => waitFor(`!${editor}.disabled && ${editor}.value === ${JSON.stringify(text)} &&
    window.vora.request('draft/get',{chatId:localStorage.activeChat}).then(value => value.text === ${JSON.stringify(text)})`)
  const type = async (text, send) => {
    await focusDraft()
    await run(editor + '.select()')
    if (text) await contents.insertText(text)
    else contents.delete()
    await stored(text)
    if (send) {
      await run("document.getElementById('send').click()")
      await stored('')
    }
  }
  for (const target of ['new', 'nav-partners']) await check('keyboard-' + target, async () => {
    await waitFor(`!!document.getElementById('${target}')`)
    await run(`window.oldChat = localStorage.activeChat; document.getElementById('${target}').click()`)
    if (target === 'nav-partners') await waitFor('window.oldChat !== localStorage.activeChat')
    await focusDraft()
    for (const keyCode of 'abc') {
      contents.sendInputEvent({ type: 'keyDown', keyCode })
      contents.sendInputEvent({ type: 'char', keyCode })
      contents.sendInputEvent({ type: 'keyUp', keyCode })
    }
    await stored('abc')
    for (const text of ['n', 'ni']) {
      await contents.debugger.sendCommand('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
      assert.equal(await run(editor + '.value'), 'abc' + text)
    }
    await contents.debugger.sendCommand('Input.insertText', { text: '你' })
    await stored('abc你')
    assert(await run('document.activeElement === ' + editor))
    await run(editor + '.select()')
    contents.delete()
    await stored('')
  })
  await run("window.oldChat = localStorage.activeChat; document.getElementById('new').click()")
  await waitFor('window.oldChat !== localStorage.activeChat')
  const assistants = "document.querySelectorAll('article[data-role=assistant]').length"
  const approvalClosed = "document.getElementById('approval').hidden"
  await check('task-send', async () => {
    if (await run("document.querySelectorAll('article').length > 0")) {
      await run("window.oldChat = localStorage.activeChat; document.getElementById('new').click()")
      await waitFor('window.oldChat !== localStorage.activeChat')
    }
    await type('桌面发送', true)
    await waitFor(assistants + ' >= 1')
    await run(`window.firstSend = { chatId: localStorage.activeChat,
      clientId: localStorage.getItem('lastSend:' + localStorage.activeChat), text:'桌面发送' }`)
    assert(await run("window.vora.request('partners/send',firstSend).then(value => value.duplicate)"))
  })
  await check('task-approve', async () => {
    await type('#审批', true)
    await waitFor('!' + approvalClosed)
    await run("document.getElementById('allow').click()")
    await waitFor(approvalClosed + ' && ' + assistants + ' >= 2')
  })
  await check('task-interrupt', async () => {
    await type('#审批', true)
    await waitFor('!' + approvalClosed)
    await run("document.getElementById('stop').click()")
    await waitFor(approvalClosed)
  })
  await check('host-restart', async () => {
    await type('#慢', true)
    await type('桌面草稿', false)
    await run(`window.offlineSeen = false; window.onlineAgain = false
      void window.vora.subscribe(event => {
        if (event.type !== 'host.status') return
        if (event.state === 'disconnected') window.offlineSeen = true
        if (window.offlineSeen && event.state === 'ready') window.onlineAgain = true
      })`)
    report.phase = 'terminate-host'
    const pid = testPid()
    assert(Number.isInteger(pid) && pid > 1 && pid !== process.pid)
    process.kill(pid, 'SIGKILL')
    await waitFor("window.onlineAgain && !document.getElementById('draft').disabled")
    report.phase = 'verify-reconnected-task'
    assert.notEqual(testPid(), pid)
    assert(await run("localStorage.activeChat === firstSend.chatId && document.getElementById('draft').value === '桌面草稿'"))
    assert(await run("window.vora.request('draft/get',{chatId:firstSend.chatId}).then(value => value.text === '桌面草稿')"))
    assert(await run("window.vora.request('partners/send',firstSend).then(value => value.duplicate)"))
    assert(await run("Array.from(document.querySelectorAll('article')).filter(el => el.textContent === '桌面发送').length === 1"))
  })
  await check('renderer-restart', async () => {
    const pid = testPid()
    const loaded = new Promise(resolve => contents.once('did-finish-load', resolve))
    contents.forcefullyCrashRenderer()
    await loaded
    await holdFocus()
    await waitFor("document.activeElement.id === 'draft'")
    assert.equal(testPid(), pid)
    await stored('桌面草稿')
    assert.equal(await run("document.querySelectorAll('article[data-role=user]').length > 0"), true)
  })
  const { runWorkspace } = await import('./workspace-test.mjs')
  await runWorkspace({ window, run, check, waitFor, root })
  const { runVoice } = await import('./voice-test.mjs')
  await runVoice({ check, run, waitFor, type })
  const { runNative } = await import('./native-test.mjs')
  await runNative({ window, report })
}
