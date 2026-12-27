import * as React from 'react'
import { Autocomplete } from '@base-ui/react/autocomplete'
import { Combobox } from '@base-ui/react/combobox'
import { ClippedText, Confirm, Hint, PartnerSelect, PortalContainer, Shortened, confirmSkipped } from './controls.js'
import { AllIcon, AttachmentIcon, CheckIcon, ChevronIcon, ConversationIcon, FavoritesIcon, FileIcon, FolderAddIcon, PlanIcon, FolderIcon, ForwardIcon, LockIcon, ModelLogo, PlusIcon, RecentIcon, SearchIcon, ShieldAlertIcon, ShieldIcon, SourceMark, StarIcon } from './icons.js'
import { MENU_ROW, attachMenuHighlight } from '../../ui/menu-highlight.mjs'
import { modelNote } from './model-notes.js'
import { engineName } from '../core/engine/engine-names.js'

const h = React.createElement

/**
 * Anchor for the suggestions of what is being typed: the composer's top edge, the element's own left and width,
 * so they never cover the text. A toolbar button's menu opens right above the button instead.
 * @param {() => Element | null} element Reads the element the suggestions belong to.
 * @returns {() => object | null} Anchor getter for a Positioner.
 */
export function composerAnchor(element) {
  return () => {
    const trigger = element()
    const box = trigger?.closest('.pc-composer')
    if (!box) return trigger ?? null
    return {
      contextElement: trigger,
      getBoundingClientRect() {
        const own = trigger.getBoundingClientRect()
        const outer = box.getBoundingClientRect()
        return new DOMRect(own.left, outer.top, own.width, outer.height)
      },
    }
  }
}
const { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } = React

export const DEFAULT_EFFORT = 'default'
// Cindy's agent switch confirmation, which the user can choose to skip from then on.
const ENGINE_SWITCH_CONFIRM = 'engine-switch'
// The permission modes by id (core/engine/permissions.js): the one a route naming none means, and the one that asks nothing.
const ASK_FIRST = 'ask'
const FULL_ACCESS = 'full'
export const PERMISSION_ICONS = Object.freeze({ ask: LockIcon, auto: ShieldIcon, full: ShieldAlertIcon })
const routeKey = (engine, provider, model) => JSON.stringify([engine, provider, model])
const failureText = error => error?.message || String(error)
export { engineName }
// A source that offers nothing now is named in the picker by why, with what
// the engine says can be done about it on this computer (EngineCatalog
// failures); choosing that row opens Settings · Models.
export const ABSENT_LABELS = Object.freeze({ missing: '未安装', 'signed-out': '未登录', disconnected: '已断开' })

const ALL_VIEW = 'all'
const VIEWS = Object.freeze([{ id: 'recent', label: '最近', mark: h(RecentIcon) }, { id: 'favorites', label: '收藏', mark: h(FavoritesIcon) }, { id: ALL_VIEW, label: '全部', mark: h(AllIcon) }])
const sourceView = source => `source:${routeKey(source.engine, source.id, '')}`
const PICKER_EMPTY = { recent: '还没有选过模型', favorites: '点模型右侧的星标收藏', search: '没有匹配的模型' }

// `description` is what the search reads: the engine's sentence and its Chinese, so either finds the model.
function modelItem(source, row, note) {
  return { key: routeKey(source.engine, source.id, row.id), kind: 'model', engine: source.engine, provider: source.id, model: row.id, name: row.name, sourceName: source.name, description: `${row.description ?? ''} ${modelNote(row.description)}`, note }
}

function absentItem(failure) {
  return { key: `absent:${failure.engine}:${failure.id}`, kind: 'absent', name: ABSENT_LABELS[failure.code] ?? '暂不可用', note: failure.action ?? failure.message }
}

// The rows of the model panel: what the search finds across every source, or
// the chosen view of the rail. Recent and starred models a source no longer
// lists are left out; in a mixed list each row names its source.
function viewGroups({ view, query, sources, failures, picks }) {
  const models = sources.flatMap(source => source.models.map(row => modelItem(source, row, source.name)))
  const byKey = new Map(models.map(item => [item.key, item]))
  const picked = list => list.map(row => byKey.get(routeKey(row.engine, row.provider, row.model))).filter(Boolean)
  if (query) return [{ value: 'search', label: null, items: models.filter(item => `${item.name} ${item.sourceName} ${item.description}`.toLowerCase().includes(query)) }]
  if (view === 'recent') return [{ value: 'recent', label: '最近使用', items: picked(picks.recent) }]
  if (view === 'favorites') return [{ value: 'favorites', label: '收藏', items: picked(picks.favorites) }]
  const listed = view === ALL_VIEW ? sources : sources.filter(source => sourceView(source) === view)
  return [
    ...listed.map(source => ({ value: sourceView(source), label: source.name, items: source.models.map(row => modelItem(source, row, modelNote(row.description))) })),
    ...(view === ALL_VIEW ? failures.map(failure => ({ value: `absent:${failure.engine}:${failure.id}`, label: failure.name, items: [absentItem(failure)] })) : []),
  ]
}

// The efforts a model can be given, as the options of its menu. A model that names no default of its own gets a
// "默认" option, which leaves the choice to the engine.
export const effortBase = detail => detail?.efforts.find(effort => effort.id === detail.defaultEffort)?.id ?? null
export function effortChoices(detail) {
  if (!detail?.efforts.length) return []
  const base = effortBase(detail)
  return [...(base ? [] : [{ value: DEFAULT_EFFORT, label: '默认' }]), ...detail.efforts.map(effort => ({ value: effort.id, label: effort.name, ...(effort.id === base ? { note: '默认' } : {}) }))]
}

// Whether `to` lies in the triangle from `from` to the near edge of `box`: the pointer is on its way to that menu.
function heading(from, to, box) {
  const edge = box.left >= to.x ? box.left : box.right
  const side = (ax, ay, bx, by) => (bx - ax) * (to.y - ay) - (by - ay) * (to.x - ax)
  const turns = [side(from.x, from.y, edge, box.top), side(edge, box.top, edge, box.bottom), side(edge, box.bottom, from.x, from.y)]
  return turns.every(turn => turn >= 0) || turns.every(turn => turn <= 0)
}

