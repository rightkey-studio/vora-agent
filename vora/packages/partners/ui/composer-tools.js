import * as React from 'react'
import { Autocomplete } from '@base-ui/react/autocomplete'
import { Combobox } from '@base-ui/react/combobox'
import { ClippedText, Confirm, Hint, PartnerSelect, PortalContainer, confirmSkipped } from './controls.js'
import { AttachmentIcon, CheckIcon, ChevronIcon, CloseIcon, FileIcon, FolderAddIcon, FolderIcon, PlusIcon, SearchIcon, StarIcon } from './icons.js'
import { MENU_ROW, attachMenuHighlight } from './menu-highlight.js'
import { modelNote } from './model-notes.js'

const h = React.createElement

/**
 * Anchor for panels opened from the composer: the composer's top edge, the trigger's own left and width,
 * so no panel covers the input row.
 * @param {() => Element | null} element Reads the trigger.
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

const DEFAULT_EFFORT = 'default'
// Cindy's agent switch confirmation, which the user can choose to skip from then on.
const ENGINE_SWITCH_CONFIRM = 'engine-switch'
// The permission mode that asks nothing (core/engine/permissions.js).
const FULL_ACCESS = 'full'
const routeKey = (engine, provider, model) => JSON.stringify([engine, provider, model])
const failureText = error => error?.message || String(error)
const ENGINE_NAMES = Object.freeze({ dsh: 'DSH', codex: 'Codex' })
export const engineName = id => ENGINE_NAMES[id] ?? id
// A source that offers nothing now is named in the picker by why, with what
// the engine says can be done about it on this computer (EngineCatalog
// failures); choosing that row opens Settings · Models.
const ABSENT_LABELS = Object.freeze({ missing: '未安装', 'signed-out': '未登录', disconnected: '已断开' })

const ALL_VIEW = 'all'
const VIEWS = Object.freeze([{ id: 'recent', label: '最近' }, { id: 'favorites', label: '收藏' }, { id: ALL_VIEW, label: '全部' }])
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

// An empty group is left out, so an empty view shows the panel's empty line.
const pickerGroups = options => viewGroups(options).filter(group => group.items.length > 0)

// The model panel of the composer's toolbar, as Cindy's unified selector: a
// search over every source, a rail of views (recent, starred, all, each
// source) and two-line rows naming each model and, on one line, its source or what it is for.
// The thinking effort is the toolbar's own control, so the rows leave it out.
// The trigger shows the model alone; the panel opens above the whole
// composer, with the current model highlighted.
function ModelPicker({ name, current, catalog, picks, pending, sessionEngine, busy, tone, pickRequest, onOpen, onChoose, onFavorite, onOpenEngines }) {
  const container = useContext(PortalContainer)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [view, setView] = useState(ALL_VIEW)
  const trigger = useRef(null)
  const input = useRef(null)
  const detach = useRef(null)
  const lastPick = useRef(pickRequest)
  // Focus given back on closing keeps the ring only for a panel the keyboard opened (U-034), even when Esc closes it.
  const openedBy = useRef('keyboard')
  const giveBackFocus = useCallback(() => {
    trigger.current?.focus({ focusVisible: openedBy.current === 'keyboard' })
    return false
  }, [])
  const list = useCallback(node => {
    detach.current?.()
    detach.current = node ? attachMenuHighlight(node, node.querySelector(':scope > .pc-glide'), { keyboardSource: input.current }) : null
  }, [])
  const sources = catalog.sources.filter(source => source.models.length)
  const search = query.trim().toLowerCase()
  const groups = pickerGroups({ view, query: search, sources, failures: catalog.failures, picks })
  const selected = groups.flatMap(group => group.items).find(item => item.key === current) ?? null
  const empty = search ? PICKER_EMPTY.search : PICKER_EMPTY[view] ?? ''

  function change(next) {
    setOpen(next && !busy)
    if (next && !busy) onOpen()
    if (!next) setQuery('')
  }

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
  h(Combobox.Trigger, {
    ref: trigger, className: 'pc-select-trigger pc-model-trigger', 'data-variant': 'bar', 'data-tone': tone, 'data-pending': pending ? 'true' : undefined,
    onPointerDown: () => { openedBy.current = 'pointer' }, onKeyDown: () => { openedBy.current = 'keyboard' },
    'aria-label': `模型：${name}`, 'aria-busy': busy ? 'true' : undefined, 'aria-disabled': busy ? 'true' : undefined,
  },
  h('span', { className: 'pc-select-value' }, name),
  h(ChevronIcon, { className: 'pc-chevron' })),
  h(Combobox.Portal, { container },
    h(Combobox.Positioner, { className: 'pc-suggest-positioner', anchor: () => trigger.current?.closest('.pc-composer') ?? trigger.current, side: 'top', align: 'end', sideOffset: 8, collisionPadding: 12 },
      h(Combobox.Popup, { className: 'pc-menu pc-model-panel', 'aria-label': '选择模型', initialFocus: input, finalFocus: giveBackFocus },
        h('label', { className: 'pc-suggest-search' },
          h(SearchIcon),
          h(Combobox.Input, { ref: input, className: 'pc-suggest-field', placeholder: '搜索模型', 'aria-label': '搜索模型' })),
        h('div', { className: 'pc-model-body' },
          h('div', { className: 'pc-model-rail', role: 'group', 'aria-label': '模型分类' },
            [...VIEWS, ...sources.map(source => ({ id: sourceView(source), label: source.name }))].map(item => h('button', {
              key: item.id, type: 'button', className: 'pc-model-view', 'aria-pressed': !search && view === item.id ? 'true' : 'false',
              // A click goes back to the search, where the arrow keys move through the rows; the keyboard stays on the rail.
              onClick: event => { setView(item.id); setQuery(''); if (event.detail > 0) input.current?.focus({ focusVisible: false }) },
            }, item.label))),
          h('div', { ref: list, className: 'pc-model-list' },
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
                  return h(Combobox.Item, { key: item.key, value: item, className: 'pc-model-row', [MENU_ROW]: '', 'data-kind': item.kind },
                    h('span', { className: 'pc-model-name' },
                      h('span', { className: 'pc-model-title' }, item.name),
                      item.kind === 'model' ? h(Hint, { label: favorite ? '取消收藏' : '收藏' }, h('button', {
                        type: 'button', className: 'pc-model-star', tabIndex: -1, 'aria-label': favorite ? `取消收藏 ${item.name}` : `收藏 ${item.name}`, 'aria-pressed': favorite ? 'true' : 'false',
                        onPointerDown: event => { event.preventDefault(); event.stopPropagation() },
                        onClick: event => { event.stopPropagation(); onFavorite(item, !favorite) },
                      }, h(StarIcon))) : null),
                    h(Combobox.ItemIndicator, { className: 'pc-model-check' }, h(CheckIcon)),
                    item.note ? h(ClippedText, { className: 'pc-model-note', text: item.note }) : null)
                }))))))))))
}

// The model and thinking effort of the partner, in the composer's toolbar:
// what answers next is chosen where the message is written. A change takes
// effect from the next model request, and the timeline notes it. Every
// engine's models are listed; one of another engine than the session runs
// on is a switch, asked about first and made when the next message goes
// (partners-plan §5.3), so the picker shows it from then on. A source that
// offers nothing now (Codex not installed or signed out) stays listed with
// what to do, and everything else works as before. Choosing a model takes
// its default effort; the effort control changes it for this conversation.
// `engineSwitch` names the newest switch row of the timeline: when a switch
// is made, the picker reads the routes again, so it knows which engine the
// session now runs on. `modelChange` names the newest model-change note: a
// model or effort chosen elsewhere (the partner's own self_profile_update)
// is read again, so the toolbar shows it and a later effort change starts
// from it; `conversed` says whether the conversation has anything
// a switch carries over. `onSwitchRegistered` hears of a switch the user has
// just registered for the next message (`{ engine, model }` by name), so the
// composer can say so for a moment; while it waits, the model name stays accented.
export function ModelControls({ unavailable, call, chatId, onNotice, engineSwitch, modelChange, conversed, onSwitchRegistered, onOpenEngines, onModelReady, pickRequest, onSetup }) {
  const [state, setState] = useState({ phase: 'loading', chatId, view: null, catalog: null, picks: null, permissions: null })
  const [detail, setDetail] = useState(null)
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
  // The efforts of the model shown, with its own default.
  useEffect(() => {
    if (!engine || !provider || !modelId) return
    let live = true
    setDetail(null)
    call('partners/model/describe', { chatId, engine, provider, model: modelId }).then(value => { if (live) setDetail(value) }, () => {})
    return () => { live = false }
  }, [chatId, engine, provider, modelId])
  useEffect(() => {
    onModelReady?.(!(state.phase === 'ready' && !modelId))
  }, [state.phase, modelId])
  useEffect(() => {
    if (pickRequest === lastPick.current) return
    lastPick.current = pickRequest
    if (state.phase === 'ready' && !state.catalog.sources.some(source => source.models.length)) onSetup?.()
  }, [pickRequest])

  if (state.phase !== 'ready') return unavailable?.(state.phase) ?? null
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
  function choose(item) {
    // Another engine than the one the session runs on rebuilds its context, so it is asked about,
    // unless the user chose not to be asked again (Cindy). A waiting switch does not count as asked.
    if (item.engine !== state.view.engine && !confirmSkipped(ENGINE_SWITCH_CONFIRM)) {
      setAsking(item)
      return
    }
    change('model', { engine: item.engine, provider: item.provider, model: item.model })
  }
  const current = engine && provider && modelId ? routeKey(engine, provider, modelId) : ''
  const defaultEffort = detail?.defaultEffort && detail.efforts.some(effort => effort.id === detail.defaultEffort) ? detail.defaultEffort : null
  const effortOptions = detail ? [...(defaultEffort ? [] : [{ value: DEFAULT_EFFORT, label: '默认' }]), ...detail.efforts.map(effort => ({ value: effort.id, label: effort.name, ...(effort.id === defaultEffort ? { note: '默认' } : {}) }))] : []
  return h(React.Fragment, null,
    !sources.length ? unavailable('empty') : h(ModelPicker, {
      name: modelName || '选择模型', current, catalog: state.catalog, picks: state.picks, busy: busy === 'model',
      tone: modelId ? undefined : 'caution', pickRequest,
      pending: state.view.pending ? engine : null, sessionEngine: state.view.engine,
      onOpen: read,
      onChoose: choose, onFavorite: favorite, onOpenEngines,
    }),
    detail?.efforts.length ? h(PartnerSelect, {
      label: '思考档位', variant: 'bar', value: route?.reasoningEffort ?? defaultEffort ?? DEFAULT_EFFORT, busy: busy === 'effort',
      groups: [{ options: effortOptions }],
      // The model's own default is chosen by naming no effort, so the route keeps following the model.
      onValueChange: value => change('effort', { engine, provider, model: modelId, ...(value === DEFAULT_EFFORT || value === defaultEffort ? {} : { reasoningEffort: value }) }),
    }) : null,
    state.permissions?.options.length > 1 ? h(PartnerSelect, {
      label: '审批方式', variant: 'bar', value: state.permissions.current, busy: busy === 'permission',
      tone: state.permissions.current === FULL_ACCESS ? 'caution' : undefined,
      groups: [{ options: state.permissions.options.map(mode => ({ value: mode.id, label: mode.name, description: mode.description })) }],
      // Full access is asked about every time it is entered (Cindy); any other mode is taken at once.
      onValueChange: value => (value === FULL_ACCESS ? setConfirmingFull(true) : permit(value)),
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
        await change('model', { engine: asking.engine, provider: asking.provider, model: asking.model })
        setAsking(null)
      },
    }))
}

// The chat's own commands. A draft that is nothing but `/name` runs it
// instead of being sent; in the `/` list they come first, and only for a word
// at the start of the draft. A skill of the same name is not offered.
export const PARTNER_COMMANDS = Object.freeze([
  { name: 'compact', label: '上下文压缩' },
])

export function commandOf(text) {
  const name = /^\/([a-z0-9-]+)$/.exec(text.trim())?.[1]
  return PARTNER_COMMANDS.find(command => command.name === name) ?? null
}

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

function commandItems(query, leading) {
  if (!leading) return []
  return PARTNER_COMMANDS.filter(command => command.name.includes(query) || command.label.includes(query))
    .map(command => ({ key: `command:${command.name}`, kind: 'insert', label: `/${command.name}`, note: command.label, insert: `/${command.name}` }))
}

function skillItems(skills, query) {
  return skills.filter(skill => skill.enabled && skill.userInvocable && SKILL_NAME.test(skill.name) && skill.name.includes(query) && !PARTNER_COMMANDS.some(command => command.name === skill.name))
    .sort((a, b) => Number(!a.name.startsWith(query)) - Number(!b.name.startsWith(query)) || a.name.localeCompare(b.name))
    .slice(0, SUGGESTIONS_MAX)
    .map(skill => ({ key: `skill:${skill.name}`, kind: 'insert', label: `/${skill.name}`, note: skill.description, insert: `/${skill.name}` }))
}

// A file's own name matching the query ranks above a folder on its path; shorter paths first.
function fileItems(files, query) {
  const several = new Set(files.map(file => file.project)).size > 1
  const ranked = []
  for (const file of files) {
    const path = file.path.toLowerCase()
    const name = path.slice(path.lastIndexOf('/') + 1)
    const rank = name.startsWith(query) ? 0 : name.includes(query) ? 1 : path.includes(query) || `${file.project.toLowerCase()}/${path}`.includes(query) ? 2 : -1
    if (rank >= 0) ranked.push({ file, rank })
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.file.path.length - b.file.path.length || a.file.path.localeCompare(b.file.path))
    .slice(0, SUGGESTIONS_MAX)
    .map(({ file }) => {
      const shown = file.kind === 'directory' ? `${file.path}/` : file.path
      return { key: `file:${file.project}:${file.path}`, kind: 'insert', icon: file.kind === 'directory' ? 'folder' : 'file', label: shown, note: several ? file.project : undefined, insert: `@${file.base}${shown}` }
    })
}

// What `@` and the + offer, as Cindy's composer panel: with nothing typed,
// what can be added (files from this computer) and the chat's directories
// (a partner's linked projects, each one a reference to the whole folder, and
// adding another; a Codex session's one fixed project); with a query, the
// files and folders of those projects that match. A mention is written from
// the project's `base`: `name/` for a partner, `./` inside a Codex session.
const ATTACH = Object.freeze({ key: 'action:attach', kind: 'attach', icon: 'attach', label: '添加文件、图片或视频…' })
const ADD_DIRECTORY = Object.freeze({ key: 'action:directory', kind: 'add-directory', icon: 'folder-add', label: '添加目录…' })

function referenceGroups(query, { files, projects }) {
  if (query) return [{ value: 'files', label: null, items: fileItems(files, query) }]
  const linked = projects.filter(project => project.linked)
  const fixed = linked.some(project => project.fixed)
  const directories = linked.map(project => ({ key: `directory:${project.path}`, kind: 'insert', icon: 'folder', label: project.name, path: project.path, removable: !project.fixed, insert: `@${project.base}` }))
  return [
    { value: 'add', label: '添加', items: [ATTACH] },
    { value: 'directories', label: '目录', items: fixed ? directories : [...directories, ADD_DIRECTORY] },
  ]
}

const SKILL_EMPTY = { loading: '正在读取技能…', none: '没有可用的技能', miss: '没有匹配的技能' }
const REFERENCE_EMPTY = { loading: '正在读取项目文件…', none: '还没有目录，先添加一个目录', miss: '没有匹配的文件' }

function emptyText(texts, source, query) {
  if (source?.phase === 'error') return source.error
  if (source?.phase !== 'ready') return texts.loading
  return source.rows.length === 0 ? texts.none : texts.miss
}

// The skills, or the files and projects, read again each time a list opens:
// both change in the settings. `reload` reads them again while it stays open.
function useSources(call, chatId, kind) {
  const [state, setState] = useState({ skill: null, files: null, projects: null })
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!kind) return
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
      read('files', 'partners/projects/files', value => value.files)
      read('projects', 'partners/projects', value => value.projects)
    }
    return () => { live = false }
  }, [kind, chatId, round])
  return [state, () => setRound(value => value + 1)]
}

// The actions behind a reference panel's rows that are not text to insert:
// files from this computer, picking and unlinking directories. Only a
// partner's chat offers the directory actions (a Codex session's project is
// fixed), so they name the partner.
function useReferenceActions({ call, chatId, reload, onAttach, onNotice }) {
  return {
    attach: onAttach,
    async addDirectory() {
      try {
        await call('partners/projects/pick', { partnerId: chatId })
        reload()
      } catch (error) { onNotice(`添加目录失败：${failureText(error)}`) }
    },
    async removeDirectory(path) {
      try {
        await call('partners/projects/set', { partnerId: chatId, path, linked: false })
        reload()
      } catch (error) { onNotice(`移除目录失败：${failureText(error)}`) }
    },
  }
}

const ROW_ICONS = { attach: AttachmentIcon, folder: FolderIcon, 'folder-add': FolderAddIcon, file: FileIcon }

// The panel shared by `/`, `@` and the +: Cindy's glass card with one
// highlight gliding between rows (menu-highlight.js), labelled groups and a
// line between them. `search` is the + panel's own field; `@` and `/` filter
// by the word being typed instead. `keyboardSource` is the field the keys are
// pressed in, so the highlight follows them.
function SuggestPanel({ label, groups, empty, search = null, keyboardSource = null, onChoose, onRemove }) {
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
          return h(Autocomplete.Item, { key: item.key, value: item, className: 'pc-suggest-row', [MENU_ROW]: '', 'data-kind': item.icon ?? 'text', onClick: () => onChoose(item) },
            Icon ? h(Icon) : null,
            h('span', { className: 'pc-menu-text' }, h('span', null, item.label), item.note ? h('span', { className: 'pc-menu-note' }, item.note) : null),
            item.removable ? h('button', {
              type: 'button', className: 'pc-suggest-remove', tabIndex: -1, 'aria-label': `移除目录 ${item.label}`,
              onPointerDown: event => { event.preventDefault(); event.stopPropagation() },
              onClick: event => { event.stopPropagation(); onRemove(item) },
            }, h(CloseIcon)) : null)
        })))))
}

// The composer's reference panel, as Cindy's: the + opens it, and so does an
// `@` typed as a new word (`request`, naming where that `@` stands); it is the
// same panel either way, with its search field. A file or folder chosen is
// written into the draft (in place of the `@`, or at the end); an action adds
// files from this computer or a directory and takes the `@` away; closing it
// without a choice leaves the `@` as written.
export function AddPicker({ call, chatId, busy, request, onInsert, onRemoveMention, onClose, onAttach, onNotice }) {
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
  const [sources, reload] = useSources(call, chatId, open ? 'reference' : null)
  const actions = useReferenceActions({ call, chatId, reload, onAttach, onNotice })
  const search = query.trim().toLowerCase()
  const source = search ? sources.files : sources.projects
  const groups = referenceGroups(search, { files: sources.files?.rows ?? [], projects: sources.projects?.rows ?? [] }).filter(group => group.items.length > 0)

  function change(next, details) {
    setOpen(next && !busy)
    if (next) return
    setQuery('')
    const mention = target.current
    target.current = null
    if (details?.reason !== 'item-press') onClose(mention)
  }

  function choose(item) {
    const mention = target.current
    target.current = null
    setOpen(false)
    setQuery('')
    if (item.kind === 'insert') onInsert(item.insert, mention)
    else {
      if (mention) onRemoveMention(mention)
      if (item.kind === 'attach') actions.attach()
      else actions.addDirectory()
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
      className: 'pc-icon-button pc-composer-add', 'data-variant': 'soft', 'aria-label': '添加', 'aria-disabled': busy ? 'true' : undefined,
    }, h(PlusIcon))),
  h(Autocomplete.Portal, { container },
    h(Autocomplete.Positioner, { className: 'pc-suggest-positioner', anchor: composerAnchor(() => addTrigger.current), side: 'top', align: 'start', sideOffset: 8, collisionPadding: 12 },
      h(SuggestPanel, {
        label: '添加',
        groups,
        empty: emptyText(REFERENCE_EMPTY, source, search),
        search: h('label', { className: 'pc-suggest-search' },
          h(SearchIcon),
          h(Autocomplete.Input, { className: 'pc-suggest-field', placeholder: '输入关键字搜索文件', 'aria-label': '搜索文件', autoFocus: true })),
        onChoose: choose,
        onRemove: item => actions.removeDirectory(item.path),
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
export function SuggestingInput({ call, chatId, value, onText, inputRef, onKeyDown, readOnly, onMention, ...textareaProps }) {
  const container = useContext(PortalContainer)
  const [caret, setCaret] = useState(null)
  const [dismissed, setDismissed] = useState(null)
  const highlighted = useRef(null)
  const nextCaret = useRef(null)
  const word = caret === null ? null : wordAt(value, Math.min(caret, value.length))
  const wordKey = word ? `${word.kind}:${word.start}` : null
  const open = word?.kind === 'skill' && !readOnly && dismissed !== wordKey
  const kind = open ? word.kind : null
  const [sources] = useSources(call, chatId, kind)

  useEffect(() => { if (!word) setDismissed(null) }, [wordKey])

  useLayoutEffect(() => {
    if (nextCaret.current === null || !inputRef.current) return
    inputRef.current.setSelectionRange(nextCaret.current, nextCaret.current)
    nextCaret.current = null
  }, [value])

  // Commands and skills are listed in groups of their own, each under its label.
  const groups = !kind ? [] : [{ value: 'command', label: '命令', items: commandItems(word.query, word.start === 0) }, { value: 'skill', label: '技能', items: skillItems(sources.skill?.rows ?? [], word.query) }].filter(group => group.items.length > 0)
  const empty = kind ? emptyText(SKILL_EMPTY, sources.skill, word.query) : ''

  function choose(item) {
    const after = value.slice(word.end)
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
