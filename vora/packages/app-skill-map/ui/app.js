// The 技能地图 page: the top band, the filter list, the map stage, the detail panel and the install dialog.
import * as React from 'react'
import { Popover, Tabs, Tooltip } from 'radix-ui'
import { IconButton, PortalContainer, SkillMapSelect } from './controls.js'
import { mountStage } from './engine/stage.js'
import { AddIcon, AlertIcon, FilterIcon, FitIcon, RescanIcon, SearchIcon, SettingsIcon, SpinnerIcon, UpdateIcon, ZoomInIcon, ZoomOutIcon } from './icons.js'
import { InstallDialog } from './install.js'
import { count, otherKey, passes, prepare, readPrefs, searchHits, states, storePrefs, summary } from './model.js'
import { DetailPanel } from './panel.js'
import { SettingsDialog } from './settings.js'
import { Toast, useToast } from './toast.js'

const h = React.createElement
const { useEffect, useMemo, useRef, useState } = React
const VIEWS = [['hex', '蜂巢'], ['mind', '思维导图']]
const GROUPS = [{ value: 'purpose', label: '按用途' }, { value: 'owner', label: '按归属' }]
// Below this width the detail panel covers the map as a sheet and the filter list opens from a button.
const SHEET_BELOW = 960
const LEGEND_BELOW = 720
const NO_FILTER = { state: '', agent: '', facet: '' }

function Legend({ data, view, onToggle }) {
  const row = (kind, id, label) => {
    const on = view.filter[kind] === id, n = count(data, view, kind, id)
    return h('button', { key: kind + id, type: 'button', className: 'skm-legend-row', 'aria-pressed': on, 'data-empty': n ? undefined : 'true', onClick: () => onToggle(kind, id) },
      h('span', { className: 'skm-legend-label' }, label), h('span', { className: 'skm-legend-count' }, n))
  }
  const k = otherKey(view.groupKey)
  return h('div', { className: 'skm-legend-groups' },
    h('div', { className: 'skm-legend-group', role: 'group', 'aria-label': '状态' }, states(data).map((s) => row('state', s.id, s.label))),
    h('div', { className: 'skm-legend-group', role: 'group', 'aria-label': k === 'owner' ? '归属' : '用途' }, data[k + 's'].filter((v) => data.skills.some((s) => s[k] === v)).map((v) => row('facet', v, v))),
    h('div', { className: 'skm-legend-group', role: 'group', 'aria-label': '装在' }, data.agents.filter((a) => data.skills.some((s) => s.agents.includes(a.id))).map((a) => row('agent', a.id, a.name))))
}

function Search({ data, view, query, setQuery, onPick, inputRef }) {
  const container = React.useContext(PortalContainer)
  const [open, setOpen] = useState(false)
  const list = useRef(null)
  const hits = searchHits(data, view)
  const pick = (id) => { setOpen(false); setQuery(''); inputRef.current?.blur(); onPick(id) }
  return h(Popover.Root, { open: open && !!view.query, onOpenChange: setOpen },
    h(Popover.Anchor, { asChild: true }, h('div', { className: 'skm-search' },
      h(SearchIcon, { className: 'skm-search-icon' }),
      h('input', {
        ref: inputRef, className: 'skm-search-input', type: 'search', autoComplete: 'off', spellCheck: false, value: query,
        placeholder: '搜名字、备注或标签', 'aria-label': '搜索技能',
        onChange: (e) => { setQuery(e.target.value); setOpen(true) },
        onFocus: () => setOpen(true),
        onKeyDown: (e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'ArrowDown') { e.preventDefault(); list.current?.querySelector('button')?.focus() }
          if (e.key === 'Enter' && hits[0]) { e.preventDefault(); pick(hits[0].id) }
          if (e.key === 'Escape' && (open || query)) { e.preventDefault(); if (open && view.query) setOpen(false); else { setQuery(''); e.currentTarget.blur() } }
        },
      }),
      h('kbd', { className: 'skm-kbd skm-search-key', 'aria-hidden': true }, '/'))),
    h(Popover.Portal, { container },
      h(Popover.Content, {
        ref: list, className: 'skm-menu skm-hits', align: 'start', sideOffset: 6, collisionPadding: 12, 'aria-label': '搜索结果',
        onOpenAutoFocus: (e) => e.preventDefault(),
        onCloseAutoFocus: (e) => e.preventDefault(),
        onInteractOutside: (e) => { if (inputRef.current?.contains(e.target)) e.preventDefault() },
        onKeyDown: (e) => {
          const items = [...list.current.querySelectorAll('button')], at = items.indexOf(document.activeElement)
          if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(items.length - 1, at + 1)]?.focus() }
          if (e.key === 'ArrowUp') { e.preventDefault(); if (at <= 0) inputRef.current?.focus(); else items[at - 1].focus() }
        },
      },
      hits.length
        ? hits.map((s) => h('button', { key: s.id, type: 'button', className: 'skm-menu-item skm-hit', onClick: () => pick(s.id) }, h('b', null, s.name), h('small', null, summary(s))))
        : h('p', { className: 'skm-hits-empty' }, `没有找到「${query.trim()}」${Object.values(view.filter).some(Boolean) ? '，还开着筛选' : ''}`))))
}