// An empty group is left out, so an empty view shows the panel's empty line.
const pickerGroups = options => viewGroups(options).filter(group => group.items.length > 0)

// The model panel of the composer's toolbar, as Cindy's unified selector: a
// search over every source, a rail of views (recent, starred, all, each
// source) and rows naming each model; the row the pointer or the keys are on opens to a second line, its
// source or what it is for. The logo keeps the left of both lines, the star, tick and arrow the right.
// A model with thinking efforts opens them beside its row, on hover or the right arrow key; the panel stays where
// it is. Choosing an effort there takes the model with it, so model and effort are one choice (`effort` is the
// current one, `details` what each listed model offers, read by `onDescribe` when the panel opens).
// The panel opens above the composer, with the current model highlighted.
function ModelPicker({ model, provider, name, current, effort, details, catalog, picks, pending, sessionEngine, busy, tone, pickRequest, onOpen, onDescribe, onChoose, onFavorite, onOpenEngines }) {
  const container = useContext(PortalContainer)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [view, setView] = useState(ALL_VIEW)
  const trigger = useRef(null)
  const input = useRef(null)
  const detach = useRef(null)
  const rows = useRef(null)
  const frame = useRef(null)
  const efforts = useRef(null)
  const trail = useRef([])
  const intent = useRef(0)
  const [beside, setBeside] = useState(null)
  const lastPick = useRef(pickRequest)
  // Focus given back on closing keeps the ring only for a panel the keyboard opened (U-034), even when Esc closes it.
  const openedBy = useRef('keyboard')
  const giveBackFocus = useCallback(() => {
    trigger.current?.focus({ focusVisible: openedBy.current === 'keyboard' })
    return false
  }, [])
  const list = useCallback(node => {
    rows.current = node
    detach.current?.()
    detach.current = node ? attachMenuHighlight(node, node.querySelector(':scope > .pc-glide'), { keyboardSource: input.current }) : null
  }, [])
  const sources = catalog.sources.filter(source => source.models.length)
  const search = query.trim().toLowerCase()
  // Another list starts from its top: the parked highlight would hold the old position, past the end of a shorter one.
  useLayoutEffect(() => { if (rows.current) rows.current.scrollTop = 0 }, [view, search])
  const groups = pickerGroups({ view, query: search, sources, failures: catalog.failures, picks })
  const selected = groups.flatMap(group => group.items).find(item => item.key === current) ?? null
  const empty = search ? PICKER_EMPTY.search : PICKER_EMPTY[view] ?? ''

  const effortLabel = effortChoices(details[current]).find(option => option.value === effort)?.label ?? ''
  const shown = beside && effortChoices(details[beside.key])

  function closeEfforts() {
    clearTimeout(intent.current)
    setBeside(null)
  }
  function change(next) {
    setOpen(next && !busy)
    if (next && !busy) {
      onOpen()
      onDescribe(sources.flatMap(source => source.models.map(row => ({ engine: source.engine, provider: source.id, model: row.id }))))
    }
    if (!next) {
      setQuery('')
      closeEfforts()
    }
  }
  function openEfforts(row, focus = false) {
    clearTimeout(intent.current)
    const key = row.dataset.key
    setBeside(details[key]?.efforts.length ? { key, top: row.getBoundingClientRect().top - frame.current.getBoundingClientRect().top - 4, focus } : null)
  }
  // A row takes over after a moment; while the pointer heads for the open menu, the rows it crosses wait longer (DESIGN §6.3).
  function aim(row) {
    clearTimeout(intent.current)
    if (beside?.key === row.dataset.key) return
    const [from, to] = [trail.current[0], trail.current.at(-1)]
    const crossing = beside && efforts.current && from && from !== to && heading(from, to, efforts.current.getBoundingClientRect())
    intent.current = setTimeout(() => openEfforts(row), crossing ? 300 : 120)
  }
  useEffect(() => () => clearTimeout(intent.current), [])
  // The menu keeps inside the panel's height and opens on the side that has room.
  useLayoutEffect(() => {
    const node = efforts.current
    if (!beside || !node) return
    const box = frame.current.getBoundingClientRect()
    node.style.top = `${Math.max(0, Math.min(beside.top, box.height - node.offsetHeight))}px`
    node.dataset.side = node.ownerDocument.defaultView.innerWidth - 12 - box.right >= node.offsetWidth + 6 ? 'right' : 'left'
    if (beside.focus) (node.querySelector('[aria-checked="true"]') ?? node.querySelector('[role="menuitemradio"]'))?.focus()
    return attachMenuHighlight(node, node.querySelector(':scope > .pc-glide'))
  }, [beside])

  useEffect(() => {
    if (pickRequest === lastPick.current) return
    lastPick.current = pickRequest
    if (!busy) {
      openedBy.current = 'pointer'
      change(true)
    }
  }, [pickRequest])

  return h(Combobox.Root, {
    items: groups, filteredItems: groups, filter: null, open, onOpenChange: change, value: selected, inputValue: query,
    onInputValueChange: (value, details) => { if (details?.reason === 'input-change') setQuery(value) },
    onValueChange: item => {
      if (!item) return
      setOpen(false)
      setQuery('')
      if (item.kind === 'model') onChoose(item)
      else onOpenEngines()
    },
    isItemEqualToValue: (item, value) => item.key === value?.key, itemToStringLabel: item => item?.name ?? '', itemToStringValue: item => item?.key ?? '',
  },
  h(Shortened, { label: effortLabel ? `${name} ${effortLabel}` : name }, h(Combobox.Trigger, {
    ref: trigger, className: 'pc-select-trigger pc-model-trigger', 'data-variant': 'bar', 'data-tone': tone, 'data-pending': pending ? 'true' : undefined,
    onPointerDown: () => { openedBy.current = 'pointer' }, onKeyDown: () => { openedBy.current = 'keyboard' },
    'aria-label': effortLabel ? `模型：${name}，思考档位：${effortLabel}` : `模型：${name}`, 'aria-busy': busy ? 'true' : undefined, 'aria-disabled': busy ? 'true' : undefined,
  },
  model ? h(ModelLogo, { model, name, provider }) : null,
  h('span', { className: 'pc-select-value' }, name),
  effortLabel ? h('span', { className: 'pc-model-effort' }, effortLabel) : null,
  h(ChevronIcon, { className: 'pc-chevron' }))),
  h(Combobox.Portal, { container },
    h(Combobox.Positioner, { ref: frame, className: 'pc-suggest-positioner', anchor: trigger, side: 'top', align: 'start', sideOffset: 8, collisionPadding: 12 },
      h(Combobox.Popup, { className: 'pc-menu pc-model-panel', 'aria-label': '选择模型', initialFocus: input, finalFocus: giveBackFocus },
        h('label', { className: 'pc-suggest-search' },
          h(SearchIcon),
          h(Combobox.Input, {
            ref: input, className: 'pc-suggest-field', placeholder: '搜索模型', 'aria-label': '搜索模型',
            onKeyDown: event => {
              const row = rows.current?.querySelector('[data-highlighted]')
              if (event.key !== 'ArrowRight' || event.currentTarget.selectionStart !== query.length || !details[row?.dataset.key]?.efforts.length) return
              event.preventDefault()
              openEfforts(row, true)
            },
          })),
        h('div', { className: 'pc-model-body' },
          h('div', { className: 'pc-model-rail', role: 'group', 'aria-label': '模型分类' },
            [...VIEWS, ...sources.map(source => ({ id: sourceView(source), label: source.name, mark: h(SourceMark, { engine: source.engine, provider: source.id, name: source.name }) }))].map(item => h('button', {
              key: item.id, type: 'button', className: 'pc-model-view', 'aria-pressed': !search && view === item.id ? 'true' : 'false',
              // A click goes back to the search, where the arrow keys move through the rows; the keyboard stays on the rail.
              onClick: event => { setView(item.id); setQuery(''); closeEfforts(); if (event.detail > 0) input.current?.focus({ focusVisible: false }) },
            }, item.mark, h(ClippedText, { className: 'pc-model-view-name', text: item.label })))),
          h('div', {
            ref: list, className: 'pc-model-list', onScroll: closeEfforts,
            onPointerMove: event => {
              const now = event.timeStamp
              trail.current = [...trail.current.filter(point => now - point.at < 60), { x: event.clientX, y: event.clientY, at: now }]
            },
          },
            h('span', { className: 'pc-glide', 'aria-hidden': 'true' }),
            pending ? h('p', { className: 'pc-model-warning', role: 'note' }, `选回 ${engineName(sessionEngine)} 的模型，就取消换到 ${engineName(pending)}。`) : null,
            h(Combobox.Empty, { className: 'pc-suggest-empty' }, empty),
            h(Combobox.List, null, (group, index) => h(React.Fragment, { key: group.value },
              index > 0 ? h(Combobox.Separator, { className: 'pc-menu-separator' }) : null,
              h(Combobox.Group, { items: group.items, className: 'pc-suggest-group' },
                // A chosen source already names its only group on the rail.
                group.label && (search || view === ALL_VIEW || groups.length > 1) ? h(Combobox.GroupLabel, { className: 'pc-suggest-label' }, group.label) : null,
                h(Combobox.Collection, null, item => {
                  const favorite = item.kind === 'model' && picks.favorites.some(row => routeKey(row.engine, row.provider, row.model) === item.key)
                  return h(Combobox.Item, {
                    key: item.key, value: item, className: 'pc-model-row', [MENU_ROW]: '', 'data-kind': item.kind, 'data-key': item.key,
                    'data-beside': beside?.key === item.key ? '' : undefined, onPointerEnter: event => aim(event.currentTarget),
                  },
                    item.kind === 'model' ? h(ModelLogo, { model: item.model, name: item.name, provider: item.provider }) : null,
                    h('span', { className: 'pc-model-name' },
                      h('span', { className: 'pc-model-title' }, item.name),
                      item.key === current && effortLabel ? h('span', { className: 'pc-model-effort' }, effortLabel) : null),
                    item.kind === 'model' ? h(Hint, { label: favorite ? '取消收藏' : '收藏' }, h('button', {
                      type: 'button', className: 'pc-model-star', tabIndex: -1, 'aria-label': favorite ? `取消收藏 ${item.name}` : `收藏 ${item.name}`, 'aria-pressed': favorite ? 'true' : 'false',
                      onPointerDown: event => { event.preventDefault(); event.stopPropagation() },
                      onClick: event => { event.stopPropagation(); onFavorite(item, !favorite) },
                    }, h(StarIcon))) : null,
                    h(Combobox.ItemIndicator, { className: 'pc-model-check' }, h(CheckIcon)),
                    details[item.key]?.efforts.length ? h('span', { className: 'pc-model-more' }, h(ForwardIcon)) : null,
                    item.note ? h(ClippedText, { className: 'pc-model-note', text: item.note }) : null)
                }))))))),
      shown?.length ? h('div', {
        ref: efforts, className: 'pc-menu pc-model-efforts', role: 'menu', 'aria-label': '思考档位',
        onPointerEnter: () => clearTimeout(intent.current),
        onKeyDown: event => {
          const options = [...event.currentTarget.querySelectorAll('[role="menuitemradio"]')]
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
          if (step) {
            event.preventDefault()
            options[(options.indexOf(event.target) + step + options.length) % options.length].focus()
          } else if (event.key === 'ArrowLeft' || event.key === 'Escape') {
            // Back to the list; the panel stays open.
            event.preventDefault()
            event.stopPropagation()
            closeEfforts()
            input.current?.focus()
          }
        },
      },
        h('span', { className: 'pc-glide', 'aria-hidden': 'true' }),
        h('div', { className: 'pc-menu-label' }, '思考档位'),
        shown.map(option => h('button', {
          key: option.value, type: 'button', role: 'menuitemradio', className: 'pc-menu-item', [MENU_ROW]: '', 'aria-checked': beside.key === current && option.value === effort ? 'true' : 'false',
          // The search keeps the focus for a pointer, so the arrow keys still move through the rows.
          onPointerDown: event => event.preventDefault(),
          onClick: () => {
            const item = groups.flatMap(group => group.items).find(row => row.key === beside.key)
            change(false)
            if (item) onChoose(item, option.value)
          },
        },
          h('span', { className: 'pc-menu-text' }, h('span', null, option.label), option.note ? h('span', { className: 'pc-menu-note' }, option.note) : null),
          beside.key === current && option.value === effort ? h('span', { className: 'pc-menu-check' }, h(CheckIcon)) : null))) : null)))
}

