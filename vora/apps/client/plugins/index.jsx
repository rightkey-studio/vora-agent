/** Vora Hub plugin cards with local installation and an engine inventory. */
import React, { useEffect, useRef, useState } from 'react'
import { PluginCard, SETTINGS_CSS, zh, en } from 'vora-preferences:controls'
import { PLUGIN_GROUPS } from 'vora-plugins:groups'
import { Button, Dialog } from '../../../packages/ui/index.jsx'
import './plugins.css'

const request = (method, payload = {}) => window.vora.request('plugins/' + method, payload)
const titles = {
  zh: {
    vora: 'Vora 插件', engine: 'DSH 内置', install: '安装本地插件', installed: '本地插件', remove: '卸载',
    enabled: '已启用', disabled: '已停用', enable: '启用', disable: '停用', cancel: '取消',
    applied: '插件状态已更新', restart: '设置已保存。请退出并重新打开 Vora Agent 使更改生效。',
    keep: '卸载会移除插件代码，已保存的配置和数据会保留。', retry: '重新加载',
    failed: '操作未完成，请重新加载并检查插件状态。', conflict: '插件或设置已发生变化，请重新加载后再修改。',
    ui: '该插件包含旧版客户端界面。请使用适配 Vora 的 Host 包。',
    dependencies: '此插件需要安装依赖或运行安装脚本。请选择独立的 Host 包。',
    version: '插件要求的引擎版本与当前版本不兼容。', platform: '此插件不支持当前系统。',
    manifest: '无法安装。请选择带有有效清单和入口的插件目录。', 'unsafe-files': '插件包含链接、超限文件或不支持的文件。',
    'activation-failed': '插件启动失败，已停用。请检查兼容性或重新安装。',
    'startup-interrupted': '上次启动过程中断，已停用新插件。可重新启用或卸载。',
    apps: '插件应用', extensions: '扩展能力', inactive: '未运行', search: '筛选内置插件', loading: '正在读取插件…',
  },
  en: {
    vora: 'Vora plugins', engine: 'Built into DSH', install: 'Install local plugin', installed: 'Local plugins', remove: 'Uninstall',
    enabled: 'Enabled', disabled: 'Disabled', enable: 'Enable', disable: 'Disable', cancel: 'Cancel',
    applied: 'Plugin state updated', restart: 'Saved. Quit and reopen Vora Agent to apply the change.',
    keep: 'Uninstalling removes the code and keeps the saved settings and data.', retry: 'Reload',
    failed: 'The operation did not complete. Reload to check the plugin state.', conflict: 'The plugin or settings changed. Reload before editing.',
    ui: 'This plugin includes an older client interface. Choose a Host package adapted for Vora.',
    dependencies: 'This package requires dependencies or installation scripts. Choose a self-contained Host package.',
    version: 'This plugin requires a different engine version.', platform: 'The plugin does not support this platform.',
    manifest: 'Select a plugin directory with a valid manifest and entry point.', 'unsafe-files': 'The package contains links, large files or unsupported files.',
    'activation-failed': 'Startup failed. The plugin is disabled. Check compatibility or reinstall it.',
    'startup-interrupted': 'Startup was interrupted. The new plugin was disabled. Enable it again or uninstall it.',
    apps: 'Plugin apps', extensions: 'Extensions', inactive: 'Inactive', search: 'Filter built-in plugins', loading: 'Loading plugins…',
  },
}

