/** The renderer can only open the picker. A native confirmation binds approval to an inspected snapshot. */
export async function choosePlugin({ window, choose, supervisor, signal, confirm }) {
  const selected = await choose(window, { properties: ['openDirectory'] })
  signal.throwIfAborted()
  if (selected.canceled || selected.filePaths.length !== 1) return null
  const [path] = selected.filePaths
  const info = await supervisor.request('plugins/inspect', { path }, signal)
  if (!info.compatible) return info
  const dialog = confirm ?? (await import('electron')).dialog.showMessageBox
  const { response } = await dialog(window, {
    type: 'warning', buttons: ['取消', '信任并安装'], cancelId: 0, defaultId: 0,
    message: '允许 ' + info.name + ' ' + info.version + ' 在电脑上运行？',
    detail: ['插件可读写本机文件、访问网络并执行命令。请只安装来源可信的插件。', path, 'SHA-256 ' + info.digest].join('\n\n'),
    signal,
  })
  signal.throwIfAborted()
  if (response !== 1) return null
  return supervisor.request('plugins/install', { path, digest: info.digest }, signal)
}
