/** The plugins of DeepSeek Harness on the 模型引擎 page: what it loaded, what did not start, and those installed from this computer. */
import React, { useEffect, useRef, useState } from 'react'
import { PluginCard, SETTINGS_CSS, zh, en } from '../preferences/controls.js'
import { Button, Dialog } from '../../../packages/ui/index.jsx'
import { SettingRow, Switch } from '../../../packages/ui/settings.jsx'
import './plugins.css'

const request = (method, payload = {}) => window.vora.request('plugins/' + method, payload)
const titles = {
  zh: {
    title: '本地插件', hint: '给 DeepSeek Harness 增加工具', install: '安装', remove: '卸载', toggle: '启停', cancel: '取消', retry: '重新读取',
    applied: '插件状态已更新', restart: '设置已保存。请退出并重新打开 Vora Agent 使更改生效。', restartTag: '重启后生效',
    removeOf: name => `卸载「${name}」`, stopFirst: version => `${version}，停用并重启后可以卸载`,
    keep: '卸载会移除插件代码，已保存的配置和数据会保留。',
    failed: '操作未完成，请重新读取并检查插件状态', conflict: '插件或设置已发生变化，请重新读取后再修改',
    ui: '该插件包含旧版客户端界面，请使用适配 Vora 的 Host 包',
    dependencies: '此插件需要安装依赖或运行安装脚本，请选择独立的 Host 包',
    version: '插件要求的引擎版本与当前版本不兼容', platform: '此插件不支持当前系统',
    manifest: '无法安装，请选择带有有效清单和入口的插件目录', 'unsafe-files': '插件包含链接、超限文件或不支持的文件',
    'activation-failed': '插件启动失败，已停用。请检查兼容性或重新安装',
    'startup-interrupted': '上次启动过程中断，已停用新插件。可重新启用或卸载',
    stopped: '没有启动', stoppedBecause: reason => `没有启动：${reason}`, copy: '复制错误', copied: '已复制错误信息', copyFailed: '复制失败，请重试',
  },
  en: {
    title: 'Local plugins', hint: 'Give DeepSeek Harness more tools', install: 'Install', remove: 'Uninstall', toggle: 'Toggle ', cancel: 'Cancel', retry: 'Reload',
    applied: 'Plugin state updated', restart: 'Saved. Quit and reopen Vora Agent to apply the change.', restartTag: 'Restart to apply',
    removeOf: name => `Uninstall ${name}`, stopFirst: version => `${version}, can be uninstalled once disabled and restarted`,
    keep: 'Uninstalling removes the code and keeps the saved settings and data.',
    failed: 'The operation did not complete. Reload to check the plugin state', conflict: 'The plugin or settings changed. Reload before editing',
    ui: 'This plugin includes an older client interface. Choose a Host package adapted for Vora',
    dependencies: 'This package requires dependencies or installation scripts. Choose a self-contained Host package',
    version: 'This plugin requires a different engine version', platform: 'The plugin does not support this platform',
    manifest: 'Select a plugin directory with a valid manifest and entry point', 'unsafe-files': 'The package contains links, large files or unsupported files',
    'activation-failed': 'Startup failed. The plugin is disabled. Check compatibility or reinstall it',
    'startup-interrupted': 'Startup was interrupted. The new plugin was disabled. Enable it again or uninstall it',
    stopped: 'Did not start', stoppedBecause: reason => `Did not start: ${reason}`, copy: 'Copy error', copied: 'Error copied', copyFailed: 'Not copied. Try again',
  },
}

const shortName = (moduleName = '') => moduleName.replace(/^@[^/]+\//u, '').replace(/^cordis:/u, '').replace(/^cordis-plugin-/u, '').replace(/^dsh-(?:host-|client-)?/u, '')
function titleOf({ meta, moduleName, name }, lang) {
  const title = meta?.title
  const text = title && typeof title === 'object' ? (lang === 'en' ? title.en : title['zh-CN'] ?? title.zh) ?? title.en : title
  return text || shortName(moduleName ?? name)
}

/**
 * The plugin catalog of this window. Writes run one after another and end with a fresh catalog.
 * @param {object} props Shared locale, notification and shell refresh callbacks.
 */
export function usePlugins({ lang, notify, onChange }) {
  const t = titles[lang]
  const [catalog, display] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, report] = useState('')
  const current = useRef(null)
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
    void reload()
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
      notify(result.restart ? t.restart : t.applied)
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
        else notify(message)
        throw Error(message)
      }
    })
  }
  return { catalog, busy, error, reload, change, save,
    // An installed plugin that stopped says so in its own row.
    stopped: catalog?.builtins?.filter(entry => entry.fiberPhase === 'failed') ?? [],
    troubled: Boolean(catalog && (catalog.builtins?.some(entry => entry.fiberPhase === 'failed') || catalog.extensions?.some(row => row.issue))) }
}

