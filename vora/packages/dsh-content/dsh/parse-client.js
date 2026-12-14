import * as React from 'react'
import { Dialog, DropdownMenu, Tooltip } from 'radix-ui'
import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, CheckListIcon, Copy01Icon, Delete02Icon, Download04Icon, FolderOpenIcon, FilterHorizontalIcon, Image01Icon, LinkSquare01Icon, MoreHorizontalIcon, RefreshIcon, StopIcon, Tick02Icon, Video01Icon } from '@hugeicons/core-free-icons'
import { PLATFORM_MARKS } from './parse-brands.js'
import { countsOf, mediaOf, mediaUrl } from './parse-state.js'
import { clock as duration, VideoStage } from './video-stage.js'

const h = React.createElement
const { useEffect, useLayoutEffect, useRef, useState } = React
const icon = (value, size = 16) => h(HugeiconsIcon, { icon: value, size, strokeWidth: 1.5, 'aria-hidden': true })
export const PARSE_PLATFORMS = { douyin: '抖音', xiaohongshu: '小红书', bilibili: '哔哩哔哩', tiktok: 'TikTok' }
const KINDS = { video: '视频', images: '图文', live: '含实况' }
const APPLE = /mac|iphone|ipad/i.test(window.navigator?.userAgentData?.platform || window.navigator?.platform || '')
const REVEAL = APPLE ? '在访达中显示' : '在文件夹中显示'
const compact = value => new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
const editable = target => target?.closest?.('input, textarea, [contenteditable="true"], [role="menu"], [role="dialog"]')
// A letter key moves like its arrow (U-081), read by physical key so layouts and Alt do not change it.
const direction = event => event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ? null
  : ({ ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1, ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1 })[event.key.startsWith('Arrow') ? event.key : event.code] ?? null

// The same hosts the service recognises; here they only name what the paste box holds before it is sent.
const LINKS = [
  ['tiktok', /https?:\/\/(?:[\w-]+\.)*tiktok\.com\/[^\s，。]*/giu],
  ['douyin', /https?:\/\/(?:[\w-]+\.)*(?:douyin\.com|iesdouyin\.com)\/[^\s，。]*/giu],
  ['xiaohongshu', /https?:\/\/(?:[\w-]+\.)*(?:xiaohongshu\.com|xhslink\.com)\/[^\s，。]*/giu],
  ['bilibili', /https?:\/\/(?:[\w-]+\.)*(?:bilibili\.com|b23\.tv|bili2233\.cn)\/[^\s，。]*/giu],
]
export function detectLinks(text) {
  const found = []
  for (const [platform, pattern] of LINKS) for (const match of text.matchAll(pattern)) found.push({ platform, at: match.index, url: match[0] })
  return found.sort((a, b) => a.at - b.at)
}

export function PlatformMark({ platform, size = 16 }) {
  return PLATFORM_MARKS[platform] ? h('img', { className: 'org-parse-mark', src: PLATFORM_MARKS[platform], alt: '', width: size, height: size, draggable: false }) : null
}

function Tip({ label, keys, side = 'top', children }) {
  return h(Tooltip.Root, null, h(Tooltip.Trigger, { asChild: true }, children),
    h(Tooltip.Portal, null, h(Tooltip.Content, { className: 'org-social-tooltip org-parse-tip', side, sideOffset: 6, collisionPadding: 8 }, label, keys ? h('kbd', null, keys) : null)))
}
const IconButton = React.forwardRef(function IconButton({ label, keys, side, className = '', children, ...props }, ref) {
  return h(Tip, { label, keys, side }, h('button', { ref, type: 'button', className: ('org-social-icon ' + className).trim(), 'aria-label': label, ...props }, children))
})

