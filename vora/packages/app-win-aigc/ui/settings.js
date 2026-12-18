// Engine settings dialog: ComfyUI and Tela locations and the assets directory, saved by the App.
import * as React from 'react'
import { Dialog } from 'radix-ui'
import { Button, FieldErrorBubble, IconButton, PanelAlert, usePortalContainer } from './controls.js'
import { CloseIcon } from './icons.js'
import { isAbort } from './model.js'

const h = React.createElement
const { useEffect, useState } = React

const FIELDS = [
  { key: 'comfyuiUrl', label: 'ComfyUI 地址', placeholder: '留空时使用 http://127.0.0.1:8000' },
  { key: 'comfyuiDir', label: 'ComfyUI 安装目录', placeholder: '留空时只连接已运行的 ComfyUI' },
  { key: 'telaBin', label: 'Tela 程序', placeholder: '留空时自动查找 tela.exe' },
  { key: 'telaModelsDir', label: 'H3 模型目录', placeholder: '留空时使用系统变量 TELA_MODELS' },
  { key: 'assetsDir', label: '成品目录' },
]

const EMPTY = Object.fromEntries(FIELDS.map(({ key }) => [key, '']))

export function SettingsDialog({ open, onOpenChange, call, onSaved }) {
  const container = usePortalContainer()
  const [values, setValues] = useState(EMPTY)
  const [defaultAssetsDir, setDefaultAssetsDir] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!open) return undefined
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    call('settings/get', {}, controller.signal)
      .then((res) => {
        setValues({ ...EMPTY, ...res.values })
        setDefaultAssetsDir(res.defaultAssetsDir || '')
      })
      .catch((err) => { if (!isAbort(err)) setError(err) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [open, call])

  async function save(event) {
    event.preventDefault()
    if (saving || loading) return
    setSaving(true)
    setError(null)
    try {
      await call('settings/update', { values })
      onOpenChange(false)
      onSaved?.()
    } catch (err) {
      if (!isAbort(err)) setError(err)
    } finally {
      setSaving(false)
    }
  }

  const fieldError = (key) => (error?.details?.field === key ? error.message : '')
  const formError = error && !FIELDS.some(({ key }) => key === error.details?.field) ? error : null

  return h(Dialog.Root, { open, onOpenChange: (next) => { if (!saving) onOpenChange(next) } },
    h(Dialog.Portal, { container },
      h(Dialog.Overlay, { className: 'wa-dialog-scrim' }),
      h(Dialog.Content, {
        className: 'wa-dialog',
        'aria-describedby': undefined,
        // Start in the first field instead of the close button, whose tooltip would otherwise open with the dialog.
        onOpenAutoFocus: (event) => {
          const field = event.currentTarget.querySelector('input:not(:disabled)')
          if (field) { event.preventDefault(); field.focus() }
        },
      },
        h('form', { className: 'wa-dialog-form', onSubmit: save, noValidate: true },
          h('div', { className: 'wa-dialog-head' },
            h(Dialog.Title, { className: 'wa-dialog-title' }, '引擎设置'),
            h(Dialog.Close, { asChild: true },
              h(IconButton, { label: '关闭', size: 'sm', disabled: saving }, h(CloseIcon, { size: 16 })))),
          h('div', { className: 'wa-dialog-body', 'aria-busy': loading || undefined },
            formError ? h(PanelAlert, { message: formError.message || '保存失败，请稍后重试' }) : null,
            FIELDS.map(({ key, label, placeholder }) => {
              const message = fieldError(key)
              const id = `wa-setting-${key}`
              return h('div', { key, className: 'wa-field wa-setting' },
                h('label', { className: 'wa-field-label', htmlFor: id }, label),
                h('div', { className: 'wa-setting-control' },
                  h('input', {
                    id,
                    className: 'wa-input',
                    value: values[key],
                    placeholder: key === 'assetsDir' && defaultAssetsDir ? `默认：${defaultAssetsDir}` : placeholder,
                    spellCheck: false,
                    autoComplete: 'off',
                    disabled: loading,
                    'aria-invalid': message ? true : undefined,
                    'aria-describedby': message ? `${id}-error` : undefined,
                    onChange: (e) => setValues((prev) => ({ ...prev, [key]: e.target.value })),
                  }),
                  h(FieldErrorBubble, { id: `${id}-error`, message })),
                key === 'assetsDir'
                  ? h('p', { className: 'wa-setting-note' }, '更换时队列须为空，已有成品会迁移到新目录。')
                  : null)
            })),
          h('div', { className: 'wa-dialog-foot' },
            h(Dialog.Close, { asChild: true }, h(Button, { variant: 'quiet', disabled: saving }, '取消')),
            h(Button, { type: 'submit', variant: 'primary', busy: saving, disabled: loading }, '保存'))))))
}