// The model and thinking effort of the partner, in the composer's toolbar:
// what answers next is chosen where the message is written. A change takes
// effect from the next model request, and the timeline notes it. Every
// engine's models are listed; one of another engine than the session runs
// on is a switch, asked about first and made when the next message goes
// (partners-plan §5.3), so the picker shows it from then on. A source that
// offers nothing now (Codex not installed or signed out) stays listed with
// what to do, and everything else works as before. Choosing a model takes
// its default effort; an effort chosen beside the model takes both at once.
// `permission: false` leaves the permission control out where there is no
// project to protect; a mode wider than asking is still shown, so access
// that was widened is never out of sight.
// `engineSwitch` names the newest switch row of the timeline: when a switch
// is made, the picker reads the routes again, so it knows which engine the
// session now runs on. `modelChange` names the newest model-change note: a
// model or effort chosen elsewhere (the partner's own self_profile_update)
// is read again, so the toolbar shows it and a later effort change starts
// from it; `conversed` says whether the conversation has anything
// a switch carries over. `onSwitchRegistered` hears of a switch the user has
// just registered for the next message (`{ engine, model }` by name), so the
// composer can say so for a moment; while it waits, the model name stays accented.
// `picker: false` leaves the model out (a partner's own chat, whose models belong to the partner and are chosen in
// its settings); only when it has none does `unavailable('choose')` stand in, since nothing can be sent then.
// `onPermissions` hears `{ current, options, busy, choose }` whenever it changes and shows the choice in a place of its
// own, so it is not drawn here; asking about full access stays here.
export function ModelControls({ picker = true, onPermissions, unavailable, call, chatId, permission = true, onNotice, engineSwitch, modelChange, conversed, onSwitchRegistered, onOpenEngines, onModelReady, pickRequest, onSetup }) {
  const [state, setState] = useState({ phase: 'loading', chatId, view: null, catalog: null, picks: null, permissions: null })
  const [details, setDetails] = useState({})
  const described = useRef({ chatId: null, keys: new Set() })
  const [confirmingFull, setConfirmingFull] = useState(false)
  const [busy, setBusy] = useState('')
  const [asking, setAsking] = useState(null)
  const lastPick = useRef(pickRequest)
  // The dialog keeps its words while it closes.
  const asked = useRef(null)
  if (asking) asked.current = asking

  // Another partner starts empty; a read after a switch, or on opening the
  // panel, keeps what is shown until it answers.
  const read = useCallback(() => {
    let live = true
    call('partners/model', { chatId }).then(
      ({ catalog, picks, workModes: _modes, permissionModes: permissions, ...view }) => { if (live) setState({ phase: 'ready', chatId, view, catalog, picks, permissions }) },
      error => { if (live) { setState(current => (current.phase === 'ready' && current.chatId === chatId ? current : { phase: 'error', chatId, view: null, catalog: null, picks: null, permissions: null })); onNotice(`读取模型失败：${failureText(error)}`) } },
    )
    return () => { live = false }
  }, [chatId])
  useEffect(() => {
    setState(current => (current.chatId === chatId ? current : { phase: 'loading', chatId, view: null, catalog: null, picks: null, permissions: null }))
    return read()
  }, [chatId, engineSwitch, modelChange])

  const route = state.view?.route
  const fallback = state.catalog?.fallback
  const engine = route?.engine ?? null
  const provider = route?.provider ?? fallback?.provider ?? null
  const modelId = route?.model ?? fallback?.model ?? null
  const listed = state.catalog?.sources.find(source => source.engine === engine && source.id === provider)?.models.find(row => row.id === modelId)
  const modelName = listed?.name ?? modelId
  // The efforts of each model asked about, with its own default, read once for this chat.
  const describe = useCallback(routes => {
    if (described.current.chatId !== chatId) {
      described.current = { chatId, keys: new Set() }
      setDetails({})
    }
    const { keys } = described.current
    for (const row of routes) {
      const key = routeKey(row.engine, row.provider, row.model)
      if (keys.has(key)) continue
      keys.add(key)
      call('partners/model/describe', { chatId, ...row }).then(
        value => { if (described.current.keys === keys) setDetails(known => ({ ...known, [key]: value })) },
        () => { keys.delete(key) },
      )
    }
  }, [chatId])
  useEffect(() => {
    if (engine && provider && modelId) describe([{ engine, provider, model: modelId }])
  }, [describe, engine, provider, modelId])
  useEffect(() => {
    onModelReady?.(!(state.phase === 'ready' && !modelId))
  }, [state.phase, modelId])
  useEffect(() => {
    if (pickRequest === lastPick.current) return
    lastPick.current = pickRequest
    if (state.phase === 'ready' && !state.catalog.sources.some(source => source.models.length)) onSetup?.()
  }, [pickRequest])

  // Full access is asked about every time it is entered (Cindy); any other mode is taken at once.
  const choosePermission = value => (value === FULL_ACCESS ? setConfirmingFull(true) : permit(value))
  useEffect(() => {
    onPermissions?.(state.permissions && { ...state.permissions, busy: busy === 'permission', choose: choosePermission })
  }, [state.permissions, busy, chatId])

  if (state.phase !== 'ready') return unavailable ? h('div', { className: 'pc-model-controls' }, unavailable(state.phase)) : null
  async function change(kind, payload) {
    setBusy(kind)
    try {
      const value = await call('partners/model/set', { chatId, ...payload })
      setState(current => ({ ...current, view: value }))
      // Another engine offers its own permission modes.
      if (value.route.engine !== engine) read()
      if (kind === 'model' && value.pending) {
        const chosen = state.catalog.sources.find(source => source.engine === payload.engine && source.id === payload.provider)?.models.find(row => row.id === payload.model)
        onSwitchRegistered({ engine: payload.engine, model: chosen?.name ?? payload.model })
      }
    } catch (error) {
      onNotice(`切换模型失败：${failureText(error)}`)
    } finally {
      setBusy('')
    }
  }
  // A mode of the engine the next message goes to; the timeline notes the change.
  async function permit(mode) {
    setBusy('permission')
    try {
      const { permissionModes: permissions, ...view } = await call('partners/permission/set', { chatId, mode })
      setState(current => ({ ...current, view, permissions }))
    } catch (error) {
      onNotice(`切换审批方式失败：${failureText(error)}`)
    } finally {
      setBusy('')
    }
  }
  async function favorite(item, on) {
    try {
      const picks = await call('partners/model/favorite', { engine: item.engine, provider: item.provider, model: item.model, favorite: on })
      setState(current => ({ ...current, picks }))
    } catch (error) {
      onNotice(`${on ? '收藏' : '取消收藏'}失败：${failureText(error)}`)
    }
  }
  const sources = state.catalog.sources.filter(source => source.models.length)
  if (!sources.length && !unavailable) return null
  const current = engine && provider && modelId ? routeKey(engine, provider, modelId) : ''
  // The model's own default is chosen by naming no effort, so the route keeps following the model.
  const routeOf = (item, effort) => ({
    engine: item.engine, provider: item.provider, model: item.model,
    ...(effort && effort !== DEFAULT_EFFORT && effort !== effortBase(details[item.key]) ? { reasoningEffort: effort } : {}),
  })
  function choose(item, effort) {
    // Another engine than the one the session runs on rebuilds its context, so it is asked about,
    // unless the user chose not to be asked again (Cindy). A waiting switch does not count as asked.
    if (item.engine !== state.view.engine && !confirmSkipped(ENGINE_SWITCH_CONFIRM)) {
      setAsking({ ...item, effort })
      return
    }
    change(item.key === current ? 'effort' : 'model', routeOf(item, effort))
  }
  const shownPermission = !onPermissions && state.permissions?.options.length > 1 && (permission || state.permissions.current !== ASK_FIRST)
  return h('div', { className: 'pc-model-controls' },
    !sources.length ? unavailable('empty') : !picker ? (modelId ? null : unavailable('choose')) : h(ModelPicker, {
      model: modelId, provider, name: modelName || '选择模型', current, catalog: state.catalog, picks: state.picks, busy: busy === 'model' || busy === 'effort',
      effort: route?.reasoningEffort ?? effortBase(details[current]) ?? DEFAULT_EFFORT, details,
      tone: modelId ? undefined : 'caution', pickRequest,
      pending: state.view.pending ? engine : null, sessionEngine: state.view.engine,
      onOpen: read, onDescribe: describe,
      onChoose: choose, onFavorite: favorite, onOpenEngines,
    }),
    shownPermission ? h(PartnerSelect, {
      label: '审批方式', variant: 'bar', value: state.permissions.current, busy: busy === 'permission',
      tone: state.permissions.current === FULL_ACCESS ? 'caution' : undefined,
      groups: [{ options: state.permissions.options.map(mode => ({ value: mode.id, label: mode.name, description: mode.description, icon: PERMISSION_ICONS[mode.id] })) }],
      onValueChange: choosePermission,
    }) : null,
    h(Confirm, {
      open: confirmingFull, onOpenChange: open => { if (!open && busy !== 'permission') setConfirmingFull(false) }, busy: busy === 'permission',
      title: '开启完全访问？',
      description: '这段对话之后可以修改这台电脑上的任意文件、联网执行命令，都不再问你。随时可以在这里改回来。',
      action: '开启', cancel: '先不开', danger: true,
      onConfirm: async () => {
        await permit(FULL_ACCESS)
        setConfirmingFull(false)
      },
    }),
    h(Confirm, {
      open: asking !== null, onOpenChange: open => { if (!open && busy !== 'model') setAsking(null) }, busy: busy === 'model',
      title: `换到 ${engineName(asked.current?.engine)}？`,
      // A partner that has not spoken yet has nothing to carry over (B-006).
      description: conversed
        ? `下一条消息发出时换到 ${asked.current?.name}，新开一段 ${engineName(asked.current?.engine)} 会话：带上最近几轮原话和更早对话的提要，工具调用的细节带不过去。`
        : `下一条消息发出时换到 ${asked.current?.name}。`,
      action: '切换', cancel: '先不换', rememberKey: ENGINE_SWITCH_CONFIRM,
      onConfirm: async () => {
        await change('model', routeOf(asking, asking.effort))
        setAsking(null)
      },
    }))
}

