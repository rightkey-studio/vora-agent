/** Engine run settings, the grouped component inventory and locally installed plugins. */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { PluginCard, SETTINGS_CSS, zh, en } from 'vora-preferences:controls'
import { PLUGIN_GROUPS } from 'vora-plugins:groups'
import { Button, Dialog, Input, Segmented, Select } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem, SettingRow, Switch } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import './plugins.css'

const request = (method, payload = {}) => window.vora.request('plugins/' + method, payload)
const titles = {
  zh: {
    view: '引擎组件视图', run: '运行设置', engine: '组件', install: '安装本地插件', installed: '本地插件', remove: '卸载',
    enabled: '已启用', disabled: '已停用', enable: '启用', disable: '停用', toggle: '启停', cancel: '取消',
    applied: '插件状态已更新', restart: '设置已保存。请退出并重新打开 Vora Agent 使更改生效。',
    keep: '卸载会移除插件代码，已保存的配置和数据会保留。', retry: '重新加载',
    failed: '操作未完成，请重新加载并检查插件状态。', conflict: '插件或设置已发生变化，请重新加载后再修改。',
    ui: '该插件包含旧版客户端界面。请使用适配 Vora 的 Host 包。',
    dependencies: '此插件需要安装依赖或运行安装脚本。请选择独立的 Host 包。',
    version: '插件要求的引擎版本与当前版本不兼容。', platform: '此插件不支持当前系统。',
    manifest: '无法安装。请选择带有有效清单和入口的插件目录。', 'unsafe-files': '插件包含链接、超限文件或不支持的文件。',
    'activation-failed': '插件启动失败，已停用。请检查兼容性或重新安装。',
    'startup-interrupted': '上次启动过程中断，已停用新插件。可重新启用或卸载。',
    apps: '插件应用', extensions: '扩展能力', inactive: '未运行', search: '搜索组件', loading: '正在读取组件…',
    empty: '暂无组件', emptySearch: '没有匹配的组件',
    failedTitle: '启动失败', failedSubtitle: '本次运行中没有启动成功的组件',
    presetTitle: '会话组件', presetSubtitle: '由 Agent 预设决定，每个会话各自加载',
    switcherLabel: '选择要查看的 Agent 预设',
    presetOptionDefault: '{name}（默认）', presetOptionBroken: '{name}（加载失败）',
    globalTitle: '全局组件', globalSubtitle: '所有会话共用，停用后重启生效',
    presetProvidedDetail: '全局已停用，由 Agent 预设按会话提供', enabledIn: '启用于',
    matchesInOtherPresets: '其他预设中还有 {count} 个匹配：',
    restartTag: '重启后生效', conditionalTag: '条件启用', presetEnabledTag: '由预设启用', failedTag: '启动失败',
    moduleLabel: '完整名称', fromPreset: '来自', condition: '禁用条件',
    configuration: '配置状态', runtime: '运行状态', diagnostic: '错误信息',
    metadataError: '包元信息错误：{error}',
    unobserved: '未运行', pending: '等待依赖', loadingPhase: '加载中', active: '运行中', unloading: '卸载中',
    readonly_management: '插件管理所需的核心组件，不可停用。',
    readonly_core: 'Vora 核心运行或安全组件，不可停用。',
    readonly_unaddressable: '该条目不由 Profile 补丁管理，为只读状态。',
  },
  en: {
    view: 'Engine components view', run: 'Run settings', engine: 'Components', install: 'Install local plugin', installed: 'Local plugins', remove: 'Uninstall',
    enabled: 'Enabled', disabled: 'Disabled', enable: 'Enable', disable: 'Disable', toggle: 'Toggle ', cancel: 'Cancel',
    applied: 'Plugin state updated', restart: 'Saved. Quit and reopen Vora Agent to apply the change.',
    keep: 'Uninstalling removes the code and keeps the saved settings and data.', retry: 'Reload',
    failed: 'The operation did not complete. Reload to check the plugin state.', conflict: 'The plugin or settings changed. Reload before editing.',
    ui: 'This plugin includes an older client interface. Choose a Host package adapted for Vora.',
    dependencies: 'This package requires dependencies or installation scripts. Choose a self-contained Host package.',
    version: 'This plugin requires a different engine version.', platform: 'The plugin does not support this platform.',
    manifest: 'Select a plugin directory with a valid manifest and entry point.', 'unsafe-files': 'The package contains links, large files or unsupported files.',
    'activation-failed': 'Startup failed. The plugin is disabled. Check compatibility or reinstall it.',
    'startup-interrupted': 'Startup was interrupted. The new plugin was disabled. Enable it again or uninstall it.',
    apps: 'Plugin apps', extensions: 'Extensions', inactive: 'Inactive', search: 'Search components', loading: 'Loading components…',
    empty: 'No components', emptySearch: 'No matching components',
    failedTitle: 'Failed to start', failedSubtitle: 'Components that did not start in this run',
    presetTitle: 'Session components', presetSubtitle: 'Composed per session by agent presets',
    switcherLabel: 'Choose the agent preset to inspect',
    presetOptionDefault: '{name} (default)', presetOptionBroken: '{name} (failed to load)',
    globalTitle: 'Global components', globalSubtitle: 'Shared by every session. Changes apply after a restart',
    presetProvidedDetail: 'Disabled globally; agent presets provide it per session', enabledIn: 'Enabled in',
    matchesInOtherPresets: '{count} more matches in other presets:',
    restartTag: 'Restart to apply', conditionalTag: 'Conditional', presetEnabledTag: 'Via presets', failedTag: 'Failed',
    moduleLabel: 'Module', fromPreset: 'From', condition: 'Disabled when',
    configuration: 'Configuration', runtime: 'Status', diagnostic: 'Error',
    metadataError: 'Package metadata error: {error}',
    unobserved: 'Not running', pending: 'Waiting for dependencies', loadingPhase: 'Loading', active: 'Running', unloading: 'Unloading',
    readonly_management: 'Required by plugin management and cannot be disabled.',
    readonly_core: 'Required by Vora core runtime or safety controls.',
    readonly_unaddressable: 'Read-only: not addressable through the profile patch.',
  },
}

