// In-page settings dialog: project directories to scan and GitHub orgs counted as own.
import * as React from 'react'
import { Dialog } from 'radix-ui'
import { Button, IconButton, usePortalContainer } from './controls.js'
import { CloseIcon } from './icons.js'

const h = React.createElement
const { useEffect, useState } = React

const EMPTY = { projectRoots: '', ownOrgs: '' }

export function SettingsDialog({ open, onOpenChange, call, onSaved }) {
  const container = usePortalContainer()
  const [values, setValues] = useState(EMPTY)
  const [defaults, setDefaults] = useState({ projectRoots: '~/github', ownOrgs: '' })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return undefined
    const controller = new AbortController()
    setLoading(true)
    setError('')
    call('settings/get', {}, controller.signal)
      .then((res) => {
        setValues({ ...EMPTY, ...res.values })
        if (res.defaults) setDefaults(res.defaults)
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message || '无法读取设置')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [open, call])

  async function save(event) {
    event.preventDefault()
    if (saving || loading) return
    setSaving(true)
    setError('')
    try {
      const res = await call('settings/update', { values })
      onOpenChange(false)
      onSaved?.(res)
    } catch (err) {
      setError(err.message || '保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  return h(Dialog.Root, { open, onOpenChange: (next) => { if (!saving) onOpenChange(next) } },
    h(Dialog.Portal, { container },
      h(Dialog.Overlay, { className: 'skm-overlay' }),
      h(Dialog.Content, {
        className: 'skm-dialog',
        'aria-describedby': undefined,
        onPointerDownOutside: (e) => e.preventDefault(),
        onInteractOutside: (e) => e.preventDefault(),
        onOpenAutoFocus: (event) => {
          const field = event.currentTarget.querySelector('input:not(:disabled)')
          if (field) { event.preventDefault(); field.focus() }
        },
      },
      h('form', { className: 'skm-settings-form', onSubmit: save, noValidate: true },
        h('div', { className: 'skm-dialog-head' },
          h(Dialog.Title, { className: 'skm-dialog-title' }, '技能地图设置'),
          h(Dialog.Close, { asChild: true },
            h(IconButton, { label: '关闭', size: 'sm', disabled: saving }, h(CloseIcon)))),
        error ? h('p', { className: 'skm-bad', role: 'alert' }, error) : null,
        h('div', { className: 'skm-section', 'aria-busy': loading || undefined },
          h('label', { className: 'skm-section-title', htmlFor: 'skm-setting-roots' }, '项目目录'),
          h('input', {
            id: 'skm-setting-roots',
            className: 'skm-input',
            value: values.projectRoots,
            placeholder: defaults.projectRoots || '~/github',
            spellCheck: false,
            autoComplete: 'off',
            disabled: loading || saving,
            onChange: (e) => setValues((prev) => ({ ...prev, projectRoots: e.target.value })),
          }),
          h('p', { className: 'skm-hint' }, '在这些目录的项目里找技能，多个用英文分号、冒号或换行分隔。')),
        h('div', { className: 'skm-section', 'aria-busy': loading || undefined },
          h('label', { className: 'skm-section-title', htmlFor: 'skm-setting-orgs' }, '自己的 GitHub 组织'),
          h('input', {
            id: 'skm-setting-orgs',
            className: 'skm-input',
            value: values.ownOrgs,
            placeholder: '例如：my-org, my-handle',
            spellCheck: false,
            autoComplete: 'off',
            disabled: loading || saving,
            onChange: (e) => setValues((prev) => ({ ...prev, ownOrgs: e.target.value })),
          }),
          h('p', { className: 'skm-hint' }, '这些组织或账号仓库里的技能算作自研，多个用英文逗号分隔。')),
        h('div', { className: 'skm-settings-foot' },
          h(Dialog.Close, { asChild: true }, h(Button, { variant: 'quiet', disabled: saving }, '取消')),
          h(Button, { type: 'submit', variant: 'primary', busy: saving, disabled: loading }, '保存'))))))
}