// The chat's own commands. A draft that is nothing but `/name` runs it
// instead of being sent; in the `/` list they come first, and only for a word
// at the start of the draft. A skill of the same name is not offered.
export const PARTNER_COMMANDS = Object.freeze([
  { name: 'plan', label: '计划模式' },
  { name: 'compact', label: '上下文压缩' },
])

// A partner's own chat makes room by itself, so there is nothing to ask for.
export const TALK_COMMANDS = Object.freeze(PARTNER_COMMANDS.filter(command => command.name !== 'compact'))

export function commandOf(text, commands = PARTNER_COMMANDS) {
  const name = /^\/([a-z0-9-]+)$/.exec(text.trim())?.[1]
  return commands.find(command => command.name === name) ?? null
}

/** @returns {string | null} What `/plan` is asked to plan, when words follow it. */
export const planRequest = text => /^\/plan\s+(\S[\s\S]*)$/.exec(text.trim())?.[1] ?? null

// dsh-tool-skill's gesture grammar: only such a name loads its skill from a `/name` in the input.
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SUGGESTIONS_MAX = 50

// The whitespace-bounded word around the caret, when it is a `/skill` or an
// `@` reference being written. `start` and `end` bound the word to replace.
function wordAt(text, caret) {
  let start = caret
  while (start > 0 && !/\s/.test(text[start - 1])) start -= 1
  let end = caret
  while (end < text.length && !/\s/.test(text[end])) end += 1
  const typed = text.slice(start, caret)
  if (/^\/[a-z0-9-]*$/.test(typed)) return { kind: 'skill', start, end, query: typed.slice(1) }
  if (typed.startsWith('@')) return { kind: 'reference', start, end, query: typed.slice(1).toLowerCase() }
  return null
}