/** The components that did not start in this run, each with the error to pass on. */
export function StoppedComponents({ lang, notify, rows }) {
  const t = titles[lang]
  return rows.map(row => {
    const name = row.moduleName ?? row.name
    return <SettingRow key={row.entryId ?? name} data-stopped={name} label={titleOf(row, lang)} error={row.diagnostic ? t.stoppedBecause(row.diagnostic) : t.stopped}>
      {row.diagnostic && <Button onClick={() => navigator.clipboard.writeText(`${name}: ${row.diagnostic}`).then(() => notify(t.copied), () => notify(t.copyFailed))}>{t.copy}</Button>}
    </SettingRow>
  })
}

/** @param {object} props Shared locale and the catalog from `usePlugins`. */
export function LocalPlugins({ lang, plugins }) {
  const t = titles[lang]
  const { catalog, busy, error, reload, change, save } = plugins
  const [remove, setRemove] = useState(null)
  const rpc = (channel, method, payload) => request('context', { channel, method, payload }).catch(() => { throw Error(t.failed) })
  const toggle = (name, enabled) => change(() => request('toggle', { name, enabled }))
  const extensions = catalog?.extensions ?? []
  // A card is for a plugin with settings of its own; one without them is a single row with its switch.
  const cards = catalog?.plugins.filter(plugin => plugin.placement === 'plugins'
    && (plugin.schema?.fields?.length > 0 || plugin.panel || !extensions.some(row => row.name === plugin.package))) ?? []
  return <>
    <SettingRow label={t.title} hint={t.hint} error={error}>
      {error && <Button variant="ghost" onClick={reload}>{t.retry}</Button>}
      <Button id="plugins-install" disabled={busy || !catalog} onClick={() => change(() => window.vora.request('desktop/choosePlugin', {})).catch(() => {})}>{t.install}</Button>
    </SettingRow>
    {cards.length > 0 && <div className="local-plugins dshp-section">
      <style>{SETTINGS_CSS}</style>
      {cards.map(plugin => <React.Fragment key={plugin.id}>
        <PluginCard plugin={plugin} busy={busy || !plugin.manageable} t={lang === 'en' ? en : zh} rpc={rpc} renderSlot={() => null}
          onToggle={(_id, enabled) => toggle(plugin.package, enabled)} onSave={save} />
        {plugin.active !== plugin.enabled && <p role="status" className="local-plugin-note">{t.restart}</p>}
      </React.Fragment>)}
    </div>}
    {extensions.map(row => {
      const card = cards.find(plugin => plugin.package === row.name), running = row.enabled || row.active
      return <SettingRow key={row.name} data-extension={row.name} label={card ? t.removeOf(card.name) : row.name} hint={running ? t.stopFirst(row.version) : row.version} error={row.issue && t[row.issue]}>
        {!row.issue && row.active !== row.enabled && <span className="setting-status" data-tone="warn"><i aria-hidden="true" />{t.restartTag}</span>}
        <Button variant="ghost" disabled={busy || running} onClick={() => setRemove(row.name)}>{t.remove}</Button>
        {!card && <Switch label={t.toggle + row.name} checked={row.enabled} busy={busy} onChange={enabled => toggle(row.name, enabled).catch(() => {})} />}
      </SettingRow>
    })}
    {remove && <Dialog open onOpenChange={open => { if (!open) setRemove(null) }} title={`${t.remove} ${remove}`}
      description={t.keep} closeLabel={t.cancel} footer={<>
        <Button onClick={() => setRemove(null)}>{t.cancel}</Button>
        <Button variant="danger" onClick={() => { setRemove(null); change(() => request('remove', { name: remove })).catch(() => {}) }}>{t.remove}</Button>
      </>} />}
  </>
}
