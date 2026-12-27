/** The page of the desktop companion gets what to show and says what the user did to her; it can ask nothing of the app. */
const { contextBridge, ipcRenderer } = require('electron')

if (process.isMainFrame) {
  contextBridge.exposeInMainWorld('companion', {
    say: message => ipcRenderer.send('vora:companion', message),
    subscribe(listener) { ipcRenderer.on('vora:companion', (_event, value) => listener(value)) },
  })
}
