// The install dialog: a source, then the skills in it, then where to install. With no source yet it lists the
// recently removed skills, which can be restored.
import * as React from 'react'
import { Dialog } from 'radix-ui'
import { Button, Chip, IconButton, usePortalContainer } from './controls.js'
import { CheckIcon, CloseIcon } from './icons.js'
import { called, installed } from './model.js'

const h = React.createElement
const { useEffect, useRef, useState } = React

const when = (t) => {
  const d = new Date(t), today = d.toDateString() === new Date().toDateString()
  return d.toLocaleString('zh-CN', today ? { hour: '2-digit', minute: '2-digit' } : { month: 'long', day: 'numeric' })
}

export function InstallDialog({ open, onOpenChange, data, call, agents, onAgents, onDone }) {
  const container = usePortalContainer()
  const [source, setSource] = useState('')
  const [got, setGot] = useState(null)
  const [chosen, setChosen] = useState(() => new Set())
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [bin, setBin] = useState([])
  const [progress, setProgress] = useState(null)
  const input = useRef(null)
  const has = (name) => data.skills.some((s) => s.name === name && installed(s))

  useEffect(() => {
    if (!open) return undefined
    setSource(''); setGot(null); setChosen(new Set()); setError(''); setBusy('')
    const controller = new AbortController()
    call('trash/list', undefined, controller.signal).then(setBin, (e) => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [open])

  // Downloads report how many files are in; a failed poll only leaves the count where it was.
  useEffect(() => {
    if (busy !== 'install') { setProgress(null); return undefined }
    const timer = setInterval(() => { call('progress/get').then(setProgress, () => {}) }, 500)
    return () => clearInterval(timer)
  }, [busy])

  async function run(kind, work) {
    if (busy) return
    setBusy(kind); setError('')
    try { await work() } catch (e) { setError(e.message) } finally { setBusy('') }
  }
  function probe(event) {
    event.preventDefault()
    const asked = source.trim()
    if (!asked) return input.current?.focus()
    setGot(null)
    run('probe', async () => {
      const r = await call('source/probe', { source: asked })
      setGot(r)
      const free = r.found.filter((f) => !has(f.name))
      setChosen(new Set(free.length === 1 || /--skill|\s-s\s|@/.test(asked) ? free.map((f) => f.name) : []))
    })
  }
  const free = got?.found.filter((f) => !has(f.name)) ?? []
  const targets = data.agents.filter((a) => a.id !== 'agents' && a.here)
  const toggle = (set, value) => { const next = new Set(set); if (next.has(value)) next.delete(value); else next.add(value); return next }

  function install() {
    run('install', async () => {
      const names = [...chosen]
      const result = await call('skills/install', { id: got.id, names, agents: targets.filter((a) => agents.includes(a.id)).map((a) => a.id) })
      onOpenChange(false)
      onDone(result.map, names, `已安装 ${called(names)}`)
    })
  }
  function restore(item) {
    run('restore', async () => {
      const result = await call('trash/restore', { id: item.id })
      setBin(await call('trash/list'))
      onDone(result.map, [], `已恢复 ${item.title}`)
    })
  }

  return h(Dialog.Root, { open, onOpenChange: (next) => { if (!busy || next) onOpenChange(next) } },
    h(Dialog.Portal, { container },
      h(Dialog.Overlay, { className: 'skm-overlay' }),
      h(Dialog.Content, {
        className: 'skm-dialog skm-install',
        'aria-describedby': undefined,
        onPointerDownOutside: (e) => e.preventDefault(),
        onInteractOutside: (e) => e.preventDefault(),
        onOpenAutoFocus: (e) => { e.preventDefault(); input.current?.focus() },
      },
      h('div', { className: 'skm-dialog-head' },
        h(Dialog.Title, { className: 'skm-dialog-title' }, '安装技能'),
        h(Dialog.Close, { asChild: true }, h(IconButton, { label: '关闭', keys: 'Esc', size: 'sm' }, h(CloseIcon)))),
      h('form', { className: 'skm-source', onSubmit: probe },
        h('input', {
          ref: input, className: 'skm-input', type: 'text', autoComplete: 'off', spellCheck: false, maxLength: 2000, value: source,
          'aria-label': '来源', placeholder: 'owner/repo、链接，或整条 npx skills add 命令',
          onChange: (e) => { setSource(e.target.value); if (got || error) { setGot(null); setError(''); setChosen(new Set()) } },
        }),
        h(Button, { type: 'submit', variant: 'secondary', busy: busy === 'probe', disabled: !!busy && busy !== 'probe' }, '查找')),
      error ? h('p', { className: 'skm-bad', role: 'alert' }, error) : null,
      got ? h(React.Fragment, null,
        h('div', { className: 'skm-found-head' },
          h('span', null, `${got.from} 里有 ${got.found.length} 个技能`),
          free.length > 1 ? h(Button, { variant: 'quiet', size: 'sm', onClick: () => setChosen(new Set(chosen.size === free.length ? [] : free.map((f) => f.name))) }, chosen.size === free.length ? '全不选' : '全选') : null),
        h('div', { className: 'skm-found', role: 'group', 'aria-label': '要安装的技能' }, got.found.map((f) => {
          const done = has(f.name), on = chosen.has(f.name)
          return h('button', {
            key: f.name, type: 'button', className: 'skm-found-item', 'aria-pressed': on, disabled: done || !!busy,
            onClick: () => setChosen(toggle(chosen, f.name)),
          },
          h('i', { className: 'skm-found-check' }, on ? h(CheckIcon) : null),
          h('b', null, f.name),
          h('em', null, done ? '已安装' : `${f.files} 个文件${f.scripts ? `，含 ${f.scripts} 个脚本` : ''}`),
          h('small', null, f.description || '没有说明'))
        })),
        h('div', { className: 'skm-install-foot' },
          h('div', { className: 'skm-chips', role: 'group', 'aria-label': '装到' }, targets.map((a) => h(Chip, {
            key: a.id, pressed: agents.includes(a.id), disabled: !!busy,
            onClick: () => onAgents(agents.includes(a.id) ? agents.filter((x) => x !== a.id) : [...agents, a.id]),
          }, a.name))),
          // With several files the label counts them instead of spinning; the run guard ignores repeated clicks.
          h(Button, { variant: 'primary', busy: busy === 'install' && !(progress?.total > 1), disabled: !chosen.size || (!!busy && busy !== 'install'), onClick: install },
            busy === 'install' && progress?.total > 1 ? `正在下载 ${progress.done} / ${progress.total}` : `安装${chosen.size > 1 ? ` ${chosen.size} 个` : ''}`)),
        h('p', { className: 'skm-hint' }, '文件放在通用目录，选中的 Agent 各建一个链接'))
        : bin.length ? h(React.Fragment, null,
          h('h3', { className: 'skm-section-title' }, '最近移除'),
          h('div', { className: 'skm-bin' }, bin.map((item) => h('div', { key: item.id, className: 'skm-bin-row' },
            h('b', null, item.title), h('small', null, when(item.at)),
            h(Button, { variant: 'quiet', size: 'sm', disabled: !!busy, onClick: () => restore(item) }, '恢复'))))) : null)))
}
