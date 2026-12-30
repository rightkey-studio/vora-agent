/** Parts shared by creating a partner, its settings and the project side of the link. */
import React, { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Popover, ToggleGroup } from 'radix-ui'
import { Button, Input, Menu, Segmented, Select, Textarea, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { SettingItem, Switch } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { GALLERY, PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { shownFace } from '../../../packages/partners/core/partners/avatar-gallery.js'
import { ABSENT_LABELS, DEFAULT_EFFORT, effortBase, effortChoices, engineName } from '../../../packages/partners/ui/composer-tools.js'
import { connectorMark, connectorStatus, voraSub } from '../connectors/mark.jsx'
import './partners.css'

export const JOB = '岗位'
export const JOB_HINT = '例如：测试工程师'
export const DUTIES = '岗位职责'
export const DUTIES_HINT = '负责什么，不负责什么，做完交出什么'
export const NAME_MAX = 40
export const SOUL_HINT = '例如：说话直接，先给结论再讲理由'
export const JOB_MAX = 40
export const DUTIES_MAX = 500
/** Words of a failed request as the user should read them. */
export const reason = error => error?.message || String(error)

/**
 * One read from the Host, repeated when `key` changes or `reload` is called.
 * @param {() => Promise<unknown>} read
 * @param {string} [key]
 * @returns {{ value: unknown, error: string, set: (value: unknown) => void, reload: () => void }} `set` also drops a read still under way.
 */
export function useRead(read, key = '') {
  const [state, setState] = useState({ value: null, error: '' })
  const [round, reload] = useReducer(count => count + 1, 0)
  const latest = useRef(0)
  useEffect(() => {
    const id = ++latest.current
    read().then(value => { if (id === latest.current) setState({ value, error: '' }) },
      error => { if (id === latest.current) setState(old => ({ ...old, error: reason(error) })) })
    return () => { latest.current++ }
  }, [key, round])
  const set = useCallback(next => {
    latest.current++
    setState(old => ({ value: typeof next === 'function' ? next(old.value) : next, error: '' }))
  }, [])
  return { ...state, set, reload }
}

/** The app's connectors and which of them the partner has on, read again whenever one of them changes. */
export function useConnectorList(call, payload = {}) {
  const list = useRead(async () => (await call('partners/connectors', payload)).connectors)
  useEffect(() => window.vora.subscribe(event => { if (event.type === 'connectors.changed') list.reload() }), [list.reload])
  return list
}

/** The projects, read again whenever a list in the sidebar changes. */
export function useProjects(call) {
  const projects = useRead(async () => (await call('projects/list', {})).projects)
  useEffect(() => {
    window.addEventListener('vora:roster-change', projects.reload)
    return () => window.removeEventListener('vora:roster-change', projects.reload)
  }, [projects.reload])
  return projects
}

/**
 * Text that is saved on leaving the field, or with it when its page goes away. A refused text stays with the reason.
 * @param {string} value What the Host has.
 * @param {(text: string) => Promise<unknown>} onSave
 */
export function useSavedText(value, onSave) {
  const notify = useToast()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const current = useRef({})
  const sent = useRef(null)
  current.current = { draft, value, onSave }
  async function settle() {
    if (draft === null || draft === sent.current) return
    if (draft === value) { setDraft(null); setError(''); return }
    sent.current = draft
    try {
      await onSave(draft)
      setError('')
      setDraft(now => now === draft ? null : now)
    } catch (failure) { setError(reason(failure)) }
    finally { if (sent.current === draft) sent.current = null }
  }
  useEffect(() => () => {
    const { draft, value, onSave } = current.current
    if (draft !== null && draft !== value && draft !== sent.current) onSave(draft).catch(failure => notify(reason(failure)))
  }, [])
  return { text: draft ?? value, error, settle, change: next => { setDraft(next); setError('') }, reset: () => { setDraft(null); setError('') } }
}

/** A labelled field saved on leaving it; several lines when `rows` is given. */
export function SavedText({ label, value, rows, onSave, ...props }) {
  const { text, error, change, settle } = useSavedText(value, onSave)
  const Field = rows ? Textarea : Input
  return <label className="project-field"><span>{label}</span>
    <Field {...props} rows={rows} value={text} aria-invalid={error ? true : undefined} onChange={event => change(event.target.value)} onBlur={settle}
      onKeyDown={event => { if (!rows && event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} />
    {error && <small role="alert" className="partner-error">{error}</small>}
  </label>
}

/** Objects linked to this one, a chip each, then a dashed chip that links another. Both sides of a link use it. */
export function LinkChips({ items, options, onAdd, onRemove, addLabel, removeLabel, create, disabled }) {
  const choices = options.map(item => ({ label: item.label, icon: item.icon, onSelect: () => onAdd(item.id) }))
  if (create) choices.push(...(choices.length ? [{ separator: true }] : []), create)
  return <div className="link-chips">
    {items.map(item => <span key={item.id} className="link-chip">{item.icon}<span>{item.label}</span>
      <Button size="icon" variant="ghost" aria-label={removeLabel + ' ' + item.label} disabled={disabled} onClick={() => onRemove(item.id)}><Icon name="close" size={12} /></Button></span>)}
    {choices.length > 0 && <Menu items={choices} trigger={<Button size="sm" variant="ghost" className="link-chip-add" disabled={disabled}><Icon name="plus" size={14} />{addLabel}</Button>} />}
  </div>
}

/** The menu entry that asks the shell for a new project; `done` gets the project once it exists. */
export const newProject = done => ({ label: '新建项目…', icon: 'folderAdd',
  onSelect: () => window.dispatchEvent(new CustomEvent('vora:create-project', { detail: project => done(project.id) })) })

const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp']
// The Host's AVATAR_SOURCE_MAX_BYTES (core/partners/avatars.js); it shrinks a larger picture to fit.
const AVATAR_MAX_BYTES = 10 * 1024 * 1024
const readUrl = file => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(file)
})

/** A picture chosen here shows before the Host has it. */
function Face({ partner, picture }) {
  return picture ? <span className="dshp-assistant-avatar"><img src={picture} alt="" draggable={false} /></span> : <PartnerAvatar partner={partner} />
}

/** A picture's own colours over the top of the dialog it is in, behind everything else there. */
export function Ambience({ children }) {
  const [panel, setPanel] = useState(null)
  const place = useRef(null)
  useLayoutEffect(() => setPanel(place.current.closest('[role=dialog]')), [])
  return <span ref={place} hidden>{panel && createPortal(<div className="partner-ambience" aria-hidden="true">{children}</div>, panel)}</span>
}

const PORTRAIT = { change: '更换头像', picture: '头像', library: '头像库', upload: '上传图片', name: '名称', type: '头像只支持 PNG、JPEG 与 WebP 图片', size: '头像图片不能超过 10 MB' }

/**
 * Portrait, name and the picture's own colours behind them.
 * @param {object} props `partner` carries `id`, `kind` and `avatar`; `picture` is a chosen image the Host does not have
 * yet. `onAvatar` takes a gallery value and `onUpload` `{ mediaType, data, url }`; both may refuse by rejecting.
 */
export function Identity({ partner, picture, onAvatar, ...props }) {
  const face = <Face partner={partner} picture={picture} />
  // Vora's own portrait is the default partner's empty avatar; no other partner has one to go back to.
  const faces = [...(partner.kind === 'default' ? [{ value: 'own', avatar: '', name: 'Vora 的头像' }] : []),
    ...GALLERY.map(item => ({ value: item.id, avatar: 'gallery:' + item.id, name: item.name }))]
  const current = partner.avatar?.startsWith('gallery:') ? shownFace(partner.avatar).id : faces.find(item => item.avatar === partner.avatar)?.value ?? ''
  return <Portrait {...props} face={face} current={picture ? '' : current} onChoose={value => onAvatar(faces.find(item => item.value === value).avatar)}
    faces={faces.map(({ value, avatar, name }) => ({ value, name, face: <PartnerAvatar partner={{ kind: partner.kind, avatar }} /> }))}><Ambience>{face}</Ambience></Portrait>
}

/**
 * A picture that opens the choice of another, and a name beside it.
 * @param {object} props `faces` are `{ value, name, face }` and `current` is the chosen value; `library` is another way to choose, in
 * their place, that saves by itself and leaves this open. `onChoose` takes one and
 * `onUpload` `{ mediaType, data, url }`; both may refuse by rejecting. `words` name the parts, as `PORTRAIT` does.
 */
export function Portrait({ face, faces, library, current, words = PORTRAIT, placeholder = words.name, name, nameError, autoFocus, onChoose, onUpload, onName, onSettle, children }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef(null)
  async function run(work) {
    setBusy(true)
    setError('')
    try { await work(); setOpen(false) } catch (failure) { setError(reason(failure)) } finally { setBusy(false) }
  }
  function upload(chosen) {
    if (!chosen) return
    if (!AVATAR_TYPES.includes(chosen.type)) return setError(words.type)
    if (chosen.size > AVATAR_MAX_BYTES) return setError(words.size)
    void run(async () => {
      const url = await readUrl(chosen)
      await onUpload({ mediaType: chosen.type, data: url.slice(url.indexOf(',') + 1), url })
    })
  }
  return <div className="partner-identity">
    {children}
    <Popover.Root open={open} onOpenChange={next => { setOpen(next); setError('') }}>
      <Tooltip label={words.change}><Popover.Trigger asChild><button type="button" className="partner-portrait" aria-label={words.change}>{face}<i><Icon name="edit" size={14} /></i></button></Popover.Trigger></Tooltip>
      <Popover.Portal><Popover.Content className="vora-pop vora-menu partner-faces" side="bottom" align="start" sideOffset={8} collisionPadding={12} aria-label={words.picture}
        onOpenAutoFocus={event => { event.preventDefault(); event.currentTarget.focus() }}>
        {/* Arrow keys only move between the faces; Space or Enter chooses, so looking around saves nothing. */}
        {library ?? <ToggleGroup.Root type="single" aria-label={words.library} loop value={current}
          onValueChange={value => { if (value && !busy) void run(() => onChoose(value)) }}>
          {faces.map(item => <Tooltip key={item.value} label={item.name}><ToggleGroup.Item value={item.value} aria-label={item.name}>
            {item.face}<i><Icon name="check" size={12} /></i></ToggleGroup.Item></Tooltip>)}
        </ToggleGroup.Root>}
        <input ref={file} type="file" hidden accept={AVATAR_TYPES.join(',')} tabIndex={-1} onChange={event => { upload(event.target.files[0]); event.target.value = '' }} />
        <Button variant="ghost" busy={busy} onClick={() => file.current.click()}><Icon name="upload" size={16} />{words.upload}</Button>
        {error && <small role="alert" className="partner-error">{error}</small>}
      </Popover.Content></Popover.Portal>
    </Popover.Root>
    <div className="partner-who">
      <input className="partner-name" aria-label={words.name} placeholder={placeholder} maxLength={NAME_MAX} value={name} autoFocus={autoFocus} autoComplete="off" spellCheck={false}
        aria-invalid={nameError ? true : undefined} onChange={event => onName(event.target.value)} onBlur={onSettle}
        onKeyDown={event => { if (onSettle && event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} />
      {nameError && <small role="alert" className="partner-error">{nameError}</small>}
    </div>
  </div>
}

/** What a partner may use, in one line. */
export function capabilityLine(apps, skills, connectors) {
  const count = rows => rows.filter(row => row.enabled).length
  return [[count(apps), '个应用'], [count(skills), '项技能'], [count(connectors), '个连接器']].filter(([number]) => number).map(([number, unit]) => number + ' ' + unit).join('、') || '未开启'
}

const APP_ICONS = { 'skill-map': 'puzzle', 'win-aigc': 'sparkles', content: 'play' }
const KINDS = [{ value: 'app', label: '应用' }, { value: 'skill', label: '技能' }, { value: 'connector', label: '连接器' }, { value: 'system', label: '系统' }]
/** What Vora itself lets a partner do (core/partners/abilities.js). What is chosen of each is how far it may go: not at all, after asking, or always. */
export const SYSTEM = [{ id: 'groups', name: '拉群', sub: '拉上别的伙伴，一起做完一件事', icon: 'group' }, { id: 'conversations', name: '新建对话', sub: '在关联的项目里另开一个对话，单独做一件事', icon: 'message' },
  { id: 'projects', name: '新建项目', sub: '文件夹始终由你自己选', icon: 'folderAdd' }, { id: 'partners', name: '新建伙伴', sub: '新伙伴的系统能力从「先问我」开始', icon: 'user' },
  { id: 'schedules', name: '设定时任务', sub: '到点在原来的对话里做，做完告诉你', icon: 'schedule' }]
const LEAVES = [{ value: 'off', label: '关闭' }, { value: 'ask', label: '先问我' }, { value: 'always', label: '总是允许' }]
const MANAGE = { skill: '管理技能', connector: '管理连接器' }
const SEARCH_FROM = 9
/**
 * Apps, skills and connectors with one switch each, and what the system lets it do; the same part when creating a partner and in its settings.
 * @param {object} props `system` maps each of `SYSTEM` to how far it may go; `onChange(kind, names, enabled)` switches one row or a whole kind, and for the system `enabled` is that choice; `details` renders what a skill
 * opens to, and `onManage(kind)` leaves for the page where skills are installed or connectors added.
 */
export function Capabilities({ apps, skills, connectors, system, onChange, details, onManage }) {
  const [kind, setKind] = useState('app')
  const [query, setQuery] = useState('')
  const rows = kind === 'connector'
    ? connectors.map(row => ({ id: row.id, name: row.name, sub: row.builtin ? voraSub.zh : row.count ? row.count + ' 个工具' : undefined, enabled: row.enabled, mark: connectorMark(row), status: row.status === 'on' ? null : connectorStatus(row.status) }))
    : kind === 'app' ? apps.map(app => ({ id: app.id, name: app.name, sub: app.description, enabled: app.enabled, mark: <Icon name={APP_ICONS[app.id] ?? 'puzzle'} size={16} /> }))
    : kind === 'system' ? SYSTEM.map(row => ({ ...row, leave: system[row.id], mark: <Icon name={row.icon} size={16} /> }))
    : skills.map(skill => ({ id: skill.name, name: skill.name, sub: skill.description, enabled: skill.enabled, details: details?.(skill) }))
  const words = kind === 'skill' ? query.trim().toLowerCase() : ''
  const shown = rows.filter(row => (row.name + ' ' + (row.sub ?? '')).toLowerCase().includes(words))
  const all = shown.every(row => row.enabled)
  return <div className="partner-capabilities">
    <div className="partner-capabilities-bar">
      <Segmented label="能力类别" value={kind} onValueChange={setKind} options={KINDS} />
      <span />
      {onManage && MANAGE[kind] && <Button size="sm" variant="ghost" onClick={() => onManage(kind)}>{MANAGE[kind]}</Button>}
      {kind !== 'system' && shown.length > 1 && <Button size="sm" variant="ghost" onClick={() => onChange(kind, shown.filter(row => row.enabled === all).map(row => row.id), !all)}>{all ? '全部关闭' : '全部开启'}</Button>}
    </div>
    {kind === 'skill' && skills.length >= SEARCH_FROM && <Input type="search" aria-label="搜索技能" placeholder="搜索技能" value={query} onChange={event => setQuery(event.target.value)} />}
    {shown.map(row => <SettingItem key={kind + row.id} mark={row.mark} name={row.name} sub={row.sub} status={row.status}
      action={kind === 'system' ? <Select aria-label={row.name} value={row.leave} options={LEAVES} onValueChange={leave => onChange(kind, [row.id], leave)} />
        : <Switch label={row.name} checked={row.enabled} onChange={enabled => onChange(kind, [row.id], enabled)} />}>{row.details}</SettingItem>)}
    {!shown.length && <p className="setting-empty">{words ? '没有匹配的技能' : { app: '还没有应用', skill: '还没有安装技能', connector: '还没有连接器' }[kind]}</p>}
  </div>
}

const usable = catalog => catalog.sources.filter(source => source.models.length)
const modelValue = (provider, model) => JSON.stringify([provider, model])

/** The model an engine starts on: its own default while it lists it, else the first it lists. */
export function startOf(catalog, engine) {
  const sources = usable(catalog).filter(source => source.engine === engine)
  const own = sources.find(source => source.models.some(model => model.id === source.fallback))
  const source = own ?? sources[0]
  return { engine, provider: source.id, model: own?.fallback ?? source.models[0].id }
}

/** An engine that has no model now stays listed with why, and cannot be chosen. */
export function EngineSelect({ catalog, route, disabled, onChange }) {
  const ready = new Set(usable(catalog).map(source => source.engine))
  const ids = [...new Set([...ready, ...catalog.failures.map(failure => failure.engine), route.engine])]
  const label = id => ready.has(id) ? engineName(id) : engineName(id) + '（' + (ABSENT_LABELS[catalog.failures.find(failure => failure.engine === id)?.code] ?? '暂不可用') + '）'
  return <Select aria-label="引擎" disabled={disabled} value={route.engine} options={ids.map(id => ({ value: id, label: label(id), disabled: !ready.has(id) }))}
    onValueChange={engine => { if (engine !== route.engine) onChange(startOf(catalog, engine)) }} />
}

export function ModelSelect({ catalog, route, disabled, onChange }) {
  const sources = usable(catalog).filter(source => source.engine === route.engine)
  const listed = source => source.models.map(model => ({ value: modelValue(source.id, model.id), label: model.name }))
  const options = sources.length > 1 ? sources.map(source => ({ label: source.name, options: listed(source) })) : sources.flatMap(listed)
  const value = route.model ? modelValue(route.provider, route.model) : ''
  // The model in use stays visible while its source does not list it.
  if (value && !sources.some(source => source.id === route.provider && source.models.some(model => model.id === route.model))) options.unshift({ value, label: route.model + '（暂不可用）', disabled: true })
  return <Select aria-label="工作模型" disabled={disabled} value={value} placeholder="选择模型" options={options}
    onValueChange={choice => {
      const [provider, model] = JSON.parse(choice)
      if (choice !== value) onChange({ engine: route.engine, provider, model })
    }} />
}

/** @returns {object | null} The efforts of the route's model, null until they are known. */
export function useEfforts(call, route) {
  const { engine, provider, model } = route ?? {}
  const key = provider && model ? JSON.stringify([engine, provider, model]) : ''
  const [state, setState] = useState({ key: '', detail: null })
  useEffect(() => {
    if (!key) return
    let live = true
    const settle = detail => { if (live) setState({ key, detail }) }
    // Without them the model still runs, on its own default.
    call('partners/model/describe', { engine, provider, model }).then(settle, () => settle({ efforts: [] }))
    return () => { live = false }
  }, [key])
  return state.key === key ? state.detail : null
}

export function EffortSelect({ detail, route, disabled, onChange }) {
  const base = effortBase(detail)
  return <Select aria-label="思考强度" disabled={disabled || !detail} placeholder="思考强度" value={detail ? route.reasoningEffort ?? base ?? DEFAULT_EFFORT : ''} options={effortChoices(detail)}
    onValueChange={effort => {
      const { engine, provider, model } = route
      // The model's own default is chosen by naming none, so the partner keeps following the model.
      onChange({ engine, provider, model, ...(effort === DEFAULT_EFFORT || effort === base ? {} : { reasoningEffort: effort }) })
    }} />
}