const presetNames = {
  zh: { standard: '标准', ptc: 'PTC 代码执行', minimal: '精简', cordis: 'Cordis 扩展' },
  en: { standard: 'Standard', ptc: 'PTC', minimal: 'Minimal', cordis: 'Cordis' },
}

const phaseKey = {
  pending: 'pending', loading: 'loadingPhase', active: 'active', failed: 'failedTag', unloading: 'unloading',
}

function resolveText(value, lang) {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object') return ''
  const preferred = lang === 'en' ? [value.en] : [value['zh-CN'], value.zh, value.en]
  return preferred.find(item => typeof item === 'string' && item.length > 0) ?? Object.values(value).find(item => typeof item === 'string') ?? ''
}

function moduleShortName(moduleName = '') {
  const unscoped = moduleName.startsWith('@') ? moduleName.slice(moduleName.indexOf('/') + 1) : moduleName
  return unscoped.replace(/^cordis:/, '').replace(/^cordis-plugin-/, '').replace(/^dsh-(?:host-|client-)?/, '')
}

const entrySubtitle = entryId => entryId.replace(/^include:/, '')
const idAddsToTitle = (entryId, title) => Boolean(entryId) && entrySubtitle(entryId) !== title

function pluginText(row, lang) {
  const rawTitle = row.meta?.title
  const fallback = row.moduleName ? moduleShortName(row.moduleName) : (row.name ?? '')
  return {
    title: typeof rawTitle === 'object' ? (resolveText(rawTitle, lang) || fallback) : (rawTitle ? moduleShortName(rawTitle) : fallback),
    description: row.meta?.description === undefined ? undefined : (resolveText(row.meta.description, lang) || undefined),
  }
}

