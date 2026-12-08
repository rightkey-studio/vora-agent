import * as React from 'react'
import { Dialog, ToggleGroup } from 'radix-ui'
import { GALLERY, PartnerAvatar } from './avatars.js'
import { engineName } from './composer-tools.js'
import { Button, Confirm, Hint, IconButton, PartnerSelect, PortalContainer, Toggle } from './controls.js'
import { AlertIcon, BackIcon, CheckIcon, ChevronIcon, CloseLargeIcon, ForwardIcon, UploadIcon } from './icons.js'

const h = React.createElement
const { useContext, useEffect, useId, useRef, useState } = React

// Settings follow the Cindy teammate drawer: a right-side drawer over the
// chat, a list of groups, one group per page (partners-plan §7).
// Cindy's settingsRows order (BotsHomeView), without voice, channels and
// routines, which have no counterpart yet; management sits on the home page.
const GROUPS = Object.freeze([
  { id: 'profile', label: '资料' },
  { id: 'soul', label: '性格' },
  { id: 'memory', label: '记忆' },
  { id: 'projects', label: '关联项目' },
  { id: 'work-mode', label: '工作方式' },
  { id: 'skills', label: '能力' },
  { id: 'history', label: '历史检索' },
  { id: 'advanced', label: '高级' },
])
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp']
// The Host's AVATAR_SOURCE_MAX_BYTES (core/partners/avatars.js); it shrinks a larger picture to fit.
const AVATAR_SOURCE_MAX_BYTES = 10 * 1024 * 1024
const MEMORY_TYPES = { user: '关于你', feedback: '你的要求', project: '项目', reference: '参考', digest: '归档' }
// Words of a failed request as the user should read them.
const failureText = error => error?.message || String(error)

// What every page needs: the Host, the profile it edits, and where a failure goes.
const Settings = React.createContext(null)

function useSettings() {
  return useContext(Settings)
}

// One read from the Host for a page, again whenever `reload` is called.
function useLoad(endpoint, payload) {
  const { call } = useSettings()
  const [state, setState] = useState({ phase: 'loading', value: null, error: '' })
  const [round, setRound] = useState(0)
  useEffect(() => {
    let live = true
    call(endpoint, payload).then(value => { if (live) setState({ phase: 'ready', value, error: '' }) }, error => { if (live) setState(current => ({ ...current, phase: current.value ? 'ready' : 'error', error: failureText(error) })) })
    return () => { live = false }
  }, [round])
  return [state, value => setState({ phase: 'ready', value, error: '' }), () => setRound(round + 1)]
}

// Text saves itself 1.2 s after typing pauses (Cindy's settings autosave), and
// at once when the field is left or the page goes away, so a burst of typing is
// one save and one profile version. The field says whether it is saving, saved
// or failed, and a failed save can be retried.
const AUTOSAVE_DELAY = 1200
const SAVE_STATUS = { saving: '保存中…', saved: '已保存', failed: '保存失败' }

function TextField({ label, value, onSave, multiline = false, rows = 4, maxLength, optional = false, placeholder }) {
  const id = useId()
  const errorId = useId()
  const { report } = useSettings()
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const pending = useRef(null)
  const saved = useRef(value)
  const save = useRef(onSave)
  const timer = useRef(0)
  const inFlight = useRef(null)
  save.current = onSave
  saved.current = value
  useEffect(() => { if (pending.current === null) setDraft(value) }, [value])
  useEffect(() => () => {
    window.clearTimeout(timer.current)
    if (pending.current !== null && pending.current !== saved.current) save.current(pending.current).catch(failure => report(failureText(failure)))
  }, [])

  // One save at a time; what was typed meanwhile is saved right after it.
  async function commit() {
    window.clearTimeout(timer.current)
    if (inFlight.current) return inFlight.current.then(commit)
    const next = pending.current
    if (next === null) return
    if (next === saved.current) {
      pending.current = null
      setError('')
      return
    }
    setStatus('saving')
    inFlight.current = (async () => {
      try {
        await save.current(next)
        saved.current = next
        if (pending.current === next) pending.current = null
        setError('')
        setStatus('saved')
      } catch (failure) {
        setError(failureText(failure))
        setStatus('failed')
      }
    })()
    await inFlight.current
    inFlight.current = null
    if (pending.current !== null && pending.current !== next) schedule()
  }
  function schedule() {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(commit, AUTOSAVE_DELAY)
  }

  const props = {
    id, className: multiline ? 'pc-textarea' : 'pc-text-input', value: draft, maxLength, placeholder, 'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': error ? errorId : undefined, 'aria-busy': status === 'saving' ? 'true' : undefined,
    onChange: event => { pending.current = event.target.value; setDraft(event.target.value); schedule() },
    onBlur: commit,
    onKeyDown: event => {
      if (!multiline && event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); commit() }
    },
  }
  return h('div', { className: 'pc-field' },
    h('div', { className: 'pc-field-head' },
      h('label', { className: 'pc-field-label', htmlFor: id }, label, optional ? h('span', { className: 'pc-field-optional' }, '可选') : null),
      status ? h('span', { className: 'pc-save-status', 'data-status': status, role: 'status' }, SAVE_STATUS[status],
        status === 'failed' ? h('button', { type: 'button', className: 'pc-save-retry', onClick: commit }, '重试') : null) : null),
    multiline ? h('textarea', { ...props, rows }) : h('input', { ...props, autoComplete: 'off' }),
    error ? h('p', { id: errorId, className: 'pc-field-error', role: 'alert' }, error) : null)
}

function InlineError({ text, onRetry }) {
  return h('div', { className: 'pc-error', role: 'alert' }, h(AlertIcon), h('span', null, text),
    onRetry ? h(Button, { variant: 'quiet', onClick: onRetry }, '重试') : null)
}