// What a conversation's plan mode is to the composer: `on`, and the engine when that has none. Null where there is no plan mode at all.
const planAbsent = plan => plan.supported ? null : `${engineName(plan.engine)} 没有计划模式`

function commandItems(query, leading, plan, commands) {
  if (!leading) return []
  return commands.filter(command => (command.name.includes(query) || command.label.includes(query)) && (command.name !== 'plan' || plan && !plan.on))
    .map(command => {
      const absent = command.name === 'plan' ? planAbsent(plan) : null
      return { key: `command:${command.name}`, kind: command.name === 'plan' ? 'plan' : 'insert', label: `/${command.name}`, note: absent ?? command.label, disabled: Boolean(absent), insert: `/${command.name}` }
    })
}

function skillItems(skills, query) {
  return skills.filter(skill => skill.enabled && skill.userInvocable && SKILL_NAME.test(skill.name) && skill.name.includes(query) && !PARTNER_COMMANDS.some(command => command.name === skill.name))
    .sort((a, b) => Number(!a.name.startsWith(query)) - Number(!b.name.startsWith(query)) || a.name.localeCompare(b.name))
    .slice(0, SUGGESTIONS_MAX)
    .map(skill => ({ key: `skill:${skill.name}`, kind: 'insert', label: `/${skill.name}`, note: skill.description, insert: `/${skill.name}` }))
}

