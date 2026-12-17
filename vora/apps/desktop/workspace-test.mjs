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
    const promptPattern = process.platform === 'win32' ? '>' : '[$#%]'
    const promptReady = marker => `(() => {
      const text = document.getElementById('terminal-screen')?.textContent ?? ''
      const index = text.lastIndexOf(${JSON.stringify(marker)})
      if (index < 0) return false
      const lines = text.slice(index + ${marker.length}).split(/\\r?\\n/u).map(line => line.trim()).filter(Boolean)
      const last = lines.at(-1)
      return Boolean(last && /${promptPattern}$/u.test(last))
    })()`
    async function observeScreen(label, expression, timeout = 18000) {
      const deadline = Date.now() + timeout
      while (Date.now() < deadline) {
        if (await run(expression)) return
        await new Promise(resolve => setTimeout(resolve, 100))
      }
      const tail = await run("(document.getElementById('terminal-screen')?.textContent ?? '').slice(-600)")
      throw Object.assign(new Error(`Terminal check timed out [marker=${JSON.stringify(label)}, tail=${JSON.stringify(tail)}]`), { code: 'timeout' })
    }
    await click('#workspace-terminal')
    await click('#terminal-open')
    await waitFor("!!document.getElementById('terminal-command')")
    // The marker is only contiguous in the actual command output, never in the echo.
    await fill('#terminal-command', `node -e "console.log('vora-'+'started');setInterval(()=>{},30000)"`)
    await click('#terminal-run')
    await click('#workspace-files')
    await observeScreen('vora-started', "document.getElementById('terminal-screen')?.textContent.includes('vora-started')")
    await click('#workspace-terminal')
    await click('#terminal-interrupt')
    try {
      await observeScreen('prompt after interrupt', promptReady('vora-started'), 5000)
    } catch {
      await click('#terminal-interrupt')
      await observeScreen('prompt after interrupt retry', promptReady('vora-started'), 10000)
    }
    await waitFor("!document.getElementById('terminal-command')?.disabled")
    await fill('#terminal-command', `node -e "console.log('vora-'+'stopped')"`)
    await click('#terminal-run')
    await observeScreen('vora-stopped', "document.getElementById('terminal-screen')?.textContent.includes('vora-stopped')")
    await click('#terminal-close')
    await waitFor("!!document.getElementById('terminal-open')")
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
      const closed = once(guest, 'destroyed', { signal })
      await click('#workspace-close')
      await closed
      assert(guest.isDestroyed())
    } finally {
      server.closeAllConnections()
      server.close()
    }
  })
  await check('workspace-remove', async () => {
    await click('#open-workspace')
    await click('#workspace-files')
    await run(`document.getElementById('workspace-more').dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerType:'mouse',bubbles:true}))`)
    await click('#workspace-remove')
    await click('#workspace-remove-confirm')
    await waitFor(`window.vora.request('workspaces/list').then(({workspaces}) => !workspaces.some(row => row.path === ${JSON.stringify(folder)}))`)
    assert.equal(readFileSync(join(folder, 'moved.txt'), 'utf8'), 'external')
    await click('#workspace-close')
  })
}