const titleOf = record => record.content?.title || record.content?.text?.split('\n')[0] || (record.state === 'failed' ? '没能解析' : '正在解析') + PARSE_PLATFORMS[record.platform] + '链接'
const clock = iso => { const date = new Date(iso); return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0') }
function dayOf(iso) {
  const date = new Date(iso), today = new Date(); today.setHours(0, 0, 0, 0)
  const day = new Date(date); day.setHours(0, 0, 0, 0)
  const diff = Math.round((today - day) / 86400000)
  return diff === 0 ? '今天' : diff === 1 ? '昨天' : (date.getFullYear() === today.getFullYear() ? '' : date.getFullYear() + '年') + (date.getMonth() + 1) + '月' + date.getDate() + '日'
}
function matches(record, needle) {
  return [record.content?.title, record.content?.text, record.content?.author, record.input].some(text => typeof text === 'string' && text.toLowerCase().includes(needle))
}
const kindsOf = record => [record.content?.kind === 'video' ? 'video' : record.content ? 'images' : null, record.content?.hasLive ? 'live' : null].filter(Boolean)

// The files a download takes from one record: the chosen views, each with its live motion.
function filesOf(record, views) {
  const files = []
  for (const view of views) for (const index of [view.index, view.live].filter(value => value !== undefined)) {
    const media = record.media[index]
    files.push({ id: record.id, media: index, variant: media.default, name: media.variants[media.default]?.filename || '' })
  }
  return files
}

// The parse view's page-level choices live on the store, so the band's tools and the list read one state.
export function parseUi(store) {
  store.ui ??= { search: '', searchOpen: false, platforms: new Set(), kinds: new Set(), selecting: false, chosen: new Set(), open: null, pick: null, viewer: null, toast: null, draft: '', fieldError: '' }
  return store.ui
}

// The list shows the record whatever filters were on: it was asked for by name.
export function reveal(store, id) {
  const ui = parseUi(store)
  store.focus = id; ui.search = ''; ui.searchOpen = false; ui.platforms.clear(); ui.kinds.clear()
  store.notify()
}

export function toast(store, text, action) {
  const ui = parseUi(store)
  clearTimeout(ui.toastTimer)
  ui.toast = { text, action, key: Date.now() }
  ui.toastTimer = setTimeout(() => { if (ui.toast?.text === text) { ui.toast = null; store.notify() } }, 5000)
  store.notify()
}
async function copy(store, text, what) {
  try { await navigator.clipboard.writeText(text); toast(store, '已复制' + what) } catch { toast(store, '没能写入剪贴板') }
}
// A file that was moved or deleted drops out of the record's downloads, so the list is read again after a miss.
async function showDownload(store, path) {
  try { await store.reveal(path) } catch (error) { toast(store, error.message); await store.refresh().catch(() => {}) }
}
async function download(store, files) {
  if (!files.length) return
  toast(store, '正在下载 ' + files.length + ' 个文件…')
  try {
    const { saved, failed } = await store.download(files)
    toast(store, '已下载 ' + saved.length + ' 个文件' + (failed ? '，' + failed + ' 个没下载下来' : ''), { label: REVEAL, run: () => void showDownload(store, saved[0]) })
  } catch (error) { toast(store, error.message) }
}

export function visibleRecords(store) {
  const ui = parseUi(store), needle = ui.search.trim().toLowerCase()
  return store.visible.filter(record => (!needle || matches(record, needle))
    && (!ui.platforms.size || ui.platforms.has(record.platform))
    && (!ui.kinds.size || kindsOf(record).some(kind => ui.kinds.has(kind))))
}

// Facet counts follow the other active choices (U-112); a facet at zero leaves the menu unless it is chosen.
function FilterMenu({ store }) {
  const ui = parseUi(store), needle = ui.search.trim().toLowerCase()
  const base = store.visible.filter(record => !needle || matches(record, needle))
  const platformCount = id => base.filter(record => record.platform === id && (!ui.kinds.size || kindsOf(record).some(kind => ui.kinds.has(kind)))).length
  const kindCount = id => base.filter(record => kindsOf(record).includes(id) && (!ui.platforms.size || ui.platforms.has(record.platform))).length
  const active = ui.platforms.size + ui.kinds.size
  const toggle = (set, id) => { if (set.has(id)) set.delete(id); else set.add(id); store.notify() }
  const item = (set, id, label, count, mark) => count || set.has(id)
    ? h(DropdownMenu.CheckboxItem, { key: id, className: 'org-social-menu-item', checked: set.has(id), onSelect: event => event.preventDefault(), onCheckedChange: () => toggle(set, id) },
      mark, h('span', { className: 'org-social-menu-label' }, label), h('span', { className: 'org-social-menu-note' }, count),
      h('span', { className: 'org-parse-check' }, h(DropdownMenu.ItemIndicator, null, icon(Tick02Icon, 14)))) : null
  return h(DropdownMenu.Root, { modal: false },
    h(DropdownMenu.Trigger, { asChild: true }, h(IconButton, { label: active ? '筛选，已选 ' + active + ' 项' : '筛选' }, icon(FilterHorizontalIcon, 18), active ? h('span', { className: 'org-parse-badge', 'aria-hidden': true }, active) : null)),
    h(DropdownMenu.Portal, null, h(DropdownMenu.Content, { className: 'org-social-menu org-parse-menu', align: 'end', sideOffset: 6, collisionPadding: 12, onCloseAutoFocus: event => event.preventDefault() },
      h(DropdownMenu.Label, { className: 'org-parse-menu-head' }, '平台'),
      Object.entries(PARSE_PLATFORMS).map(([id, label]) => item(ui.platforms, id, label, platformCount(id), h(PlatformMark, { platform: id }))),
      h(DropdownMenu.Separator, { className: 'org-social-menu-separator' }),
      h(DropdownMenu.Label, { className: 'org-parse-menu-head' }, '类型'),
      Object.entries(KINDS).map(([id, label]) => item(ui.kinds, id, label, kindCount(id), icon(id === 'video' ? Video01Icon : Image01Icon, 16))),
      active ? h(DropdownMenu.Separator, { className: 'org-social-menu-separator' }) : null,
      active ? h(DropdownMenu.Item, { className: 'org-social-menu-item', onSelect: () => { ui.platforms.clear(); ui.kinds.clear(); store.notify() } }, '清除筛选') : null)))
}

// The band's tools for 内容解析: search and filter narrow the list, the select switch turns rows into checkboxes.
export function ParseTools({ store, SearchBox, searchRef }) {
  const ui = parseUi(store)
  if (!store.visible.length) return null
  return h(React.Fragment, null,
    h(SearchBox, { ref: searchRef, label: '搜索解析记录', placeholder: '搜索标题、作者、正文或链接', value: ui.search, open: ui.searchOpen,
      onChange: value => { ui.search = value; store.notify() }, onOpenChange: next => { ui.searchOpen = next; if (!next) ui.search = ''; store.notify() } }),
    h(FilterMenu, { store }),
    h(IconButton, { label: ui.selecting ? '退出多选' : '多选', 'aria-pressed': ui.selecting, onClick: () => { ui.selecting = !ui.selecting; ui.chosen.clear(); ui.pick = null; store.notify() } }, icon(CheckListIcon, 18)))
}

function PasteBox({ store, big, inputRef }) {
  const ui = parseUi(store), [busy, setBusy] = useState(false)
  const links = detectLinks(ui.draft)
  useLayoutEffect(() => {
    const node = inputRef.current
    if (!node) return
    node.style.height = '0px'; node.style.height = Math.min(120, node.scrollHeight) + 'px'
  }, [ui.draft])
  async function submit() {
    if (busy || !ui.draft.trim()) return
    setBusy(true)
    try {
      const { created, existing } = await store.submit(ui.draft)
      ui.draft = ''; ui.fieldError = ''
      const first = created[0]?.id || existing[0]?.id
      if (first) reveal(store, first)
      if (existing.length && !created.length) { ui.open = first; toast(store, existing.length > 1 ? '这些链接解析过了' : '这条链接解析过了') }
    } catch (error) { ui.fieldError = error.message }
    finally { setBusy(false); store.notify() }
  }
  const counts = links.reduce((all, link) => ({ ...all, [link.platform]: (all[link.platform] || 0) + 1 }), {})
  return h('div', { className: 'org-parse-paste', 'data-big': big || undefined, 'data-invalid': ui.fieldError ? true : undefined },
    h('textarea', { ref: inputRef, rows: 1, value: ui.draft, 'aria-label': '分享链接', 'aria-invalid': ui.fieldError ? true : undefined, placeholder: big ? '粘贴抖音、小红书、哔哩哔哩或 TikTok 的分享链接' : '粘贴分享链接，可以一次粘贴多条',
      onChange: event => { ui.draft = event.target.value; ui.fieldError = ''; store.notify() },
      onKeyDown: event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit() } } }),
    links.length ? h('div', { className: 'org-parse-chips', 'aria-label': '识别到的链接' }, Object.entries(counts).map(([platform, count]) =>
      h('span', { key: platform, className: 'org-parse-chip' }, h(PlatformMark, { platform }), PARSE_PLATFORMS[platform], count > 1 ? ' ×' + count : ''))) : null,
    h('button', { type: 'button', className: 'org-social-button org-social-primary org-parse-go', 'aria-disabled': busy || !ui.draft.trim() || undefined, onClick: () => void submit() },
      busy ? '提交中…' : links.length > 1 ? '解析 ' + links.length + ' 个' : '解析', h('kbd', { 'aria-hidden': true }, '↵')),
    ui.fieldError ? h('div', { className: 'org-parse-field-error', role: 'alert' }, ui.fieldError) : null)
}