function matchesQuery(row, normalizedQuery, lang) {
  if (!normalizedQuery) return true
  const { title, description } = pluginText(row, lang)
  return [row.moduleName, row.name, row.entryId, title, description]
    .some(value => typeof value === 'string' && value.toLocaleLowerCase().includes(normalizedQuery))
}

function presetDisplayName(preset, lang) {
  if (preset.name) return preset.name
  const table = lang === 'en' ? presetNames.en : presetNames.zh
  return table[preset.id] ?? preset.id
}

function presetLabel(preset, t, lang) {
  const name = presetDisplayName(preset, lang)
  if (preset.broken !== undefined) return t.presetOptionBroken.replace('{name}', name)
  if (preset.isDefault) return t.presetOptionDefault.replace('{name}', name)
  return name
}

function phaseLabel(phase, t) {
  return !phase ? t.unobserved : (t[phaseKey[phase]] ?? phase)
}

function readOnlyNote(reason, t) {
  if (reason === 'management-required') return t.readonly_management
  if (reason === 'core-required') return t.readonly_core
  if (reason === 'unaddressable') return t.readonly_unaddressable
  return ''
}

/** One component: its name and what it does, a state only when it needs saying, and its details in place. */
function ComponentRow({ rowKey, moduleName, title, description, metadataError, entryId, status, action, ariaLabel, expanded, onToggle, children }) {
  return <SettingItem name={title} sub={description} status={status} action={action} label={ariaLabel}
    open={expanded === rowKey} onOpenChange={() => onToggle(rowKey)}
    data-plugin-entry={entryId ?? undefined} data-plugin-module={moduleName || undefined}>
    {metadataError && <p className="builtin-note" data-tone="error" role="status" data-package-meta-error="">{metadataError}</p>}
    {children}
  </SettingItem>
}

function FoldTitle({ open, controls, count, onClick, children }) {
  return <button type="button" className="builtin-group-toggle" aria-expanded={open} aria-controls={controls} onClick={onClick}>
    <Icon name="chevronDown" size={14} className="builtin-chevron" />{children}<span className="builtin-group-count">{count}</span>
  </button>
}

function CardFacts({ moduleName, moduleLabel, entryId, facts }) {
  return <>
    <dl className="builtin-details">
      {entryId && <div><dt>ID</dt><dd><code data-loader-entry="">{entryId}</code></dd></div>}
      {moduleName && <div><dt>{moduleLabel}</dt><dd><code>{moduleName}</code></dd></div>}
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  </>
}

