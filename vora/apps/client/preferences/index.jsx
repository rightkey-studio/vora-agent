/** Personal settings and release notes use the independent desktop broker. */
import React, { useEffect, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { BookOpen01Icon } from '@hugeicons/core-free-icons'
import { PluginCard, zh, en, SETTINGS_CSS } from 'vora-preferences:controls'
import { ChangelogList, compareVersions, UPDATES_CSS } from 'vora-preferences:changes'
import { version } from '../../../release.json'
import { Button, Dialog } from '../../../packages/ui/index.jsx'
import { UpdateStatus } from '../updates/index.jsx'
import './preferences.css'

const labels = {
  zh: {
    ...zh, heading: '个人助理', core: '核心组件，启动 Vora Agent 时需要使用。', changes: '更新日志', version: '当前版本',
    fail: '读取设置失败，请重试。', saveFailed: '保存失败。请检查配置是否已更改，重新打开设置后重试。',
    presets: 'Agent 预设', builtin: '内置', custom: '自定义', active: '新任务默认', selected: '已更新新任务的默认预设',
    instruction: '选择 Agent 的工具和工作方式。日常任务用「标准模式」，扩展 DSH 的能力用「创造模式」。',
    select: '设为新任务默认', details: '模式说明', usage: '如何使用', view: '查看配置', dismiss: '关闭',
    modes: {
      standard: ['标准模式', '处理代码、文件和资料，适合大多数任务。Agent 会按需使用检索、编辑和终端等工具。', '给出项目目录和具体目标，例如整理一份代码修改清单。'],
      ptc: ['PTC 模式', '包含标准模式的所有能力，更适合批量调用工具，并对结果进行筛选、整理、去重、统计或汇总的任务。', '指定数据范围和汇总规则，例如按项目汇总最近一周的任务。'],
      minimal: ['极简模式', 'Agent 使用终端和图片读取工具，并支持上下文压缩，适合测试和对比其基础表现。', '指定临时目录和需要检查的文件，让 Agent 使用终端完成任务。'],
      cordis: ['创造模式', '用对话定制 DSH。让 Agent 编写插件、添加新功能或界面，也能组合工具和提示词，创建自己的模式。', '说明要编写的插件、输入和预期结果，并指定验证方法。'],
    },
  },
  en: {
    ...en, heading: 'Personal assistant', core: 'Core component required to start Vora Agent.', changes: 'Changelog', version: 'Current version',
    fail: 'Could not load settings. Try again.', saveFailed: 'Could not save. Check for changes and reopen settings.',
    presets: 'Agent presets', builtin: 'Built-in', custom: 'Custom', active: 'New task default', selected: 'New task default updated',
    instruction: 'Choose the tools and workflow for new tasks. Use Standard for everyday tasks and Creator for extending DSH.',
    select: 'Set as new task default', details: 'About this mode', usage: 'How to use', view: 'View configuration', dismiss: 'Close',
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
  if (state.failed) return <div role="alert" className="dshp-alert">{t.fail} <Button size="sm" onClick={state.retry}>{t.retry}</Button></div>
  return !state.value ? <p className="dshp-note" role="status">{t.loading}</p> : null
}

function Presets({ t, notify }) {
  const state = useSummary('presets')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null)
  const rows = state.value?.presets ?? []
  const builtins = Object.keys(t.modes).map(id => rows.find(row => row.id === id)).filter(Boolean)
  const custom = rows.filter(row => !Object.hasOwn(t.modes, row.id))
  async function act(id, read, name) {
    setBusy(true)
    try {
      if (read) setDialog({ title: name, text: (await request('preset/read', { id })).content, code: true })
      else {
        state.setValue(await request('preset/default', { id }))
        notify(t.selected)
      }
    } catch (error) {
      notify(read ? t.fail : t.saveFailed)
    } finally { setBusy(false) }
  }
  return <section className="pref-presets">
    <h2 className="dshp-heading">{t.presets}</h2>
    <p>{t.instruction}</p>
    <Status state={state} t={t} />
    {[[t.builtin, builtins], [t.custom, custom]].map(([title, group]) => group.length > 0 && <React.Fragment key={title}>
      <h3>{title}</h3>
      <ul>{group.map(row => {
        const mode = Object.hasOwn(t.modes, row.id) ? t.modes[row.id] : null
        const [name, description, usage] = mode ?? [row.name || row.id, row.description || row.id]
        return <li key={row.id} data-preset={row.id} data-active={row.isDefault}>
          <button type="button" aria-label={(row.isDefault ? t.active : t.select) + ' · ' + name}
            disabled={!!row.broken || busy || row.isDefault} className="pref-mode" onClick={() => act(row.id, false, name)}>
            <span><strong>{name}</strong><b>{row.isDefault ? t.active : title}</b><code>{row.id}</code></span>
            <span>{row.broken || description}</span>
          </button>
          <footer>
            <button type="button" onClick={() => setDialog({ title: name, text: description })}>{t.details}</button>
            {usage && <button type="button" onClick={() => setDialog({ title: name, text: usage })}>{t.usage}</button>}
            <button type="button" disabled={busy} aria-label={t.view + ' · ' + name} onClick={() => act(row.id, true, name)}>
              <HugeiconsIcon icon={BookOpen01Icon} size={16} aria-hidden="true" />
            </button>
          </footer>
        </li>
      })}</ul>
    </React.Fragment>)}
    {dialog && <Dialog title={dialog.title} closeLabel={t.dismiss} open onOpenChange={open => { if (!open) setDialog(null) }}>
      {dialog.code ? <pre className="pref-mode-source">{dialog.text}</pre> : <p>{dialog.text}</p>}
    </Dialog>}
  </section>
}

/** @returns {React.ReactElement} Hub assistant fields, context diagnostics and new-task preset selection. */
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
  return <div className="dshp-section">
    <style>{SETTINGS_CSS}</style>
    <h2 className="dshp-heading">{t.heading}</h2>
    <Status state={state} t={t} />
    {plugin ? <PluginCard plugin={plugin} title={t.assistantRules} hint={t.core} t={t} standalone busy
      rpc={rpc} onSave={save} renderSlot={() => null} /> : state.value && <p>{t.notInstalled}</p>}
    <Presets t={t} notify={notify} />
  </div>
}

/** @returns {React.ReactElement} The update state and published release notes through the running Vora release. */
export function Changes({ lang, notify }) {
  const t = labels[lang]
  const state = useSummary('changes')
  const entries = state.value?.filter(entry => compareVersions(entry.version, version) <= 0)
  return <div className="dshp-section">
    <style>{SETTINGS_CSS + UPDATES_CSS}</style>
    <h2 className="dshp-heading">{t.changes}</h2>
    <UpdateStatus lang={lang} label={t.version} notify={notify} />
    <Status state={state} t={t} />
    <div className="dshp-update-items" />
    {entries && <section aria-label={t.changes}><ChangelogList entries={entries} /></section>}
  </div>
}
