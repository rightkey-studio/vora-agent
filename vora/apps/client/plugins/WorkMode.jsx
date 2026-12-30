/** The way of working new DeepSeek Harness chats start in: its tools and how it goes about a task. */
import React, { useEffect, useState } from 'react'
import { Button, Select } from '../../../packages/ui/index.jsx'
import { SettingRow } from '../../../packages/ui/settings.jsx'
import { workModes } from '../models/work-modes.mjs'

const labels = {
  zh: {
    title: '工作方式', loading: '正在读取', retry: '重试', broken: name => `${name}（加载失败）`,
    fail: '读取失败，请重试', saveFailed: '没有保存成功，请重试',
  },
  en: {
    title: 'Way of working', loading: 'Loading', retry: 'Retry', broken: name => `${name} (failed to load)`,
    fail: 'Could not load this. Try again', saveFailed: 'Not saved. Try again',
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
  const shown = workModes(rows ?? [], lang), current = shown.find(row => row.isDefault)
  return <SettingRow label={t.title} hint={current?.description} error={current?.broken}>
    <Select id="work-mode" aria-label={t.title} value={current?.id ?? ''} disabled={busy || !rows} placeholder={rows ? undefined : t.loading}
      options={shown.map(row => ({ value: row.id, label: row.broken ? t.broken(row.name) : row.name, disabled: Boolean(row.broken) }))}
      onValueChange={id => id === current?.id ? undefined : select(id)} />
  </SettingRow>
}
