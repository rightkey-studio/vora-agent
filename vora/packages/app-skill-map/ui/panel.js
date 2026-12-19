// The detail panel: what a skill is for, where it is installed, its marks, updates, relations and copies.
// Installs, removals and updates run at once and offer undo in a toast; nothing here asks for confirmation.
import * as React from 'react'
import { tone } from './engine/core.js'
import { Button, Chip, IconButton } from './controls.js'
import { CheckIcon, CloseIcon, CopyIcon, ChevronDownIcon, SmallCloseIcon } from './icons.js'
import { called, installed } from './model.js'

const h = React.createElement
const { useEffect, useRef, useState } = React

const ours = (c) => (c.update?.kind === 'cli' || c.update?.kind === 'site') && c.update.state === 'behind'
// Skills this map can update itself, and whether the local copy may have been edited since install.
export const upgradable = (list) => list.filter((s) => s.copies.some(ours)).map((s) => ({ s, risky: s.copies.some((c) => ours(c) && c.update.edited !== false) }))
const shellQuote = (p) => (/^[A-Za-z]:[\\/]|\\/.test(p)
  ? (/[\s"'`$&|;<>()]/.test(p) ? `"${p.replaceAll('"', '\\"')}"` : p)
  : p.replace(/[^\p{L}\p{N}_./~@:-]/gu, '\\$&'))
const date = (t) => new Date(t).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })

function CopyButton({ text, label }) {
  const [done, setDone] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => { if (!done) return undefined; const t = setTimeout(() => setDone(false), 1200); return () => clearTimeout(t) }, [done])
  return h(IconButton, {
    label: failed ? '没能写入剪贴板，请手动选中复制' : label, size: 'xs',
    onClick: async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setFailed(false) }
      catch { setFailed(true) } // The clipboard may be refused; the label says so.
    },
  }, done ? h(CheckIcon) : h(CopyIcon))
}

function Command({ text }) {
  return h('div', { className: 'skm-command' }, h('code', null, text), h(CopyButton, { text, label: '复制命令' }))
}

function UpdateText({ copy, onUpgrade, busy }) {
  const u = copy.update
  const changes = [['changed', '改了'], ['added', u.missing ? '多出' : '新增'], ['removed', '删了']].filter(([k]) => u[k]).map(([k, t]) => `${t} ${u[k]} 个文件`).join('、')
  const bad = (text) => h('p', { className: 'skm-bad' }, text)
  if (u.state === 'failed') return bad(`这次没查到：${u.why}`)
  if (u.state === 'gone') return h('p', null, '上游已经没有它了，可能改名、合并或下架。本机这份还能用，但不会再有更新')
  if (u.state === 'ahead') return h('p', null, '上游没有变，本机有改动还没推送')
  if (u.state === 'current') return h('p', null, `已是最新${u.edited ? '，本机有改动还没提交' : ''}`)
  if (ours(copy)) {
    return h(React.Fragment, null,
      u.missing ? bad(`缺 ${u.missing} 个文件：正文里引用了，本机却没有，多半是当初没装全，用到时会出错`) : null,
      h('p', null, `上游${changes}`),
      u.edited !== false ? bad('本机内容和安装时不一样，可能改过，也可能用别的方式更新过。更新后旧版在「最近移除」里，能恢复') : null,
      h(Button, { variant: 'primary', size: 'sm', busy, onClick: onUpgrade }, '更新'))
  }
  const repo = /^[\w.-]+\/[\w.-]+$/.test(copy.git?.remote || '') && u.kind === 'repo' ? copy.git.remote : ''
  const link = repo && u.branch && u.state === 'behind'
    ? `https://github.com/${repo}/commits/${u.branch}/${copy.path.slice(u.top.length + 1).split(/[\\/]/).map(encodeURIComponent).join('/')}` : ''
  return h(React.Fragment, null,
    h('p', null, `上游${changes}`),
    u.pull
      ? h(React.Fragment, null, h('p', null, '更新会拉取整个仓库'), h(Command, { text: `git -C ${shellQuote(u.top)} pull --ff-only` }))
      : h('p', null, `仓库 ${u.top} ${u.edited ? '里这个技能本机也改过' : '有别的改动，或不在主分支上'}，需要自己合并`),
    link ? h('p', null, h('a', { className: 'skm-link', href: link, target: '_blank', rel: 'noreferrer' }, '看上游的提交')) : null)
}

function Updates({ data, skill, place, onUpgrade, busy }) {
  if (!data.checkedAt) return null
  const list = skill.copies.filter((c) => c.update)
  const when = new Date(data.checkedAt).toLocaleString('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  if (!list.length) {
    return h(Section, { title: '更新' }, h('div', { className: 'skm-update' }, h('p', null, skill.orphan || !skill.copies.some((c) => c.git?.remote) ? '没有来源记录，查不了更新' : '上次检查后本机有变化，再检查一次才知道')))
  }
  return h(Section, { title: `更新，${when}检查` }, list.map((c) => h('div', { key: c.path, className: 'skm-update' },
    skill.copies.length > 1 ? h('b', null, place(c)) : null,
    h(UpdateText, { copy: c, onUpgrade, busy }))))
}

