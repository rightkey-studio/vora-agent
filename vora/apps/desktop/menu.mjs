/** Native menus, shortcuts and the background window entry. */
import { app, Menu, nativeImage, Tray } from 'electron'

const labels = {
  en: { open: 'Show Vora Agent', newChat: 'New chat', settings: 'Settings…', quit: 'Quit Vora Agent',
    file: 'File', failed: 'Vora Agent could not start. Check the installation and reopen the app.',
    stop: 'Vora Agent could not finish closing. Check running tasks and try again.',
    uploading: count => count === 1 ? 'A file is still uploading' : `${count} files are still uploading`, uploadingHint: 'If you quit now, what has not finished will not be uploaded.', stay: 'Keep uploading', leave: 'Quit' },
  zh: { open: '显示 Vora Agent', newChat: '新建对话', settings: '设置…', quit: '退出 Vora Agent',
    file: '文件', failed: 'Vora Agent 启动失败。请检查安装目录后重新打开应用。',
    stop: 'Vora Agent 未能完成退出。请检查运行中的任务后重试。',
    uploading: count => `还有 ${count} 个文件没传完`, uploadingHint: '现在退出，没传完的文件不会上传。', stay: '继续上传', leave: '退出' },
}

/**
 * @returns {object} Localized native messages.
 */
export function messages() {
  return app.getLocale().startsWith('zh') ? labels.zh : labels.en
}

/**
 * @param {object} actions Native icon path, window activation, command dispatch and the desktop companion.
 * @returns {Electron.Tray & { refresh: () => void }} Owned tray handle; `refresh` shows the companion's switch as it is now.
 */
export function installMenu({ icon, show, send, companion }) {
  const text = messages()
  const quit = { label: text.quit, accelerator: 'CmdOrCtrl+Q', click: () => app.quit() }
  const open = { label: text.open, click: show }
  const command = (id, accelerator) => ({
    id, label: text[id], accelerator,
    click: () => { show(); send({ type: 'desktop.command', command: id }) },
  })
  const mac = process.platform === 'darwin'
  const settings = command('settings', 'CmdOrCtrl+,')
  const menus = [
    ...(mac ? [{ label: 'Vora Agent', submenu: [
      { role: 'about' }, settings, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, quit,
    ] }] : []),
    { label: text.file, submenu: [
      command('newChat', 'CmdOrCtrl+N'), open,
      ...(mac ? [] : [settings]), { role: 'close' }, ...(mac ? [] : [quit]),
    ] },
    { role: 'editMenu' },
    { submenu: [
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' },
    ], role: 'viewMenu' },
    { role: 'windowMenu' },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(menus))
  const image = nativeImage.createFromPath(icon)
  if (image.isEmpty()) throw new Error('ICON_UNAVAILABLE')
  const tray = new Tray(image.resize({ width: 18, height: 18 }))
  tray.setToolTip('Vora Agent')
  tray.refresh = () => tray.setContextMenu(Menu.buildFromTemplate([
    open, { label: companion.label, type: 'checkbox', checked: companion.enabled, click: companion.toggle }, { type: 'separator' }, quit,
  ]))
  tray.refresh()
  tray.on('click', show)
  return tray
}
