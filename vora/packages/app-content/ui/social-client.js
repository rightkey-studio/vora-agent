import * as React from 'react'
import { Dialog, DropdownMenu, RadioGroup, Tabs, Tooltip } from 'radix-ui'
import { HugeiconsIcon } from '@hugeicons/react'
import { Album02Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUp01Icon, Cancel01Icon, Download04Icon, FavouriteIcon, LinkSquare01Icon, PlayIcon, RefreshIcon, Search01Icon, Settings01Icon, StarIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { SocialBrowserState } from '../social-state.mjs'
import { PLATFORM_CATALOG, closedMessage, isPlatformOpen } from '../social-catalog.mjs'
import { ParseStore } from '../parse-state.mjs'
import { PARSE_PLATFORMS, ParseToast, ParseTools, ParseView, parseUi, reveal, toast } from './parse-client.js'
import { VideoStage } from './video-stage.js'
import { Hint, TIP_TIMING } from './tip.js'
import { ParseDock, STAGES } from './parse-dock.js'
export { SOCIAL_CSS } from './social-styles.js'
const h = React.createElement
const { useState, useEffect, useLayoutEffect, useRef, useReducer } = React
const LABELS = Object.fromEntries(Object.entries(PLATFORM_CATALOG).map(([id, entry]) => [id, entry.name]))
const ALL_FAVORITES = 'favorites:'
const icon = (value, size = 16) => h(HugeiconsIcon, { icon: value, size, strokeWidth: 1.5, 'aria-hidden': true })
// The same Hugeicons outline, filled: the source switch reads at a glance as 收藏 (star) and 喜欢 (heart).
const solid = value => h(HugeiconsIcon, { icon: value, size: 14, strokeWidth: 1.5, fill: 'currentColor', 'aria-hidden': true })
const titleOf = work => work.title || '无标题作品'
// A Douyin title is the whole text; names read aloud take its first line, cut short.
const nameOf = work => { const line = titleOf(work).split('\n')[0].trim() || '无标题作品'; return line.length > 60 ? line.slice(0, 60) + '…' : line }
const compact = value => new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
const dateOf = ms => { const date = new Date(ms); return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-') }
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
const matches = (work, needle) => [work.title, work.author, work.description].some(text => typeof text === 'string' && text.toLowerCase().includes(needle))

const IconButton = React.forwardRef(function IconButton({ label, hint = label, side, children, className = '', ...props }, ref) {
  return h(Hint, { label: hint, side }, h('button', { ref, type: 'button', className: ('org-social-icon ' + className).trim(), 'aria-label': label, ...props }, children))
})

// In the band (`band`) the choice is the page's view tabs: the host draws them as the band's segmented control and slides
// its selected block (DESIGN.md §7.2), so the product renders no thumb and no item look of its own there.
function Segment({ label, value, options, onChange, size, disabled = false, band = false }) {
  const index = Math.max(0, options.findIndex(option => option.value === value))
  return h(RadioGroup.Root, { className: band ? 'org-social-views' : 'org-social-segment', 'data-size': size, 'data-vora-band-tabs': band || undefined, 'aria-label': label, value, onValueChange: onChange, disabled, orientation: 'horizontal', loop: true, style: band ? undefined : { '--segment-count': options.length, '--segment-index': index } },
    band ? null : h('span', { className: 'org-social-segment-thumb', 'aria-hidden': true }),
    options.map(option => h(RadioGroup.Item, { key: option.value, value: option.value, className: band ? undefined : 'org-social-segment-item', 'data-pending': option.pending || undefined },
      option.label, option.pending ? h('span', { className: 'org-social-sr-only' }, '，暂未开放') : null)))
}

function Feedback({ message, retry, label = '重试读取' }) {
  return message ? h('div', { className: 'org-social-feedback', role: 'alert' }, h('p', null, message), retry ? h('button', { type: 'button', className: 'org-social-quiet', onClick: retry }, label) : null) : null
}

function WholeState({ title, text, action, onAction, primary = false, busy = false }) {
  return h('section', { className: 'org-social-whole', 'aria-live': 'polite' },
    h('div', { className: 'org-social-whole-inner' },
      h('h2', null, title), text ? h('p', null, text) : null,
      action ? h('button', { type: 'button', className: 'org-social-button' + (primary ? ' org-social-primary' : ''), onClick: busy ? undefined : onAction, 'aria-disabled': busy || undefined }, action) : null))
}

function WorkCard({ work, selected, onOpen, parse }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [work.cover])
  const images = work.type === 'images' && work.images?.length > 1 ? work.images.length : 0
  // A submitted link with no record yet is still being recognised: the card shows that first stage at once.
  const record = parse?.recordOf(work), sending = parse?.sending(work)
  const stage = sending ? 'recognizing' : record && ['parsing', 'saving'].includes(record.state) ? record.state : null
  const working = stage !== null, parsed = record && ['done', 'partial'].includes(record.state)
  return h('article', { className: 'org-social-card', 'data-work-id': work.id },
    h('button', { type: 'button', className: 'org-social-card-open', onClick: event => onOpen(work, event), 'aria-label': '预览 ' + nameOf(work), 'aria-current': selected ? 'true' : undefined },
      h('span', { className: 'org-social-cover', 'data-parsing': working || undefined },
        work.cover && !broken ? h('img', { src: work.cover, alt: '', loading: 'lazy', onError: () => setBroken(true) }) : h('span', { className: 'org-social-cover-missing' }, '封面不可用'),
        h('span', { className: 'org-social-kind', 'aria-label': work.type === 'video' ? '视频' : images ? '图文，' + images + ' 张' : '图文' }, icon(work.type === 'video' ? PlayIcon : Album02Icon, 12), images ? images : null),
        work.author ? h('span', { className: 'org-social-hover-author', 'aria-hidden': true },
          work.authorAvatar ? h('img', { src: work.authorAvatar, alt: '' }) : h('span', { className: 'org-social-avatar' }, work.author.slice(0, 1)), h('span', null, work.author)) : null,
        parsed ? h('span', { className: 'org-social-parsed' }, '已解析') : null,
        working ? h('span', { className: 'org-social-parsing', role: 'status' }, STAGES[stage === 'recognizing' ? 0 : stage === 'parsing' ? 1 : 2], h('i', { 'data-state': stage })) : null),
      h('span', { className: 'org-social-card-title' }, titleOf(work))),
    // Beside the card's button, never inside it: one button cannot hold another.
    parse && !working ? h(Hint, { label: record ? '在解析里查看和下载' : '将尝试无水印解析后下载原素材' },
      h('button', { type: 'button', className: 'org-social-parse-act', onClick: event => parse.download(work, event.currentTarget.getBoundingClientRect()) }, '下载')) : null)
}

function WorkGrid({ items, selected, onOpen, parse }) {
  return h('div', { className: 'org-social-grid' }, ...items.map(work => h(WorkCard, { key: work.id, work, selected: selected?.work.id === work.id, onOpen, parse })))
}

// ⌘K on macOS and Ctrl+K elsewhere, as the platform's own apps use it; the keycap shows the one that applies.
const APPLE = /mac|iphone|ipad/i.test(window.navigator?.userAgentData?.platform || window.navigator?.platform || '')
const SEARCH_KEYS = APPLE ? { label: '⌘K', aria: 'Meta+K' } : { label: 'Ctrl K', aria: 'Control+K' }
const isSearchShortcut = event => event.key?.toLowerCase() === 'k' && !event.altKey && !event.shiftKey && (APPLE ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)

const SearchBox = React.forwardRef(function SearchBox({ value, open, onChange, onOpenChange, label = '搜索作品', placeholder = '搜索标题、作者或正文' }, ref) {
  const input = useRef(null)
  // The field stays mounted while collapsed, so focus moves at once and no keystroke typed right after the click is lost.
  const focus = () => input.current?.focus()
  React.useImperativeHandle(ref, () => ({ open: () => { onOpenChange(true); input.current?.focus(); input.current?.select() } }))
  return h('div', { className: 'org-social-search', 'data-open': open, role: 'search' },
    // Collapsed, the keycap rides inside the button, so the whole "search + shortcut" is one control.
    h(IconButton, { label, hint: label + ' ' + SEARCH_KEYS.label, className: 'org-social-search-trigger', 'aria-keyshortcuts': SEARCH_KEYS.aria, 'aria-expanded': open, onClick: () => { if (open && !value) onOpenChange(false); else { onOpenChange(true); focus() } } }, icon(Search01Icon, 18), open ? null : h('kbd', { className: 'org-social-search-key', 'aria-hidden': true }, SEARCH_KEYS.label)),
    h('input', { ref: input, type: 'search', value, placeholder, 'aria-label': label, 'aria-keyshortcuts': SEARCH_KEYS.aria, tabIndex: open ? 0 : -1, 'aria-hidden': open ? undefined : true,
      onChange: event => onChange(event.target.value),
      onKeyDown: event => { if (event.key !== 'Escape') return; event.preventDefault(); event.stopPropagation(); if (value) onChange(''); else onOpenChange(false) } }),
    open && value ? h(IconButton, { label: '清除搜索', className: 'org-social-search-clear', onClick: () => { onChange(''); focus() } }, icon(Cancel01Icon, 14))
      : open ? h('kbd', { className: 'org-social-search-key', 'aria-hidden': true }, SEARCH_KEYS.label) : null)
})

// A row that scrolls sideways marks which of its sides is cut off, so only that side fades. Its contents change with
// the page state, so it is measured again after every render as well as on scroll and resize.
function useClippedEdges(ref) {
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const update = () => {
      const start = node.scrollLeft > 1, end = node.scrollWidth - node.clientWidth - node.scrollLeft > 1
      if (start || end) node.dataset.clip = start && end ? 'both' : start ? 'start' : 'end'
      else delete node.dataset.clip
    }
    update()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    observer?.observe(node)
    node.addEventListener('scroll', update, { passive: true })
    return () => { observer?.disconnect(); node.removeEventListener('scroll', update) }
  })
}

