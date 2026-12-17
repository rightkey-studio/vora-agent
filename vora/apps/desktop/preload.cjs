/** The sandboxed renderer receives only operation calls and event subscriptions. */
const { contextBridge, ipcRenderer, webUtils } = require('electron')

if (process.isMainFrame) {
  if (process.platform === 'darwin') {
    window.addEventListener('DOMContentLoaded', () => {
      document.documentElement.setAttribute('data-mac-desktop', '')
    }, { once: true })
  }
  const listeners = new Set()
  function publish(value) {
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