/** @param {object} props Shared locale and shell refresh callback. */
export function Plugins({ lang, notify, onChange, children }) {
  const t = lang === 'en' ? titles.en : titles.zh
  const [builtins, showBuiltins] = useState(false)
  const [filter, search] = useState('')
  const [catalog, display] = useState()
  const [busy, setBusy] = useState(false)
  const [error, report] = useState('')
  const [remove, setRemove] = useState()
  const current = useRef()
  const queue = useRef(Promise.resolve())
  const alive = useRef(false)
  function update(value) {
    current.current = value
    if (alive.current) display(value)
  }
  function enqueue(action) {
    const run = queue.current.then(action)
    queue.current = run.catch(() => {})
    return run
  }
  function reload() {
    report('')
    return enqueue(() => request('catalog').then(update)).catch(() => report(t.failed))
  }
  useEffect(() => {
    alive.current = true
    reload()
    return () => { alive.current = false }
  }, [])
  async function change(action) {
    setBusy(true)
    report('')
    try {
      const result = await enqueue(action)
      if (!result) return
      if (result.compatible === false) { report(t[result.reason] || t.manifest); return }
      await reload()
      onChange?.()
      notify?.(result.restart ? t.restart : t.applied)
    } catch (error) {
      report(error.code === 'conflict' ? t.conflict : t.failed)
      throw error
    } finally { setBusy(false) }
  }
  function save(id, config) {
    return enqueue(async () => {
      const { revision } = current.current.plugins.find(row => row.id === id)
      try {
        const { plugins } = await request('config', { plugin: id, revision, config })
        const fresh = plugins.find(plugin => plugin.id === id)
        update({ ...current.current, plugins: current.current.plugins.map(row =>
          row.id === id ? { ...row, config: fresh.config, revision: fresh.revision, hasSecrets: fresh.hasSecrets, hasKey: fresh.hasKey } : row) })
        return { plugins }
      } catch (error) {
        const message = error.code === 'conflict' ? t.conflict : t.failed
        if (alive.current) report(message)
        else notify?.(message)
        throw Error(message)
      }
    })
  }
  const rpc = (channel, method, payload) => request('context', { channel, method, payload }).catch(() => { throw Error(t.failed) })
  const toggle = (name, enabled) => change(() => request('toggle', { name, enabled }))
  const placed = catalog?.plugins.filter(plugin => plugin.placement === 'plugins') ?? []
  return <div className="vora-plugins dshp-section">
    <style>{SETTINGS_CSS}</style>
    <div className="plugin-toolbar">
      <Button size="sm" id="plugins-vora" variant="ghost" aria-pressed={!builtins} onClick={() => showBuiltins(false)}>{t.vora}</Button>
      <Button size="sm" id="plugins-builtins" variant="ghost" aria-pressed={builtins} onClick={() => showBuiltins(true)}>{t.engine}</Button>
      {!builtins && <Button id="plugins-install" size="sm" disabled={busy}
        onClick={() => change(() => window.vora.request('desktop/choosePlugin', {})).catch(() => {})}>{t.install}</Button>}
    </div>
    {error && <div role="alert" className="dshp-alert">{error} <Button size="sm" onClick={reload}>{t.retry}</Button></div>}
    {!catalog && !error && <p role="status">{t.loading}</p>}
    {catalog && (builtins ? <>
      {children}
      <input className="dshp-input" aria-label={t.search} placeholder={t.search} value={filter} onChange={event => search(event.target.value)} />
      {catalog.builtins.filter(row => row.name.includes(filter.toLowerCase())).map((row, i) =>
        <div key={row.name + i} className="plugin-line"><span>{row.name}</span>{row.active ? t.enabled : row.enabled ? t.inactive : t.disabled}</div>)}
    </> : <div className="dshp-panel">
      {PLUGIN_GROUPS.map(([id, , belongs]) => {
        const rows = placed.filter(belongs)
        return rows.length ? <section key={id} className="dshp-layer" aria-label={t[id]}>
          <h3 className="dshp-layer-heading">{t[id]}</h3>
          {rows.map(plugin => <React.Fragment key={plugin.id}>
            <PluginCard plugin={plugin} busy={busy || !plugin.manageable} t={lang === 'en' ? en : zh} rpc={rpc} renderSlot={() => null}
              onToggle={(_id, enabled) => toggle(plugin.package, enabled)} onSave={save} />
            {plugin.active !== plugin.enabled && <span role="status" className="dshp-note">{t.restart}</span>}
          </React.Fragment>)}
        </section> : null
      })}
      {catalog.extensions.length > 0 && <section className="dshp-layer">
        <h3 className="dshp-layer-heading">{t.installed}</h3>
        {catalog.extensions.map(row => <div className="plugin-line" key={row.name}>
          <span>{row.name} · {row.version}<br/>{row.issue ? t[row.issue] : row.active !== row.enabled ? t.restart : row.enabled ? t.enabled : t.disabled}</span>
          {!placed.some(plugin => plugin.package === row.name) && <Button size="sm" disabled={busy}
            onClick={() => toggle(row.name, !row.enabled).catch(() => {})}>{row.enabled ? t.disable : t.enable}</Button>}
          <Button size="sm" variant="ghost" disabled={busy || row.enabled || row.active} onClick={() => setRemove(row.name)}>{t.remove}</Button>
        </div>)}
      </section>}
    </div>)}
    <Dialog open={!!remove} onOpenChange={open => { if (!open) setRemove() }} title={t.remove + ' ' + (remove ?? '')}
      description={t.keep} closeLabel={t.cancel} footer={<>
        <Button onClick={() => setRemove()}>{t.cancel}</Button>
        <Button variant="danger" onClick={() => { setRemove(); change(() => request('remove', { name: remove })).catch(() => {}) }}>{t.remove}</Button>
      </>} />
  </div>
}