// A line of light runs round a working row's edge: a dash on an SVG rect the size of the row, feathered by two wider,
// fainter dashes travelling with it.
function Orbit() {
  const ref = useRef(null), [box, setBox] = useState(null)
  useLayoutEffect(() => {
    const node = ref.current?.parentElement
    if (!node) return
    const measure = () => setBox({ width: node.offsetWidth, height: node.offsetHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  // A dash and its gap make one full lap, so the pattern repeats exactly once per animated lap and the light wraps
  // through the path's start without vanishing; each layer keeps its offset relative to the others while moving.
  const radius = 12, inset = 0.75, width = box ? box.width - 2 * inset : 0, height = box ? box.height - 2 * inset : 0
  const perimeter = 2 * (width + height - 4 * radius) + 2 * Math.PI * radius
  return h('svg', { ref, className: 'org-parse-orbit', 'aria-hidden': true, style: { '--perimeter': perimeter } },
    box ? [[0.18, 120, 24], [0.45, 72, 0], [1, 36, -18]].map(([alpha, dash, lead], layer) => h('rect', { key: layer, x: inset, y: inset, width, height, rx: radius, pathLength: perimeter,
      style: { opacity: alpha, strokeDasharray: `${dash} ${perimeter - dash}`, '--lead': lead } })) : null)
}

function Stages({ state }) {
  const stages = ['识别链接', '读取作品', '保存媒体'], current = state === 'parsing' ? 1 : 2
  return h('div', { className: 'org-parse-stages', role: 'progressbar', 'aria-label': stages[current], 'aria-valuemin': 0, 'aria-valuemax': 3, 'aria-valuenow': current },
    stages.map((label, index) => h('div', { key: label, 'data-step': index < current ? 'done' : index === current ? 'current' : undefined }, h('i'), h('span', null, label))))
}

function Thumb({ record, media, className = '', children, onError }) {
  const [shown, setShown] = useState(false), [failed, setFailed] = useState(false)
  const src = media >= 0 && record.media[media]?.type === 'image' ? mediaUrl(record, media) : ''
  useEffect(() => { setShown(false); setFailed(false) }, [src])
  return h('span', { className: 'org-parse-thumb ' + className, 'data-loading': src && !shown && !failed ? true : undefined },
    src && !failed ? h('img', { src, alt: '', draggable: false, decoding: 'async', 'data-shown': shown || undefined, onLoad: () => setShown(true), onError: () => { setFailed(true); onError?.() } }) : null,
    children)
}

function RowMenu({ store, record }) {
  const ui = parseUi(store)
  return h(DropdownMenu.Root, { modal: false },
    h(DropdownMenu.Trigger, { asChild: true }, h(IconButton, { label: '更多', className: 'org-parse-more', onClick: event => event.stopPropagation() }, icon(MoreHorizontalIcon, 18))),
    h(DropdownMenu.Portal, null, h(DropdownMenu.Content, { className: 'org-social-menu org-parse-menu', align: 'end', sideOffset: 6, collisionPadding: 12, onCloseAutoFocus: event => event.preventDefault() },
      h(DropdownMenu.Item, { className: 'org-social-menu-item', onSelect: () => void copy(store, record.content?.url || record.input, '链接') }, icon(LinkSquare01Icon), '复制链接'),
      record.content?.text ? h(DropdownMenu.Item, { className: 'org-social-menu-item', onSelect: () => void copy(store, record.content.text, '原文') }, icon(Copy01Icon), '复制原文') : null,
      record.downloads?.length ? h(DropdownMenu.Item, { className: 'org-social-menu-item', onSelect: () => void showDownload(store, record.downloads.at(-1)) }, icon(FolderOpenIcon), REVEAL) : null,
      h(DropdownMenu.Item, { className: 'org-social-menu-item', disabled: ['parsing', 'saving'].includes(record.state), onSelect: () => void store.act('reread', record.id).catch(error => toast(store, error.message)) }, icon(RefreshIcon), '重新解析'),
      h(DropdownMenu.Separator, { className: 'org-social-menu-separator' }),
      h(DropdownMenu.Item, { className: 'org-social-menu-item org-social-menu-danger', onSelect: () => { if (ui.open === record.id) ui.open = null; removeWithUndo(store, [record.id]) } }, icon(Delete02Icon), '删除记录'))))
}

function removeWithUndo(store, ids) {
  store.remove(ids)
  toast(store, '已删除 ' + ids.length + ' 条记录', { label: '撤销', run: () => store.restore() })
}

function Problem({ store, record }) {
  const ui = parseUi(store), problem = record.problem
  if (!problem || ['parsing', 'saving'].includes(record.state)) return null
  const partial = record.state === 'partial'
  const login = problem.code === 'tiktok-login'
  const act = command => event => { event.stopPropagation(); void store.act(command, record.id).catch(error => toast(store, error.message)) }
  return h('div', { className: 'org-parse-problem', 'data-tone': partial ? 'warning' : 'error', role: 'alert', onClick: event => event.stopPropagation() },
    h('p', null, problem.message),
    login ? h('button', { type: 'button', className: 'org-social-quiet', onClick: event => { event.stopPropagation(); void store.loginTikTok().catch(error => toast(store, error.message)) }, 'aria-disabled': store.tiktok?.running || undefined }, store.tiktok?.running ? '等待登录…' : '登录 TikTok')
      : h('button', { type: 'button', className: 'org-social-quiet', onClick: act('reread') }, partial ? '重新保存' : '重试'),
    partial ? null : h('button', { type: 'button', className: 'org-social-quiet', onClick: event => { event.stopPropagation(); if (ui.open === record.id) ui.open = null; removeWithUndo(store, [record.id]) } }, '移除'))
}

function Row({ store, record, onOpenView }) {
  const ui = parseUi(store), working = ['parsing', 'saving'].includes(record.state)
  const counts = countsOf(record), { cover } = mediaOf(record)
  const open = ui.open === record.id, chosen = ui.chosen.has(record.id)
  const click = () => {
    if (ui.selecting) { if (chosen) ui.chosen.delete(record.id); else ui.chosen.add(record.id); store.notify(); return }
    if (!record.content) return
    ui.open = open ? null : record.id; ui.pick = null; store.notify()
  }
  return h(React.Fragment, null,
    h('div', { className: 'org-parse-row', 'data-row': record.id, 'data-state': record.state, 'aria-expanded': record.content && !ui.selecting ? open : undefined, 'aria-checked': ui.selecting ? chosen : undefined,
      role: ui.selecting ? 'checkbox' : record.content ? 'button' : undefined, tabIndex: -1, onClick: click },
      ui.selecting ? h('span', { className: 'org-parse-rowcheck', 'aria-hidden': true }, icon(Tick02Icon, 12)) : null,
      h(Thumb, { record, media: cover }, record.content ? h('span', { className: 'org-parse-kind', 'aria-hidden': true }, icon(record.content.kind === 'video' ? Video01Icon : Image01Icon, 11)) : null),
      h('div', { className: 'org-parse-text' },
        h('div', { className: 'org-parse-title' }, titleOf(record)),
        h('div', { className: 'org-parse-meta' }, h(PlatformMark, { platform: record.platform, size: 14 }), h('span', null, PARSE_PLATFORMS[record.platform]),
          record.content?.author ? h('span', { className: 'org-parse-author' }, record.content.author) : null),
        working ? h(Stages, { state: record.state }) : null),
      h('div', { className: 'org-parse-end' },
        working ? h('button', { type: 'button', className: 'org-social-quiet', onClick: event => { event.stopPropagation(); void store.act('stop', record.id).catch(error => toast(store, error.message)) } }, icon(StopIcon, 14), '停止')
          : h(React.Fragment, null,
            record.state === 'partial' ? h('span', { className: 'org-parse-flag', 'data-tone': 'warning' }, icon(Alert02Icon, 14), '部分未保存') : null,
            record.state === 'failed' ? h('span', { className: 'org-parse-flag', 'data-tone': 'error' }, icon(Alert02Icon, 14), '失败') : null,
            counts.videos ? h('span', { className: 'org-parse-count' }, icon(Video01Icon, 13), counts.videos) : null,
            counts.images ? h('span', { className: 'org-parse-count' }, icon(Image01Icon, 13), counts.images) : null,
            counts.live ? h('span', { className: 'org-parse-count' }, '实况 ' + counts.live) : null),
        h('time', { dateTime: record.createdAt }, clock(record.createdAt)),
        ui.selecting ? null : h(RowMenu, { store, record })),
      working ? h(Orbit) : null,
      ui.selecting ? null : h(Problem, { store, record })),
    open && !ui.selecting ? h(Detail, { store, record, onOpenView }) : null)
}

// The record's tiles share one shape, taken from its first file and kept between a portrait 3:4 and a wide 16:9, so a
// landscape video is not cropped to a face and a long strip does not tower over the row.
function cellRatio(record, views) {
  const first = views[0] && record.media[views[0].index]
  const ratio = first?.width && first?.height ? first.width / first.height : 3 / 4
  return String(Math.min(16 / 9, Math.max(3 / 4, ratio)))
}

function Detail({ store, record, onOpenView }) {
  const ui = parseUi(store), content = record.content, { views, poster } = mediaOf(record)
  const [full, setFull] = useState(false), [long, setLong] = useState(false), body = useRef(null)
  const picking = ui.pick?.id === record.id, working = ['parsing', 'saving'].includes(record.state)
  useLayoutEffect(() => { const node = body.current; if (node) setLong(node.scrollHeight > node.clientHeight + 1) }, [content.text])
  const facts = [
    ['发布', content.publishedAt ? new Date(content.publishedAt * 1000).toLocaleDateString('zh-CN') : null],
    ['播放', content.views ?? null], ['点赞', content.likes ?? null], ['收藏', content.collects ?? null], ['评论', content.comments ?? null],
  ].filter(([, value]) => value !== null).map(([label, value]) => [label, typeof value === 'number' ? compact(value) : value])
  let link = ''
  try { const url = new URL(content.url); if (url.protocol === 'https:') link = url.href } catch {}
  // Choosing only makes sense among several files; a single one downloads at once.
  const startDownload = () => {
    if (views.length === 1) return void download(store, filesOf(record, views))
    ui.pick = { id: record.id, chosen: new Set(views.map((_, index) => index)) }; store.notify()
  }
  const lastDownload = record.downloads?.at(-1)
  return h('section', { className: 'org-parse-detail', 'aria-label': titleOf(record) },
    content.text ? h('div', { className: 'org-parse-prose' },
      h('p', { ref: body, className: 'org-parse-body', 'data-clamp': full ? undefined : true }, content.text),
      h(IconButton, { label: '复制原文', className: 'org-parse-square', onClick: () => void copy(store, content.text, '原文') }, icon(Copy01Icon, 15)),
      long || full ? h('button', { type: 'button', className: 'org-social-quiet org-parse-expand', onClick: () => setFull(!full) }, full ? '收起' : '显示全部') : null) : null,
    content.topics?.length ? h('div', { className: 'org-parse-tags' }, content.topics.map(topic => h('span', { key: topic, className: 'org-parse-tag' }, '#' + topic))) : null,
    facts.length ? h('dl', { className: 'org-parse-facts' }, facts.map(([label, value]) => h('div', { key: label }, h('dt', null, label), h('dd', null, value)))) : null,
    h('div', { className: 'org-parse-grid', 'data-picking': picking || undefined, style: { '--org-cell-ratio': cellRatio(record, views) } },
      views.map((view, at) => {
        const media = record.media[view.index], checked = picking && ui.pick.chosen.has(at)
        const image = view.type === 'image' ? view.index : poster ?? -1
        return h('button', { key: view.index, type: 'button', className: 'org-parse-cell', 'aria-label': (view.type === 'video' ? '视频' : '图片') + ' ' + (at + 1), 'aria-checked': picking ? checked : undefined, role: picking ? 'checkbox' : undefined,
          onClick: event => {
            if (picking) { if (checked) ui.pick.chosen.delete(at); else ui.pick.chosen.add(at); store.notify(); return }
            onOpenView(record, at, event.currentTarget)
          } },
          h(Thumb, { record, media: image },
            h('span', { className: 'org-parse-corner' },
              view.type === 'video' ? h('span', { className: 'org-parse-pill' }, icon(Video01Icon, 11), media.durationMs ? duration(media.durationMs / 1000) : '视频') : null,
              view.live !== undefined ? h('span', { className: 'org-parse-pill' }, '实况') : null),
            media.saved || working ? null : h('span', { className: 'org-parse-unsaved', 'aria-label': '这个文件没保存下来' }, '!'),
            picking ? h('span', { className: 'org-parse-cellcheck', 'aria-hidden': true }, icon(Tick02Icon, 12)) : null))
      })),
    h('div', { className: 'org-parse-actions' },
      h('button', { type: 'button', className: 'org-social-button', onClick: startDownload, 'aria-disabled': picking || undefined }, icon(Download04Icon), '下载'),
      lastDownload ? h('button', { type: 'button', className: 'org-social-button', onClick: () => void showDownload(store, lastDownload) }, icon(FolderOpenIcon), REVEAL) : null,
      link ? h(Tip, { label: '在' + PARSE_PLATFORMS[record.platform] + '打开' }, h('a', { className: 'org-social-icon', href: link, target: '_blank', rel: 'noopener noreferrer', 'aria-label': '在' + PARSE_PLATFORMS[record.platform] + '打开' }, icon(LinkSquare01Icon, 18))) : null))
}

// The page-level mode bars (U-053): picking files to download from one record, or choosing records.
function ModeBar({ store }) {
  const ui = parseUi(store)
  if (ui.pick) {
    const record = store.record(ui.pick.id)
    if (!record) return null
    const { views } = mediaOf(record), count = ui.pick.chosen.size
    const go = () => { const chosen = views.filter((_, at) => ui.pick.chosen.has(at)); ui.pick = null; store.notify(); void download(store, filesOf(record, chosen)) }
    return h('div', { className: 'org-parse-modebar', role: 'toolbar', 'aria-label': '选择要下载的文件' },
      h('b', null, '选择要下载的文件'), h('span', null, '已选 ' + count),
      h('button', { type: 'button', onClick: () => { ui.pick.chosen = new Set(views.map((_, at) => at)); store.notify() } }, '全选'),
      h('button', { type: 'button', onClick: () => { ui.pick = null; store.notify() } }, '取消', h('kbd', null, 'Esc')),
      h('button', { type: 'button', className: 'org-parse-modego', 'aria-disabled': !count || undefined, onClick: () => { if (count) go() } }, '下载 ' + count + ' 个', h('kbd', null, '↵')))
  }
  if (!ui.selecting) return null
  const shown = visibleRecords(store), chosen = [...ui.chosen].filter(id => store.record(id))
  const done = chosen.map(id => store.record(id)).filter(record => record.content && !['parsing', 'saving'].includes(record.state))
  return h('div', { className: 'org-parse-modebar', role: 'toolbar', 'aria-label': '选择记录' },
    h('b', null, '选择记录'), h('span', null, '已选 ' + chosen.length),
    h('button', { type: 'button', onClick: () => { ui.chosen = new Set(shown.map(record => record.id)); store.notify() } }, '全选'),
    h('button', { type: 'button', onClick: () => { ui.selecting = false; ui.chosen.clear(); store.notify() } }, '取消', h('kbd', null, 'Esc')),
    h('button', { type: 'button', className: 'org-parse-modedanger', 'aria-disabled': !chosen.length || undefined, onClick: () => { if (!chosen.length) return; ui.selecting = false; ui.chosen.clear(); removeWithUndo(store, chosen) } }, '删除'),
    h('button', { type: 'button', className: 'org-parse-modego', 'aria-disabled': !done.length || undefined, onClick: () => {
      if (!done.length) return
      ui.selecting = false; ui.chosen.clear(); store.notify()
      void download(store, done.flatMap(record => filesOf(record, mediaOf(record).views)))
    } }, '下载 ' + done.length + ' 条'))
}

// The shared highlight slides between rows (U-044) instead of each row lighting up on its own.
function useRowSlider(list) {
  useEffect(() => {
    const node = list.current
    if (!node) return
    const slider = node.querySelector('.org-parse-hl')
    const move = event => {
      const row = event.target.closest?.('.org-parse-row')
      if (!row || !node.contains(row)) { slider.style.opacity = '0'; return }
      const first = slider.style.opacity !== '1'
      if (first) slider.style.transition = 'opacity 120ms'
      slider.style.transform = `translateY(${row.offsetTop}px)`; slider.style.height = row.offsetHeight + 'px'; slider.style.opacity = '1'
      if (first) requestAnimationFrame(() => { slider.style.transition = '' })
    }
    const leave = () => { slider.style.opacity = '0' }
    node.addEventListener('pointerover', move); node.addEventListener('pointerleave', leave)
    return () => { node.removeEventListener('pointerover', move); node.removeEventListener('pointerleave', leave) }
  })
}

function ParseReader({ store, viewer, onClose }) {
  const record = store.record(viewer.id)
  const { views, poster } = record ? mediaOf(record) : { views: [] }
  const [at, setAt] = useState(viewer.at), [variants, setVariants] = useState({}), [ratio, setRatio] = useState(null), [live, setLive] = useState(false)
  const panel = useRef(null)
  useEffect(() => { if (!record || !views.length) onClose() }, [record, views.length])
  useEffect(() => setLive(false), [at])
  useLayoutEffect(() => {
    const node = panel.current, from = viewer.trigger?.getBoundingClientRect?.()
    if (!node || !from?.width || reducedMotion()) return
    const to = node.getBoundingClientRect()
    node.style.transition = 'none'
    node.style.translate = `${from.left + from.width / 2 - (to.left + to.width / 2)}px ${from.top + from.height / 2 - (to.top + to.height / 2)}px`
    node.style.scale = String(Math.max(from.width / to.width, 0.1)); node.style.opacity = '0.4'
    node.getBoundingClientRect()
    requestAnimationFrame(() => { node.style.transition = ''; node.style.translate = ''; node.style.scale = ''; node.style.opacity = '' })
  }, [])
  if (!record || !views.length) return null
  const index = Math.min(at, views.length - 1), view = views[index], media = record.media[view.index], content = record.content
  const variant = variants[view.index] ?? media.default
  const step = delta => { const next = index + delta; if (next >= 0 && next < views.length) setAt(next) }
  const measure = value => setRatio(current => current ?? value)
  const facts = [
    ['平台', PARSE_PLATFORMS[record.platform]],
    ['发布', content.publishedAt ? new Date(content.publishedAt * 1000).toLocaleDateString('zh-CN') : null],
    ['尺寸', media.variants[variant]?.width ? media.variants[variant].width + ' × ' + media.variants[variant].height : media.width ? media.width + ' × ' + media.height : null],
  ].filter(([, value]) => value)
  const stage = view.type === 'video'
    ? h(VideoStage, { key: view.index + ':' + variant, src: mediaUrl(record, view.index, variant), poster: poster !== undefined ? mediaUrl(record, poster) : undefined, title: titleOf(record), onRatio: measure })
    : live && view.live !== undefined
      ? h(VideoStage, { key: 'live' + view.index, src: mediaUrl(record, view.live), title: '实况', onRatio: measure })
      : h('img', { key: view.index + ':' + variant, className: 'org-parse-stage-image', src: mediaUrl(record, view.index, variant), alt: titleOf(record) + '，第 ' + (index + 1) + ' 个', draggable: false, onLoad: event => measure(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight) })
  return h(Dialog.Portal, null,
    h(Dialog.Overlay, { className: 'org-social-overlay' }),
    h(Dialog.Content, { ref: panel, className: 'org-social-dialog org-social-reader', style: { '--reader-media-ratio': ratio || 0.8 }, 'aria-describedby': undefined,
      onOpenAutoFocus: event => { event.preventDefault(); panel.current?.focus({ preventScroll: true }) },
      onCloseAutoFocus: event => { event.preventDefault(); viewer.trigger?.focus?.({ preventScroll: true, focusVisible: false }) },
      onKeyDown: event => {
        if (event.defaultPrevented || event.target.closest?.('input, textarea, [role="menu"]')) return
        const delta = direction(event)
        if (delta !== null) { event.preventDefault(); step(delta) }
      } },
      h(Dialog.Title, { className: 'org-social-sr-only' }, titleOf(record)),
      h('div', { className: 'org-social-detail' },
        h('div', { className: 'org-social-detail-stage org-parse-stage' }, stage,
          views.length > 1 ? h(React.Fragment, null,
            h('button', { type: 'button', className: 'org-social-gallery-arrow', 'data-side': 'previous', disabled: index === 0, onClick: () => step(-1), 'aria-label': '上一个 ← / A' }, icon(ArrowLeft01Icon)),
            h('button', { type: 'button', className: 'org-social-gallery-arrow', 'data-side': 'next', disabled: index === views.length - 1, onClick: () => step(1), 'aria-label': '下一个 → / D' }, icon(ArrowRight01Icon)),
            h('span', { className: 'org-parse-position' }, (index + 1) + ' / ' + views.length)) : null,
          view.live !== undefined ? h('button', { type: 'button', className: 'org-parse-live', 'aria-pressed': live, onClick: () => setLive(!live) }, live ? '看照片' : '播放实况') : null),
        h('aside', { className: 'org-social-detail-side' },
          h('header', { className: 'org-social-detail-head' },
            h(PlatformMark, { platform: record.platform, size: 28 }),
            h('span', { className: 'org-social-detail-author' }, content.author || PARSE_PLATFORMS[record.platform]),
            h(IconButton, { label: '关闭', side: 'bottom', onClick: onClose }, icon(Cancel01Icon, 18))),
          h('div', { className: 'org-social-detail-scroll' },
            content.title && content.title !== content.text ? h('h2', { className: 'org-social-detail-title' }, content.title) : null,
            h('dl', { className: 'org-social-meta' },
              facts.map(([label, value]) => h('div', { key: label, className: 'org-social-meta-row' }, h('dt', null, label), h('span', { className: 'org-social-meta-leader', 'aria-hidden': true }), h('dd', null, value))),
              media.variants.length > 1 ? h('div', { className: 'org-social-meta-row' }, h('dt', null, '版本'), h('span', { className: 'org-social-meta-leader', 'aria-hidden': true }),
                h('dd', null, h(VariantMenu, { media, value: variant, onChange: value => setVariants({ ...variants, [view.index]: value }) }))) : null),
            content.text ? h('p', { className: 'org-social-description' }, content.text) : null),
          h('footer', { className: 'org-parse-readerfoot' },
            h('button', { type: 'button', className: 'org-social-button', onClick: () => void download(store, [{ id: record.id, media: view.index, variant, name: media.variants[variant]?.filename || '' }, ...(view.live !== undefined ? filesOf(record, [{ index: view.live }]) : [])]) }, icon(Download04Icon), '下载这个'))))))
}

function variantName(variant, index) {
  return [variant.quality || (variant.width ? variant.width + 'p' : '版本 ' + (index + 1)), variant.watermarked ? '带水印' : variant.watermarked === false ? '无水印' : ''].filter(Boolean).join(' · ')
}
function VariantMenu({ media, value, onChange }) {
  return h(DropdownMenu.Root, { modal: false },
    h(DropdownMenu.Trigger, { className: 'org-parse-variant' }, variantName(media.variants[value], value), icon(ArrowDown01Icon, 14)),
    h(DropdownMenu.Portal, null, h(DropdownMenu.Content, { className: 'org-social-menu org-parse-menu', align: 'end', sideOffset: 6, collisionPadding: 12, onCloseAutoFocus: event => event.preventDefault() },
      h(DropdownMenu.RadioGroup, { value: String(value), onValueChange: next => onChange(Number(next)) },
        media.variants.map((variant, index) => h(DropdownMenu.RadioItem, { key: index, value: String(index), className: 'org-social-menu-item' },
          h('span', { className: 'org-social-menu-label' }, variantName(variant, index)),
          variant.size ? h('span', { className: 'org-social-menu-note' }, (variant.size / 1048576).toFixed(1) + ' MB') : null,
          h('span', { className: 'org-parse-check' }, h(DropdownMenu.ItemIndicator, null, icon(Tick02Icon, 14)))))))))
}

// The page's one toast, shown under either view: a card's 解析 reports here too.
export function ParseToast({ store }) {
  const ui = parseUi(store)
  return ui.toast ? h('div', { key: ui.toast.key, className: 'org-parse-toast', role: 'status' }, h('span', null, ui.toast.text),
    ui.toast.action ? h('button', { type: 'button', className: 'org-social-quiet', onClick: () => { const action = ui.toast.action; ui.toast = null; store.notify(); action.run() } }, ui.toast.action.label) : null) : null
}

export function ParseView({ store, active }) {
  const ui = parseUi(store), list = useRef(null), input = useRef(null)
  const records = visibleRecords(store)
  useRowSlider(list)
  // ⌘V anywhere on the page (outside a field) fills the paste box, so a copied link is one paste and one Enter away.
  useEffect(() => {
    if (!active) return
    const onPaste = event => {
      if (editable(event.target)) return
      const text = event.clipboardData?.getData('text') || ''
      if (!text.trim()) return
      event.preventDefault()
      ui.draft = ui.draft.trim() ? ui.draft.trimEnd() + '\n' + text : text; ui.fieldError = ''
      store.notify()
      requestAnimationFrame(() => input.current?.focus())
    }
    const onKey = event => {
      if (event.defaultPrevented || event.target.closest?.('[role="dialog"], [role="menu"]')) return
      if (event.key === 'Escape' && (ui.pick || ui.selecting)) { event.preventDefault(); ui.pick = null; ui.selecting = false; ui.chosen.clear(); store.notify() }
      if (event.key === 'Enter' && ui.pick && !editable(event.target)) { event.preventDefault(); document.querySelector('.org-parse-modego')?.click() }
    }
    window.addEventListener('paste', onPaste)
    // Captured, so leaving a mode consumes Esc before the host's own window listener closes the whole page.
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('paste', onPaste); window.removeEventListener('keydown', onKey, true) }
  }, [active])
  // A record asked for (just pasted, or 下载 on a 素材 card) scrolls into view and opens.
  useLayoutEffect(() => {
    if (!active || !store.focus) return
    const row = list.current?.querySelector(`[data-row="${store.focus}"]`)
    if (!row) return
    const record = store.record(store.focus)
    store.focus = null
    if (record?.content && !['parsing', 'saving'].includes(record.state)) ui.open = record.id
    row.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
    store.notify()
  })
  const openView = (record, at, trigger) => { ui.viewer = { id: record.id, at, trigger }; store.notify() }
  let body
  if (!store.loaded) body = store.error ? h('div', { className: 'org-social-whole' }, h('div', { className: 'org-social-whole-inner' }, h('h2', null, '内容解析没能启动'), h('p', null, store.error), h('button', { type: 'button', className: 'org-social-button', onClick: () => void store.refresh() }, '重试'))) : null
  else if (!store.visible.length) {
    body = h('div', { className: 'org-parse-hero' }, h('div', { className: 'org-parse-hero-inner' },
      h('h2', null, '粘贴分享链接'),
      h(PasteBox, { store, big: true, inputRef: input }),
      h('div', { className: 'org-parse-platforms' }, Object.entries(PARSE_PLATFORMS).map(([id, label]) => h('span', { key: id }, h(PlatformMark, { platform: id }), label)))))
  } else {
    const groups = []
    for (const record of records) {
      const day = dayOf(record.createdAt)
      if (groups.at(-1)?.day !== day) groups.push({ day, records: [] })
      groups.at(-1).records.push(record)
    }
    // A mode takes the paste box's place: pasting has no part in choosing files or records, and the bar covers nothing.
    body = h('div', { className: 'org-parse-col' },
      ui.pick || ui.selecting ? h('div', { className: 'org-parse-modeslot' }, h(ModeBar, { store })) : h(PasteBox, { store, inputRef: input }),
      store.error ? h('div', { className: 'org-social-feedback', role: 'alert' }, h('p', null, store.error), h('button', { type: 'button', className: 'org-social-quiet', onClick: () => void store.refresh() }, '重试')) : null,
      h('div', { className: 'org-parse-list', ref: list, 'data-selecting': ui.selecting || undefined },
        h('div', { className: 'org-parse-hl', 'aria-hidden': true }),
        records.length ? groups.map(group => h(React.Fragment, { key: group.day }, h('h3', { className: 'org-parse-day' }, group.day), group.records.map(record => h(Row, { key: record.id, store, record, onOpenView: openView }))))
          : h('p', { className: 'org-social-list-empty' }, ui.search.trim() ? '没有找到「' + ui.search.trim() + '」相关的记录' : '没有符合筛选的记录')))
  }
  return h(React.Fragment, null,
    h('main', { className: 'org-social-main org-parse', 'aria-busy': !store.loaded || undefined }, body),
    ui.viewer ? h(Dialog.Root, { open: true, onOpenChange: next => { if (!next) { ui.viewer = null; store.notify() } } },
      h(ParseReader, { key: ui.viewer.id, store, viewer: ui.viewer, onClose: () => { ui.viewer = null; store.notify() } })) : null)
}