function Section({ title, children }) {
  return h('section', { className: 'skm-section' }, h('h3', { className: 'skm-section-title' }, title), children)
}

function Relations({ data, skill, onGo }) {
  const all = data.skills
  const byId = new Map(all.map((s) => [s.id, s]))
  const near = (a) => a.id !== skill.parent && a.parent !== skill.id
  const rows = [
    ['属于', all.filter((a) => a.id === skill.parent)],
    ['下面有', all.filter((a) => a.parent === skill.id)],
    ['它提到', skill.refs.map((id) => byId.get(id)).filter((a) => a && near(a))],
    ['提到它', all.filter((a) => a.refs.includes(skill.id) && near(a))],
  ].filter(([, list]) => list.length)
  return rows.map(([title, list]) => h(Section, { key: title, title }, h('div', { className: 'skm-chips' },
    list.map((a) => h(Chip, { key: a.id, pressed: undefined, onClick: () => onGo(a.id) }, a.name)))))
}

function Note({ skill, onSave }) {
  const [draft, setDraft] = useState(skill.note)
  const timer = useRef(0)
  const saved = useRef(skill.note)
  useEffect(() => { setDraft(skill.note); saved.current = skill.note }, [skill.id, skill.note])
  const save = (value) => {
    clearTimeout(timer.current)
    const note = value.trim()
    if (note === saved.current) return
    saved.current = note
    onSave(note)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return h('textarea', {
    className: 'skm-textarea', rows: 2, maxLength: 500, value: draft, 'aria-label': '这是干什么用的', placeholder: '用自己的话写一句',
    onChange: (e) => { const value = e.target.value; setDraft(value); clearTimeout(timer.current); timer.current = setTimeout(() => save(value), 600) },
    onBlur: () => save(draft),
    onKeyDown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) e.currentTarget.blur() },
  })
}

function FullText({ skill, call }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { setOpen(false); setText(null); setError('') }, [skill.id])
  useEffect(() => {
    if (!open || text !== null) return undefined
    const controller = new AbortController()
    call('skills/text', { path: skill.copies[0].path }, controller.signal)
      .then((value) => setText(value.text), (e) => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [open, text, skill.id])
  return h(React.Fragment, null,
    h('button', { type: 'button', className: 'skm-disclosure', 'aria-expanded': open, onClick: () => setOpen(!open) }, 'SKILL.md 全文', h(ChevronDownIcon, { className: 'skm-chevron' })),
    open ? (error ? h('p', { className: 'skm-bad' }, `打不开全文：${error}`) : h('pre', { className: 'skm-text', 'aria-busy': text === null || undefined }, text ?? '')) : null)
}

function Tags({ all, data, onMark }) {
  const [value, setValue] = useState('')
  const tags = [...new Set(all.flatMap((a) => a.tags))]
  const others = [...new Set(data.skills.flatMap((a) => a.tags))].filter((t) => !tags.includes(t)).slice(0, 8)
  return h('div', { className: 'skm-chips' },
    tags.map((t) => h('button', {
      key: t, type: 'button', className: 'skm-chip skm-tag', 'aria-label': `去掉标签 ${t}`,
      onClick: () => { for (const a of all) if (a.tags.includes(t)) onMark({ tags: a.tags.filter((x) => x !== t) }, [a.id]) },
    }, t, h(SmallCloseIcon))),
    others.map((t) => h(Chip, { key: t, pressed: false, onClick: () => onMark({ addTag: t }) }, t)),
    h('input', {
      className: 'skm-newtag', type: 'text', maxLength: 20, placeholder: '新标签', 'aria-label': '新标签，按回车添加', value,
      onChange: (e) => setValue(e.target.value),
      onKeyDown: (e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && value.trim()) { onMark({ addTag: value }); setValue('') } },
    }))
}

/**
 * @param {object} props
 * @param {object} props.data - the map.
 * @param {object[]} props.all - the selected skills.
 */