function Row({ label, note, children }) {
  return h('div', { className: 'pc-setting-row' },
    h('div', { className: 'pc-setting-label' }, h('span', null, label), note ? h('span', { className: 'pc-setting-note' }, note) : null),
    h('div', { className: 'pc-setting-control' }, children))
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

// A gallery choice shows only its picture; its name is the tooltip and the accessible name.
// The chosen one also carries a check, so it never reads as the focus ring of another face.
function GalleryItem({ value, label, children }) {
  return h(Hint, { label }, h(ToggleGroup.Item, { value, className: 'pc-gallery-item', 'aria-label': label },
    children, h(CheckIcon, { className: 'pc-gallery-check', size: 10, strokeWidth: 2.5 })))
}

function AvatarPicker({ profile }) {
  const { saveProfile, uploadAvatar } = useSettings()
  const picker = useRef(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const choice = profile.avatar.startsWith('gallery:') ? profile.avatar.slice('gallery:'.length) : profile.avatar.startsWith('upload:') ? 'upload' : 'none'

  async function run(work) {
    setBusy(true)
    setError('')
    try { await work() } catch (failure) { setError(failureText(failure)) } finally { setBusy(false) }
  }
  async function upload(file) {
    if (!file) return
    if (!AVATAR_TYPES.includes(file.type)) return setError('头像只支持 PNG、JPEG 与 WebP 图片')
    if (file.size > AVATAR_SOURCE_MAX_BYTES) return setError('头像图片不能超过 10 MB')
    const url = await readFile(file)
    await run(() => uploadAvatar({ mediaType: file.type, data: url.slice(url.indexOf(',') + 1) }))
  }

  return h('div', { className: 'pc-field' },
    h('span', { className: 'pc-field-label', id: 'pc-avatar-label' }, '头像'),
    h('div', { className: 'pc-avatar-picker' },
      h(PartnerAvatar, { partner: profile, className: 'pc-avatar-current' }),
      // A single-choice toggle group (role radiogroup): arrow keys only move focus, so browsing the faces
      // by keyboard keeps showing each name and saves nothing; Space or Enter chooses, one profile version per choice.
      h(ToggleGroup.Root, {
        type: 'single', className: 'pc-gallery', 'aria-labelledby': 'pc-avatar-label', value: choice, orientation: 'horizontal', loop: true,
        // Choosing the current face again asks to clear it (an empty value); the avatar stays.
        onValueChange: value => { if (value && !busy) run(() => saveProfile({ avatar: value === 'none' ? '' : `gallery:${value}` })) },
      },
      h(GalleryItem, { value: 'none', label: profile.kind === 'default' ? 'Eva 的头像' : '默认头像' },
        h(PartnerAvatar, { partner: { ...profile, avatar: '' } })),
      GALLERY.map(face => h(GalleryItem, { key: face.id, value: face.id, label: face.name },
        h(PartnerAvatar, { partner: { avatar: `gallery:${face.id}` } }))),
      choice === 'upload' ? h(GalleryItem, { value: 'upload', label: '上传的图片' }, h(PartnerAvatar, { partner: profile })) : null),
      h('input', { ref: picker, type: 'file', accept: AVATAR_TYPES.join(','), hidden: true, tabIndex: -1, onChange: event => { upload(event.target.files[0]); event.target.value = '' } }),
      h(Button, { variant: 'secondary', busy, onClick: () => picker.current.click() }, h(UploadIcon), '上传图片')),
    error ? h('p', { className: 'pc-field-error', role: 'alert' }, error) : null)
}

function ProfilePage({ profile }) {
  const { saveProfile } = useSettings()
  return h('div', { className: 'pc-settings-page' },
    h(AvatarPicker, { profile }),
    h(TextField, { label: '名字', value: profile.name, maxLength: 40, onSave: name => saveProfile({ name }) }),
    h(TextField, { label: '简介', value: profile.description, multiline: true, rows: 3, maxLength: 500, optional: true, onSave: description => saveProfile({ description }) }))
}

function SoulPage({ profile }) {
  const { saveProfile } = useSettings()
  return h('div', { className: 'pc-settings-page' },
    h(TextField, { label: '性格、职责与说话习惯', value: profile.soul, multiline: true, rows: 14, onSave: soul => saveProfile({ soul }) }))
}

function MemoryEntry({ entry, onSaved, onRemove }) {
  const { call, partnerId } = useSettings()
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  const latest = useRef(entry)
  latest.current = entry
  async function save(changes) {
    const { entry: next } = await call('partners/memory/update', { partnerId, filename: entry.filename, expectedUpdatedAt: latest.current.updatedAt, ...changes })
    latest.current = next
    onSaved(next)
  }
  return h('li', { className: 'pc-memory-entry', 'data-open': open ? 'true' : undefined },
    h('button', { type: 'button', className: 'pc-memory-head', 'aria-expanded': open, 'aria-controls': bodyId, onClick: () => setOpen(!open) },
      h('span', { className: 'pc-memory-title' }, entry.title),
      h('span', { className: 'pc-memory-note' }, entry.description),
      h('span', { className: 'pc-chip' }, MEMORY_TYPES[entry.type] ?? entry.type)),
    open ? h('div', { id: bodyId, className: 'pc-memory-body' },
      h(TextField, { label: '标题', value: entry.title, maxLength: 100, onSave: title => save({ title }) }),
      h(TextField, { label: '内容', value: entry.body, multiline: true, rows: 6, onSave: body => save({ body }) }),
      h('div', { className: 'pc-memory-actions' }, h(Button, { variant: 'danger', onClick: () => onRemove(entry) }, '删除这条记忆'))) : null)
}

// Cindy's memory page: the switch, what it knows about you, then its entries,
// searchable, each opened to read, edit or delete. There is no "clear all".
function MemoryPage({ profile }) {
  const { call, partnerId, refreshProfile } = useSettings()
  const [memory, setMemory, reload] = useLoad('partners/memory', { partnerId })
  const [asking, setAsking] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')

  async function remove() {
    setBusy('remove')
    try {
      setMemory(await call('partners/memory/remove', { partnerId, filename: asking.filename, expectedUpdatedAt: asking.updatedAt }))
      setAsking(null)
      setError('')
    } catch (failure) {
      setError(failureText(failure))
      setAsking(null)
      reload()
    } finally {
      setBusy('')
    }
  }
  async function switchMemory(enabled) {
    setBusy('enabled')
    setError('')
    try {
      setMemory(await call('partners/memory/enabled', { partnerId, enabled }))
      refreshProfile()
    } catch (failure) { setError(failureText(failure)) } finally { setBusy('') }
  }

  if (memory.phase === 'loading') return h('p', { className: 'pc-settings-empty' }, '正在读取记忆…')
  if (memory.phase === 'error') return h(InlineError, { text: `读取记忆失败：${memory.error}`, onRetry: reload })
  const { enabled, entries, user } = memory.value
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = entries.filter(entry => words.every(word => `${entry.title}\n${entry.description}\n${entry.body}`.toLowerCase().includes(word)))
  const saved = next => setMemory({ ...memory.value, entries: entries.map(row => (row.filename === next.filename ? next : row)) })
  return h('div', { className: 'pc-settings-page' },
    error ? h(InlineError, { text: error }) : null,
    h('div', { className: 'pc-setting-rows' },
      h(Row, { label: '开启记忆', note: enabled ? undefined : '已关闭，不会读取或保存记忆' },
        h(Toggle, { checked: enabled, busy: busy === 'enabled', 'aria-label': '开启记忆', onCheckedChange: switchMemory }))),
    h(TextField, {
      label: '关于我的记忆', value: user, multiline: true, rows: 5, optional: true, placeholder: '写下想让它一直记得的关于你的事',
      onSave: async text => setMemory(await call('partners/memory/user', { partnerId, text })),
    }),
    h('section', { className: 'pc-settings-section', 'aria-labelledby': 'pc-memory-heading' },
      h('h3', { id: 'pc-memory-heading', className: 'pc-settings-heading' }, '记忆', h('span', { className: 'pc-count' }, String(entries.length))),
      entries.length ? h('input', { type: 'search', className: 'pc-text-input', value: query, placeholder: '搜索记忆', 'aria-label': '搜索记忆', onChange: event => setQuery(event.target.value) }) : null,
      entries.length === 0
        ? h('p', { className: 'pc-settings-empty' }, '还没有记忆')
        : shown.length === 0
          ? h('p', { className: 'pc-settings-empty' }, '没有找到相关记忆')
          : h('ul', { className: 'pc-memory-list' }, shown.map(entry => h(MemoryEntry, { key: entry.filename, entry, onSaved: saved, onRemove: setAsking })))),
    h(Confirm, {
      open: asking !== null, onOpenChange: open => { if (!open && !busy) setAsking(null) }, danger: true, busy: busy === 'remove', onConfirm: remove,
      title: '删除这条记忆？',
      description: `${profile.name}之后不会再参考「${asking?.title ?? ''}」。`,
      action: '删除',
    }))
}

// What a rebuild interrupts, said only when there is something to interrupt
// (a work mode change rebuilds like a restart).
function interruptionNote({ running, queued }) {
  const parts = [running ? '正在进行的这一轮会停止' : '', queued ? '等待发送的消息先暂停' : ''].filter(Boolean)
  return parts.length ? `${parts.join('，')}。` : ''
}

// The model and thinking effort are chosen in the composer's toolbar; here
// only the work mode, which rebuilds the native session.
const routeValue = route => JSON.stringify([route.provider, route.model])

// The auxiliary model answers short host text such as the thinking
// suggestion. A model its source no longer lists is named as unavailable,
// and the suggestion waits until another one is chosen.
function AuxiliaryModelRow() {
  const { call, partnerId, refreshProfile } = useSettings()
  const [state, setState, reload] = useLoad('partners/auxiliary-model', { partnerId })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (state.phase === 'loading') return h(Row, { label: '辅助模型' }, h('span', { className: 'pc-setting-note' }, '正在读取…'))
  if (state.phase === 'error') return h(InlineError, { text: `读取辅助模型失败：${state.error}`, onRetry: reload })
  const { route, available, name, catalog } = state.value
  async function choose(value) {
    const [provider, model] = JSON.parse(value)
    if (route && provider === route.provider && model === route.model) return
    setBusy(true)
    setError('')
    try {
      setState(await call('partners/auxiliary-model/set', { partnerId, provider, model }))
      refreshProfile()
    } catch (failure) {
      setError(failureText(failure))
    } finally {
      setBusy(false)
    }
  }
  return h(React.Fragment, null,
    error ? h(InlineError, { text: error }) : null,
    h(Row, { label: '辅助模型', note: route && !available ? `${name} 当前不可用，思考建议暂停` : '思考建议等短文本用它，不带工具、不推理' },
      h(PartnerSelect, {
        label: '辅助模型', value: route && available ? routeValue(route) : '', busy, placeholder: route ? `${name}（不可用）` : '请选择',
        groups: catalog.sources.map(source => ({ label: source.name, options: source.models.map(model => ({ value: routeValue({ provider: source.id, model: model.id }), label: model.name })) })),
        onValueChange: choose,
      })))
}

function WorkModePage() {
  const { call, partnerId, refreshProfile, activity } = useSettings()
  const [model, setModel, reload] = useLoad('partners/model', { partnerId })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(null)
  // The dialog keeps its words while it closes.
  const asked = useRef(null)
  if (asking) asked.current = asking

  if (model.phase === 'loading') return h('p', { className: 'pc-settings-empty' }, '正在读取工作方式…')
  if (model.phase === 'error') return h(InlineError, { text: `读取工作方式失败：${model.error}`, onRetry: reload })
  const { route, workModes, pending } = model.value
  const mode = workModes.find(row => row.id === route.preset)
  async function apply(preset) {
    setBusy(true)
    setError('')
    try {
      const value = await call('partners/work-mode/set', { partnerId, preset })
      setModel({ ...model.value, ...value })
      refreshProfile()
    } catch (failure) {
      setError(failureText(failure))
    } finally {
      setBusy(false)
      setAsking(null)
    }
  }
  return h('div', { className: 'pc-settings-page' },
    error ? h(InlineError, { text: error }) : null,
    // Codex has one way of working; only an engine with several offers the choice.
    h(Row, { label: '工作方式', note: mode?.description },
      workModes.length ? h(PartnerSelect, {
        label: '工作方式', value: route.preset ?? '', busy,
        groups: [{ options: workModes.map(row => ({ value: row.id, label: row.name })) }],
        // While an engine switch waits, the work mode is part of it and rebuilds nothing, so it is not asked about.
        onValueChange: value => { if (value !== route.preset) (pending ? apply(value) : setAsking(workModes.find(row => row.id === value))) },
      }) : h('span', { className: 'pc-setting-note' }, `${engineName(route.engine)} 只有一种`)),
    h(AuxiliaryModelRow),
    h(Confirm, {
      open: asking !== null, onOpenChange: open => { if (!open && !busy) setAsking(null) }, busy,
      title: `换成「${asked.current?.name}」？`,
      description: `换工作方式会新开一段底层会话，只带上最近几轮原话和更早对话的提要，旧会话里工具调用的细节不会带过去。更早的内容可以由记忆和历史检索补上。${interruptionNote(activity)}`,
      action: '更换',
      onConfirm: () => apply(asking.id),
    }))
}

function ToggleList({ items, label, note, onToggle, busy, action }) {
  return h('ul', { className: 'pc-toggle-list' }, items.map(item => h('li', { key: item.key, className: 'pc-toggle-row' },
    h('div', { className: 'pc-toggle-text' }, h('span', { className: 'pc-toggle-name' }, label(item)), note(item) ? h('span', { className: 'pc-toggle-note' }, note(item)) : null),
    action ? action(item) : null,
    h(Toggle, { checked: item.on, busy: busy === item.key, 'aria-label': label(item), onCheckedChange: on => onToggle(item, on) }))))
}

function SkillSections() {
  const { call, partnerId, refreshProfile } = useSettings()
  const [skills, setSkills, reload] = useLoad('partners/skills', { partnerId })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(null)
  if (skills.phase === 'loading') return h('p', { className: 'pc-settings-empty' }, '正在读取技能…')
  if (skills.phase === 'error') return h(InlineError, { text: `读取技能失败：${skills.error}`, onRetry: reload })
  async function change(key, work) {
    setBusy(key)
    setError('')
    try {
      setSkills(await work())
      refreshProfile()
      return true
    } catch (failure) { setError(failureText(failure)); return false } finally { setBusy('') }
  }
  const toggle = (item, enabled) => change(item.key, () => call('partners/skills/set', { partnerId, name: item.name, enabled }))
  const section = (origin, title) => {
    const items = skills.value.skills.filter(skill => skill.origin === origin).map(skill => ({ ...skill, key: skill.name, on: skill.enabled }))
    return items.length ? h('section', { className: 'pc-settings-section', 'aria-label': title },
      h('h3', { className: 'pc-settings-heading' }, title),
      h(ToggleList, {
        items, busy, label: item => item.name, note: item => item.description, onToggle: toggle,
        action: origin === 'own' ? item => h(Button, { variant: 'quiet', 'aria-label': `删除技能 ${item.name}`, onClick: () => setAsking(item) }, '删除') : undefined,
      })) : null
  }
  return h(React.Fragment, null,
    error ? h(InlineError, { text: error }) : null,
    skills.value.skills.length === 0 ? h('p', { className: 'pc-settings-empty' }, '还没有可用的技能') : null,
    section('own', '它自己的技能'),
    section('product', '产品技能'),
    section('shared', '共享技能'),
    h(Confirm, {
      open: asking !== null, onOpenChange: open => { if (!open && busy !== 'remove') setAsking(null) }, danger: true, busy: busy === 'remove',
      title: `删除技能「${asking?.name ?? ''}」？`, description: '它自己的这个技能会从技能目录删除，不能恢复。', action: '删除',
      onConfirm: async () => { await change('remove', () => call('partners/skills/remove', { partnerId, name: asking.name })); setAsking(null) },
    }))
}

// The first sentence of a tool's description, which is what the list shows.
const firstSentence = text => /^.*?(?:[。！？]|\.(?=\s)|$)/m.exec(text.trim())[0]

// One source of tools: who gives them, how many, and on opening each one in a line.
function ToolGroup({ name, source, tools, note }) {
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  if (note) return h('li', { className: 'pc-memory-entry' },
    h('div', { className: 'pc-memory-head', 'data-static': 'true' },
      h('span', { className: 'pc-memory-title' }, name), h('span', { className: 'pc-memory-note' }, note), h('span', { className: 'pc-chip' }, source)))
  return h('li', { className: 'pc-memory-entry', 'data-open': open ? 'true' : undefined },
    h('button', { type: 'button', className: 'pc-memory-head', 'aria-expanded': open, 'aria-controls': bodyId, onClick: () => setOpen(!open) },
      h('span', { className: 'pc-memory-title' }, name),
      h('span', { className: 'pc-memory-note' }, `${tools.length} 个工具`),
      h('span', { className: 'pc-chip' }, source),
      h(ChevronIcon, { className: 'pc-chevron' })),
    open ? h('ul', { id: bodyId, className: 'pc-tool-list' }, tools.map(tool => h('li', { key: tool.name, className: 'pc-tool-row' },
      h('span', { className: 'pc-tool-name' }, tool.name),
      tool.description ? h('span', { className: 'pc-tool-note' }, firstSentence(tool.description)) : null))) : null)
}

// What the partner can do, by where it comes from: its own partner tools, the
// products' (on the main assistant), its engine's own, then its skills.
function CapabilitiesPage() {
  const { partnerId } = useSettings()
  const [tools, , reload] = useLoad('partners/tools', { partnerId })
  const view = tools.phase === 'ready' ? tools.value : null
  const engine = view ? engineName(view.engine) : ''
  return h('div', { className: 'pc-settings-page' },
    h('section', { className: 'pc-settings-section', 'aria-label': '工具' },
      h('h3', { className: 'pc-settings-heading' }, '工具'),
      tools.phase === 'loading' ? h('p', { className: 'pc-settings-empty' }, '正在读取工具…') : null,
      tools.phase === 'error' ? h(InlineError, { text: `读取工具失败：${tools.error}`, onRetry: reload }) : null,
      view ? h('ul', { className: 'pc-memory-list' },
        h(ToolGroup, { name: '伙伴工具', source: '伙伴', tools: view.own }),
        view.products.map(product => h(ToolGroup, { key: product.owner, name: product.owner, source: '产品', tools: product.tools })),
        h(ToolGroup, {
          name: `${engine} 自带`, source: '引擎', tools: view.native?.tools ?? [],
          note: view.native === null ? '发一条消息后显示' : view.native.unavailable ? `读取失败：${view.native.unavailable}` : undefined,
        })) : null),
    h(SkillSections))
}

function ProjectsPage() {
  const { call, partnerId } = useSettings()
  const [projects, setProjects, reload] = useLoad('partners/projects', { partnerId })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  if (projects.phase === 'loading') return h('p', { className: 'pc-settings-empty' }, '正在读取项目…')
  if (projects.phase === 'error') return h(InlineError, { text: `读取项目失败：${projects.error}`, onRetry: reload })
  async function toggle(item, linked) {
    setBusy(item.key)
    setError('')
    try { setProjects(await call('partners/projects/set', { partnerId, path: item.path, linked })) } catch (failure) { setError(failureText(failure)) } finally { setBusy('') }
  }
  const items = projects.value.projects.map(project => ({ ...project, key: project.path, on: project.linked }))
  return h('div', { className: 'pc-settings-page' },
    error ? h(InlineError, { text: error }) : null,
    items.length === 0
      ? h('p', { className: 'pc-settings-empty' }, '还没有登记的项目')
      : h(ToggleList, { items, busy, label: item => item.name, note: item => (item.registered ? item.path : `${item.path}（已不在项目列表）`), onToggle: toggle }))
}

// Cindy's settings history page: search this partner's past messages.
function HistoryPage() {
  const { call, partnerId } = useSettings()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState({ phase: 'idle', hits: [], error: '' })
  async function search(event) {
    event.preventDefault()
    if (!query.trim() || result.phase === 'searching') return
    setResult({ phase: 'searching', hits: [], error: '' })
    try {
      setResult({ phase: 'ready', hits: (await call('partners/history/search', { partnerId, query: query.trim() })).hits, error: '' })
    } catch (failure) {
      setResult({ phase: 'error', hits: [], error: failureText(failure) })
    }
  }
  return h('div', { className: 'pc-settings-page' },
    h('p', { className: 'pc-settings-text' }, '搜索这个伙伴过去的消息。'),
    h('form', { className: 'pc-search-form', role: 'search', onSubmit: search },
      h('input', { type: 'search', className: 'pc-text-input', value: query, placeholder: '你记得讨论过什么？', 'aria-label': '搜索伙伴历史', onChange: event => setQuery(event.target.value) }),
      h(Button, { variant: 'secondary', type: 'submit', busy: result.phase === 'searching' }, '搜索')),
    result.phase === 'error' ? h(InlineError, { text: '无法搜索伙伴历史，请重试。' }) : null,
    result.phase === 'ready' && result.hits.length === 0 ? h('p', { className: 'pc-settings-empty' }, '没有找到匹配的伙伴历史。') : null,
    result.hits.length ? h('ul', { className: 'pc-history-list' }, result.hits.map(hit => h('li', { key: hit.id, className: 'pc-history-hit' },
      h('span', { className: 'pc-history-meta' }, `${hit.role === 'user' ? '你' : '它'} · ${new Date(hit.createdAt).toLocaleString()}`),
      h('span', { className: 'pc-history-text' }, hit.text)))) : null)
}

// Cindy's advanced page: where the partner's own files live, and a way to open them.
function AdvancedPage() {
  const { call, partnerId } = useSettings()
  const [folder, , reload] = useLoad('partners/folder', { partnerId })
  const [error, setError] = useState('')
  async function open() {
    setError('')
    try { await call('partners/folder/open', { partnerId }) } catch { setError('无法打开伙伴文件夹。') }
  }
  if (folder.phase === 'loading') return h('p', { className: 'pc-settings-empty' }, '正在读取…')
  if (folder.phase === 'error') return h(InlineError, { text: `读取失败：${folder.error}`, onRetry: reload })
  return h('div', { className: 'pc-settings-page' },
    h('p', { className: 'pc-settings-text' }, '伙伴会自己维护记忆和学会的做法。只有需要纠正时，才直接打开它的文件夹。'),
    h('p', { className: 'pc-settings-text' }, '包含 SOUL.md、USER.md、system_prompt.md，以及技能和记忆文件夹。型号在输入框里切换，关联项目在设置里管理。'),
    h('code', { className: 'pc-folder-path' }, folder.value.path),
    error ? h(InlineError, { text: error }) : null,
    h('div', null, h(Button, { variant: 'secondary', onClick: open }, '打开文件夹')))
}

// The management area sits on the settings home, as in Cindy: resume for a
// partner left paused (pausing is not offered), hide, pin, delete. Context
// compaction is the chat's /compact command.
function ManageArea({ profile }) {
  const { call, partnerId, setProfile, onDeleted } = useSettings()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  async function run(kind, work) {
    setBusy(kind)
    setError('')
    try { return await work() } catch (failure) { setError(failureText(failure)); return null } finally { setBusy('') }
  }
  const toggle = (kind, endpoint, field) => on => run(kind, async () => setProfile(await call(endpoint, { partnerId, [field]: on })))
  return h('section', { className: 'pc-settings-section pc-manage', 'aria-label': '伙伴管理' },
    error ? h(InlineError, { text: error }) : null,
    h('div', { className: 'pc-setting-rows' },
      profile.status === 'paused' ? h(Row, { label: '恢复伙伴', note: '它目前处于暂停，恢复后才能接收消息' },
        h(Button, { variant: 'secondary', busy: busy === 'resume', onClick: () => toggle('resume', 'partners/pause', 'paused')(false) }, '恢复')) : null,
      h(Row, { label: '在侧栏隐藏', note: profile.hidden ? '可在侧栏的「已隐藏」里找到' : undefined },
        h(Toggle, { checked: profile.hidden, busy: busy === 'hide', 'aria-label': '在侧栏隐藏', onCheckedChange: toggle('hide', 'partners/hide', 'hidden') })),
      h(Row, { label: '置顶' },
        h(Toggle, { checked: profile.pinnedAt !== null, busy: busy === 'pin', 'aria-label': '置顶', onCheckedChange: toggle('pin', 'partners/pin', 'pinned') })),
      profile.kind === 'default' ? null : h(Row, { label: '永久删除' },
        h(Button, { variant: 'danger', onClick: () => setAsking(true) }, '删除'))),
    h(Confirm, {
      open: asking, onOpenChange: open => { if (!open && busy !== 'delete') setAsking(false) }, danger: true, busy: busy === 'delete',
      title: '永久删除伙伴',
      description: `删除 ${profile.name} 后，这位伙伴的资料、性格、记忆、工作区和在 HiEva 里的聊天记录将被删除，无法撤销。DSH 原生会话仍保留在官方会话列表。`,
      action: '永久删除',
      onConfirm: async () => {
        if ((await run('delete', () => call('partners/delete', { partnerId }))) !== null) onDeleted(partnerId)
        else setAsking(false)
      },
    }))
}

// Every partner shares the engines: they follow the partner's own groups under a caption that says so.
const SHARED_GROUPS = Object.freeze([{ id: 'engines', label: '引擎' }])

const PLAN_NAMES = Object.freeze({ free: 'ChatGPT Free', plus: 'ChatGPT Plus', pro: 'ChatGPT Pro', team: 'ChatGPT Team', business: 'ChatGPT Business', enterprise: 'ChatGPT Enterprise', edu: 'ChatGPT Edu' })
const accountText = account => [account.email, account.type === 'apiKey' ? 'API Key' : PLAN_NAMES[account.plan] ?? account.plan].filter(Boolean).join('，')
const CHATGPT_DOWNLOAD = 'https://chatgpt.com/download'

// Where the partners' Codex comes from, link by link: the sign-in on this
// computer, the program, the partners using it. The link that breaks is the
// one marked; the others say what they are.
function codexChain({ state, program, account, partners }) {
  const programDetail = program ? [program.app ? `${program.app} 自带` : '命令行工具', program.path] : ['在 PATH、ChatGPT App 和 Codex App 里都没找到']
  const using = partners.length ? partners.join('、') : '还没有伙伴在用'
  if (state === 'missing') return [
    { state: 'missing', name: '这台电脑上的 Codex 登录', detail: ['装好 Codex 后读取'] },
    { state: 'missing', name: 'Codex 程序', tag: '没找到', detail: programDetail },
    { state: 'off', name: '伙伴', detail: ['只能用 DSH 的模型'] },
  ]
  if (state === 'disconnected') return [
    { state: 'off', name: '这台电脑上的 Codex 登录', detail: ['断开期间不读取，登录本身不受影响'] },
    { state: program ? 'ok' : 'missing', name: 'Codex 程序', tag: program ? '已找到' : '没找到', detail: programDetail },
    { state: 'off', name: '伙伴', tag: '已断开', detail: ['模型面板里不列出 Codex 的模型'] },
  ]
  if (state === 'unavailable') return [
    { state: 'off', name: '这台电脑上的 Codex 登录', detail: ['Codex 没有响应，读不到'] },
    { state: 'broken', name: 'Codex 程序', tag: '没有响应', detail: programDetail },
    { state: 'off', name: '伙伴', tag: '暂停', detail: [partners.length ? `${partners.join('、')} 暂时发不出消息` : '暂时用不了 Codex 的模型'] },
  ]
  if (state === 'signed-out') return [
    { state: 'broken', name: '这台电脑上的 Codex 登录', tag: '未登录', detail: ['没有登录，或登录已过期'] },
    { state: 'ok', name: 'Codex 程序', tag: '已找到', detail: programDetail },
    { state: 'off', name: '伙伴', tag: '暂停', detail: [partners.length ? `${partners.join('、')} 的下一条消息发不出去，先换个模型或重新登录` : '登录后才能用 Codex 的模型'] },
  ]
  return [
    { state: 'ok', name: '这台电脑上的 Codex 登录', tag: '已登录', detail: [account ? accountText(account) : '不需要 OpenAI 登录'] },
    { state: 'ok', name: 'Codex 程序', tag: '已找到', detail: programDetail },
    { state: 'ok', name: '伙伴', tag: partners.length ? '在用' : '', detail: [using] },
  ]
}

const CODEX_STATUS = Object.freeze({ connected: ['已连接', 'ok'], 'signed-out': ['要重新登录', 'warn'], disconnected: ['已断开', 'off'], missing: ['未安装', 'off'], unavailable: ['没有响应', 'warn'] })

function EngineCard({ name, status, children, foot }) {
  const [text, tone] = status
  return h('section', { className: 'pc-engine', 'aria-label': name },
    h('div', { className: 'pc-engine-head' }, h('h3', { className: 'pc-engine-name' }, name), h('span', { className: 'pc-engine-status', 'data-tone': tone }, text)),
    h('div', { className: 'pc-engine-body' }, children),
    foot ? h('div', { className: 'pc-engine-foot' }, foot) : null)
}

function CodexChain({ links }) {
  return h('ol', { className: 'pc-engine-chain', 'aria-label': 'Codex 的来源' }, links.map(link => h('li', { key: link.name, className: 'pc-engine-link', 'data-state': link.state },
    h('span', { className: 'pc-engine-knot', 'aria-hidden': 'true' }),
    h('span', { className: 'pc-engine-link-name' }, link.name),
    link.tag ? h('span', { className: 'pc-engine-link-tag' }, link.tag) : null,
    h('span', { className: 'pc-engine-link-detail' }, link.detail.map((line, index) => h('span', { key: index, 'data-path': index === 1 ? '' : undefined }, line))))))
}

// The engines the partners run on, shared by every partner (Cindy's model
// providers, reduced to what this plugin owns): DSH's sources stay in DSH's
// own settings; Codex is the user's own program and sign-in, which the page
// explains link by link and can disconnect and restore without touching it.
function EnginesPage() {
  const { call } = useSettings()
  const [state, setState, reload] = useLoad('partners/engines', {})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  const [copied, setCopied] = useState(false)
  if (state.phase === 'loading') return h('p', { className: 'pc-settings-empty' }, '正在读取引擎…')
  if (state.phase === 'error') return h(InlineError, { text: `读取引擎失败：${state.error}`, onRetry: reload })
  const { dsh, codex } = state.value
  async function run(kind, endpoint, payload = {}) {
    setBusy(kind)
    setError('')
    try {
      const value = await call(endpoint, payload)
      if (value?.codex) setState(value)
    } catch (failure) {
      setError(failureText(failure))
    } finally {
      setBusy('')
    }
  }
  async function copyLogin() {
    try {
      await navigator.clipboard.writeText(codex.program.loginCommand)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setError(`复制失败，请手动在终端运行：${codex.program.loginCommand}`)
    }
  }
  const disconnect = h(Button, { key: 'disconnect', variant: 'quiet', busy: busy === 'disconnect', onClick: () => setAsking(true) }, '断开')
  const recheck = h(Button, { key: 'recheck', variant: 'quiet', busy: busy === 'reload', onClick: reload }, codex.state === 'missing' ? '重新查找' : '重新检查')
  const codexText = {
    connected: 'Assistant 沿用这台电脑上的 Codex 登录，不另存凭证，用量算在这个账号上。',
    'signed-out': codex.program?.app ? `在 ${codex.program.app} 里重新登录后回到这里，Assistant 会自动接上，不会另开一份登录。` : '在终端运行登录命令，登录后回到这里，Assistant 会自动接上。',
    disconnected: '断开只停止伙伴使用这个账号，Codex 自己的登录和对话历史都还在；重启后仍保持断开。',
    missing: '装好 ChatGPT 桌面版或 Codex 命令行工具后不用重启，回到这里重新查找。',
    unavailable: codex.message,
  }[codex.state]
  const codexActions = {
    connected: [disconnect],
    'signed-out': [
      codex.program?.app ? h(Button, { key: 'open', variant: 'primary', busy: busy === 'open', onClick: () => run('open', 'partners/engines/codex/open-app') }, `打开 ${codex.program.app}`) : null,
      h(Button, { key: 'copy', variant: 'secondary', 'data-done': copied ? 'true' : undefined, onClick: copyLogin }, copied ? '已复制' : '复制登录命令'),
      recheck, disconnect,
    ],
    disconnected: [h(Button, { key: 'restore', variant: 'primary', busy: busy === 'restore', onClick: () => run('restore', 'partners/engines/codex/restore') }, '恢复使用')],
    missing: [h('a', { key: 'download', className: 'pc-button', 'data-variant': 'secondary', href: CHATGPT_DOWNLOAD, target: '_blank', rel: 'noreferrer' }, '下载 ChatGPT 桌面版'), recheck],
    unavailable: [recheck, disconnect],
  }[codex.state]
  return h('div', { className: 'pc-settings-page' },
    h('p', { className: 'pc-settings-text' }, '伙伴回答时由哪个引擎执行。这里的连接所有伙伴共用。'),
    error ? h(InlineError, { text: error }) : null,
    h(EngineCard, {
      name: 'DSH', status: dsh.state === 'connected' ? ['已连接', 'ok'] : ['不可用', 'warn'],
      foot: dsh.state === 'connected' ? h('span', { className: 'pc-engine-meta' }, `${dsh.sources} 个来源，${dsh.models} 个模型`) : null,
    }, h('p', { className: 'pc-settings-text' }, dsh.state === 'connected' ? '模型来源和 API Key 在 DSH 的设置里管理，那里加的来源会出现在模型面板里。' : dsh.message)),
    h(EngineCard, { name: 'Codex', status: CODEX_STATUS[codex.state] },
      h(CodexChain, { links: codexChain(codex) }),
      codexText ? h('p', { className: 'pc-settings-text' }, codexText) : null,
      // Whether partner threads take the user's own Codex setup (KB-251); off keeps a partner to its own memory.
      codex.state === 'missing' ? null : h('div', { className: 'pc-setting-rows' },
        h(Row, {
          label: '沿用我的 Codex 配置',
          note: codex.ownConfig
            ? '伙伴会带上你在 Codex 里装的插件、MCP、hooks 和 Codex 记忆'
            : '伙伴只用自己的记忆和工具，不带你的插件、MCP、hooks 和 Codex 记忆；全局 AGENTS.md 仍会读到',
        }, h(Toggle, { checked: codex.ownConfig, busy: busy === 'own-config', 'aria-label': '沿用我的 Codex 配置', onCheckedChange: on => run('own-config', 'partners/engines/codex/own-config', { enabled: on }) }))),
      h('div', { className: 'pc-engine-actions' }, codexActions)),
    h(Confirm, {
      open: asking, onOpenChange: open => { if (!open && busy !== 'disconnect') setAsking(false) }, busy: busy === 'disconnect',
      title: '断开 Codex？',
      description: `伙伴不再使用${codex.account?.email ? ` ${codex.account.email} ` : '这台电脑上的 '}这个 Codex 账号，Codex 自己的登录和对话历史不受影响。${codex.partners.length ? `${codex.partners.join('、')} 正在用 Codex，断开后要先换个模型才能继续发消息。` : ''}`,
      action: '断开', danger: true,
      onConfirm: async () => { await run('disconnect', 'partners/engines/codex/disconnect'); setAsking(false) },
    }))
}

const PAGES = { profile: ProfilePage, soul: SoulPage, memory: MemoryPage, projects: ProjectsPage, 'work-mode': WorkModePage, skills: CapabilitiesPage, history: HistoryPage, advanced: AdvancedPage, engines: EnginesPage }

// One line under a group's name, only where the profile already knows it (U-008).
function groupNote(id, profile) {
  if (id === 'profile') return profile.name
  if (id === 'soul') return profile.soul.split('\n').find(line => line.trim())?.trim() ?? ''
  return ''
}

function Home({ profile, onOpen }) {
  return h('div', { className: 'pc-settings-home' },
    h('div', { className: 'pc-settings-identity' },
      h('button', { type: 'button', className: 'pc-avatar-change', 'aria-label': '更换头像', onClick: () => onOpen('profile') }, h(PartnerAvatar, { partner: profile, className: 'pc-avatar-large' })),
      h('span', { className: 'pc-settings-name' }, profile.name),
      profile.description ? h('span', { className: 'pc-settings-description' }, profile.description) : null),
    h('nav', { className: 'pc-group-list', 'aria-label': '设置分组' }, GROUPS.map(group => h(GroupRow, { key: group.id, group, note: groupNote(group.id, profile), onOpen }))),
    h('nav', { className: 'pc-group-list', 'aria-labelledby': 'pc-shared-groups' },
      h('span', { id: 'pc-shared-groups', className: 'pc-group-caption' }, '所有伙伴共用'),
      SHARED_GROUPS.map(group => h(GroupRow, { key: group.id, group, note: '', onOpen }))),
    h(ManageArea, { profile }))
}

function GroupRow({ group, note, onOpen }) {
  return h('button', { type: 'button', className: 'pc-group-row', 'data-group': group.id, onClick: () => onOpen(group.id) },
    h('span', { className: 'pc-group-name' }, group.label),
    h('span', { className: 'pc-group-note' }, note),
    h(ForwardIcon, { className: 'pc-group-chevron' }))
}

// The partner settings drawer. Edits go out one after another, each naming
// the newest profile version, so two quick edits never refuse each other.
// `initialPage` is the page it opens on (the model panel sends a source that
// offers nothing to the engines page).
export function SettingsDrawer({ open, onOpenChange, partnerId, call, onProfile, onDeleted, activity, initialPage = 'home' }) {
  const container = useContext(PortalContainer)
  const [page, setPage] = useState('home')
  const [profile, setProfileState] = useState(null)
  const [notice, setNotice] = useState('')
  const latest = useRef(null)
  const queue = useRef(Promise.resolve())
  const body = useRef(null)
  const panel = useRef(null)

  function setProfile(next) {
    latest.current = next
    setProfileState(next)
    onProfile(next)
    return next
  }

  async function load() {
    try {
      setProfile(await call('partners/profile', { partnerId }))
      setNotice('')
    } catch (error) {
      setNotice(`读取资料失败：${failureText(error)}`)
    }
  }

  useEffect(() => {
    if (!open) return
    setPage(initialPage)
    load()
  }, [open, partnerId])
  useEffect(() => { body.current?.scrollTo?.(0, 0) }, [page])

  // An edit made against an older profile is refused by the Host; the newest one is loaded and the page says so.
  function serial(work) {
    const next = queue.current.then(work)
    queue.current = next.catch(() => {})
    return next.catch(async error => {
      if (error?.code === 'version-conflict') {
        await load()
        throw new Error('资料在别处被改过，已载入最新内容')
      }
      throw error
    })
  }
  const context = {
    call, partnerId, setProfile, onDeleted, report: setNotice, activity,
    saveProfile: changes => serial(async () => setProfile(await call('partners/profile/update', { partnerId, expectedVersion: latest.current.version, ...changes }))),
    uploadAvatar: image => serial(async () => setProfile(await call('partners/avatar/upload', { partnerId, expectedVersion: latest.current.version, ...image }))),
    // Model and skill changes add a profile version; the next edit must name it.
    refreshProfile: load,
  }
  const group = [...GROUPS, ...SHARED_GROUPS].find(row => row.id === page)
  const Page = PAGES[page]
  return h(Dialog.Root, { open, onOpenChange },
    h(Dialog.Portal, { container },
      h(Dialog.Overlay, { className: 'pc-scrim' }),
      h(Dialog.Content, {
        ref: panel, className: 'pc-drawer', 'aria-describedby': undefined,
        // The drawer has no field to start in: focus lands on the panel itself, so no button lights up or shows its hint.
        onOpenAutoFocus: event => { event.preventDefault(); panel.current?.focus() },
        // A slip outside cannot close the drawer (DESIGN §6.8); Esc goes back a page before it closes.
        onInteractOutside: event => event.preventDefault(),
        onEscapeKeyDown: event => {
          if (event.isComposing) event.preventDefault()
          else if (page !== 'home') { event.preventDefault(); setPage('home') }
        },
      },
      h('header', { className: 'pc-drawer-head' },
        page === 'home' ? null : h(IconButton, { label: '返回设置', onClick: () => setPage('home') }, h(BackIcon)),
        h(Dialog.Title, { className: 'pc-drawer-title' }, group?.label ?? '伙伴设置'),
        h(Dialog.Close, { asChild: true }, h(IconButton, { label: '关闭设置', className: 'pc-drawer-close' }, h(CloseLargeIcon)))),
      h('div', { ref: body, className: 'pc-drawer-body' },
        notice ? h(InlineError, { text: notice }) : null,
        profile === null ? (notice ? null : h('p', { className: 'pc-settings-empty' }, '正在读取资料…'))
          : h(Settings.Provider, { value: context }, page === 'home' ? h(Home, { profile, onOpen: setPage }) : h(Page, { key: page, profile }))))))
}

// Cindy's create dialog: a name and a face from the gallery, a random one
// chosen each time it opens; the new partner's chat opens right after. The
// Host refuses a name another partner holds, ignoring case, width and
// surrounding spaces.
const randomFace = () => GALLERY[Math.floor(Math.random() * GALLERY.length)].id

export function CreatePartnerDialog({ open, onOpenChange, call, onCreated }) {
  const container = useContext(PortalContainer)
  const [name, setName] = useState('')
  const [face, setFace] = useState(randomFace)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const id = useId()
  const errorId = useId()
  useEffect(() => { if (open) { setName(''); setError(''); setFace(randomFace()) } }, [open])
  async function submit() {
    if (busy || !name.trim()) return
    setBusy(true)
    try {
      const partner = await call('partners/create', { name, avatar: `gallery:${face}` })
      onCreated(partner)
      onOpenChange(false)
    } catch (failure) {
      setError(failureText(failure))
    } finally {
      setBusy(false)
    }
  }
  return h(Dialog.Root, { open, onOpenChange },
    h(Dialog.Portal, { container },
      h(Dialog.Overlay, { className: 'pc-scrim' }),
      h(Dialog.Content, { className: 'pc-dialog', 'aria-describedby': undefined, onInteractOutside: event => event.preventDefault() },
        h('div', { className: 'pc-dialog-head' },
          h(Dialog.Title, { className: 'pc-dialog-title' }, '新建伙伴'),
          h(Dialog.Close, { asChild: true }, h(IconButton, { label: '关闭' }, h(CloseLargeIcon)))),
        h('div', { className: 'pc-field' },
          h('label', { className: 'pc-field-label', htmlFor: id }, '名字'),
          h('input', {
            id, className: 'pc-text-input', value: name, maxLength: 40, autoFocus: true, autoComplete: 'off',
            'aria-invalid': error ? 'true' : undefined, 'aria-describedby': error ? errorId : undefined,
            onChange: event => { setName(event.target.value); setError('') },
            onKeyDown: event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); submit() } },
          }),
          error ? h('p', { id: errorId, className: 'pc-field-error', role: 'alert' }, error) : null),
        h('div', { className: 'pc-field' },
          h('span', { className: 'pc-field-label', id: `${id}-avatar` }, '头像'),
          h(ToggleGroup.Root, {
            type: 'single', className: 'pc-gallery', 'aria-labelledby': `${id}-avatar`, value: face, orientation: 'horizontal', loop: true,
            onValueChange: value => { if (value) setFace(value) },
          }, GALLERY.map(row => h(GalleryItem, { key: row.id, value: row.id, label: row.name },
            h(PartnerAvatar, { partner: { avatar: `gallery:${row.id}` } })))),
        ),
        h('div', { className: 'pc-dialog-actions' },
          h(Dialog.Close, { asChild: true }, h(Button, { variant: 'secondary' }, '取消')),
          h(Button, { variant: 'primary', busy, 'aria-disabled': name.trim() ? undefined : 'true', onClick: submit }, '创建')))))
}
