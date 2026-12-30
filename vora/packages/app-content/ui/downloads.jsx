/** Downloads: one press each. The same line of progress and the same words on a card, in the list, in the open work and in the corner. */
import React, { useEffect, useRef, useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon, ArrowDown01Icon, Cancel01Icon, CheckListIcon, Copy01Icon, Delete02Icon, Download04Icon, FilterHorizontalIcon, FolderOpenIcon, Image01Icon, Link01Icon, LinkSquare01Icon, MoreHorizontalIcon, RefreshIcon, Tick02Icon, Video01Icon } from '@hugeicons/core-free-icons'
import { detectLinks } from '../parse-links.mjs'
import { PARSE_PLATFORM_NAMES as PLATFORMS, isKept, isWorking, mediaOf, mediaUrl, progressOf } from '../parse-state.mjs'
import { PLATFORM_MARKS } from './parse-brands.js'
import { clock } from './video-stage.js'
import { Hint } from './tip.js'
import { DownloadTerms } from './terms.jsx'

const icon = (value, size = 16) => <HugeiconsIcon icon={value} size={size} strokeWidth={1.5} aria-hidden />
const APPLE = /mac|iphone|ipad/i.test(window.navigator?.userAgentData?.platform || window.navigator?.platform || '')
export const REVEAL = APPLE ? '在访达中显示' : '在文件夹中显示'
const KINDS = { video: '视频', images: '图文', live: '含实况' }
const editable = target => target?.closest?.('input, textarea, [contenteditable="true"], [role="menu"], [role="dialog"]')

export const IconButton = React.forwardRef(function IconButton({ label, hint = label, side, className = '', children, ...props }, ref) {
  return <Hint label={hint} side={side}><button ref={ref} type="button" className={('org-social-icon ' + className).trim()} aria-label={label} {...props}>{children}</button></Hint>
})

export function PlatformMark({ platform, size = 16 }) {
  return PLATFORM_MARKS[platform] ? <img className="org-parse-mark" src={PLATFORM_MARKS[platform]} alt="" width={size} height={size} draggable={false} /> : null
}