// A menu hands focus back to its trigger when it closes. Radix does that with a plain focus(), which Chromium marks
// focus-visible after Escape, so a menu opened with the pointer would leave its trigger ringed; the ring is kept for
// menus opened from the keyboard only.
function useMenuFocus() {
  const trigger = useRef(null), keyboard = useRef(false)
  return {
    trigger: { ref: trigger, onPointerDown: () => { keyboard.current = false }, onKeyDown: () => { keyboard.current = true } },
    content: { onCloseAutoFocus: event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true, focusVisible: keyboard.current }) } },
  }
}

function PlatformMenu({ browser }) {
  const menuFocus = useMenuFocus()
  return h(DropdownMenu.Root, { modal: false },
    h(DropdownMenu.Trigger, { ...menuFocus.trigger, className: 'org-social-crumb org-social-platform-crumb', 'aria-label': '平台：' + LABELS[browser.platform] }, h('span', { className: 'org-social-crumb-name' }, LABELS[browser.platform]), icon(ArrowDown01Icon, 14)),
    h(DropdownMenu.Portal, null, h(DropdownMenu.Content, { ...menuFocus.content, className: 'org-social-menu', align: 'start', sideOffset: 6, collisionPadding: 12 },
      h(DropdownMenu.RadioGroup, { value: browser.platform, onValueChange: value => browser.switchPlatform(value) },
        Object.keys(LABELS).map(id => h(DropdownMenu.RadioItem, { key: id, value: id, className: 'org-social-menu-item' },
          h('span', { className: 'org-social-menu-label' }, LABELS[id]),
          isPlatformOpen(id) ? null : h('span', { className: 'org-social-menu-note' }, '暂未开放'),
          h(DropdownMenu.ItemIndicator, { className: 'org-social-menu-check' }, icon(Tick02Icon, 14))))))))
}