// A file's own name matching the query ranks above a folder on its path; shorter paths first.
function fileItems(files, query) {
  const several = new Set(files.map(file => file.base)).size > 1
  const ranked = []
  for (const file of files) {
    const path = file.path.toLowerCase()
    const name = path.slice(path.lastIndexOf('/') + 1)
    const rank = name.startsWith(query) ? 0 : name.includes(query) ? 1 : path.includes(query) || `${file.folder.toLowerCase()}/${path}`.includes(query) ? 2 : -1
    if (rank >= 0) ranked.push({ file, rank })
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.file.path.length - b.file.path.length || a.file.path.localeCompare(b.file.path))
    .slice(0, SUGGESTIONS_MAX)
    .map(({ file }) => {
      const shown = file.kind === 'directory' ? `${file.path}/` : file.path
      return { key: `file:${file.base}${file.path}`, kind: 'insert', icon: file.kind === 'directory' ? 'folder' : 'file', label: shown, note: several ? file.folder : undefined, insert: `@${file.base}${shown}` }
    })
}

// What `@` and the + offer, as Cindy's composer panel: with nothing typed,
// what can be added (files from this computer) and the folders the chat works
// in, each one a reference to the whole folder; with a query, the files and
// folders in them that match. A mention is written from the folder's `base`.
// A partner works in the folders of its projects, so `linkable` adds the way
// to link one.
const ATTACH = Object.freeze({ key: 'action:attach', kind: 'attach', icon: 'attach', label: '添加文件、图片或视频…' })
const LINK_PROJECT = Object.freeze({ key: 'action:link', kind: 'link', icon: 'folder-add', label: '关联项目…' })

const PICK_ASSET = Object.freeze({ key: 'action:asset', kind: 'asset', icon: 'folder', label: '从资产里选…' })

const planRow = plan => ({ key: 'action:plan', kind: 'plan', icon: 'plan', label: plan.on ? '关闭计划模式' : '计划模式', note: planAbsent(plan) ?? undefined, disabled: !plan.supported })

/** What tells a conversation from others of its name: the words a search found, else where or with whom it is. */
export const conversationNote = row => row.excerpt ?? (row.project || (row.kind === 'task' ? row.partner?.name : undefined))
const conversationRow = row => ({ key: `conversation:${row.id}`, kind: 'conversation', icon: 'conversation', label: row.title, note: conversationNote(row), conversation: row })

function referenceGroups(query, { files, folders, conversations, linkable, assets, plan }) {
  const talks = conversations.map(conversationRow)
  if (query) return [{ value: 'conversations', label: '对话', items: talks }, { value: 'files', label: talks.length ? '文件' : null, items: fileItems(files, query) }]
  const rows = folders.map(folder => ({ key: `folder:${folder.base}`, kind: 'insert', icon: 'folder', label: folder.name, note: folder.project && folder.project !== folder.name ? folder.project : undefined, insert: `@${folder.base}` }))
  return [
    { value: 'add', label: '添加', items: [ATTACH, ...(assets ? [PICK_ASSET] : []), ...(plan ? [planRow(plan)] : [])] },
    { value: 'folders', label: '文件夹', items: linkable ? [...rows, LINK_PROJECT] : rows },
    { value: 'conversations', label: '最近的对话', items: talks },
  ]
}

const SKILL_EMPTY = { loading: '正在读取技能…', none: '没有可用的技能', miss: '没有匹配的技能' }
const REFERENCE_EMPTY = { loading: '正在读取项目文件…', none: '还没有可用的文件', miss: '没有匹配的文件' }
const REFER_EMPTY = { loading: '正在搜索…', none: '没有匹配的对话或文件', miss: '没有匹配的对话或文件' }

function emptyText(texts, source, query) {
  if (source?.phase === 'error') return source.error
  if (source?.phase !== 'ready') return texts.loading
  return source.rows.length === 0 ? texts.none : texts.miss
}

// The skills, or the files and folders, read again each time a list opens:
// both change in the settings.
function useSources(call, chatId, kind) {
  const [state, setState] = useState({ skill: null, files: null, folders: null })
  useEffect(() => {
    if (!kind || !chatId) return
    let live = true
    const read = (key, endpoint, pick) => {
      setState(current => ({ ...current, [key]: { phase: current[key]?.phase === 'ready' ? 'ready' : 'loading', rows: current[key]?.rows ?? [] } }))
      call(endpoint, { chatId }).then(
        value => { if (live) setState(current => ({ ...current, [key]: { phase: 'ready', rows: pick(value) } })) },
        error => { if (live) setState(current => ({ ...current, [key]: { phase: 'error', rows: [], error: failureText(error) } })) },
      )
    }
    if (kind === 'skill') read('skill', 'partners/skills', value => value.skills)
    else {
      read('files', 'partners/folders/files', value => value.files)
      read('folders', 'partners/folders', value => value.folders)
    }
    return () => { live = false }
  }, [kind, chatId])
  return state
}

