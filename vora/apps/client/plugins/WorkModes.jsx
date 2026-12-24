/** The ways of working a DSH chat can start in: its tools and how it goes about a task. */
import React, { useEffect, useState } from 'react'
import { Button, Dialog } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem } from '../../../packages/ui/settings.jsx'

const labels = {
  zh: {
    title: '工作方式', hint: '决定新对话里能用哪些工具、怎么做事，每位伙伴可以在伙伴设置里另选', custom: '自定义', active: '默认', select: '设为默认',
    broken: '加载失败', usage: '用法：', view: '查看配置', dismiss: '关闭', loading: '正在加载', retry: '重试',
    fail: '读取失败，请重试', saveFailed: '没有保存成功，请重试',
    modes: {
      standard: ['标准模式', '能读写文件、搜索、运行命令，适合大多数任务', '给出项目目录和具体目标，例如整理一份代码修改清单。'],
      ptc: ['PTC 模式', '在标准模式上增加批量处理：写程序调用工具，再筛选、去重、统计', '指定数据范围和汇总规则，例如按项目汇总最近一周的任务。'],
      minimal: ['极简模式', '只有终端和看图，适合测试和对比模型的基础表现', '指定临时目录和需要检查的文件，让它用终端完成任务。'],
      cordis: ['创造模式', '用对话定制 DSH：编写插件、增加功能、组合出新的工作方式', '说明要编写的插件、输入和预期结果，并指定验证方法。'],
    },
  },
  en: {
    title: 'Way of working', hint: 'The tools a new chat has and how it goes about a task. Each partner can choose its own in partner settings', custom: 'Custom', active: 'Default', select: 'Set default',
    broken: 'Failed to load', usage: 'Usage: ', view: 'View configuration', dismiss: 'Close', loading: 'Loading', retry: 'Retry',
    fail: 'Could not load this. Try again', saveFailed: 'Not saved. Try again',
    modes: {
      standard: ['Standard', 'Reads and edits files, searches and runs commands. Fits most tasks', 'Give a project folder and a goal, such as reviewing a code change.'],
      ptc: ['PTC', 'Standard plus batch work: writes code that calls tools and sums up', 'Specify a range and a grouping rule for the results.'],
      minimal: ['Minimal', 'Only the terminal and pictures, to test and compare a model on its own', 'Name a temporary directory and the files to inspect.'],
      cordis: ['Creator', 'Shapes DSH by chatting: plugins, features, new ways of working', 'Describe the plugin, expected output and how to test it.'],
    },
  },
}
const request = (method, payload = {}) => window.vora.request('preferences/' + method, payload)
const modeOf = ({ id }, lang) => { const { modes } = labels[lang]; return Object.hasOwn(modes, id) ? modes[id] : null }

/** @returns {string} The name one way of working goes by on every page. */
export const workModeName = (preset, lang) => modeOf(preset, lang)?.[0] ?? (preset.name || preset.id)

/** @param {object} props Shared locale and the window's notification function. */
export function WorkModes({ lang, notify }) {
  const t = labels[lang]
  const [rows, setRows] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [source, setSource] = useState(null)
  const read = () => {
    setFailed(false)
    request('presets').then(({ presets }) => setRows(presets), () => setFailed(true))
  }
  useEffect(read, [])
  async function run(action, failure) {
    setBusy(true)
    try { await action() }
    catch { notify(failure) }
    finally { setBusy(false) }
  }
  const select = id => run(async () => setRows((await request('preset/default', { id })).presets), t.saveFailed)
  const view = row => run(async () => setSource({ title: workModeName(row, lang), text: (await request('preset/read', { id: row.id })).content }), t.fail)
  const order = Object.keys(t.modes)
  const rank = ({ id }) => order.includes(id) ? order.indexOf(id) : order.length
  return <SettingGroup title={t.title} hint={t.hint}>
    {failed ? <SettingAlert action={<Button size="sm" variant="ghost" onClick={read}>{t.retry}</Button>}>{t.fail}</SettingAlert>
      : !rows && <p className="setting-empty" role="status">{t.loading}</p>}
    {rows?.toSorted((a, b) => rank(a) - rank(b)).map(row => {
      const [, description, usage] = modeOf(row, lang) ?? [null, row.description || row.id]
      return <SettingItem key={row.id} data-preset={row.id} data-active={row.isDefault} name={workModeName(row, lang)} sub={description}
        status={row.broken ? [t.broken, 'error'] : row.isDefault ? [t.active, 'ok'] : usage ? null : [t.custom, 'off']}
        action={!row.isDefault && !row.broken && { label: t.select, disabled: busy, run: () => select(row.id) }}>
        {usage && <p className="work-mode-text">{t.usage}{usage}</p>}
        {row.broken && <p className="work-mode-text" data-tone="error">{row.broken}</p>}
        <div><Button size="sm" disabled={busy} onClick={() => view(row)}>{t.view}</Button></div>
      </SettingItem>
    })}
    {source && <Dialog title={source.title} closeLabel={t.dismiss} open onOpenChange={open => { if (!open) setSource(null) }}>
      <pre className="work-mode-source">{source.text}</pre>
    </Dialog>}
  </SettingGroup>
}