export function DetailPanel({ data, all, groupKey, sheet, busy, call, onClose, onSelect, onMark, onAct }) {
  const s = all[0], many = all.length > 1
  const agentName = (id) => data.agents.find((a) => a.id === id)?.name ?? id
  const place = (c) => [...new Set(c.places.map((p) => (p.agent ? agentName(p.agent) : `项目 ${p.project}`)))].join('、')
  const newest = s.copies.reduce((a, b) => (a.mtime > b.mtime ? a : b))
  const same = (k) => (all.every((a) => a[k] === s[k]) ? s[k] : '')
  const up = upgradable(all)
  const upgrade = () => onAct('skills/upgrade', { ids: up.map((x) => x.s.id) }, (r) => (r.n > 1 ? `已更新 ${r.n} 个技能` : '已更新'), `正在更新 ${called(up.map((x) => x.s.name))}`)
  const kinds = (k) => h('div', { className: 'skm-chips' }, data[k + 's'].map((v) => {
    const t = tone(v, k)
    return h(Chip, {
      key: v, pressed: same(k) === v, className: `skm-kind${all.some((a) => !a.confirmed[k]) ? ' is-guess' : ''}`,
      style: { '--skm-tone': t.lit, '--skm-tone-ink': t.ink }, onClick: () => onMark({ [k]: v }),
    }, v)
  }))
  const installedList = all.filter(installed)

  return h('aside', { className: 'skm-detail', 'data-sheet': sheet ? 'true' : 'false', 'aria-label': many ? `已选 ${all.length} 个技能` : `${s.name} 的详情` },
    h('div', { className: 'skm-detail-head' },
      h('h2', { className: 'skm-detail-title' }, many ? `已选 ${all.length} 个技能` : s.name),
      h(IconButton, { label: '关闭', keys: 'Esc', size: 'sm', onClick: onClose }, h(CloseIcon))),
    h('div', { className: 'skm-detail-scroll' },
      many
        ? h(React.Fragment, null,
          h('div', { className: 'skm-chips' }, all.map((a) => h(Chip, { key: a.id, pressed: undefined, className: installed(a) ? '' : 'is-off', onClick: () => onSelect([a.id], { focus: true }) }, a.name))),
          up.length ? h(Section, { title: `${up.length} 个可以在这里更新` },
            up.some((a) => a.risky) ? h('p', { className: 'skm-bad' }, `${up.filter((a) => a.risky).map((a) => a.s.name).join('、')} 的本机内容和安装时不一样，更新后旧版在「最近移除」里`) : null,
            h('div', null, h(Button, { variant: 'primary', size: 'sm', busy, onClick: upgrade }, `更新 ${up.length} 个`))) : null)
        : h(React.Fragment, null,
          h('div', { className: 'skm-status' },
            s.variants > 1 ? h('p', { className: 'skm-bad' }, `${s.copies.length} 份副本里有 ${s.variants} 种内容，最近改过的是 ${place(newest)} 那份`) : null,
            s.orphan ? h('p', { className: 'skm-bad' }, '查不到来源，也没有提交到 git，误删后找不回来') : s.source ? h('p', null, `来自 ${s.source}`) : null,
            h('p', null, s.vora ? 'Vora Agent 能用它' : 'Vora Agent 用不到它')),
          h(Section, { title: '这是干什么用的' }, h(Note, { skill: s, onSave: (note) => onMark({ note }, [s.id]) }))),
      h(Section, { title: '装到' }, h('div', { className: 'skm-chips' }, data.agents.filter((a) => a.here).map((a) => {
        const n = all.filter((x) => x.agents.includes(a.id)).length, on = n === all.length
        return h(Chip, {
          key: a.id, pressed: on, disabled: busy,
          onClick: () => {
            const ids = all.filter((x) => x.agents.includes(a.id) === on).map((x) => x.id)
            const names = all.filter((x) => ids.includes(x.id)).map((x) => x.name)
            onAct('skills/place', { ids, agent: a.id, on: !on }, () => (on ? `已把 ${called(names)} 从 ${a.name} 移除` : `已把 ${called(names)} 装到 ${a.name}`))
          },
        }, a.name, many && n && n < all.length ? h('span', { className: 'skm-chip-count' }, n) : null)
      }))),
      h(Section, { title: '用途' }, kinds('purpose')),
      h(Section, { title: '归属' }, kinds('owner')),
      h(Section, { title: '标签' }, h(Tags, { all, data, onMark })),
      many ? null : h(React.Fragment, null,
        h(Updates, { data, skill: s, place, onUpgrade: upgrade, busy }),
        h(Relations, { data, skill: s, onGo: (id) => onSelect([id], { focus: true }) }),
        h(Section, { title: '在哪里' }, s.copies.map((c) => h('div', { key: c.path, className: 'skm-copy' },
          h('div', { className: 'skm-copy-text' },
            h('b', null, place(c), s.variants > 1 && c === newest ? h('em', null, '最近改过') : null),
            h('p', { className: 'skm-path' }, c.path),
            h('p', null, `${date(c.mtime)}修改，${c.files} 个文件${c.scripts ? `，含 ${c.scripts} 个脚本` : ''}`)),
          h(CopyButton, { text: c.path, label: '复制路径' })))),
        s.description ? h(Section, { title: '原始说明' }, h('p', { className: 'skm-desc' }, s.description)) : null,
        h(FullText, { skill: s, call })),
      installedList.length ? h('div', { className: 'skm-detail-foot' }, h(Button, {
        variant: 'danger', busy,
        onClick: () => {
          const left = installedList.some((a) => a.projects.length)
          onAct('skills/remove', { ids: installedList.map((a) => a.id) }, () => `已卸载 ${called(installedList.map((a) => a.name))}${left ? '，项目里的文件还在' : ''}`)
        },
      }, many ? `卸载 ${installedList.length} 个` : '卸载')) : null))
}