const RECENT_TALKS = 5
const FOUND_TALKS = 8
const SEARCH_MS = 120

/**
 * The conversations a search finds, or the recent ones; those shown stay until the next are there.
 * @param {Function} call
 * @param {{ on: boolean, query: string, except?: string }} search
 * @returns {{ phase: 'loading' | 'ready', rows: object[] }} An answer that did not come is an empty one: the other groups go on.
 */
export function useConversations(call, { on, query, except }) {
  const [state, setState] = useState({ phase: 'loading', rows: [], query: null })
  useEffect(() => {
    if (!on) return
    let live = true
    const show = rows => { if (live) setState({ phase: 'ready', rows, query }) }
    const timer = setTimeout(() => call('conversations/search', { query, limit: query ? FOUND_TALKS : RECENT_TALKS, ...(except ? { except } : {}) }).then(({ conversations }) => show(conversations), () => show([])), query ? SEARCH_MS : 0)
    return () => { live = false; clearTimeout(timer) }
  }, [on, query, except])
  // Recent ones never stand for what is searched for, nor the other way round.
  const fits = state.query !== null && Boolean(state.query) === Boolean(query)
  return { phase: state.query === query ? state.phase : 'loading', rows: fits ? state.rows : [] }
}

const ROW_ICONS = { conversation: ConversationIcon, attach: AttachmentIcon, folder: FolderIcon, 'folder-add': FolderAddIcon, file: FileIcon, plan: PlanIcon }

// The panel shared by `/`, `@` and the +: Cindy's glass card with one
// highlight gliding between rows (menu-highlight.js), labelled groups and a
// line between them. `search` is the + panel's own field; `@` and `/` filter
// by the word being typed instead. `keyboardSource` is the field the keys are
// pressed in, so the highlight follows them.
function SuggestPanel({ label, groups, empty, search = null, keyboardSource = null, onChoose }) {
  const detach = useRef(null)
  const panel = useCallback(node => {
    detach.current?.()
    detach.current = node ? attachMenuHighlight(node, node.querySelector(':scope > .pc-glide'), { keyboardSource }) : null
  }, [keyboardSource])
  return h(Autocomplete.Popup, { ref: panel, className: 'pc-menu pc-suggest', 'aria-label': label },
    h('span', { className: 'pc-glide', 'aria-hidden': 'true' }),
    search,
    h(Autocomplete.Empty, { className: 'pc-suggest-empty' }, empty),
    h(Autocomplete.List, null, (group, index) => h(React.Fragment, { key: group.value },
      index > 0 ? h(Autocomplete.Separator, { className: 'pc-menu-separator' }) : null,
      h(Autocomplete.Group, { items: group.items, className: 'pc-suggest-group' },
        group.label ? h(Autocomplete.GroupLabel, { className: 'pc-suggest-label' }, group.label) : null,
        h(Autocomplete.Collection, null, item => {
          const Icon = ROW_ICONS[item.icon]
          return h(Autocomplete.Item, { key: item.key, value: item, disabled: item.disabled, className: 'pc-suggest-row', [MENU_ROW]: '', 'data-kind': item.icon ?? 'text', onClick: () => onChoose(item) },
            Icon ? h(Icon) : null,
            h('span', { className: 'pc-menu-text' }, h('span', null, item.label), item.note ? h('span', { className: 'pc-menu-note' }, item.note) : null))
        })))))
}

// The composer's reference panel, as Cindy's: the + opens it, and so does an
// `@` typed as a new word (`request`, naming where that `@` stands); it is the
// same panel either way, with its search field. A file or folder chosen is
// written into the draft (in place of the `@`, or at the end); an action adds
// files from this computer, or leaves to link a project (`onLinkProject`, a
// partner's chat only) or to pick from the cloud library (`onPickAsset`, the
// canvas home only) or turns plan mode on or off (`plan`, a task only), and takes the `@` away; closing it
// without a choice leaves the `@` as written. Where another conversation may go along with the message (`onRefer`),
// they are found here too, by title and by what was said. Without a `chatId` (a group) there are no folders.
export function AddPicker({ call, chatId, busy, request, onInsert, onRemoveMention, onClose, onAttach, onLinkProject, onPickAsset, onRefer, except = chatId, plan, onPlan }) {
  const container = useContext(PortalContainer)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const target = useRef(null)
  useEffect(() => {
    if (!request || busy) return
    target.current = request.target
    setQuery('')
    setOpen(true)
  }, [request?.id])
  const sources = useSources(call, chatId, open ? 'reference' : null)
  const search = query.trim().toLowerCase()
  const conversations = useConversations(call, { on: open && Boolean(onRefer), query: search, except })
  const source = search ? sources.files : sources.folders
  const groups = referenceGroups(search, { files: sources.files?.rows ?? [], folders: sources.folders?.rows ?? [], conversations: onRefer ? conversations.rows : [], linkable: Boolean(onLinkProject), assets: Boolean(onPickAsset), plan }).filter(group => group.items.length > 0)

  function change(next, details) {
    setOpen(next && !busy)
    if (next) return
    setQuery('')
    const mention = target.current
    target.current = null
    if (details?.reason !== 'item-press') onClose(mention)
  }

  function choose(item) {
    if (item.disabled) return
    const mention = target.current
    target.current = null
    setOpen(false)
    setQuery('')
    if (item.kind === 'insert') onInsert(item.insert, mention)
    else {
      if (mention) onRemoveMention(mention)
      if (item.kind === 'attach') onAttach()
      else if (item.kind === 'conversation') onRefer(item.conversation)
      else if (item.kind === 'asset') onPickAsset()
      else if (item.kind === 'plan') onPlan(!plan.on)
      else onLinkProject()
    }
  }

  const addTrigger = React.useRef(null)
  return h(Autocomplete.Root, {
    items: groups, mode: 'none', open, onOpenChange: change, value: query, autoHighlight: 'always', itemToStringValue: item => item.insert ?? item.label,
    onValueChange: (value, details) => { if (details?.reason === 'input-change') setQuery(value) },
  },
  h(Hint, { label: '添加' },
    h(Autocomplete.Trigger, {
      ref: addTrigger,
      className: 'pc-icon-button pc-composer-add', 'aria-label': '添加', 'aria-disabled': busy ? 'true' : undefined,
    }, h(PlusIcon))),
  h(Autocomplete.Portal, { container },
    h(Autocomplete.Positioner, { className: 'pc-suggest-positioner', anchor: addTrigger, side: 'top', align: 'start', sideOffset: 8, collisionPadding: 12 },
      h(SuggestPanel, {
        label: '添加',
        groups,
        empty: onRefer ? emptyText(REFER_EMPTY, conversations, search) : emptyText(REFERENCE_EMPTY, source, search),
        search: h('label', { className: 'pc-suggest-search' },
          h(SearchIcon),
          h(Autocomplete.Input, { className: 'pc-suggest-field', placeholder: onRefer ? chatId ? '搜索对话和文件' : '搜索对话' : '输入关键字搜索文件', 'aria-label': onRefer ? '搜索对话和文件' : '搜索文件', autoFocus: true })),
        onChoose: choose,
      }))))
}

