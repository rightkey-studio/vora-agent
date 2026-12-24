/** What the model read for one message the user sent, part by part. Read only. */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { maskText } from '../../../packages/client-api/tool-details.mjs'
import { engineName } from '../../../packages/partners/ui/composer-tools.js'
import { Button, ScrollArea, Segmented, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { contextGroups, contextRows, countText } from './context-rows.mjs'

const copies = {
  zh: {
    groups: { user: '用户档案', partner: '伙伴', project: '项目', tools: '工具与技能', engine: '引擎自带', history: '对话历史', message: '这条消息', after: '这一轮后来读到的' },
    view: '查看方式', byGroup: '分类', byOrder: '顺序', refresh: '刷新', copy: '复制全部', copied: '已复制', copyFailed: '复制失败',
    loading: '正在读取…', failed: '读取失败', retry: '重试', none: '这条消息没有留下上下文记录',
    total: count => `首次请求 ${count} tokens`, about: count => `约 ${count}`, old: '旧版，仍在上下文里', deferred: '按需加载', unread: '首次请求里没有它的说明',
    ownOnly: engine => `${engine} 不提供会话记录，这里只有 Vora 拼进去的部分`,
    lost: engine => `没有找到 ${engine} 的会话记录，这里只有 Vora 拼进去的部分`,
    unrecorded: '这条消息早于上下文记录，Vora 挂载的工具和技能没有列出',
    source: { vora: 'Vora 拼入', engine: '引擎提供' }, length: count => `${count.toLocaleString()} 字符`, cut: count => `只显示前 ${count.toLocaleString()} 字符`,
  },
  en: {
    groups: { user: 'User profile', partner: 'Partner', project: 'Project', tools: 'Tools and skills', engine: 'Engine', history: 'Conversation', message: 'This message', after: 'Read later in the turn' },
    view: 'View', byGroup: 'Groups', byOrder: 'Order', refresh: 'Refresh', copy: 'Copy all', copied: 'Copied', copyFailed: 'Copy failed',
    loading: 'Loading…', failed: 'Could not load', retry: 'Retry', none: 'No context was kept for this message',
    total: count => `First request ${count} tokens`, about: count => `~${count}`, old: 'Outdated, still in the context', deferred: 'On demand', unread: 'Not described in the first request',
    ownOnly: engine => `${engine} does not share its session record. Only what Vora added is shown`,
    lost: engine => `The session record of ${engine} was not found. Only what Vora added is shown`,
    unrecorded: 'This message is older than context records. Tools and skills added by Vora are not listed',
    source: { vora: 'Added by Vora', engine: 'From the engine' }, length: count => `${count.toLocaleString()} characters`, cut: count => `Showing the first ${count.toLocaleString()} characters`,
  },
}
const OPEN = new Set(['user', 'partner', 'project', 'message'])
const VIEWS = ['byGroup', 'byOrder']

function Row({ row, t }) {
  const [open, setOpen] = useState(false)
  const body = 'context-row-' + React.useId()
  const title = <span className="context-name">{row.label}{row.name && <b>{row.name}</b>}</span>
  if (!row.text) return <li className="context-row"><div className="context-head">{title}</div></li>
  return <li className="context-row">
    <button type="button" className="context-head" aria-expanded={open} aria-controls={body} onClick={() => setOpen(!open)}>
      <Icon name="chevronRight" size={14} />{title}
      <span className="context-preview">{open ? '' : maskText(row.preview)}</span>
      <small>{row.deferred ? t.deferred : t.about(countText(row.tokens))}</small>
    </button>
    {open && <div id={body} className="context-body">
      <p>{[t.source[row.source], row.stale && t.old, row.deferred && t.unread, t.length(row.length ?? row.text.length), row.length && t.cut(row.text.length)].filter(Boolean).join(' · ')}</p>
      <pre>{maskText(row.text)}</pre>
    </div>}
  </li>
}

function Group({ group, t }) {
  const [open, setOpen] = useState(OPEN.has(group.id))
  const body = 'context-group-' + React.useId()
  return <section className="context-group">
    <h2><button type="button" aria-expanded={open} aria-controls={body} onClick={() => setOpen(!open)}>
      {t.groups[group.id]}<Icon name="chevronRight" size={12} /><small>{t.about(countText(group.tokens))}</small>
    </button></h2>
    {open && <ul id={body}>{group.rows.map(row => <Row key={row.key} row={row} t={t} />)}</ul>}
  </section>
}

/**
 * @param {object} props The chat, `page.messageId` of the message looked at, visibility, locale and toast helper.
 * @returns {React.ReactElement} The context of that message, by group or in the order it was read.
 */
export function Context({ chatId, page, visible, lang, notify }) {
  const t = copies[lang]
  const [state, setState] = useState({ status: 'loading' })
  const [view, setView] = useState(VIEWS[0])
  const [revision, setRevision] = useState(0)
  const shown = useRef(null)
  const { messageId } = page
  useEffect(() => {
    if (!visible) return
    let live = true
    // Another message's parts are not shown under this one's name; the same message keeps them while it is read again.
    if (shown.current !== messageId) setState({ status: 'loading' })
    window.vora.request('partners/context', { chatId, messageId }).then(data => {
      if (!live) return
      shown.current = messageId
      setState({ status: 'ready', messageId, data })
    }, () => { if (live) setState({ status: 'failed' }) })
    return () => { live = false }
  }, [visible, chatId, messageId, revision])
  const { data } = state
  const rows = useMemo(() => (data ? contextRows(data.rows, lang) : []), [data, lang])
  const engine = data?.engine ? engineName(data.engine) : ''
  async function copy() {
    try {
      await navigator.clipboard.writeText(rows.map(row => `## ${[row.label, row.name].filter(Boolean).join(' ')}\n\n${row.text}`).join('\n\n'))
      notify(t.copied)
    } catch { notify(t.copyFailed) }
  }
  const note = !data ? '' : !data.recorded ? t.unrecorded : data.complete ? '' : (data.readable ? t.lost : t.ownOnly)(engine)
  return <div className="workspace-context">
    <div className="project-line project-picker">
      <span className="project-name">{[engine, data?.model, data?.inputTokens && t.total(countText(data.inputTokens))].filter(Boolean).join(' · ')}</span>
      <Segmented label={t.view} value={view} onValueChange={setView} options={VIEWS.map(value => ({ value, label: t[value] }))} />
      <Tooltip label={t.copy}><Button size="icon" variant="ghost" aria-label={t.copy} disabled={!rows.length} onClick={copy}><Icon name="copy" size={16} /></Button></Tooltip>
      <Tooltip label={t.refresh}><Button size="icon" variant="ghost" aria-label={t.refresh} onClick={() => setRevision(value => value + 1)}><Icon name="refresh" size={16} /></Button></Tooltip>
    </div>
    {state.status === 'loading' ? <div className="workspace-empty" role="status">{t.loading}</div>
      : state.status === 'failed' ? <div className="workspace-empty" role="alert">{t.failed}<Button onClick={() => setRevision(value => value + 1)}>{t.retry}</Button></div>
      : !rows.length ? <div className="workspace-empty">{t.none}</div>
      : <ScrollArea className="context-scroll"><div className="context-list" key={state.messageId}>
        {note && <p className="context-note">{note}</p>}
        {view === 'byGroup' ? contextGroups(rows).map(group => <Group key={group.id} group={group} t={t} />)
          : <ul>{rows.map(row => <Row key={row.key} row={row} t={t} />)}</ul>}
      </div></ScrollArea>}
  </div>
}