function BuiltinCatalog({ catalog, lang, t, busy, restartPending, onToggleBuiltin }) {
  const sectionId = useId()
  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState(null)
  const [chosenPreset, setChosenPreset] = useState(null)
  const [presetOpen, setPresetOpen] = useState(null)
  const [globalOpen, setGlobalOpen] = useState(null)

  const normalizedQuery = filter.trim().toLocaleLowerCase()
  const searching = normalizedQuery.length > 0
  const presets = catalog.agentPresets ?? []
  const selected = presets.find(preset => preset.id === chosenPreset) ?? presets.find(preset => preset.isDefault) ?? presets[0]

  const enabledIn = useMemo(() => {
    const found = new Map()
    for (const preset of presets) {
      for (const row of preset.rows ?? []) {
        if (row.enabled !== true) continue
        const groups = found.get(row.moduleName)
        if (!groups) found.set(row.moduleName, [preset])
        else if (!groups.includes(preset)) groups.push(preset)
      }
    }
    return found
  }, [presets])

  const entries = catalog.builtins ?? []
  const failedEntries = []
  const regularEntries = []
  for (const entry of entries) {
    if (entry.fiberPhase === 'failed') failedEntries.push(entry)
    else regularEntries.push(entry)
  }

  const filteredFailed = failedEntries.filter(entry => matchesQuery(entry, normalizedQuery, lang))
  const filteredRegular = regularEntries.filter(entry => matchesQuery(entry, normalizedQuery, lang))
  const selectedRows = selected ? (selected.rows ?? []).filter(row => matchesQuery(row, normalizedQuery, lang)) : []
  const otherPresetMatches = searching
    ? presets.filter(preset => preset !== selected && (preset.rows ?? []).some(row => matchesQuery(row, normalizedQuery, lang)))
    : []
  const otherMatchCount = otherPresetMatches
    .reduce((total, preset) => total + (preset.rows ?? []).filter(row => matchesQuery(row, normalizedQuery, lang)).length, 0)

  const presetEffectiveOpen = searching || (presetOpen ?? true)
  const globalEffectiveOpen = searching || (globalOpen ?? (presets.length === 0))
  const nothingMatches = searching && filteredFailed.length === 0 && filteredRegular.length === 0
    && selectedRows.length === 0 && otherPresetMatches.length === 0

  const toggleRow = key => setExpanded(current => current === key ? null : key)

  function renderPresetRow(preset, row, index) {
    const key = `preset:${preset.id}:${index}`
    const { title, description } = pluginText(row, lang)
    const failed = row.fiberPhase === 'failed'
    const stateText = failed ? t.failedTag
      : row.enabled === true ? t.enabled : row.enabled === false ? t.disabled : t.conditionalTag
    const status = failed ? [stateText, 'error'] : row.enabled === true ? null : [stateText, row.enabled === false ? 'off' : 'warn']
    const aria = idAddsToTitle(row.entryId, title) ? `${title}, ${row.entryId}, ${stateText}` : `${title}, ${stateText}`
    return (
      <ComponentRow
        key={key}
        rowKey={key}
        moduleName={row.moduleName}
        title={title}
        description={description}
        metadataError={row.meta?.error ? t.metadataError.replace('{error}', row.meta.error) : undefined}
        entryId={row.entryId ?? null}
        expanded={expanded}
        onToggle={toggleRow}
        ariaLabel={aria}
        status={status}
      >
        <CardFacts
          moduleName={row.moduleName}
          moduleLabel={t.moduleLabel}
          entryId={row.entryId ?? null}
          facts={[
            [t.fromPreset, presetDisplayName(preset, lang)],
            [t.configuration, stateText],
            ...(row.fiberPhase ? [[t.runtime, phaseLabel(row.fiberPhase, t)]] : []),
            ...(row.condition ? [[t.condition, <code key="cond">{row.condition}</code>]] : []),
          ]}
        />
      </ComponentRow>
    )
  }

  function renderGlobalRow(entry, index, providers) {
    const entryId = entry.entryId ?? null
    const moduleName = entry.moduleName ?? entry.name ?? ''
    const key = entryId ? `global:${entryId}` : `global:${moduleName}:${index}`
    const { title, description } = pluginText(entry, lang)
    const failed = entry.fiberPhase === 'failed'
    const stateText = failed ? t.failedTag
      : providers ? t.presetEnabledTag : (entry.enabled ? t.enabled : t.disabled)
    const aria = idAddsToTitle(entryId, title) ? `${title}, ${entryId}, ${stateText}` : `${title}, ${stateText}`
    const needsRestart = Boolean(entryId && restartPending.has(entryId)) || (!failed && entry.enabled !== Boolean(entry.active))
    const phase = entry.fiberPhase ?? (entry.active ? 'active' : null)
    const facts = providers
      ? [
          [t.configuration, t.presetProvidedDetail],
          [t.enabledIn, providers.map(preset => presetDisplayName(preset, lang)).join(' · ')],
        ]
      : [
          [t.configuration, entry.enabled ? t.enabled : t.disabled],
          ...(entry.enabled || phase ? [[t.runtime, phaseLabel(phase, t)]] : []),
          ...(entry.diagnostic ? [[t.diagnostic, entry.diagnostic]] : []),
        ]
    const roNote = readOnlyNote(entry.readOnlyReason, t)
    const moving = entry.enabled && ['pending', 'loading', 'unloading'].includes(phase)
    const status = failed ? [stateText, 'error'] : needsRestart ? [t.restartTag, 'warn'] : moving ? [phaseLabel(phase, t), 'off'] : providers ? [stateText, 'off'] : null
    const manageable = Boolean(entry.manageable && entryId)
    return (
      <ComponentRow
        key={key}
        rowKey={key}
        moduleName={moduleName}
        title={title}
        description={description}
        metadataError={entry.meta?.error ? t.metadataError.replace('{error}', entry.meta.error) : undefined}
        entryId={entryId}
        expanded={expanded}
        onToggle={toggleRow}
        ariaLabel={aria}
        status={status}
        action={<Switch label={t.toggle + title} checked={entry.enabled} busy={busy} disabled={!manageable}
          reason={manageable ? undefined : roNote || t.readonly_unaddressable} onChange={enabled => onToggleBuiltin(entryId, enabled)} />}
      >
        <CardFacts moduleName={moduleName} moduleLabel={t.moduleLabel} entryId={entryId} facts={facts} />
        {needsRestart && <p role="status" className="builtin-note" data-tone="warn">{t.restart}</p>}
      </ComponentRow>
    )
  }

  return (
    <div className="builtin-catalog">
      <label className="builtin-search">
        <Icon name="search" size={16} />
        <Input type="search" aria-label={t.search} placeholder={t.search} value={filter} onChange={event => setFilter(event.target.value)} />
      </label>

      {entries.length === 0 && presets.length === 0 && <p className="setting-empty">{t.empty}</p>}
      {nothingMatches && <p className="setting-empty">{t.emptySearch}</p>}

      {filteredFailed.length > 0 && (
        <SettingGroup title={t.failedTitle} hint={t.failedSubtitle} data-plugin-scope="failed">
          {filteredFailed.map((entry, index) => renderGlobalRow(entry, index))}
        </SettingGroup>
      )}

      {selected && !nothingMatches && (
        <SettingGroup data-plugin-scope="preset" data-preset-id={selected.id} hint={t.presetSubtitle}
          title={<FoldTitle open={presetEffectiveOpen} controls={`${sectionId}-preset`} count={selectedRows.length}
            onClick={() => setPresetOpen(!presetEffectiveOpen)}>{t.presetTitle}</FoldTitle>}
          action={<Select aria-label={t.switcherLabel} value={selected.id} onValueChange={setChosenPreset}
            options={presets.map(preset => ({ value: preset.id, label: presetLabel(preset, t, lang) }))} />}>
          {presetEffectiveOpen && <div id={`${sectionId}-preset`}>
            {selected.broken && <SettingAlert>{selected.broken}</SettingAlert>}
            {selectedRows.map((row, index) => renderPresetRow(selected, row, index))}
            {otherMatchCount > 0 && <p className="setting-empty">
              {t.matchesInOtherPresets.replace('{count}', String(otherMatchCount))}
              {otherPresetMatches.map(preset => (
                <Button key={preset.id} size="sm" variant="ghost" className="builtin-jump" onClick={() => setChosenPreset(preset.id)}>
                  {presetDisplayName(preset, lang)}
                </Button>
              ))}
            </p>}
          </div>}
        </SettingGroup>
      )}

      {(searching ? filteredRegular : regularEntries).length > 0 && (
        <SettingGroup data-plugin-scope="global" hint={t.globalSubtitle}
          title={<FoldTitle open={globalEffectiveOpen} controls={`${sectionId}-global`} count={filteredRegular.length}
            onClick={() => setGlobalOpen(!globalEffectiveOpen)}>{t.globalTitle}</FoldTitle>}>
          {globalEffectiveOpen && <div id={`${sectionId}-global`}>
            {filteredRegular.map((entry, index) => renderGlobalRow(entry, index, entry.enabled ? undefined : enabledIn.get(entry.moduleName)))}
          </div>}
        </SettingGroup>
      )}
    </div>
  )
}

