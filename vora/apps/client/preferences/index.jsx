/** Personal settings and release notes use the independent desktop broker. */
import React, { useEffect, useRef, useState } from 'react'
import { PluginCard, zh, en, SETTINGS_CSS } from 'vora-preferences:controls'
import { ChangelogList, compareVersions, UPDATES_CSS } from 'vora-preferences:changes'
import { version } from '../../../release.json'
import { Button, Dialog } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem } from '../../../packages/ui/settings.jsx'
import { UpdateStatus } from '../updates/index.jsx'
import { About } from './About.jsx'
import './preferences.css'

const labels = {
  zh: {
    ...zh, changes: '更新日志', version: '当前版本',
    fail: '读取设置失败，请重试。', saveFailed: '保存失败。请检查配置是否已更改，重新打开设置后重试。',
    presets: 'Agent 预设', custom: '自定义', active: '新对话默认',
    instruction: '决定新对话里 Agent 的工具和工作方式',
    select: '设为默认', broken: '加载失败', usage: '用法', colon: '：', view: '查看配置', dismiss: '关闭',
    modes: {
      standard: ['标准模式', '处理代码、文件和资料，适合大多数任务。Agent 会按需使用检索、编辑和终端等工具。', '给出项目目录和具体目标，例如整理一份代码修改清单。'],
      ptc: ['PTC 模式', '包含标准模式的所有能力，更适合批量调用工具，并对结果进行筛选、整理、去重、统计或汇总的任务。', '指定数据范围和汇总规则，例如按项目汇总最近一周的任务。'],
      minimal: ['极简模式', 'Agent 使用终端和图片读取工具，并支持上下文压缩，适合测试和对比其基础表现。', '指定临时目录和需要检查的文件，让 Agent 使用终端完成任务。'],
      cordis: ['创造模式', '用对话定制 DSH。让 Agent 编写插件、添加新功能或界面，也能组合工具和提示词，创建自己的模式。', '说明要编写的插件、输入和预期结果，并指定验证方法。'],
    },
  },
  en: {
    ...en, changes: 'Changelog', version: 'Current version',
    fail: 'Could not load settings. Try again.', saveFailed: 'Could not save. Check for changes and reopen settings.',
    presets: 'Agent presets', custom: 'Custom', active: 'New chat default',
    instruction: 'The tools and workflow of the agent in new tasks',
    select: 'Set default', broken: 'Failed to load', usage: 'Usage', colon: ': ', view: 'View configuration', dismiss: 'Close',
    modes: {
      standard: ['Standard', 'Work with code, files and documents using search, editing and terminal tools.', 'Give a project folder and a goal, such as reviewing a code change.'],
      ptc: ['PTC', 'Run batches of tools and filter, deduplicate and summarize their output.', 'Specify a range and a grouping rule for the results.'],
      minimal: ['Minimal', 'Use the terminal, image reader and context compression to test basic behavior.', 'Give the agent files to inspect in a temporary directory.'],
      cordis: ['Creator', 'Build DSH plugins and combine tools and instructions into new modes.', 'Describe the plugin, expected output and how to test it.'],
    },
  },
}

const request = (method, payload = {}) => window.vora.request('preferences/' + method, payload)