export function createSkillMapApp({ call }) {
  return function SkillMapApp() {
    const [root, setRoot] = useState(null)
    const [width, setWidth] = useState(0)
    const [data, setData] = useState(null)
    const [loadError, setLoadError] = useState(null)
    const [prefs, setPrefsState] = useState(readPrefs)
    const [filter, setFilter] = useState(NO_FILTER)
    const [query, setQuery] = useState('')
    const [picked, setPicked] = useState([])
    const [acting, setActing] = useState(false)
    const [scanning, setScanning] = useState(false)
    const [checking, setChecking] = useState(null)
    const [installing, setInstalling] = useState(false)
    const [settingsOpen, setSettingsOpen] = useState(false)
    const [legendOpen, setLegendOpen] = useState(false)
    const toast = useToast()
    const stageRef = useRef(null)
    const els = { box: useRef(null), map: useRef(null), fly: useRef(null), names: useRef(null), peek: useRef(null), probe: useRef(null) }
    const searchRef = useRef(null)

    const view = useMemo(() => ({ filter, query: query.trim().toLowerCase(), groupKey: prefs.groupKey }), [filter, query, prefs.groupKey])
    const sheet = width > 0 && width < SHEET_BELOW
    const legendFloats = width > 0 && width < LEGEND_BELOW
    const byId = useMemo(() => new Map((data?.skills ?? []).map((s) => [s.id, s])), [data])
    const selected = picked.map((id) => byId.get(id)).filter(Boolean)

    function setPrefs(patch) {
      setPrefsState((current) => { const next = { ...current, ...patch }; storePrefs(next); return next })
    }

    useEffect(() => {
      if (root === null) return undefined
      const observer = new ResizeObserver(() => setWidth(root.getBoundingClientRect().width))
      observer.observe(root)
      return () => observer.disconnect()
    }, [root])

    function accept(next) {
      const value = prepare(next)
      setData(value)
      setPicked((ids) => ids.filter((id) => value.skills.some((s) => s.id === id)))
      return value
    }

    useEffect(() => {
      const controller = new AbortController()
      call('map/get', undefined, controller.signal).then(accept, (e) => { if (!controller.signal.aborted) setLoadError(e.message) })
      return () => controller.abort()
    }, [])

    // The stage lives as long as the page; data, filters and selection are pushed into it.
    useEffect(() => {
      const stage = mountStage(Object.fromEntries(Object.entries(els).map(([k, ref]) => [k, ref.current])), {
        onSelect: (ids, { focus }) => select(ids, focus),
        onIsland: (name) => select(stageData.current.skills.filter((s) => s[stageView.current.groupKey] === name && passes(s, stageView.current)).map((s) => s.id), false),
      })
      stageRef.current = stage
      return () => { stage.dispose(); stageRef.current = null }
    }, [])
    const stageData = useRef(null)
    const stageView = useRef(view)
    stageView.current = view
    stageData.current = data

    useEffect(() => { stageRef.current?.setGroup(prefs.groupKey) }, [prefs.groupKey])
    useEffect(() => { stageRef.current?.setVisible((s) => passes(s, view)) }, [view])
    useEffect(() => {
      if (data === null) return
      const stage = stageRef.current
      stage.setData(data)
      stage.show(prefs.view)
    }, [data])
    useEffect(() => { if (data !== null) stageRef.current?.show(prefs.view) }, [prefs.view])
    useEffect(() => { stageRef.current?.setPicked(picked) }, [picked])
    useEffect(() => {
      const left = legendFloats ? 12 : 236
      stageRef.current?.setInsets({ l: left, t: 16, r: 64, b: 16 })
    }, [legendFloats])

    function select(ids, focus) {
      setPicked(ids)
      if (focus && ids.length === 1) requestAnimationFrame(() => stageRef.current?.focus(ids[0]))
    }

    async function mark(set, ids = picked) {
      try { accept(await call('marks/save', { ids, set })) }
      catch (e) { toast.show(`没有保存：${e.message}`) }
    }
    // Installs, removals and updates offer undo instead of asking first: all of them can be restored.
    async function act(endpoint, payload, say, pending) {
      if (acting) return
      setActing(true)
      if (pending) toast.show(pending, { stay: true })
      try {
        const result = await call(endpoint, payload)
        accept(result.map)
        const text = say(result) + (result.bad?.length ? `，${result.bad.length} 个没成功：${result.bad[0]}` : '')
        if (result.undo) toast.show(text, { undo: () => act('trash/restore', { id: result.undo }, () => '已恢复') })
        else toast.show(text)
      } catch (e) {
        toast.show(e.message)
      } finally {
        setActing(false)
      }
    }
    async function rescan() {
      if (scanning) return
      setScanning(true)
      const before = new Set(data?.skills.map((s) => s.id))
      try {
        const next = accept(await call('map/scan'))
        const added = next.skills.filter((s) => !before.has(s.id)).length, gone = [...before].filter((id) => !next.skills.some((s) => s.id === id)).length
        toast.show(added || gone ? `新增 ${added} 个，消失 ${gone} 个` : '扫描完成，没有增减')
      } catch (e) {
        toast.show(`扫描没有完成：${e.message}`)
      } finally {
        setScanning(false)
      }
    }
    async function checkUpdates() {
      if (checking || !data) return
      setChecking({ done: 0, total: 0 })
      toast.show('正在检查更新', { stay: true })
      const poll = setInterval(() => {
        call('progress/get').then((p) => { if (p?.total) { setChecking(p); toast.show(`正在检查更新，${p.done} / ${p.total} 个来源`, { stay: true }) } }, () => {}) // The check itself reports failure.
      }, 700)
      try {
        const next = accept(await call('updates/check'))
        const n = (k) => next.skills.filter((s) => s.update === k).length
        const lack = next.skills.filter((s) => s.copies.some((c) => c.update?.missing)).length
        toast.show(`${n('behind') ? `${n('behind')} 个有更新` : '都是最新的'}${lack ? `，其中 ${lack} 个缺文件` : ''}${n('failed') ? `，${n('failed')} 个没查到，详情里有原因` : ''}`)
      } catch (e) {
        toast.show(`检查没有完成：${e.message}`)
      } finally {
        clearInterval(poll)
        setChecking(null)
      }
    }
    function toggleFilter(kind, id) {
      setFilter((current) => ({ ...current, [kind]: current[kind] === id ? '' : id }))
      if (prefs.view === 'mind') requestAnimationFrame(() => stageRef.current?.fit())
    }

    function onKeyDown(event) {
      if (event.defaultPrevented || event.nativeEvent.isComposing) return
      const typing = /^(INPUT|TEXTAREA)$/.test(event.target.tagName)
      if (event.key === 'Escape') {
        if (typing) { event.target.blur(); event.preventDefault(); return }
        // The Host closes the whole app on an Escape nobody claimed: only claim it when something closes.
        if (legendOpen) { setLegendOpen(false); event.preventDefault(); return }
        if (picked.length) { setPicked([]); event.preventDefault() }
        return
      }
      if (typing || event.metaKey || event.ctrlKey || event.altKey || !data || installing || settingsOpen) return
      const zoom = { '+': 1.5, '=': 1.5, '-': 1 / 1.5 }[event.key]
      if (event.key === '/') { event.preventDefault(); searchRef.current?.focus() }
      else if (event.key === 'n' || event.key === 'N') { event.preventDefault(); setInstalling(true) }
      else if (zoom) stageRef.current?.zoom(zoom)
      else if (event.key === '0') stageRef.current?.fit()
      else if (VIEWS[event.key - 1]) setPrefs({ view: VIEWS[event.key - 1][0] })
    }

    const filters = Object.values(filter).filter(Boolean).length
    return h('main', {
      ref: setRoot, className: 'vora-skill-map', tabIndex: -1, 'data-app-autofocus': true, 'aria-label': '技能地图', onKeyDown,
    },
    h(Tooltip.Provider, { delayDuration: 150, skipDelayDuration: 500 }, h(PortalContainer.Provider, { value: root },
      h(Tabs.Root, { className: 'skm-frame', value: prefs.view, onValueChange: (value) => setPrefs({ view: value }) },
        h('header', { className: 'skm-bar', 'data-window-drag': true, 'data-vora-band': true },
          h('h1', { className: 'skm-title', 'data-vora-band-title': true }, '技能地图'),
          h(Tabs.List, { className: 'skm-segment', 'aria-label': '视图', 'data-vora-band-tabs': true },
            VIEWS.map(([value, label], i) => h(Tabs.Trigger, { key: value, value, className: 'skm-segment-item', title: undefined, 'aria-keyshortcuts': String(i + 1) }, label))),
          h(SkillMapSelect, { label: '分组方式', value: prefs.groupKey, options: GROUPS, onValueChange: (groupKey) => { setFilter((f) => ({ ...f, facet: '' })); setPrefs({ groupKey }) } }),
          h('span', { className: 'skm-spacer' }),
          data ? h(Search, { data, view, query, setQuery, onPick: (id) => select([id], true), inputRef: searchRef }) : null,
          h('div', { className: 'skm-tools' },
            h(IconButton, { label: '安装技能', keys: 'N', disabled: !data, onClick: () => setInstalling(true) }, h(AddIcon)),
            h(IconButton, { label: '重新扫描本机', busy: scanning, disabled: !data, onClick: rescan }, h(RescanIcon)),
            h(IconButton, { label: checking?.total ? `正在检查更新，${checking.done} / ${checking.total}` : '检查更新', busy: !!checking, disabled: !data, onClick: checkUpdates }, h(UpdateIcon)),
            h(IconButton, { label: '设置', onClick: () => setSettingsOpen(true) }, h(SettingsIcon)))),
        h('div', { className: 'skm-stage', 'data-vora-stage-panel': true },
          h('div', { className: 'skm-body', 'data-sheet': sheet && selected.length ? 'true' : 'false' },
            h('div', { ref: els.box, className: 'skm-canvas-box', 'aria-busy': data === null || undefined, inert: sheet && selected.length ? '' : undefined },
              h('canvas', { ref: els.map, className: 'skm-canvas', 'aria-label': '技能地图，拖动移动，按住 Command 滚动缩放，点技能看详情' }),
              h('canvas', { ref: els.fly, className: 'skm-canvas skm-fly', 'aria-hidden': true }),
              h('div', { ref: els.names, className: 'skm-names' }),
              h('div', { ref: els.peek, className: 'skm-peek', 'aria-hidden': true }),
              h('span', { ref: els.probe, className: 'skm-probe', 'aria-hidden': true }),
              data === null && loadError === null ? h('div', { className: 'skm-wait' }, h(SpinnerIcon, { className: 'skm-spin' })) : null,
              loadError === null ? null : h('div', { className: 'skm-load-error', role: 'alert' }, h(AlertIcon), h('span', null, loadError)),
              data === null ? null : legendFloats
                ? h(Popover.Root, { open: legendOpen, onOpenChange: setLegendOpen },
                  h(Popover.Trigger, { className: 'skm-filter-button', 'aria-label': filters ? `筛选，已开 ${filters} 个` : '筛选' }, h(FilterIcon), filters ? h('span', null, filters) : null),
                  h(Popover.Portal, { container: root }, h(Popover.Content, { className: 'skm-menu skm-legend-popover', align: 'start', sideOffset: 6, collisionPadding: 12, 'aria-label': '筛选' },
                    h(Legend, { data, view, onToggle: toggleFilter }))))
                : h('nav', { className: 'skm-legend', 'aria-label': '筛选' }, h(Legend, { data, view, onToggle: toggleFilter })),
              data === null ? null : h('div', { className: 'skm-zoom', role: 'group', 'aria-label': '缩放' },
                h(IconButton, { label: '放大', keys: '+', size: 'sm', side: 'left', onClick: () => stageRef.current?.zoom(1.5) }, h(ZoomInIcon)),
                h(IconButton, { label: '缩小', keys: '-', size: 'sm', side: 'left', onClick: () => stageRef.current?.zoom(1 / 1.5) }, h(ZoomOutIcon)),
                h(IconButton, { label: '看全图', keys: '0', size: 'sm', side: 'left', onClick: () => stageRef.current?.fit() }, h(FitIcon)))),
            data && selected.length ? h(DetailPanel, {
              data, all: selected, sheet, busy: acting, call,
              onClose: () => setPicked([]), onSelect: (ids, { focus }) => select(ids, focus), onMark: mark, onAct: act,
            }) : null),
          h(Toast, { toast })),
        data ? h(InstallDialog, {
          open: installing, onOpenChange: setInstalling, data, call, agents: prefs.agents, onAgents: (agents) => setPrefs({ agents }),
          onDone: (map, names, text) => {
            const next = accept(map)
            const ids = names.filter((n) => next.skills.some((s) => s.id === n))
            if (ids.length) select(ids, ids.length === 1)
            toast.show(text)
          },
        }) : null,
        h(SettingsDialog, {
          open: settingsOpen, onOpenChange: setSettingsOpen, call,
          onSaved: (res) => {
            if (res?.map) accept(res.map)
            toast.show('设置已保存')
          },
        })))))
  }
}