/** @param {object} props Shared locale and shell refresh callback. */
export function Plugins({ lang, notify, onChange, children }) {
  const t = lang === 'en' ? titles.en : titles.zh
  const [view, setView] = useState('run')
  const [catalog, display] = useState()
  const [busy, setBusy] = useState(false)
  const [error, report] = useState('')
  const [remove, setRemove] = useState()
  const [restartPending, setRestartPending] = useState(() => new Set())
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
      if (result.restart && typeof result.name === 'string') {
        setRestartPending(prev => new Set([...prev, result.name]))
      }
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
  const hasExtensions = placed.length > 0 || (catalog?.extensions?.length ?? 0) > 0
  const loading = !catalog && !error && <p role="status" className="setting-empty">{t.loading}</p>
  const views = [{ value: 'run', label: t.run }, { value: 'components', label: t.engine }, ...(hasExtensions ? [{ value: 'local', label: t.installed }] : [])]
  return <div className="vora-plugins">
    <style>{SETTINGS_CSS}</style>
    <div className="plugin-toolbar">
      <Segmented id="plugins-view" label={t.view} value={view} options={views} onValueChange={setView} />
      {view !== 'run' && <Button id="plugins-install" disabled={busy}
        onClick={() => change(() => window.vora.request('desktop/choosePlugin', {})).catch(() => {})}>{t.install}</Button>}
    </div>
    {error && view !== 'run' && <SettingAlert action={<Button size="sm" variant="ghost" onClick={reload}>{t.retry}</Button>}>{error}</SettingAlert>}
    {view === 'run' && children}
    {view === 'components' && (loading || catalog && <BuiltinCatalog
      catalog={catalog}
      lang={lang}
      t={t}
      busy={busy}
      restartPending={restartPending}
      onToggleBuiltin={(entryId, enabled) => toggle(entryId, enabled).catch(() => {})}
    />)}
    {view === 'local' && catalog && <div className="dshp-section">
      {PLUGIN_GROUPS.map(([id, , belongs]) => {
        const rows = placed.filter(belongs)
        return rows.length > 0 && <SettingGroup key={id} title={t[id]}>
          {rows.map(plugin => <React.Fragment key={plugin.id}>
            <PluginCard plugin={plugin} busy={busy || !plugin.manageable} t={lang === 'en' ? en : zh} rpc={rpc} renderSlot={() => null}
              onToggle={(_id, enabled) => toggle(plugin.package, enabled)} onSave={save} />
            {plugin.active !== plugin.enabled && <p role="status" className="builtin-note" data-tone="warn">{t.restart}</p>}
          </React.Fragment>)}
        </SettingGroup>
      })}
      {catalog.extensions.length > 0 && <SettingGroup title={t.installed}>
        {catalog.extensions.map(row => <SettingRow key={row.name} label={row.name} hint={row.version} error={row.issue && t[row.issue]}>
          {!row.issue && row.active !== row.enabled && <span className="setting-status" data-tone="warn"><i aria-hidden="true" />{t.restartTag}</span>}
          <Button variant="ghost" disabled={busy || row.enabled || row.active} onClick={() => setRemove(row.name)}>{t.remove}</Button>
          {!placed.some(plugin => plugin.package === row.name) && <Switch label={t.toggle + row.name} checked={row.enabled} busy={busy}
            onChange={enabled => toggle(row.name, enabled).catch(() => {})} />}
        </SettingRow>)}
      </SettingGroup>}
    </div>}
    <Dialog open={!!remove} onOpenChange={open => { if (!open) setRemove() }} title={t.remove + ' ' + (remove ?? '')}
      description={t.keep} closeLabel={t.cancel} footer={<>
        <Button onClick={() => setRemove()}>{t.cancel}</Button>
        <Button variant="danger" onClick={() => { setRemove(); change(() => request('remove', { name: remove })).catch(() => {}) }}>{t.remove}</Button>
      </>} />
  </div>
}
