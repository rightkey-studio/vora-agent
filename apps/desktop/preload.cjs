/** The sandboxed renderer receives only operation calls, event subscriptions and its own page zoom. */
const { contextBridge, ipcRenderer, webFrame, webUtils } = require('electron')

if (process.isMainFrame) {
  if (location.href === 'vora-ui://app/startup.html') {
    ipcRenderer.once('vora:verified', () => {
      document.documentElement?.setAttribute('data-verified', '')
    })
  }
  if (process.platform === 'darwin') {
    window.addEventListener('DOMContentLoaded', () => {
      document.documentElement.setAttribute('data-mac-desktop', '')
    }, { once: true })
  }
  if (process.platform === 'win32') {
    window.addEventListener('DOMContentLoaded', () => {
      const root = document.documentElement
      root.setAttribute('data-windows-titlebar', '')
      const syncTheme = () => ipcRenderer.send('vora:win-theme', root.dataset.theme !== 'light')
      syncTheme()
      new MutationObserver(syncTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    }, { once: true })
  }
}

if (process.isMainFrame && location.href.split('#')[0] === 'vora-ui://app/index.html') {
  const listeners = new Set()
  function publish(value) {
    if (value.type === 'desktop.fullscreen') {
      document.documentElement.toggleAttribute('data-fullscreen', value.fullscreen === true)
      return
    }
    if (value.type === 'desktop.command' && document.querySelector('.vora-shortcuts')) return
    for (const listener of listeners) listener(value)
  }
  ipcRenderer.on('vora:event', (_event, value) => publish(value))
  contextBridge.exposeInMainWorld('vora', {
    async request(operation, payload = {}, id) {
      const result = await ipcRenderer.invoke('vora:request', operation, payload, id)
      // Electron clones Error instances without custom properties. A plain rejection
      // preserves the public code used for retry, conflict and access decisions.
      if (!result.ok) return Promise.reject({ code: result.code, message: result.code })
      return result.value
    },
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('invalid-listener')
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    /** How far the page is zoomed from the View menu, 1 for 100%. A page cannot tell it apart from the screen's own scale. */
    pageZoom: () => webFrame.getZoomFactor(),
  })
  window.addEventListener('dragover', event => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
  }, true)
  window.addEventListener('drop', async event => {
    if (!event.isTrusted || !event.dataTransfer?.files.length) return
    event.preventDefault()
    const paths = Array.from(event.dataTransfer.files, file => webUtils.getPathForFile(file))
    const result = await ipcRenderer.invoke('vora:drop', paths)
    publish(result.ok ? { type: 'desktop.files', files: result.value } : { type: 'desktop.error', code: result.code })
  }, true)
}
