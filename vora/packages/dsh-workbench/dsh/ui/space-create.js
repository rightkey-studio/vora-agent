import * as React from 'react'
import { Dialog } from 'radix-ui'
import { Button, IconButton, usePortalContainer } from './controls.js'
import { CloseIcon } from './icons.js'

const h = React.createElement
const { useId, useState } = React

// The key prefixes every display number (VOR-12) and can never change, so
// the user types it instead of having it derived from the name.
function keyError(error, key) {
  if (error.code === 'conflict') return `${key} 已被其他空间使用`
  return '用 2 到 10 位字母或数字，以字母开头'
}

function CreateSpaceForm({ onCreate, onDone }) {
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [brief, setBrief] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const nameId = useId()
  const keyId = useId()
  const keyNoteId = useId()
  const keyErrorId = useId()
  const briefId = useId()
  const fieldError = error?.details?.field === 'key' ? keyError(error, key.trim()) : null

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onCreate({ name, key, ...(brief.trim() === '' ? {} : { brief }) })
      onDone()
    } catch (failure) {
      setError(failure)
      setBusy(false)
    }
  }

  return h('form', { className: 'wb-dialog-form', onSubmit: submit, noValidate: true },
    h('div', { className: 'wb-dialog-head' },
      h(Dialog.Title, { className: 'wb-dialog-title' }, '新建空间'),
      h(Dialog.Close, { asChild: true }, h(IconButton, { label: '关闭', size: 'sm' }, h(CloseIcon)))),
    h('div', { className: 'wb-field' },
      h('label', { className: 'wb-field-label', htmlFor: nameId }, '名称'),
      h('input', { id: nameId, className: 'wb-input', value: name, maxLength: 100, autoFocus: true, autoComplete: 'off', onChange: (event) => setName(event.target.value) })),
    h('div', { className: 'wb-field' },
      h('label', { className: 'wb-field-label', htmlFor: keyId }, '编号前缀'),
      h('input', {
        id: keyId, className: 'wb-input wb-input-key', value: key, maxLength: 10, autoComplete: 'off', spellCheck: false, placeholder: 'VOR',
        'aria-invalid': fieldError === null ? undefined : true,
        'aria-describedby': fieldError === null ? keyNoteId : `${keyErrorId} ${keyNoteId}`,
        onChange: (event) => {
          setKey(event.target.value.toUpperCase())
          if (fieldError !== null) setError(null)
        },
      }),
      fieldError === null ? null : h('p', { id: keyErrorId, className: 'wb-field-error' }, fieldError),
      h('p', { id: keyNoteId, className: 'wb-field-note' }, `编号形如 ${key.trim() || 'VOR'}-12，建后不能改`)),
    h('div', { className: 'wb-field' },
      h('label', { className: 'wb-field-label', htmlFor: briefId }, '简介', h('span', { className: 'wb-field-optional' }, '可选')),
      h('textarea', { id: briefId, className: 'wb-textarea', value: brief, maxLength: 2000, rows: 3, onChange: (event) => setBrief(event.target.value) })),
    error === null || fieldError !== null ? null : h('p', { className: 'wb-field-error', role: 'alert' }, error.message),
    h('div', { className: 'wb-dialog-actions' },
      h(Dialog.Close, { asChild: true }, h(Button, { variant: 'secondary' }, '取消')),
      h(Button, { type: 'submit', variant: 'primary', busy, disabled: name.trim() === '' || key.trim() === '' }, '创建')))
}

// Like every workbench dialog it never closes on an outside click, so a slip
// cannot discard what is being typed (DESIGN §6.8).
export function CreateSpaceDialog({ open, onOpenChange, onCreate, onCloseAutoFocus }) {
  const container = usePortalContainer()
  return h(Dialog.Root, { open, onOpenChange },
    h(Dialog.Portal, { container },
      h(Dialog.Overlay, { className: 'wb-overlay' }),
      h(Dialog.Content, {
        className: 'wb-dialog',
        'aria-describedby': undefined,
        onInteractOutside: (event) => event.preventDefault(),
        onCloseAutoFocus,
      }, h(CreateSpaceForm, { onCreate, onDone: () => onOpenChange(false) }))))
}
