/** The way of working new DeepSeek Harness chats start in: its tools and how it goes about a task. */
import React, { useEffect, useState } from 'react'
import { Button, Select } from '../../../packages/ui/index.jsx'
import { SettingRow } from '../../../packages/ui/settings.jsx'

const labels = {
  zh: {
    title: '工作方式', loading: '正在读取', retry: '重试', broken: name => `${name}（加载失败）`,
    fail: '读取失败，请重试', saveFailed: '没有保存成功，请重试',
    modes: {
      standard: ['标准模式', '能读写文件、搜索、运行命令，适合大多数任务'],
      ptc: ['PTC 模式', '在标准模式上增加批量处理：写程序调用工具，再筛选、去重、统计'],
      minimal: ['极简模式', '只有终端和看图，适合测试和对比模型的基础表现'],
      cordis: ['创造模式', '用对话定制 DeepSeek Harness：编写插件、增加功能、组合出新的工作方式'],
    },
  },
  en: {
    title: 'Way of working', loading: 'Loading', retry: 'Retry', broken: name => `${name} (failed to load)`,
    fail: 'Could not load this. Try again', saveFailed: 'Not saved. Try again',
    modes: {
      standard: ['Standard', 'Reads and edits files, searches and runs commands. Fits most tasks'],
      ptc: ['PTC', 'Standard plus batch work: writes code that calls tools and sums up'],
      minimal: ['Minimal', 'Only the terminal and pictures, to test and compare a model on its own'],
      cordis: ['Creator', 'Shapes DeepSeek Harness by chatting: plugins, features, new ways of working'],
    },
  },
}
const request = (method, payload = {}) => window.vora.request('preferences/' + method, payload)

/** @param {object} props Shared locale and the window's notification function. */
export function WorkMode({ lang, notify }) {
  const t = labels[lang]
  const [rows, setRows] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const read = () => {
    setFailed(false)
    request('presets').then(({ presets }) => setRows(presets), () => setFailed(true))
  }
  useEffect(read, [])
  async function select(id) {
    setBusy(true)
    try { setRows((await request('preset/default', { id })).presets); return true }
    catch { notify(t.saveFailed); return false }
    finally { setBusy(false) }
  }
  if (failed) return <SettingRow label={t.title} error={t.fail}><Button onClick={read}>{t.retry}</Button></SettingRow>
  const known = Object.keys(t.modes)
  const modeOf = ({ id }) => known.includes(id) ? t.modes[id] : null
  const nameOf = row => modeOf(row)?.[0] ?? (row.name || row.id)
  const rank = ({ id }) => known.includes(id) ? known.indexOf(id) : known.length
  const current = rows?.find(row => row.isDefault)
  return <SettingRow label={t.title} hint={current && (modeOf(current)?.[1] ?? current.description)} error={current?.broken}>
    <Select id="work-mode" aria-label={t.title} value={current?.id ?? ''} disabled={busy || !rows} placeholder={rows ? undefined : t.loading}
      options={(rows ?? []).toSorted((a, b) => rank(a) - rank(b)).map(row => ({ value: row.id, label: row.broken ? t.broken(nameOf(row)) : nameOf(row), disabled: Boolean(row.broken) }))}
      onValueChange={id => id === current?.id ? undefined : select(id)} />
  </SettingRow>
}