export const recordTitle = record => record.content?.title || record.content?.text?.split('\n')[0]
  || (record.content ? '无标题作品' : isWorking(record) ? '正在读取链接' : record.input.replace(/^https?:\/\//u, ''))
/** What went wrong with a record, in words; nothing while it is under way or all there. */
const problemOf = record => isWorking(record) ? '' : record.gone ? '文件已被移走' : record.problem?.message ?? ''
const needsLogin = record => record.problem?.code === 'tiktok-login'
const kindsOf = record => [record.content?.kind === 'video' ? 'video' : record.content ? 'images' : null, record.content?.hasLive ? 'live' : null].filter(Boolean)

/** A record as the work it holds, for the reader both pages open. `clips` and `lives` name a picture's place in `images`. */
export function workOf(record) {
  const { content } = record, { views, cover, poster } = mediaOf(record)
  const url = index => index >= 0 && index !== undefined ? mediaUrl(record, index) : ''
  const video = views.find(view => view.type === 'video')
  return {
    id: record.id, platform: record.platform, title: content.title || content.text, description: content.text, author: content.author, sourceUrl: content.url,
    publishedAt: content.publishedAt ? content.publishedAt * 1000 : undefined, likeCount: content.likes, collectCount: content.collects, commentCount: content.comments,
    type: content.kind === 'video' ? 'video' : 'images', cover: record.media[cover]?.type === 'image' ? url(cover) : '', video: content.kind === 'video' && video ? url(video.index) : '',
    images: content.kind === 'video' ? [] : views.map(view => view.type === 'image' ? url(view.index) : url(poster)),
    clips: views.map(view => view.type === 'video' ? url(view.index) : ''), lives: views.map(view => url(view.live)),
  }
}

/** The page's own choices live on the store, so the band's tools, the list and the corner read one state. */
export function uiOf(store) {
  store.ui ??= { search: '', searchOpen: false, platforms: new Set(), kinds: new Set(), selecting: false, chosen: new Set(), toast: null, draft: '', fieldError: '' }
  return store.ui
}

export function toast(store, text, action) {
  const ui = uiOf(store)
  clearTimeout(ui.toastTimer)
  const shown = ui.toast = { text, action, key: Date.now() }
  ui.toastTimer = setTimeout(() => { if (ui.toast === shown) { ui.toast = null; store.notify() } }, 5000)
  store.notify()
}

export function Toast({ store }) {
  const ui = uiOf(store)
  if (!ui.toast) return null
  const { action } = ui.toast
  return <div key={ui.toast.key} className="org-parse-toast" role="status"><span>{ui.toast.text}</span>
    {action && <button type="button" className="org-social-quiet" onClick={() => { ui.toast = null; store.notify(); action.run() }}>{action.label}</button>}</div>
}

/** What can be done to a download, the same wherever it is drawn. A refusal is said where the page says everything else. */
export function actionsOf(store) {
  const say = error => toast(store, error.message)
  return {
    again: (id, ask) => void store.act('again', id, ask).catch(say),
    stop: ids => void Promise.all(ids.map(id => store.act('stop', id))).catch(say),
    login: () => void store.loginTikTok().catch(say),
    // Files that were moved meanwhile are told apart by reading the list again.
    show: id => void store.reveal(id).catch(error => { say(error); void store.refresh(true) }),
    remove(ids) {
      const files = ids.some(id => isKept(store.record(id)))
      store.remove(ids)
      toast(store, `已移除 ${ids.length} 条记录` + (files ? '，文件还在' : ''), { label: '撤销', run: () => store.restore() })
    },
    async copy(text, what) {
      try { await navigator.clipboard.writeText(text) } catch { toast(store, '没能写入剪贴板'); return }
      toast(store, '已复制' + what)
    },
  }
}

/** The one progress line. Until the size is known there is only its track. */
export function Line({ record }) {
  const { part, text } = progressOf(record)
  return <i className="org-dl-line" role="progressbar" aria-label={'下载进度，' + text} aria-valuemin={0} aria-valuemax={100} aria-valuenow={part ? Math.round(part * 100) : undefined}><b style={{ transform: `scaleX(${part})` }} /></i>
}

export function Thumb({ record, className = '' }) {
  const [shown, setShown] = useState(false), [failed, setFailed] = useState(false)
  const { cover } = mediaOf(record)
  const src = record.media[cover]?.type === 'image' ? mediaUrl(record, cover) : ''
  useEffect(() => { setShown(false); setFailed(false) }, [src])
  return <span className={'org-parse-thumb ' + className} data-loading={(isWorking(record) && !record.content) || (src && !shown && !failed) || undefined}>
    {src && !failed && <img src={src} alt="" draggable={false} decoding="async" data-shown={shown || undefined} onLoad={() => setShown(true)} onError={() => setFailed(true)} />}</span>
}

function Drop({ trigger, items, align = 'end' }) {
  return <DropdownMenu.Root modal={false}><DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger><DropdownMenu.Portal>
    <DropdownMenu.Content className="org-social-menu org-parse-menu" align={align} sideOffset={6} collisionPadding={12} onCloseAutoFocus={event => event.preventDefault()}>
      {items.filter(Boolean).map((item, at) => item === '-' ? <DropdownMenu.Separator key={at} className="org-social-menu-separator" />
        : <DropdownMenu.Item key={at} className={'org-social-menu-item' + (item.danger ? ' org-social-menu-danger' : '')} onSelect={item.run}>
          {item.icon && icon(item.icon)}<span className="org-social-menu-label">{item.label}</span>{item.note && <span className="org-social-menu-note">{item.note}</span>}
          {item.checked !== undefined && <span className="org-parse-check">{item.checked && icon(Tick02Icon, 14)}</span>}</DropdownMenu.Item>)}
    </DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root>
}

/** The foot of a work's card: how its download goes, what went wrong with it, or what to do next. `sending` is a press that has no record yet. */
export function CardFoot({ name, record, sending, act, onDownload }) {
  if (sending || isWorking(record)) {
    return <div className="org-dl-foot"><span role="status">{sending ? '准备中' : progressOf(record).text}</span>
      {!sending && <Hint label="停止"><button type="button" aria-label={'停止下载 ' + name} onClick={() => act.stop([record.id])}>{icon(Cancel01Icon, 14)}</button></Hint>}
      {!sending && <Line record={record} />}</div>
  }
  if (record && ['failed', 'partial'].includes(record.state) && !record.gone) {
    return <div className="org-dl-foot" data-bad=""><Hint label={problemOf(record)}><span>{icon(Alert02Icon, 14)}{record.state === 'partial' ? problemOf(record) : '下载失败'}</span></Hint>
      <button type="button" className="org-dl-foot-go" onClick={() => act.again(record.id)}>重试</button></div>
  }
  if (isKept(record)) return <Hint label={REVEAL}><button type="button" className="org-social-parse-act org-dl-act-icon" aria-label={REVEAL} onClick={() => act.show(record.id)}>{icon(FolderOpenIcon, 14)}</button></Hint>
  return <button type="button" className="org-social-parse-act" onClick={onDownload}>下载</button>
}

const versionName = (variant, at) => [variant.quality || (variant.height ? Math.min(variant.width, variant.height) + 'p' : '版本 ' + (at + 1)), variant.watermarked ? '带水印' : ''].filter(Boolean).join(' ')

/** What the open work can do, always in one place under its words. */
export function ReaderFoot({ work, record, sending, at, act, onDownload }) {
  if (sending || isWorking(record)) {
    return <footer className="org-dl-reader" data-busy=""><div><span role="status">{sending ? '准备中' : progressOf(record).text}</span>{!sending && <Line record={record} />}</div>
      {!sending && <button type="button" className="org-social-button" onClick={() => act.stop([record.id])}>停止</button>}</footer>
  }
  const kept = isKept(record), problem = record ? problemOf(record) : '', many = work.type === 'video' ? 0 : work.images?.length ?? 0
  const video = kept && record.media.find(media => media.type === 'video' && media.role !== 'live-motion' && media.variants.length > 1)
  return <footer className="org-dl-reader">
    {problem && <p role="alert">{problem}</p>}
    {kept && record.state === 'done' ? <button type="button" className="org-social-button org-social-primary" onClick={() => act.show(record.id)}>{icon(FolderOpenIcon)}{REVEAL}</button>
      : <button type="button" className="org-social-button org-social-primary" onClick={() => record ? needsLogin(record) ? act.login() : act.again(record.id) : onDownload()}>{icon(Download04Icon)}{record ? needsLogin(record) ? '登录' : record.problem ? '重试' : '重新下载' : many ? `下载 ${many} 张` : '下载'}</button>}
    {many > 1 && !record && <button type="button" className="org-social-button" onClick={() => onDownload(at)}>只下载这张</button>}
    {record?.only && !problem && <button type="button" className="org-social-button" onClick={() => act.again(record.id, { all: true })}>下载全部</button>}
    {video && <Drop align="start" trigger={<button type="button" className="org-social-button">{versionName(video.variants[video.default], video.default)}{icon(ArrowDown01Icon, 14)}</button>}
      items={video.variants.map((variant, index) => ({ label: versionName(variant, index), note: variant.size ? (variant.size / 1048576).toFixed(1) + ' MB' : '', checked: index === video.default,
        run: () => { if (index !== video.default) act.again(record.id, { variant: index }) } }))} />}
    <span className="org-social-grow" />
    {(work.description || work.title) && <IconButton label="复制原文" onClick={() => void act.copy(work.description || work.title, '原文')}>{icon(Copy01Icon, 18)}</IconButton>}
  </footer>
}

function matches(record, needle) {
  return [record.content?.title, record.content?.text, record.content?.author, record.input].some(text => typeof text === 'string' && text.toLowerCase().includes(needle))
}

/** What the list shows, in its order: what is under way, then the rest from the latest. */
export function shownRecords(store) {
  const ui = uiOf(store), needle = ui.search.trim().toLowerCase()
  const rows = store.visible.filter(record => (!needle || matches(record, needle))
    && (!ui.platforms.size || ui.platforms.has(record.platform))
    && (!ui.kinds.size || kindsOf(record).some(kind => ui.kinds.has(kind))))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  return [...rows.filter(isWorking), ...rows.filter(record => !isWorking(record))]
}

// Facet counts follow the other active choices (U-112); a facet at zero leaves the menu unless it is chosen.
function FilterMenu({ store }) {
  const ui = uiOf(store), needle = ui.search.trim().toLowerCase()
  const base = store.visible.filter(record => !needle || matches(record, needle))
  const platformCount = id => base.filter(record => record.platform === id && (!ui.kinds.size || kindsOf(record).some(kind => ui.kinds.has(kind)))).length
  const kindCount = id => base.filter(record => kindsOf(record).includes(id) && (!ui.platforms.size || ui.platforms.has(record.platform))).length
  const active = ui.platforms.size + ui.kinds.size
  const toggle = (set, id) => { if (set.has(id)) set.delete(id); else set.add(id); store.notify() }
  const item = (set, id, label, count, mark) => (count > 0 || set.has(id))
    && <DropdownMenu.CheckboxItem key={id} className="org-social-menu-item" checked={set.has(id)} onSelect={event => event.preventDefault()} onCheckedChange={() => toggle(set, id)}>
      {mark}<span className="org-social-menu-label">{label}</span><span className="org-social-menu-note">{count}</span>
      <span className="org-parse-check"><DropdownMenu.ItemIndicator>{icon(Tick02Icon, 14)}</DropdownMenu.ItemIndicator></span></DropdownMenu.CheckboxItem>
  return <DropdownMenu.Root modal={false}>
    <DropdownMenu.Trigger asChild><IconButton label={active ? '筛选，已选 ' + active + ' 项' : '筛选'}>{icon(FilterHorizontalIcon, 18)}{active > 0 && <span className="org-parse-badge" aria-hidden>{active}</span>}</IconButton></DropdownMenu.Trigger>
    <DropdownMenu.Portal><DropdownMenu.Content className="org-social-menu org-parse-menu" align="end" sideOffset={6} collisionPadding={12} onCloseAutoFocus={event => event.preventDefault()}>
      <DropdownMenu.Label className="org-parse-menu-head">平台</DropdownMenu.Label>
      {Object.entries(PLATFORMS).map(([id, label]) => item(ui.platforms, id, label, platformCount(id), <PlatformMark platform={id} />))}
      <DropdownMenu.Separator className="org-social-menu-separator" />
      <DropdownMenu.Label className="org-parse-menu-head">类型</DropdownMenu.Label>
      {Object.entries(KINDS).map(([id, label]) => item(ui.kinds, id, label, kindCount(id), icon(id === 'video' ? Video01Icon : Image01Icon)))}
      {active > 0 && <DropdownMenu.Separator className="org-social-menu-separator" />}
      {active > 0 && <DropdownMenu.Item className="org-social-menu-item" onSelect={() => { ui.platforms.clear(); ui.kinds.clear(); store.notify() }}>清除筛选</DropdownMenu.Item>}
    </DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root>
}

/** The band's tools: search and filter narrow the list, the select switch turns rows into checkboxes. */
export function DownloadTools({ store, SearchBox, searchRef }) {
  const ui = uiOf(store)
  if (!store.visible.length) return null
  return <>
    <SearchBox ref={searchRef} label="搜索下载记录" placeholder="搜索标题、作者、正文或链接" value={ui.search} open={ui.searchOpen}
      onChange={value => { ui.search = value; store.notify() }} onOpenChange={next => { ui.searchOpen = next; if (!next) ui.search = ''; store.notify() }} />
    <FilterMenu store={store} />
    <IconButton label={ui.selecting ? '退出多选' : '多选'} aria-pressed={ui.selecting} onClick={() => { ui.selecting = !ui.selecting; ui.chosen.clear(); store.notify() }}>{icon(CheckListIcon, 18)}</IconButton></>
}

// A field of one line drops the breaks between links pasted together, which would run them into one.
const oneLine = text => text.replace(/\s+/gu, ' ').trim()

/** Paste, return, done. */
function Capsule({ store, field, big }) {
  const ui = uiOf(store), [busy, setBusy] = useState(false), links = detectLinks(ui.draft)
  const counts = Object.entries(links.reduce((all, link) => ({ ...all, [link.platform]: (all[link.platform] ?? 0) + 1 }), {}))
  const write = value => { ui.draft = value; ui.fieldError = ''; store.notify() }
  async function send() {
    if (busy || !ui.draft.trim()) return
    const text = ui.draft
    setBusy(true)
    try {
      const { created, existing } = await store.submit(text)
      if (ui.draft === text) ui.draft = ''
      ui.fieldError = ''
      if (existing.length && !created.length) toast(store, existing.some(id => isWorking(store.record(id))) ? '已经在下载了' : '已经下载过了')
    } catch (error) { ui.fieldError = error.message }
    finally { setBusy(false); store.notify() }
  }
  return <form className="org-dl-capsule" data-big={big || undefined} data-invalid={ui.fieldError ? '' : undefined} onSubmit={event => { event.preventDefault(); void send() }}>
    {counts.length ? <span className="org-dl-found" aria-label="找到的链接">{counts.map(([id, many]) => <span key={id}><PlatformMark platform={id} size={18} />{many > 1 && many}</span>)}</span> : icon(Link01Icon, 18)}
    <input id="parse-input" ref={field} value={ui.draft} aria-label="分享链接" aria-invalid={Boolean(ui.fieldError)} autoComplete="off" spellCheck={false} placeholder="粘贴分享链接，回车下载" onChange={event => write(event.target.value)}
      onPaste={event => {
        const input = event.currentTarget, text = event.clipboardData.getData('text')
        if (!/[\r\n]/u.test(text)) return
        event.preventDefault()
        input.setRangeText(oneLine(text), input.selectionStart, input.selectionEnd, 'end')
        write(input.value)
      }} />
    {ui.draft && <IconButton label="清空" onClick={() => { write(''); field.current?.focus() }}>{icon(Cancel01Icon)}</IconButton>}
    <Hint label={links.length > 1 ? `下载 ${links.length} 个` : '下载'} keys="↵"><button id="parse-submit" type="submit" className="org-dl-send" aria-label="下载" aria-disabled={busy || !ui.draft.trim() || undefined}>{icon(Download04Icon, 18)}</button></Hint>
    {ui.fieldError && <div id="parse-error" className="org-parse-field-error" role="alert">{ui.fieldError}</div>}</form>
}

const timeOf = iso => new Date(iso).toTimeString().slice(0, 5)
function dayOf(iso) {
  const date = new Date(iso), today = new Date(); today.setHours(0, 0, 0, 0)
  const day = new Date(date); day.setHours(0, 0, 0, 0)
  const diff = Math.round((today - day) / 86400000)
  return diff === 0 ? '今天' : diff === 1 ? '昨天' : (date.getFullYear() === today.getFullYear() ? '' : date.getFullYear() + '年') + (date.getMonth() + 1) + '月' + date.getDate() + '日'
}

function Size({ record }) {
  if (record.content?.kind !== 'video') return <span className="org-parse-count">{icon(Image01Icon, 13)}{record.only?.length ?? mediaOf(record).views.length} 张</span>
  const { durationMs } = record.media.find(media => media.type === 'video') ?? {}
  return <span className="org-parse-count">{icon(Video01Icon, 13)}{durationMs ? clock(durationMs / 1000) : '视频'}</span>
}

function Row({ record, store, act, onOpen }) {
  const ui = uiOf(store), busy = isWorking(record), chosen = ui.chosen.has(record.id), problem = problemOf(record), name = recordTitle(record), look = Boolean(record.content)
  const failed = record.state === 'failed', login = failed && needsLogin(record)
  const press = event => {
    if (!ui.selecting) { onOpen(record, event); return }
    if (chosen) ui.chosen.delete(record.id); else ui.chosen.add(record.id)
    store.notify()
  }
  const again = login ? <button type="button" className="org-dock-act" aria-disabled={store.tiktok?.running || undefined} onClick={act.login}>{store.tiktok?.running ? '等待登录' : '登录'}</button>
    : (problem || record.state === 'stopped') && <button type="button" className="org-dock-act" onClick={() => act.again(record.id)}>{record.problem && !record.gone ? '重试' : '重新下载'}</button>
  return <div className="org-parse-row" data-row={record.id} data-state={record.state} data-soft={!failed && problem || record.state === 'stopped' ? '' : undefined}>
    {(look || ui.selecting) && <button type="button" className="org-dl-hit" role={ui.selecting ? 'checkbox' : undefined} aria-checked={ui.selecting ? chosen : undefined} aria-label={(ui.selecting ? '选择 ' : '预览 ') + name} onClick={press} />}
    {ui.selecting && <span className="org-parse-rowcheck" data-on={chosen || undefined} aria-hidden>{icon(Tick02Icon, 12)}</span>}
    <Thumb record={record} />
    <div className="org-parse-text"><div className="org-parse-title">{name}</div>
      <div className="org-parse-meta"><PlatformMark platform={record.platform} size={14} />{problem ? <span className="org-parse-author" data-tone={failed ? 'error' : undefined}>{problem}</span>
        : <><span>{PLATFORMS[record.platform]}</span>{record.content?.author && <span className="org-parse-author">{record.content.author}</span>}</>}</div>
      {busy && <Line record={record} />}</div>
    <div className="org-parse-end">
      {busy ? <><span className="org-dl-says">{progressOf(record).text}</span>{!ui.selecting && <IconButton label="停止" onClick={() => act.stop([record.id])}>{icon(Cancel01Icon)}</IconButton>}</> : <>
        {record.state === 'done' && !problem && <Size record={record} />}
        {record.state === 'stopped' && <span>已停止</span>}
        <time dateTime={record.updatedAt}>{timeOf(record.updatedAt)}</time>
        {!ui.selecting && <>{again}
          {isKept(record) && <IconButton label={REVEAL} onClick={() => act.show(record.id)}>{icon(FolderOpenIcon, 18)}</IconButton>}
          <Drop trigger={<button type="button" className="org-social-icon" aria-label="更多">{icon(MoreHorizontalIcon, 18)}</button>} items={[
            { icon: LinkSquare01Icon, label: '复制链接', run: () => void act.copy(record.content?.url || record.input, '链接') },
            record.content?.text && { icon: Copy01Icon, label: '复制原文', run: () => void act.copy(record.content.text, '原文') },
            !again && { icon: RefreshIcon, label: '重新下载', run: () => act.again(record.id) }, '-',
            { icon: Delete02Icon, label: '移除记录', danger: true, run: () => act.remove([record.id]) }]} /></>}</>}
    </div></div>
}

// The shared highlight slides between rows (U-044) instead of each row lighting up on its own.
export function useSlider(list, row) {
  useEffect(() => {
    const node = list.current
    if (!node) return
    const slider = node.querySelector('.org-dl-slider')
    const leave = () => { slider.style.opacity = '0' }
    const move = event => {
      const over = event.target.closest?.(row)
      if (!over || !node.contains(over)) { leave(); return }
      const first = slider.style.opacity !== '1'
      if (first) slider.style.transition = 'opacity 120ms'
      slider.style.transform = `translateY(${over.offsetTop}px)`; slider.style.height = over.offsetHeight + 'px'; slider.style.opacity = '1'
      if (first) requestAnimationFrame(() => { slider.style.transition = '' })
    }
    node.addEventListener('pointerover', move); node.addEventListener('pointerleave', leave)
    return () => { node.removeEventListener('pointerover', move); node.removeEventListener('pointerleave', leave) }
  })
}

function ModeBar({ store, shown, act }) {
  const ui = uiOf(store), ids = [...ui.chosen].filter(id => store.record(id))
  const leave = () => { ui.selecting = false; ui.chosen.clear(); store.notify() }
  return <div className="org-parse-modebar" role="toolbar" aria-label="选择记录"><b>选择记录</b><span>已选 {ids.length}</span>
    <button type="button" onClick={() => { ui.chosen = new Set(shown.map(record => record.id)); store.notify() }}>全选</button>
    <button type="button" onClick={leave}>取消<kbd>Esc</kbd></button>
    <button type="button" className="org-parse-modego" aria-disabled={!ids.length || undefined} onClick={() => { if (ids.length) { leave(); act.remove(ids) } }}>移除</button></div>
}

/** The page: a capsule, what is on its way, and what arrived. */
export function Downloads({ store, act, active, onOpen, onLink }) {
  const ui = uiOf(store), field = useRef(null), list = useRef(null)
  useSlider(list, '.org-parse-row')
  useEffect(() => { if (active) { store.missed.clear(); store.notify() } }, [active])
  // A copied link pasted anywhere on the page fills the capsule, so it is one paste and one Enter away.
  useEffect(() => {
    if (!active) return
    const paste = event => {
      const text = oneLine(event.clipboardData?.getData('text') ?? '')
      if (editable(event.target) || !text || ui.selecting) return
      event.preventDefault()
      ui.draft = ui.draft.trim() ? ui.draft.trimEnd() + ' ' + text : text; ui.fieldError = ''
      store.notify()
      field.current?.focus()
    }
    const key = event => {
      if (event.key !== 'Escape' || !ui.selecting || event.target.closest?.('[role="dialog"], [role="menu"]')) return
      event.preventDefault()
      ui.selecting = false; ui.chosen.clear(); store.notify()
    }
    window.addEventListener('paste', paste)
    // Captured, so leaving the selection consumes Esc before the window's own listener closes the whole page.
    window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('paste', paste); window.removeEventListener('keydown', key, true) }
  }, [active])
  if (!store.loaded) {
    return <main className="org-social-main org-parse" aria-busy={!store.error || undefined}>{store.error && <section className="org-social-whole"><div className="org-social-whole-inner"><h2>没能读到下载记录</h2><p>{store.error}</p>
      <button type="button" className="org-social-button" onClick={() => void store.refresh()}>重试</button></div></section>}</main>
  }
  if (!store.visible.length) {
    return <main className="org-social-main org-parse"><div className="org-parse-hero"><div className="org-parse-hero-inner"><h2>粘贴链接，直接下载</h2><Capsule store={store} field={field} big />
      <div className="org-parse-platforms">{Object.entries(PLATFORMS).map(([id, name]) => <span key={id}><PlatformMark platform={id} />{name}</span>)}</div>
      <DownloadTerms onOpen={onLink} /></div></div></main>
  }
  const shown = shownRecords(store), busy = shown.filter(isWorking), days = []
  for (const record of shown.filter(record => !isWorking(record))) {
    const name = dayOf(record.updatedAt)
    if (days.at(-1)?.[0] !== name) days.push([name, []])
    days.at(-1)[1].push(record)
  }
  const row = record => <Row key={record.id} {...{ record, store, act, onOpen }} />
  // Selecting takes the capsule's place: pasting has no part in it, and the bar covers nothing.
  return <><div className="org-dl-top"><div className="org-dl-col">{ui.selecting ? <ModeBar {...{ store, shown, act }} /> : <Capsule store={store} field={field} />}
    <DownloadTerms onOpen={onLink} /></div></div>
    <main className="org-social-main org-parse org-dl-scroll"><div className="org-dl-col">
      {store.error && <div className="org-social-feedback" role="alert"><p>{store.error}</p><button type="button" className="org-social-quiet" onClick={() => void store.refresh()}>重试</button></div>}
      <div className="org-parse-list" ref={list} data-selecting={ui.selecting || undefined}><div className="org-dl-slider" aria-hidden />
        {busy.length > 0 && <h3 className="org-parse-day">进行中 {busy.length}{busy.length > 1 && !ui.selecting && <button type="button" className="org-social-quiet" onClick={() => act.stop(busy.map(record => record.id))}>全部停止</button>}</h3>}
        {busy.map(row)}
        {days.map(([name, rows]) => <React.Fragment key={name}><h3 className="org-parse-day">{name}</h3>{rows.map(row)}</React.Fragment>)}
        {!shown.length && <p className="org-social-list-empty">{ui.search.trim() ? `没有找到「${ui.search.trim()}」相关的记录` : '没有符合筛选的记录'}</p>}</div></div></main></>
}