// The composer's text field. Writing `/` at the start of a word opens the
// partner's commands and skills above it; choosing one replaces the word.
// Writing `@` as a new word asks for the reference panel (`onMention`), the
// one the + opens. The list is Base UI's Autocomplete over the textarea
// (KB-234): while it is closed every key and change belongs to the textarea
// alone (Base UI's own handlers would jump Home/End over the whole message);
// while it is open, Base UI moves the highlight and Enter picks, and Tab picks
// too. The text is the draft's: Base UI's own value changes (Esc clearing, a
// pick replacing the whole text) are ignored.
export function SuggestingInput({ call, chatId, value, onText, inputRef, onKeyDown, readOnly, onMention, plan, onPlan, commands = PARTNER_COMMANDS, ...textareaProps }) {
  const container = useContext(PortalContainer)
  const [caret, setCaret] = useState(null)
  const [dismissed, setDismissed] = useState(null)
  const highlighted = useRef(null)
  const nextCaret = useRef(null)
  const word = caret === null ? null : wordAt(value, Math.min(caret, value.length))
  const wordKey = word ? `${word.kind}:${word.start}` : null
  const open = word?.kind === 'skill' && !readOnly && dismissed !== wordKey
  const kind = open ? word.kind : null
  const sources = useSources(call, chatId, kind)

  useEffect(() => { if (!word) setDismissed(null) }, [wordKey])

  useLayoutEffect(() => {
    if (nextCaret.current === null || !inputRef.current) return
    inputRef.current.setSelectionRange(nextCaret.current, nextCaret.current)
    nextCaret.current = null
  }, [value])

  // Commands and skills are listed in groups of their own, each under its label.
  const groups = !kind ? [] : [{ value: 'command', label: '命令', items: commandItems(word.query, word.start === 0, plan, commands) }, { value: 'skill', label: '技能', items: skillItems(sources.skill?.rows ?? [], word.query) }].filter(group => group.items.length > 0)
  const empty = kind ? emptyText(SKILL_EMPTY, sources.skill, word.query) : ''

  function plans(rest) {
    const text = rest.trimStart()
    nextCaret.current = 0
    setCaret(0)
    onPlan(text)
  }

  function choose(item) {
    if (item.disabled) return
    const after = value.slice(word.end)
    // Plan mode is a mark, not words: it takes the place of what was typed for it.
    if (item.kind === 'plan') return plans(after)
    const inserted = `${item.insert}${after.startsWith(' ') ? '' : ' '}`
    nextCaret.current = word.start + inserted.length + (after.startsWith(' ') ? 1 : 0)
    setCaret(nextCaret.current)
    onText(`${value.slice(0, word.start)}${inserted}${after}`)
  }

  const track = event => setCaret(event.currentTarget.selectionStart)

  return h(Autocomplete.Root, {
    items: groups, mode: 'none', open, value, autoHighlight: 'always', itemToStringValue: item => item.insert ?? item.label,
    onValueChange: () => {},
    onOpenChange: next => { if (!next && wordKey) setDismissed(wordKey) },
    onItemHighlighted: item => { highlighted.current = item ?? null },
  },
  h(Autocomplete.Input, {
    ...textareaProps, ref: inputRef, readOnly, render: h('textarea'),
    onChange: event => {
      const next = event.target.value
      const at = event.target.selectionStart
      if (plan?.supported && !event.nativeEvent.isComposing && /^\/plan\s/.test(next)) {
        event.preventBaseUIHandler()
        return plans(next.slice(5))
      }
      onText(next)
      setCaret(at)
      // Base UI shows an IME's composing text from its own state, set at composition start;
      // skipping its handler mid-composition pins the field to the text before it, which
      // throws the composition away on every keystroke.
      if (event.nativeEvent.isComposing) return
      event.preventBaseUIHandler()
      // Just typed: an `@` standing as a word of its own.
      const typed = wordAt(next, at)
      if (next.length > value.length && typed?.kind === 'reference' && typed.query === '' && typed.end === at) onMention({ start: typed.start, end: typed.end })
    },
    onSelect: track,
    onClick: event => { event.preventBaseUIHandler(); track(event) },
    onBlur: () => setCaret(null),
    onKeyDown: event => {
      if (open && event.key === 'Tab' && !event.shiftKey && highlighted.current) {
        event.preventDefault()
        event.preventBaseUIHandler()
        choose(highlighted.current)
      } else if (!open || (event.key === 'Enter' && groups.length === 0) || !['ArrowUp', 'ArrowDown', 'Enter', 'Escape', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
        event.preventBaseUIHandler()
        onKeyDown(event)
      }
    },
  }),
  h(Autocomplete.Portal, { container },
    h(Autocomplete.Positioner, { className: 'pc-suggest-positioner', anchor: composerAnchor(() => inputRef.current), side: 'top', align: 'start', sideOffset: 8, collisionPadding: 12 },
      h(SuggestPanel, { label: '命令与技能', groups, empty, keyboardSource: inputRef.current, onChoose: choose }))))
}