function useSummary(method) {
  const [value, setValue] = useState(null)
  const [failed, setFailed] = useState(false)
  const [generation, retry] = useState(0)
  useEffect(() => {
    let live = true
    setFailed(false)
    request(method).then(result => { if (live) setValue(result) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [method, generation])
  return { value, setValue, failed, retry: () => retry(n => n + 1) }
}

function Status({ t, state }) {
  if (state.failed) return <SettingAlert action={<Button size="sm" variant="ghost" onClick={state.retry}>{t.retry}</Button>}>{t.fail}</SettingAlert>
  return !state.value ? <p className="setting-empty" role="status">{t.loading}</p> : null
}

function Presets({ t, notify }) {
  const state = useSummary('presets')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null)
  const rows = state.value?.presets ?? []
  const builtins = Object.keys(t.modes).map(id => rows.find(row => row.id === id)).filter(Boolean)
  const custom = rows.filter(row => !Object.hasOwn(t.modes, row.id))
  async function run(action, failure) {
    setBusy(true)
    try { await action() }
    catch (error) { notify(failure) }
    finally { setBusy(false) }
  }
  const select = id => run(async () => state.setValue(await request('preset/default', { id })), t.saveFailed)
  const view = (id, title) => run(async () => setDialog({ title, text: (await request('preset/read', { id })).content }), t.fail)
  return <SettingGroup title={t.presets} hint={t.instruction}>
    <Status state={state} t={t} />
    {[...builtins, ...custom].map(row => {
      const mode = Object.hasOwn(t.modes, row.id) ? t.modes[row.id] : null
      const [name, description, usage] = mode ?? [row.name || row.id, row.description || row.id]
      return <SettingItem key={row.id} data-preset={row.id} data-active={row.isDefault} name={name} sub={description}
        status={row.broken ? [t.broken, 'error'] : row.isDefault ? [t.active, 'ok'] : mode ? null : [t.custom, 'off']}
        action={!row.isDefault && !row.broken && { label: t.select, disabled: busy, run: () => select(row.id) }}>
        {usage && <p className="pref-preset-text">{t.usage}{t.colon}{usage}</p>}
        {row.broken && <p className="pref-preset-text" data-tone="error">{row.broken}</p>}
        <div><Button size="sm" disabled={busy} onClick={() => view(row.id, name)}>{t.view}</Button></div>
      </SettingItem>
    })}
    {dialog && <Dialog title={dialog.title} closeLabel={t.dismiss} open onOpenChange={open => { if (!open) setDialog(null) }}>
      <pre className="pref-mode-source">{dialog.text}</pre>
    </Dialog>}
  </SettingGroup>
}

/** @returns {React.ReactElement} What the user says of themself, Hub assistant fields, context diagnostics and new-task preset selection. */
export function Personalization({ lang, notify }) {
  const t = labels[lang]
  const state = useSummary('plugins')
  const plugin = state.value?.plugins.find(item => item.id === 'assistant')
  const queue = useRef(Promise.resolve())
  const revision = useRef(null)
  async function rpc(channel, endpoint, payload) {
    if (channel !== '/dsh-assistant' || !['context/preview', 'context/usage'].includes(endpoint)) throw Error(t.fail)
    const response = await request(endpoint, payload)
    if (!response.ok) throw Error(t.fail)
    return response.value
  }
  function save(id, config) {
    const change = queue.current.then(async () => {
      const result = await request('configure', { plugin: id, revision: revision.current ?? plugin.revision, config })
      const saved = result.plugins.find(item => item.id === id)
      if (!saved) throw Error(t.saveFailed)
      revision.current = saved.revision
      state.setValue(result)
      return result
    })
    queue.current = change.catch(() => notify(t.saveFailed))
    return change.catch(() => { throw Error(t.saveFailed) })
  }
  return <div className="dshp-section pref-hub">
    <style>{SETTINGS_CSS}</style>
    <About {...{ lang, notify }} />
    <Status state={state} t={t} />
    {plugin ? <PluginCard plugin={plugin} title={t.assistantRules} t={t} standalone busy
      rpc={rpc} onSave={save} renderSlot={() => null} /> : state.value && <p className="setting-empty">{t.notInstalled}</p>}
    <Presets t={t} notify={notify} />
  </div>
}

/** @returns {React.ReactElement} The update state and published release notes through the running Vora release. */
export function Changes({ lang, notify }) {
  const t = labels[lang]
  const state = useSummary('changes')
  const entries = state.value?.filter(entry => compareVersions(entry.version, version) <= 0)
  return <div className="dshp-section pref-hub">
    <style>{SETTINGS_CSS + UPDATES_CSS}</style>
    <UpdateStatus lang={lang} label={t.version} notify={notify} />
    <Status state={state} t={t} />
    {entries && <section aria-label={t.changes}><ChangelogList entries={entries} /></section>}
  </div>
}
