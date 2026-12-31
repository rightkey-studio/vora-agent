/** Real project UI, native workspace watcher, terminal and browser guest with a loopback-only fixture. */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { app, webContents } from 'electron'

/**
 * @param {object} context Test-only desktop helpers and isolated home; never use the user's registry.
 * @returns {Promise<void>} Resolves after the guest closes and its project is removed.
 */
export async function runWorkspace({ window, run, check, waitFor, root }) {
  const files = readdirSync(root).find(name => name.startsWith('files-'))
  const folder = join(root, files, 'project')
  const note = join(folder, 'note.txt')
  const click = async selector => {
    const node = 'document.querySelector(' + JSON.stringify(selector) + ')'
    await waitFor(node + '?.getClientRects().length > 0 && !' + node + '.disabled')
    await run(node + '.click()')
  }
  async function fill(selector, value) {
    await run(`(() => {
      const field = document.querySelector(${JSON.stringify(selector)})
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, ${JSON.stringify(value)})
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
  }
  await check('workspace-register', async () => {
    writeFileSync(note, 'original')
    assert(await run("window.vora.request('workspace/register',{path:'/'}).then(() => false, e => e.code === 'access-denied' && e.message === e.code)"))
    assert(await run("window.vora.request('files/list',{projectId:'absent'}).then(() => false, e => e.code === 'forbidden')"))
    await click('#add-project')
    await click('.project-add-folder')
    await click('.project-dialog [data-variant=primary]')
    const previous = await run("localStorage.activeChat")
    await click('.project-head-actions button:last-child')
    await waitFor('localStorage.activeChat !== ' + JSON.stringify(previous))
    await waitFor("!!document.querySelector('.task-page[data-task] .pc-composer')")
    await click('#open-workspace')
    await waitFor("document.querySelector('#workspace-files') && !document.querySelector('.project-page:not([hidden]) .tab-start p')")
    await click('#workspace-files')
    await waitFor(`!!document.querySelector('.workspace-file[data-path="note.txt"]')`)
    assert(await run("window.vora.request('workspace/branches',{workspaceId:'absent'}).then(() => false, e => e.code === 'access-denied')"))
  })
  await check('workspace-edit', async () => {
    await click('.workspace-file[data-path="note.txt"]')
    await waitFor("document.getElementById('workspace-editor')?.value === 'original'")
    await fill('#workspace-editor', 'saved')
    await click('#workspace-save')
    await waitFor("document.getElementById('workspace-save').disabled")
    assert.equal(readFileSync(note, 'utf8'), 'saved')
  })
  await check('workspace-watch', async () => {
    writeFileSync(note, 'external')
    await waitFor("!!document.querySelector('.project-document [role=status]')")
    await click('.project-document button')
    renameSync(note, join(folder, 'moved.txt'))
    await waitFor(`document.querySelector('.workspace-file[data-path="moved.txt"]') && !document.querySelector('.workspace-file[data-path="note.txt"]')`)
  })
  await check('workspace-terminal', async () => {
    const input = '#terminal-screen .xterm-helper-textarea'
    const ready = () => waitFor(`document.activeElement.matches('${input}')`)
    const output = marker => waitFor(`document.querySelector('#terminal-screen .xterm-rows')?.textContent.includes(${JSON.stringify(marker)})`)
    async function key(key, code, keyCode, ctrlKey = false) {
      const init = { key, code, keyCode, which: keyCode, ctrlKey, bubbles: true, cancelable: true }
      await run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify(init)}))`)
    }
    async function command(text) {
      await run(`(() => {
        const clipboardData = new DataTransfer()
        clipboardData.setData('text/plain', ${JSON.stringify(text)})
        document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }))
      })()`)
      await key('Enter', 'Enter', 13)
    }
    await click('#workspace-more')
    await click('#workspace-terminal')
    await ready()
    await command(`node -e "console.log('vora-'+require('path').basename(process.cwd()));setInterval(()=>{},30000)"`)
    await output('vora-project')
    await click('.project-page:not([hidden]) [data-type=files] [role=tab]')
    await click('.project-page:not([hidden]) [data-type=terminal] [role=tab]')
    await ready()
    await output('vora-project')
    await key('c', 'KeyC', 67, true)
    if (process.platform === 'win32') {
      // The Windows shell drops what is typed before its prompt is back, and an early Ctrl-C may miss the program.
      const prompt = `[...document.querySelectorAll('#terminal-screen .xterm-rows > div')].map(row => row.textContent.replaceAll('\\u00a0', ' ').trim()).filter(Boolean).at(-1)?.endsWith('>')`
      for (const deadline = Date.now() + 5000; Date.now() < deadline && !await run(prompt);) await new Promise(resolve => setTimeout(resolve, 100))
      if (!await run(prompt)) await key('c', 'KeyC', 67, true)
      await waitFor(prompt)
    }
    await command(`node -p "12*345"`)
    await output('4140')
    await click('.project-page:not([hidden]) [data-type=terminal] .tab-close')
    await waitFor("!document.querySelector('.terminal-screen')")
  })
  await check('workspace-preview', async () => {
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end('<title>Vora isolated fixture</title><p id="fixture">Local project</p>')
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    try {
      const address = 'http://127.0.0.1:' + server.address().port + '/'
      await click('#workspace-more')
      await click('#workspace-browser')
      await fill('#preview-url', address)
      const signal = AbortSignal.timeout(12000)
      const created = once(app, 'web-contents-created', { signal })
      await click('#preview-go')
      const [, guest] = await created
      if (guest.getURL() !== address || guest.isLoadingMainFrame()) await once(guest, 'did-finish-load', { signal })
      assert.equal(guest.getURL(), address)
      assert(guest && webContents.getAllWebContents().includes(guest))
      assert.notEqual(guest.session, window.webContents.session)
      assert(await guest.executeJavaScript("!window.vora && !window.require && !window.process && document.getElementById('fixture').textContent === 'Local project'"))
      const attached = () => window.contentView.children.some(view => view.webContents === guest)
      await waitFor("!document.getElementById('preview-reload')?.disabled")
      assert(attached())
      await guest.executeJavaScript("document.getElementById('fixture').textContent = 'Retained'")
      await click('#workspace-more')
      await click('#workspace-browser')
      await fill('#preview-url', address)
      const second = once(app, 'web-contents-created', { signal })
      await click('#preview-go')
      const [, other] = await second
      await waitFor("document.getElementById('preview-reload')?.disabled === false")
      assert(!attached() && !guest.isDestroyed())
      assert.notEqual(other.session, guest.session)
      await click('#workspace-close')
      await click('#open-workspace')
      await click('.project-page:not([hidden]) [data-type=browser] [role=tab]')
      await waitFor("document.getElementById('preview-reload')?.disabled === false")
      assert(attached())
      assert.equal(await guest.executeJavaScript("document.getElementById('fixture').textContent"), 'Retained')
      const closed = once(guest, 'destroyed', { signal })
      await click('.project-page:not([hidden]) .workspace-tab:has([aria-selected=true]) .tab-close')
      await closed
      await click('.project-page:not([hidden]) .workspace-tab:has([aria-selected=true]) .tab-close')
      await click('#workspace-close')
      assert(guest.isDestroyed())
    } finally {
      server.closeAllConnections()
      server.close()
    }
  })
  await check('workspace-project-reconcile', async () => {
    const deleted = await run('localStorage.activeChat')
    await run(`document.querySelector('.project-head-actions button').dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }))`)
    await click('[role=menu] [data-danger]')
    await click('[role=dialog] [data-variant=danger]')
    await waitFor(`localStorage.activeChat !== ${JSON.stringify(deleted)}`)
    await waitFor(`window.vora.request('workspaces/list').then(({workspaces}) => !workspaces.some(row => row.path === ${JSON.stringify(folder)}))`)
    assert.equal(readFileSync(join(folder, 'moved.txt'), 'utf8'), 'external')
  })
}