function FolderStrip({ browser, disabled }) {
  const source = browser.source, query = browser.query(), list = useRef(null)
  const value = query.scope === 'folder' ? query.folderId : '__all'
  useEffect(() => { list.current?.querySelector('[data-state=active]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }) }, [value])
  const nearEnd = () => { const node = list.current; if (node && source.folderCursor && !source.folderLoading && !source.folderError && node.scrollWidth - node.scrollLeft - node.clientWidth < 80) void browser.loadFolders() }
  // A strip that does not overflow yet can never be scrolled to its end, so it keeps reading until it fills or ends.
  useEffect(nearEnd, [source.folders.length, source.folderCursor, source.folderLoading])
  return h(Tabs.Root, { value, onValueChange: next => { if (next === '__all') { source.favourite = ALL_FAVORITES; void browser.select('favorites') } else void browser.select('folder', next) } },
    h(Tabs.List, { className: 'org-social-strip', ref: list, 'aria-label': LABELS[source.platform] + '收藏夹', 'aria-keyshortcuts': '[ ]', onScroll: nearEnd },
      h(Tabs.Trigger, { className: 'org-social-chip', value: '__all', disabled }, '全部收藏'),
      ...source.folders.map(folder => h(Tabs.Trigger, { key: folder.id, className: 'org-social-chip', value: folder.id, disabled, 'aria-label': folder.name },
        h('span', { className: 'org-social-chip-name' }, folder.name), folder.count !== null && folder.count !== undefined ? h('span', { className: 'org-social-chip-count' }, folder.count) : null)),
      source.folderError ? h('button', { type: 'button', className: 'org-social-chip org-social-chip-error', onClick: () => void browser.loadFolders() }, '收藏夹读取失败，重试') : null))
}

export function SocialLibraryView({ call, active = true, floatSlot = null }) {
  const [, render] = useReducer(value => value + 1, 0)
  const settingsFocus = useMenuFocus()
  const [browser] = useState(() => new SocialBrowserState(call, render))
  const [parse] = useState(() => new ParseStore(call, render))
  const parseSearchRef = useRef(null)
  const [now, setNow] = useState(Date.now()), [confirmOpen, setConfirmOpen] = useState(false)
  const [search, setSearch] = useState(''), [searchOpen, setSearchOpen] = useState(false)
  // 素材 reads the account's own favourites and likes; 解析 keeps works read from share links; 对标 (tracking other
  // accounts) is listed but not open yet.
  const [view, setView] = useState('material')
  const parsing = view === 'parse'
  const searchRef = useRef(null), searchAvailable = useRef(false)
  const crumbsRef = useRef(null)
  useClippedEdges(crumbsRef)
  useEffect(() => {
    if (!active) return
    // On this page the shortcut belongs to the page in every state: the host binds the same keys to its session
    // search, so the event is taken at the window in the capture phase, before any host handler, and goes no further.
    // It opens the search only where there is a list to search.
    const onKey = event => {
      if (!isSearchShortcut(event)) return
      event.preventDefault(); event.stopImmediatePropagation()
      if (searchAvailable.current) (searchAvailable.current === 'parse' ? parseSearchRef : searchRef).current?.open()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [active])
  const rootRef = useRef(null), listRef = useRef(null), closeTimerRef = useRef(null)
  const dockRef = useRef(null), [sending, setSending] = useState([])
  const [showSkeleton, setShowSkeleton] = useState(false)
  const source = browser.source, query = browser.query(), status = source.status, connected = status.state === 'connected'
  const open = isPlatformOpen(source.platform)
  const selected = source.selected
  const needle = search.trim().toLowerCase()
  const items = needle ? query.items.filter(work => matches(work, needle)) : query.items
  const retrySeconds = Math.max(0, Math.ceil(((status.retryAt || 0) - now) / 1000))
  const readError = query.error || query.moreError || source.folderError || (['unavailable', 'paused'].includes(status.state) ? status.message : '')
  useEffect(() => {
    browser.disposed = false
    return () => { clearTimeout(closeTimerRef.current); browser.dispose() }
  }, [browser])
  // Parse records refresh while the page is in front (a card's progress shows under 素材 too) and stop polling behind it.
  useEffect(() => { parse.setActive(active); return () => parse.setActive(false) }, [parse, active])
  useEffect(() => () => parse.dispose(), [parse])
  useEffect(() => {
    if (!active) { browser.suspend(); return }
    void browser.initialize()
  }, [browser, browser.platform, active])
  useEffect(() => {
    if (!source.qrOpen || !active || status.state !== 'authorizing') return
    const controller = new AbortController(); let timer
    const poll = async () => {
      try { await browser.pollAuth(controller.signal) }
      catch (error) { if (!controller.signal.aborted) { source.authError = error.message; browser.notify() } }
      if (!controller.signal.aborted) timer = setTimeout(poll, 1000)
    }
    timer = setTimeout(poll, 1000)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [browser, source, source.qrOpen, status.state, active])
  useEffect(() => {
    if (!status.retryAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [status.retryAt])
  useEffect(() => {
    setShowSkeleton(false)
    if (!query.loading || query.loaded) return
    const timer = setTimeout(() => setShowSkeleton(true), 150)
    return () => clearTimeout(timer)
  }, [query, query.loading, query.loaded])
  // The list unmounts under 解析, so coming back puts it where it was.
  useLayoutEffect(() => { if (listRef.current) listRef.current.scrollTop = query.scrollTop }, [query, parsing])
  // Searching needs the whole list: the platform has no search for favorites, so the remaining pages load in turn.
  useEffect(() => {
    if (active && connected && needle && query.loaded && query.cursor && !query.loading && !query.moreError && !query.error) void browser.loadWorks()
  }, [active, connected, needle, query, query.loaded, query.cursor, query.loading, query.moreError, query.error, query.items.length])
  const maybeLoad = () => {
    const node = listRef.current
    if (active && connected && !needle && query.loaded && !query.loading && !query.moreError && !query.error && query.cursor && node && node.scrollHeight - node.scrollTop - node.clientHeight <= 600) void browser.loadWorks()
  }
  useEffect(maybeLoad, [active, connected, query.items.length, query.cursor, query.loading, query.moreError, query.error])
  // 收藏 returns to the folder last open there; 喜欢 has no folders.
  function pickSource(value) {
    if (value === 'likes') void browser.select('likes')
    else void browser.select('favorites')
  }
  function stepFolder(delta) {
    if (!connected || query.scope === 'likes') return
    const keys = [ALL_FAVORITES, ...source.folders.map(folder => 'folder:' + folder.id)]
    const next = keys[keys.indexOf(source.selection) + delta]
    if (!next) return
    if (next === ALL_FAVORITES) { source.favourite = ALL_FAVORITES; void browser.select('favorites') } else void browser.select('folder', next.slice('folder:'.length))
  }
  function onKeyDown(event) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.target.closest?.('input, textarea, [contenteditable="true"], [role="menu"], [role="dialog"]')) return
    if (!parsing && (event.key === '[' || event.key === ']')) { event.preventDefault(); stepFolder(event.key === '[' ? -1 : 1) }
  }
  function openDetail(work, event) {
    clearTimeout(closeTimerRef.current)
    source.selected = { work, trigger: event.currentTarget, keyboard: event.detail === 0, index: 0, scrollTop: 0, detail: null, error: '' }; browser.notify()
  }
  function stepDetail(delta) {
    const index = items.findIndex(work => work.id === selected?.work.id) + delta
    const work = items[index]
    if (!work) return
    const trigger = rootRef.current?.querySelector(`[data-work-id="${work.id}"] .org-social-card-open`) || selected.trigger
    source.selected = { work, trigger, keyboard: selected.keyboard, index: 0, scrollTop: 0, detail: null, error: '', entered: true }; browser.notify()
  }
  function closeDetail() {
    if (!selected || selected.closing) return
    selected.closing = true; browser.notify()
    closeTimerRef.current = setTimeout(() => {
      if (source.selected !== selected) return
      source.selected = null; browser.notify()
    }, reducedMotion() ? 0 : 200)
  }

  const settings = h(DropdownMenu.Root, { modal: false },
    h(DropdownMenu.Trigger, { ...settingsFocus.trigger, asChild: true }, h(IconButton, { label: '连接设置' }, icon(Settings01Icon, 18))),
    h(DropdownMenu.Portal, null, h(DropdownMenu.Content, { ...settingsFocus.content, className: 'org-social-menu', sideOffset: 6, align: 'end', collisionPadding: 12 },
      open ? h(DropdownMenu.Item, { className: 'org-social-menu-item', disabled: Boolean(source.busy), onSelect: () => void browser.control('open-window') }, '打开登录窗口') : null,
      open ? h(DropdownMenu.Item, { className: 'org-social-menu-item', disabled: Boolean(source.busy) || status.state === 'paused', onSelect: () => void browser.control('connect') }, '扫码登录') : null,
      open && status.state === 'paused' ? h(DropdownMenu.Item, { className: 'org-social-menu-item', disabled: retrySeconds > 0 || Boolean(source.busy), onSelect: () => void browser.control('verify') }, '继续读取') : null,
      open ? h(DropdownMenu.Separator, { className: 'org-social-menu-separator' }) : null,
      h(DropdownMenu.Item, { className: 'org-social-menu-item org-social-menu-danger', disabled: !status.hasSavedSession || Boolean(source.busy), onSelect: () => setConfirmOpen(true) }, '清除登录资料'))))
  const confirmDialog = h(Dialog.Root, { open: confirmOpen, onOpenChange: setConfirmOpen }, h(Dialog.Portal, null, h(Dialog.Overlay, { className: 'org-social-overlay' }), h(Dialog.Content, { className: 'org-social-dialog org-social-auth', 'aria-describedby': undefined, onPointerDownOutside: event => event.preventDefault() },
    h(Dialog.Title, null, '清除' + LABELS[source.platform] + '登录资料'), h(Feedback, { message: source.notice }),
    h('div', { className: 'org-social-auth-actions' }, h(Dialog.Close, { asChild: true }, h('button', { type: 'button', className: 'org-social-button' }, '取消')),
      h('button', { type: 'button', className: 'org-social-button org-social-danger', 'aria-disabled': Boolean(source.busy) || undefined, onClick: async () => { if (source.busy) return; await browser.control('disconnect'); if (browser.source.status.state === 'disconnected') setConfirmOpen(false) } }, '退出并清除登录')))))

  const login = ['disconnected', 'login-required', 'authorizing'].includes(status.state) || (!status.hasSavedSession && !connected)
  const material = view === 'material'
  const showBrowse = open && !login && material
  const parseUiState = parseUi(parse)
  searchAvailable.current = parsing ? (parse.visible.length && !parseUiState.viewer ? 'parse' : false) : showBrowse && query.loaded && !selected && !source.qrOpen && !confirmOpen
  function pickView(next) { setView(next); setSearchOpen(false); setSearch('') }
  const openRecord = id => { pickView('parse'); reveal(parse, id) }
  // 下载 is how a person thinks of it; the files come from 内容解析. A new work is parsed where it is: the card shows its
  // stage and a dot flies into the parse ball, and the page stays on 素材, since the person rarely wants the files right
  // then. A work already parsed goes to its record. Only platforms 内容解析 reads take part.
  const cardParse = Object.hasOwn(PARSE_PLATFORMS, source.platform) ? {
    recordOf: work => parse.forWork(source.platform, work.id, work.sourceUrl),
    sending: work => sending.some(item => item.key === work.id),
    download: (work, from) => {
      const record = parse.forWork(source.platform, work.id, work.sourceUrl)
      if (record) return openRecord(record.id)
      if (sending.some(item => item.key === work.id)) return
      setSending(list => [{ key: work.id, title: nameOf(work), cover: work.cover, platform: source.platform }, ...list])
      requestAnimationFrame(() => dockRef.current?.receive(from))
      parse.submit(work.sourceUrl).catch(error => toast(parse, error.message)).finally(() => setSending(list => list.filter(item => item.key !== work.id)))
    },
  } : null
  // The viewer shrinks back into its card, and the dot leaves from that card's 下载.
  const downloadDetail = cardParse && selected ? () => {
    const work = selected.work
    closeDetail()
    const card = [...(rootRef.current?.querySelectorAll('[data-work-id]') || [])].find(node => node.dataset.workId === String(work.id))
    cardParse.download(work, card?.querySelector('.org-social-cover')?.getBoundingClientRect())
  } : null
  const refreshHint = readError ? '刷新，上次读取失败：' + readError : '刷新'
  const bar = h('header', { className: 'org-social-top', 'data-window-drag': true, 'data-vora-band': true },
    h('nav', { className: 'org-social-crumbs', ref: crumbsRef, 'aria-label': '位置' },
      h('h1', { 'data-vora-band-title': true }, '内容运营'),
      h(Segment, { band: true, label: '视图', value: view, onChange: pickView, options: [{ value: 'material', label: '素材' }, { value: 'parse', label: '解析' }, { value: 'bench', label: '对标', pending: true }] }),
      parsing ? null : h('span', { className: 'org-social-slash', 'aria-hidden': true }, '/'), parsing ? null : h(PlatformMenu, { browser }),
      showBrowse && (connected || query.loaded) ? h(Segment, { label: '来源', value: query.scope === 'likes' ? 'likes' : 'favorites', onChange: pickSource, disabled: !connected,
        options: [{ value: 'favorites', label: h(React.Fragment, null, solid(StarIcon), '收藏') }, { value: 'likes', label: h(React.Fragment, null, solid(FavouriteIcon), '喜欢') }] }) : null),
    h('span', { className: 'org-social-grow' }),
    parsing ? h(ParseTools, { store: parse, SearchBox, searchRef: parseSearchRef }) : null,
    showBrowse && query.loaded ? h(SearchBox, { ref: searchRef, value: search, open: searchOpen, onChange: setSearch, onOpenChange: next => { setSearchOpen(next); if (!next) setSearch('') } }) : null,
    showBrowse ? h(IconButton, { label: readError ? '刷新，上次读取失败' : '刷新', hint: refreshHint, className: 'org-social-refresh', 'aria-busy': query.loading || undefined, onClick: () => { if (!query.loading) void browser.refresh() } },
      icon(RefreshIcon, 18), readError ? h('span', { className: 'org-social-dot', 'aria-hidden': true }) : null) : null,
    parsing ? null : settings)

  let content
  if (!material) content = h(WholeState, { title: '对标账号暂未开放', text: '' })
  else if (!open) content = h(WholeState, { title: closedMessage(source.platform), text: status.hasSavedSession ? '此前保存的登录资料可以在连接设置里清除' : '' })
  else if (login) content = h(WholeState, { title: '登录' + LABELS[source.platform], text: status.message || '扫码后读取你的收藏和喜欢', action: '扫码登录', primary: true, busy: Boolean(source.busy), onAction: () => void browser.control('connect') })
  else if (!query.loaded && query.loading) content = showSkeleton ? h('div', { className: 'org-social-grid', 'aria-hidden': true }, ...Array.from({ length: 10 }, (_, i) => h('div', { key: i, className: 'org-social-skeleton' }))) : null
  else if (!query.items.length && (query.error || status.state === 'unavailable' || (status.state === 'paused' && !query.loaded))) {
    content = status.state === 'paused'
      ? h(WholeState, { title: '读取已暂停', text: status.message, action: retrySeconds ? retrySeconds + ' 秒后可继续' : '继续读取', busy: retrySeconds > 0 || Boolean(source.busy), onAction: () => void browser.control('verify') })
      : h(WholeState, { title: '没能读到' + (query.scope === 'likes' ? '喜欢' : '收藏'), text: query.error || status.message, action: '重试', busy: query.loading, onAction: () => void browser.refresh() })
  } else if (!query.loaded && !connected) content = h(WholeState, { title: '正在恢复连接', text: '' })
  else {
    content = h(React.Fragment, null,
      status.state === 'paused' ? h('div', { className: 'org-social-banner', role: 'alert' }, h('p', null, status.message),
        h('button', { type: 'button', className: 'org-social-quiet', 'aria-disabled': retrySeconds > 0 || Boolean(source.busy) || undefined, onClick: () => { if (!retrySeconds && !source.busy) void browser.control('verify') } }, retrySeconds ? retrySeconds + ' 秒后可继续' : '继续读取')) : null,
      source.notice ? h('p', { className: 'org-social-notice', role: 'status' }, source.notice) : null,
      needle ? h('div', { className: 'org-social-results', role: 'status' },
        h('span', null, items.length ? '找到 ' + items.length + ' 个作品' : '没有找到「' + search.trim() + '」相关的作品'),
        query.cursor && !query.moreError ? h('span', { className: 'org-social-results-more' }, '正在读取更多收藏…') : null,
        query.scope === 'folder' ? h('button', { type: 'button', className: 'org-social-quiet', onClick: () => { source.favourite = ALL_FAVORITES; void browser.select('favorites') } }, '在全部收藏中搜索') : null) : null,
      h(Feedback, { message: query.error, retry: () => void browser.refresh() }),
      items.length ? h(WorkGrid, { items, selected, onOpen: openDetail, parse: cardParse })
        : !needle && query.loaded ? h('p', { className: 'org-social-list-empty' }, query.scope === 'folder' ? '这个收藏夹还没有作品' : query.scope === 'likes' ? '还没有喜欢的作品' : '还没有收藏的作品') : null,
      query.loaded && (query.loading || query.moreError) ? h('div', { className: 'org-social-more', role: 'status' }, query.moreError ? h(Feedback, { message: query.moreError, retry: () => void browser.retryWorks() }) : '正在读取更多…') : null)
  }

  return h(Tooltip.Provider, TIP_TIMING, h('section', { className: 'org-social', ref: rootRef, tabIndex: -1, 'aria-label': '内容运营', 'data-searching': (parsing ? parseUiState.searchOpen : searchOpen) || undefined, onKeyDown },
    bar,
    h('div', { className: 'org-social-panel', 'data-vora-stage-panel': true },
      parsing ? h(ParseView, { store: parse, active }) : h(React.Fragment, null,
        showBrowse && (connected || query.loaded) && query.scope !== 'likes' ? h(FolderStrip, { browser, disabled: !connected }) : null,
        h('main', { className: 'org-social-main', ref: listRef, 'aria-busy': query.loading || undefined, onScroll: () => { query.scrollTop = listRef.current.scrollTop; maybeLoad() } }, content)),
      h(ParseToast, { store: parse })),
    material ? h(ParseDock, { ref: dockRef, store: parse, slot: floatSlot, pending: sending, onOpenRecord: openRecord, onOpenAll: () => pickView('parse') }) : null,
    selected ? h(Dialog.Root, { open: true, onOpenChange: next => { if (!next) closeDetail() } },
      h(WorkReader, { selection: selected, source, call: browser.request.bind(browser), active: active && !selected.closing, blocked: !connected, items, onStep: stepDetail, onClose: closeDetail, onDownload: downloadDetail, fallbackFocus: rootRef })) : null,
    h(Dialog.Root, { open: source.qrOpen, onOpenChange: next => { if (!next) void browser.closeAuth() } }, h(Dialog.Portal, null,
      h(Dialog.Overlay, { className: 'org-social-overlay' }), h(Dialog.Content, { className: 'org-social-dialog org-social-auth', 'aria-describedby': undefined, onPointerDownOutside: event => event.preventDefault() },
        h(Dialog.Title, null, LABELS[source.platform] + '扫码登录'),
        h('div', { className: 'org-social-qr' }, status.auth?.imageUrl ? h('img', { src: status.auth.imageUrl, alt: LABELS[source.platform] + '官网登录二维码', onError: () => { source.authError = '二维码图片加载失败，请重新生成'; browser.notify() } }) : h('span', null, source.busy === 'connect' || status.state === 'authorizing' ? '正在读取官网二维码…' : '二维码暂不可用')),
        h('p', { role: 'status' }, status.auth?.imageUrl ? '等待扫码…' : status.message || '请在手机端确认'),
        h(Feedback, { message: source.authError || (status.state !== 'authorizing' && !connected ? status.message : ''), retry: !source.busy ? () => void browser.control('connect') : null, label: '重新生成二维码' }),
        h('div', { className: 'org-social-auth-actions' }, h('button', { type: 'button', className: 'org-social-button', onClick: () => void browser.closeAuth(), 'aria-label': '取消扫码登录' }, '取消'), h('button', { type: 'button', className: 'org-social-button', 'aria-disabled': Boolean(source.busy) || undefined, onClick: () => { if (!source.busy) void browser.control('open-window') } }, '打开登录窗口'))))),
    confirmDialog))
}

// An image set is a track of the previous, current and next image side by side, so a drag pulls the neighbour into view
// instead of exposing the black stage. Letting go past a short distance (or an arrow, a key) slides the track one
// image and only then moves the index; short of it, the track springs back. At either end the drag gives way only a
// little, and the images two away are fetched ahead so quick successive turns stay filled too.
const ImageGallery = React.forwardRef(function ImageGallery({ images, index, onChange, title, onExpand, onRatio, fullscreen = false }, ref) {
  const [failed, setFailed] = useState(false), [retry, setRetry] = useState(0)
  const [offset, setOffset] = useState(0), [moving, setMoving] = useState(0), [animate, setAnimate] = useState(false)
  const drag = useRef(null), dragged = useRef(false), timer = useRef(null), preloaded = useRef(new Map()), container = useRef(null)
  const many = images.length > 1
  // An image already loaded when it becomes current (cached, or the neighbour that slid in) fires no load event as the
  // current one, so it reports its shape here.
  useLayoutEffect(() => {
    const image = container.current?.querySelector('img[data-current]')
    if (image?.complete && image.naturalWidth && image.naturalHeight) onRatio?.(image.naturalWidth / image.naturalHeight)
  }, [index])
  useEffect(() => { setFailed(false); setRetry(0) }, [images[index]])
  useEffect(() => () => { clearTimeout(timer.current); preloaded.current.clear() }, [])
  useEffect(() => {
    for (const url of [images[index - 2], images[index + 2]]) {
      if (!url || preloaded.current.has(url) || typeof Image !== 'function') continue
      const loader = new Image()
      loader.decoding = 'async'; loader.src = url
      loader.decode?.().catch(() => {})
      preloaded.current.set(url, loader)
    }
  }, [images, index])
  function go(target) {
    if (target < 0 || target >= images.length || target === index || moving) return
    clearTimeout(timer.current)
    // A jump of more than one image (a progress dot) has no neighbour on the track to slide to.
    if (Math.abs(target - index) > 1 || reducedMotion()) { setAnimate(false); setOffset(0); onChange(target); return }
    setAnimate(true); setOffset(0); setMoving(target > index ? 1 : -1)
    timer.current = setTimeout(() => { setAnimate(false); setMoving(0); onChange(target) }, 250)
  }
  React.useImperativeHandle(ref, () => ({ step: delta => go(index + delta) }))
  const end = event => {
    const start = drag.current
    if (!start || start.id !== event.pointerId) return
    drag.current = null
    const dx = event.clientX - start.x, distance = Math.min(80, event.currentTarget.clientWidth * 0.15)
    dragged.current = start.moved
    setTimeout(() => { dragged.current = false })
    const target = index + (dx < 0 ? 1 : -1)
    if (start.moved && Math.abs(dx) > distance && target >= 0 && target < images.length) go(target)
    else { setAnimate(true); setOffset(0) }
  }
  const slides = [-1, 0, 1].map(step => index + step).filter(position => position >= 0 && position < images.length).map(position => {
    const current = position === index
    return h('div', { key: position, className: 'org-social-gallery-slide', style: { transform: 'translateX(' + (position - index) * 100 + '%)' }, 'aria-hidden': current ? undefined : true },
      current && failed ? null
        : h('img', { key: current && retry ? 'retry-' + retry : 'image', src: images[position], alt: current ? title + '，第' + (index + 1) + '张' : '', draggable: false, 'data-current': current || undefined,
          onLoad: event => { const image = event.currentTarget; if (image.hasAttribute('data-current') && image.naturalWidth && image.naturalHeight) onRatio?.(image.naturalWidth / image.naturalHeight) },
          onError: current ? () => setFailed(true) : undefined }))
  })
  const track = h('div', { className: 'org-social-gallery-track', 'data-animate': animate || undefined, style: { transform: 'translateX(calc(' + (-moving * 100) + '% + ' + offset + 'px))' } }, slides)
  return h('div', { ref: container, className: 'org-social-media org-social-gallery', 'data-fullscreen': fullscreen, 'data-dragging': offset && !animate ? true : undefined, 'aria-label': '作品图片',
    onKeyDown: event => {
      if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); event.stopPropagation(); go(index + (event.key === 'ArrowLeft' ? -1 : 1)) }
    },
    onPointerDown: event => {
      if (!many || moving || event.button !== 0 || event.target.closest('.org-social-gallery-controls, .org-social-gallery-dots, .org-social-media-error')) return
      drag.current = { id: event.pointerId, x: event.clientX, moved: false }
    },
    onPointerMove: event => {
      const start = drag.current
      if (!start || start.id !== event.pointerId) return
      let dx = event.clientX - start.x
      // Capture only once it is a drag: capturing on press would hand a plain click to the gallery, not the image.
      if (!start.moved && Math.abs(dx) > 4) { start.moved = true; setAnimate(false); event.currentTarget.setPointerCapture?.(event.pointerId) }
      if ((dx > 0 && index === 0) || (dx < 0 && index === images.length - 1)) dx /= 3
      if (start.moved) setOffset(dx)
    },
    onPointerUp: end, onPointerCancel: end,
    // A drag ends with a click on the image; it turned the page, so it must not also open the full-screen view.
    onClickCapture: event => { if (dragged.current) { event.preventDefault(); event.stopPropagation() } } },
    fullscreen ? h('div', { className: 'org-social-gallery-viewport' }, track) : h('button', { type: 'button', className: 'org-social-image-open', onClick: onExpand, 'aria-label': '全屏查看图片' }, track),
    // The retry sits over the stage beside the full-screen button, never inside it: a button cannot hold another.
    failed ? h('div', { className: 'org-social-media-error' }, h('p', { role: 'alert' }, '图片加载失败'), h('button', { type: 'button', className: 'org-social-button', onClick: () => { setFailed(false); setRetry(value => value + 1) } }, '重试读取媒体')) : null,
    many ? h('div', { className: 'org-social-gallery-controls' },
      h('button', { type: 'button', className: 'org-social-gallery-arrow', 'data-side': 'previous', onClick: () => go(index - 1), disabled: index === 0, 'aria-label': '上一张图片' }, icon(ArrowLeft01Icon)),
      h('button', { type: 'button', className: 'org-social-gallery-arrow', 'data-side': 'next', onClick: () => go(index + 1), disabled: index === images.length - 1, 'aria-label': '下一张图片' }, icon(ArrowRight01Icon))) : null,
    // Progress stays visible; only the arrows wait for hover or focus.
    many ? h('div', { className: 'org-social-gallery-dots', role: 'group', 'aria-label': '第 ' + (index + 1) + ' 张，共 ' + images.length + ' 张' },
      images.map((_, dot) => h('button', { key: dot, type: 'button', className: 'org-social-gallery-dot', 'aria-label': '第 ' + (dot + 1) + ' 张', 'aria-current': dot === index || undefined, onClick: () => go(dot) }))) : null)
})

// The reader grows out of the card it was opened from and shrinks back into it, so the person keeps their place.
function useCardMorph(node, selection) {
  useLayoutEffect(() => {
    const panel = node.current, cover = selection.trigger?.querySelector?.('.org-social-cover')
    if (!panel || selection.entered || reducedMotion()) return
    selection.entered = true
    if (!cover?.isConnected) return
    const from = cover.getBoundingClientRect(), to = panel.getBoundingClientRect()
    if (!from.width || !to.width) return
    panel.style.transition = 'none'
    panel.style.translate = `${from.left + from.width / 2 - (to.left + to.width / 2)}px ${from.top + from.height / 2 - (to.top + to.height / 2)}px`
    panel.style.scale = String(Math.max(from.width / to.width, 0.1))
    panel.style.opacity = '0.4'
    panel.getBoundingClientRect()
    requestAnimationFrame(() => { panel.style.transition = ''; panel.style.translate = ''; panel.style.scale = ''; panel.style.opacity = '' })
  }, [selection])
  useLayoutEffect(() => {
    const panel = node.current, cover = selection.trigger?.querySelector?.('.org-social-cover')
    if (!panel || !selection.closing || reducedMotion()) return
    panel.setAttribute('data-leaving', '')
    if (!cover?.isConnected) return
    const from = panel.getBoundingClientRect(), to = cover.getBoundingClientRect()
    if (!from.width || !to.width) return
    panel.style.translate = `${to.left + to.width / 2 - (from.left + from.width / 2)}px ${to.top + to.height / 2 - (from.top + from.height / 2)}px`
    panel.style.scale = String(Math.max(to.width / from.width, 0.1))
  }, [selection, selection.closing])
}

function WorkReader({ selection, source, call, onClose, onStep, onDownload, items, active, blocked, fallbackFocus }) {
  const [, render] = useReducer(value => value + 1, 0), [loading, setLoading] = useState(false), [mediaError, setMediaError] = useState(false), [detailRetry, setDetailRetry] = useState(0), [mediaRetry, setMediaRetry] = useState(0)
  const panelRef = useRef(null), closeRef = useRef(null), scrollRef = useRef(null), videoRef = useRef(null), imageTriggerRef = useRef(null), imageKeyboard = useRef(false), galleryRef = useRef(null), fullGalleryRef = useRef(null)
  // The text starts open; a choice to hide it holds while stepping through works in this reader.
  const [expanded, setExpanded] = useState(false), [textOpen, setTextOpen] = useState(true), [textShown, setTextShown] = useState(true)
  const textId = React.useId(), textTimer = useRef(null), textBody = useRef(null), textOpening = useRef(false)
  // The text unfolds from under its heading and folds back before it leaves the page; closed, it is gone from the
  // reading order. Opening mounts it closed, reads its style once so the browser has that state to start from, and
  // opens it in the same commit, so no frame callback is needed. Reduced motion switches at once.
  function toggleText() {
    clearTimeout(textTimer.current)
    if (textOpen) { setTextOpen(false); textTimer.current = setTimeout(() => setTextShown(false), reducedMotion() ? 0 : 200) }
    else { textOpening.current = true; setTextShown(true) }
  }
  useLayoutEffect(() => {
    if (!textOpening.current || !textShown) return
    textOpening.current = false
    if (textBody.current) getComputedStyle(textBody.current).opacity
    setTextOpen(true)
  }, [textShown])
  useEffect(() => () => clearTimeout(textTimer.current), [])
  // The reader takes the shape of the first media it measures and keeps it while open: turning images or works
  // letterboxes the next one inside the same frame instead of resizing the window under the pointer.
  const [ratio, setRatio] = useState(selection.work.coverWidth > 0 && selection.work.coverHeight > 0 ? selection.work.coverWidth / selection.work.coverHeight : 4 / 5)
  const measured = useRef(false)
  function measure(value) { if (!measured.current) { measured.current = true; setRatio(value) } }
  const detail = selection.detail, work = detail || selection.work, images = work.type === 'video' ? [] : work.images?.length ? work.images : work.cover ? [work.cover] : [], index = Math.min(selection.index, Math.max(0, images.length - 1))
  const position = items.findIndex(row => row.id === selection.work.id)
  // Douyin keeps one text (its title is the text); a separate title only shows when it differs from the body.
  const body = work.description || titleOf(work), heading = work.title && work.title !== body ? work.title : ''
  const facts = [
    ['发布', work.publishedAt ? dateOf(work.publishedAt) : null],
    ['点赞', work.likeCount !== undefined ? compact(work.likeCount) : null],
    ['收藏', work.collectCount !== undefined ? compact(work.collectCount) : null],
    ['评论', work.commentCount !== undefined ? compact(work.commentCount) : null],
  ].filter(([, value]) => value !== null)
  useCardMorph(panelRef, selection)
  useEffect(() => {
    const controller = new AbortController()
    if (!active || blocked || (selection.detail && !selection.error)) return () => controller.abort()
    setLoading(true); selection.error = ''
    call('detail', source, { id: selection.work.id }, controller.signal).then(result => {
      if (!controller.signal.aborted && source.selected === selection) { selection.detail = result; render() }
    }).catch(error => { if (!controller.signal.aborted) { selection.error = error.message; render() } }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [selection, detailRetry, active, blocked])
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = selection.scrollTop
    return () => {
      if (scrollRef.current) selection.scrollTop = scrollRef.current.scrollTop
      const video = videoRef.current; if (video) { video.pause(); video.removeAttribute('src'); video.load() }
    }
  }, [selection])
  useEffect(() => { if (!active || blocked) videoRef.current?.pause() }, [active, blocked])
  useEffect(() => { if (!active) setExpanded(false) }, [active])
  useEffect(() => setMediaError(false), [selection, index, mediaRetry])
  function change(next) { if (next >= 0 && next < images.length) { selection.index = next; render() } }
  let link = ''
  try { const url = new URL(work.sourceUrl); if (url.protocol === 'https:' && !url.username && !url.password && ['www.douyin.com', 'www.xiaohongshu.com'].includes(url.hostname)) link = url.href } catch {}
  const stage = work.type !== 'video' && images.length
    ? h(ImageGallery, { ref: galleryRef, images, index, onChange: change, title: titleOf(work), onRatio: measure, onExpand: event => { imageTriggerRef.current = event.currentTarget; imageKeyboard.current = event.detail === 0; setExpanded(true) } })
    : h('div', { className: 'org-social-media', 'aria-label': '作品媒体' },
      mediaError ? h('div', { className: 'org-social-media-error' }, h('p', { role: 'alert' }, '视频加载失败'), h('button', { type: 'button', className: 'org-social-button', onClick: () => { setMediaError(false); setMediaRetry(value => value + 1) } }, '重试读取媒体'))
        : work.type === 'video' && work.video ? h(VideoStage, { key: work.video + mediaRetry, ref: videoRef, src: work.video, poster: work.cover || undefined, title: titleOf(work), autoPlay: false, onRatio: measure, onError: () => setMediaError(true) })
          : work.cover ? h('img', { className: 'org-social-preview-poster', src: work.cover, alt: titleOf(work) })
            : h('p', { role: 'status' }, loading ? '正在加载预览…' : detail ? '平台未提供可预览媒体' : '媒体等待加载'))
  return h(Dialog.Portal, null,
    h(Dialog.Overlay, { className: 'org-social-overlay org-social-reader-overlay', 'data-leaving': selection.closing || undefined }),
    h(Dialog.Content, { ref: panelRef, className: 'org-social-dialog org-social-reader', style: { '--reader-media-ratio': ratio }, 'aria-describedby': undefined,
    // Focus goes to the panel, not its first control, so a pointer open shows no stray tooltip; a keyboard open
    // lands on 关闭 so Enter or Escape leaves at once. Focus the reader moves itself carries a ring only when the
    // reader was opened from the keyboard: after a pointer open, Escape or the arrow keys must not light up the card.
    onOpenAutoFocus: event => { event.preventDefault(); (selection.keyboard ? closeRef.current : panelRef.current)?.focus({ preventScroll: true }) },
    onEscapeKeyDown: event => { if (document.querySelector('[data-image-viewer]')) event.preventDefault() },
    onKeyDown: event => {
      if (event.defaultPrevented || event.target.closest?.('input, textarea, video, [data-image-viewer]')) return
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        const delta = event.key === 'ArrowUp' ? -1 : 1
        event.preventDefault()
        if (items[position + delta]) onStep(delta)
      } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && images.length > 1) { event.preventDefault(); galleryRef.current?.step(event.key === 'ArrowLeft' ? -1 : 1) }
    },
    // Focus returns to the card of the work last shown, which may differ from the one first opened.
    onCloseAutoFocus: event => { event.preventDefault(); (selection.trigger?.isConnected ? selection.trigger : fallbackFocus.current)?.focus({ preventScroll: true, focusVisible: selection.keyboard }) } },
    h(Dialog.Title, { className: 'org-social-sr-only' }, nameOf(work)),
    h('div', { className: 'org-social-detail' },
      h('div', { className: 'org-social-detail-stage' }, stage,
        items.length > 1 ? h('div', { className: 'org-social-steps' },
          h(IconButton, { label: '上一个作品', side: 'left', className: 'org-social-step', 'aria-keyshortcuts': 'ArrowUp', 'aria-disabled': position <= 0 || undefined, onClick: () => { if (position > 0) onStep(-1) } }, icon(ArrowUp01Icon, 18)),
          h(IconButton, { label: '下一个作品', side: 'left', className: 'org-social-step', 'aria-keyshortcuts': 'ArrowDown', 'aria-disabled': position >= items.length - 1 || undefined, onClick: () => { if (position < items.length - 1) onStep(1) } }, icon(ArrowDown01Icon, 18))) : null),
      h('aside', { className: 'org-social-detail-side' },
        h('header', { className: 'org-social-detail-head' },
          work.authorAvatar ? h('img', { className: 'org-social-detail-avatar', src: work.authorAvatar, alt: '' }) : h('span', { className: 'org-social-detail-avatar', 'aria-hidden': true }, (work.author || '?').slice(0, 1)),
          h('span', { className: 'org-social-detail-author' }, work.author || '未知作者'),
          onDownload ? h(IconButton, { label: '下载', onClick: onDownload }, icon(Download04Icon, 18)) : null,
          link ? h(Tooltip.Root, null, h(Tooltip.Trigger, { asChild: true }, h('a', { className: 'org-social-icon', href: link, target: '_blank', rel: 'noopener noreferrer', 'aria-label': '在' + LABELS[source.platform] + '打开' }, icon(LinkSquare01Icon, 18))),
            h(Tooltip.Portal, null, h(Tooltip.Content, { className: 'org-social-tooltip', side: 'bottom', sideOffset: 6, collisionPadding: 8 }, '在' + LABELS[source.platform] + '打开'))) : null,
          h(IconButton, { label: '关闭预览', ref: closeRef, onClick: onClose }, icon(Cancel01Icon, 18))),
        h('div', { className: 'org-social-detail-scroll', ref: scrollRef, onScroll: () => { selection.scrollTop = scrollRef.current.scrollTop } },
          h(Feedback, { message: selection.error || (blocked ? source.status.message || '连接恢复后可以读取详情' : ''), retry: !blocked ? () => setDetailRetry(value => value + 1) : null, label: '重试读取详情' }),
          facts.length ? h('dl', { className: 'org-social-meta' }, facts.map(([label, value]) => h('div', { key: label, className: 'org-social-meta-row' },
            h('dt', null, label), h('span', { className: 'org-social-meta-leader', 'aria-hidden': true }), h('dd', null, value)))) : null,
          h('section', { className: 'org-social-text' },
            h('button', { type: 'button', className: 'org-social-disclosure', 'aria-expanded': textOpen, 'aria-controls': textId, onClick: toggleText },
              h('span', null, textOpen ? '收起正文' : '显示正文'), icon(ArrowDown01Icon, 16)),
            textShown ? h('div', { id: textId, ref: textBody, className: 'org-social-text-body', 'data-state': textOpen ? 'open' : 'closed' },
              heading ? h('h2', { className: 'org-social-detail-title' }, heading) : null,
              h('p', { className: 'org-social-description' }, body)) : null)))),
    h(Dialog.Root, { open: expanded, onOpenChange: setExpanded }, h(Dialog.Portal, null,
      h(Dialog.Overlay, { className: 'org-social-overlay org-social-image-overlay' }),
      h(Dialog.Content, { className: 'org-social-dialog org-social-image-viewer', 'data-image-viewer': true, 'aria-describedby': undefined,
        onKeyDown: event => {
          if (event.key === 'Escape') { event.stopPropagation(); setExpanded(false) }
          if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); event.stopPropagation(); fullGalleryRef.current?.step(event.key === 'ArrowLeft' ? -1 : 1) }
        },
        onCloseAutoFocus: event => { event.preventDefault(); imageTriggerRef.current?.focus({ preventScroll: true, focusVisible: imageKeyboard.current }) } },
        h(Dialog.Title, { className: 'org-social-sr-only' }, '全屏图片预览'),
        h(Dialog.Close, { asChild: true }, h('button', { type: 'button', className: 'org-social-gallery-arrow org-social-image-close', 'aria-label': '关闭全屏图片' }, icon(Cancel01Icon))),
        h(ImageGallery, { ref: fullGalleryRef, images, index, onChange: change, title: titleOf(work), fullscreen: true }))))))
}
