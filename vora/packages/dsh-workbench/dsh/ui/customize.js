import * as React from 'react'
import { Dialog, Tabs } from 'radix-ui'
import { Button, IconButton, InlineError, Toggle, usePortalContainer, WorkbenchSelect } from './controls.js'
import { CloseIcon, PlusIcon } from './icons.js'

const h = React.createElement
const { useCallback, useEffect, useId, useRef, useState } = React

const SECTIONS = [['types', '类型'], ['cycle', '周期'], ['required', '必填'], ['tags', '标签'], ['executors', '执行者'], ['names', '显示名']]
const NEW_TYPE = 'new'
const FIELD_KINDS = { text: '文本', number: '数字', date: '日期', select: '单选', boolean: '是否', url: '链接' }
const REQUIREMENTS = { required: '必填', optional: '选填', hidden: '隐藏' }
const BASES = { normal: '普通', issue: '缺陷类' }
// Severity and root cause are columns of every issue, not entries in fields_json.
const ISSUE_COLUMNS = [['严重度', '阻断 / 严重 / 一般 / 轻微'], ['根因', '文本，以「推测：」开头为推测']]
const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const OUTCOMES = { achieved: '算完成', not_achieved: '不算完成' }
const SCOPES = { normal: '普通工作项', issue: '缺陷', work: '全部工作项', any: '全部' }
const DAY_STARTS = Array.from({ length: 25 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 === 0 ? '00' : '30'}`)
const SAVE_TEXT = { saving: '保存中', saved: '已保存', failed: '保存失败' }
const SETTING_NAMES = {
  cycleWeeks: '周期长度',
  cycleStartsOn: '每期开始于',
  dayStartsAt: '一天的分界',
  carryUnfinished: '未完成项带入下一期',
  carryAlertThreshold: '带入几次后提醒',
  reviewReminder: '期末提示',
  activeProjectLimit: '进行中项目上限',
  requirePlannedDate: '工作项必须有计划日期',
  requireProjectTargetDate: '项目必须有目标日',
}

const options = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }))
const range = (from, to, label) => Array.from({ length: to - from + 1 }, (_, index) => ({ value: String(from + index), label: label(from + index) }))

function requirementOf(field) {
  if (field.hidden) return 'hidden'
  return field.required ? 'required' : 'optional'
}

function splitOptions(value) {
  return [...new Set(value.split(/[、,，\n]/).map((option) => option.trim()).filter(Boolean))]
}

// People name fields in Chinese; the stored key only has to be unique and
// stable, so it is the next free `fieldN`.
function nextFieldKey(fields) {
  const used = fields.map((field) => /^field(\d+)$/.exec(field.key)?.[1]).filter(Boolean).map(Number)
  return `field${Math.max(0, ...used) + 1}`
}

// Saves on blur or Enter. An outside update replaces the text only while it
// is not being edited, so a reload never discards what is being typed; a
// refused save keeps the text and shows why. `onCommit` closes over the
// version the edit began on and is kept from focus time, so a draft started
// before an outside change is refused instead of overwriting it.
function CommitInput({ value, onCommit, label, required = true, maxLength, placeholder, className = '' }) {
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState(null)
  const base = useRef(null)
  const errorId = useId()
  useEffect(() => { if (base.current === null) setDraft(value) }, [value])

  async function commit() {
    const { value: original, onCommit: save } = base.current
    base.current = null
    const next = draft.trim()
    if (next === original || next === value || (required && next === '')) {
      setDraft(value)
      setError(null)
      return
    }
    try {
      await save(next)
      setError(null)
    } catch (failure) {
      setError(failure.message)
    }
  }

  return h('span', { className: `wb-commit ${className}`.trim() },
    h('input', {
      className: 'wb-input', type: 'text', value: draft, maxLength, placeholder, autoComplete: 'off', 'aria-label': label,
      'aria-invalid': error === null ? undefined : true,
      'aria-describedby': error === null ? undefined : errorId,
      onFocus: () => { base.current = { value, onCommit } },
      onChange: (event) => setDraft(event.target.value),
      onBlur: commit,
      onKeyDown: (event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() },
    }),
    error === null ? null : h('span', { id: errorId, className: 'wb-field-error' }, error))
}

function SettingRow({ label, note, children }) {
  const labelId = useId()
  return h('div', { className: 'wb-setting' },
    h('div', { className: 'wb-setting-text' },
      h('span', { id: labelId, className: 'wb-setting-label' }, label),
      note ? h('span', { className: 'wb-setting-note' }, note) : null),
    h('div', { className: 'wb-setting-control' }, children(labelId)))
}

// A small inline form whose button stays disabled until it is complete. It
// is a group, not a <form>: inside a form Radix Select renders a hidden native
// <select> for form submission, which the workbench never ships (AGENTS.md).
// Enter in one of its text inputs submits, as a form would.
function AddForm({ label, disabled, onSubmit, children }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  async function submit() {
    if (busy || disabled) return
    setBusy(true)
    try {
      await onSubmit()
      setError(null)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  function onKeyDown(event) {
    if (event.key !== 'Enter' || event.target.tagName !== 'INPUT' || event.nativeEvent.isComposing) return
    event.preventDefault()
    submit()
  }
  return h('div', { className: 'wb-add-form', role: 'group', 'aria-label': label, onKeyDown },
    children,
    h(Button, { size: 'sm', busy, disabled, onClick: submit }, h(PlusIcon), label),
    error === null ? null : h('p', { className: 'wb-field-error wb-add-error', role: 'alert' }, error))
}

function FieldRow({ field, onChange, onRequirement }) {
  return h('tr', null,
    h('td', null, h(CommitInput, { value: field.label, label: '字段名称', maxLength: 40, onCommit: (label) => onChange({ ...field, label }) })),
    h('td', null,
      h('span', { className: 'wb-secondary' }, FIELD_KINDS[field.kind]),
      field.kind === 'select'
        ? h(CommitInput, { value: field.options.join('、'), label: `${field.label} 的选项`, maxLength: 2_000, className: 'wb-commit-options', onCommit: (text) => onChange({ ...field, options: splitOptions(text) }) })
        : null),
    h('td', null, h(WorkbenchSelect, {
      label: `${field.label} 的要求`, showKey: false, value: requirementOf(field), options: options(REQUIREMENTS),
      onValueChange: (value) => onRequirement({ ...field, required: value === 'required', hidden: value === 'hidden' }),
    })))
}

function NewField({ fields, onAdd }) {
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState('text')
  const [choices, setChoices] = useState('')
  const labelId = useId()
  const choicesId = useId()
  const incomplete = label.trim() === '' || (kind === 'select' && splitOptions(choices).length === 0)
  return h(AddForm, {
    label: '添加字段',
    disabled: incomplete,
    onSubmit: async () => {
      await onAdd({ key: nextFieldKey(fields), label: label.trim(), kind, required: false, hidden: false, ...(kind === 'select' ? { options: splitOptions(choices) } : {}) })
      setLabel('')
      setKind('text')
      setChoices('')
    },
  },
  h('label', { className: 'wb-visually-hidden', htmlFor: labelId }, '新字段名称'),
  h('input', { id: labelId, className: 'wb-input wb-add-input', value: label, maxLength: 40, placeholder: '字段名称', autoComplete: 'off', onChange: (event) => setLabel(event.target.value) }),
  h(WorkbenchSelect, { label: '格式', value: kind, options: options(FIELD_KINDS), onValueChange: setKind }),
  kind === 'select' ? h(React.Fragment, null,
    h('label', { className: 'wb-visually-hidden', htmlFor: choicesId }, '选项'),
    h('input', { id: choicesId, className: 'wb-input wb-add-input', value: choices, maxLength: 2_000, placeholder: '选项，用顿号分隔', autoComplete: 'off', onChange: (event) => setChoices(event.target.value) })) : null)
}

function TypeEditor({ type, save, apply }) {
  const update = (patch) => save('types/update', { typeId: type.id, expectedVersion: type.version, patch })
  const quietly = (patch) => apply('types/update', { typeId: type.id, expectedVersion: type.version, patch })
  const setField = (next) => update({ fields: type.fields.map((field) => (field.key === next.key ? next : field)) })
  const setRequirement = (next) => quietly({ fields: type.fields.map((field) => (field.key === next.key ? next : field)) })
  const issue = type.base === 'issue'
  return h('div', { className: 'wb-type-editor' },
    h(SettingRow, { label: '名称' }, () => h(CommitInput, { value: type.name, label: '类型名称', maxLength: 40, onCommit: (name) => update({ name }) })),
    h(SettingRow, { label: '基础行为', note: '建后不能改' }, () => h('span', { className: 'wb-secondary' }, BASES[type.base])),
    h(SettingRow, { label: '启用', note: type.builtin ? '内置类型始终启用' : '停用后不能再新建这一类' }, (labelId) => h(Toggle, {
      checked: type.enabled, disabled: type.builtin, 'aria-labelledby': labelId, onCheckedChange: (enabled) => quietly({ enabled }),
    })),
    h(SettingRow, { label: '完成前必须验证', note: issue ? '缺陷类必须验证' : '需要一条不是 Vora 自报的通过记录' }, (labelId) => h(Toggle, {
      checked: type.requireVerification, disabled: issue, 'aria-labelledby': labelId, onCheckedChange: (requireVerification) => quietly({ requireVerification }),
    })),
    h('h3', { className: 'wb-customize-heading' }, '字段'),
    type.fields.length === 0 && !issue ? h('p', { className: 'wb-faint wb-customize-empty' }, '还没有字段') : h('table', { className: 'wb-field-table' },
      h('thead', null, h('tr', null, ['名称', '格式', '要求'].map((name) => h('th', { key: name, scope: 'col' }, name)))),
      h('tbody', null,
        type.fields.map((field) => h(FieldRow, { key: field.key, field, onChange: setField, onRequirement: setRequirement })),
        issue ? ISSUE_COLUMNS.map(([name, format]) => h('tr', { key: name },
          h('td', { className: 'wb-field-static' }, name), h('td', { className: 'wb-secondary' }, format), h('td', { className: 'wb-faint' }, '内置'))) : null)),
    h(NewField, { fields: type.fields, onAdd: (field) => update({ fields: [...type.fields, field] }) }))
}

function NewType({ save, onCreated }) {
  const [name, setName] = useState('')
  const [base, setBase] = useState('normal')
  const nameId = useId()
  return h('div', { className: 'wb-type-editor' },
    h('h3', { className: 'wb-customize-heading' }, '新建类型'),
    h(AddForm, {
      label: '创建',
      disabled: name.trim() === '',
      onSubmit: async () => {
        const { type } = await save('types/create', { name: name.trim(), base })
        setName('')
        onCreated(type.id)
      },
    },
    h('label', { className: 'wb-visually-hidden', htmlFor: nameId }, '类型名称'),
    h('input', { id: nameId, className: 'wb-input wb-add-input', value: name, maxLength: 40, placeholder: '类型名称', autoComplete: 'off', onChange: (event) => setName(event.target.value) }),
    h(WorkbenchSelect, { label: '基础行为', value: base, options: options(BASES), onValueChange: setBase })),
    h('p', { className: 'wb-field-note' }, '缺陷类带严重度和根因，关闭前必须验证；基础行为建后不能改'))
}

function TypesSection({ types, save, apply }) {
  const [selected, setSelected] = useState(types[0]?.id ?? NEW_TYPE)
  const current = types.some((type) => type.id === selected) ? selected : NEW_TYPE
  return h(Tabs.Root, { className: 'wb-types', orientation: 'vertical', value: current, onValueChange: setSelected },
    h(Tabs.List, { className: 'wb-type-list', 'aria-label': '工作项类型' },
      types.map((type) => h(Tabs.Trigger, { key: type.id, value: type.id, className: 'wb-type-tab', 'data-enabled': type.enabled },
        h('span', { className: 'wb-type-name' }, type.name),
        h('span', { className: 'wb-type-note' }, [type.builtin ? '内置' : null, BASES[type.base], type.enabled ? null : '已停用'].filter(Boolean).join('，')))),
      h(Tabs.Trigger, { value: NEW_TYPE, className: 'wb-type-tab wb-type-new' }, h(PlusIcon), '新建类型')),
    types.map((type) => h(Tabs.Content, { key: type.id, value: type.id, className: 'wb-type-pane' }, h(TypeEditor, { type, save, apply }))),
    h(Tabs.Content, { value: NEW_TYPE, className: 'wb-type-pane' }, h(NewType, { save, onCreated: setSelected })))
}

function CycleSection({ settings, version, apply }) {
  const update = (patch) => apply('settings/update', { expectedVersion: version, patch })
  const select = (key, choices) => h(WorkbenchSelect, {
    label: SETTING_NAMES[key], showKey: false, value: String(settings[key]), options: choices,
    onValueChange: (value) => update({ [key]: key === 'dayStartsAt' ? value : Number(value) }),
  })
  return h('div', { className: 'wb-settings' },
    h(SettingRow, { label: SETTING_NAMES.cycleWeeks, note: '从下一期生效' }, () => select('cycleWeeks', range(1, 4, (weeks) => `${weeks} 周`))),
    h(SettingRow, { label: SETTING_NAMES.cycleStartsOn, note: '从下一期生效' }, () => select('cycleStartsOn', WEEKDAYS.map((day, index) => ({ value: String(index + 1), label: day })))),
    h(SettingRow, { label: SETTING_NAMES.dayStartsAt, note: '立即生效，之前的时间算前一天' }, () => select('dayStartsAt', DAY_STARTS.map((time) => ({ value: time, label: time })))),
    h(SettingRow, { label: SETTING_NAMES.carryUnfinished, note: '关闭后未完成项留在原期' }, (labelId) => h(Toggle, { checked: settings.carryUnfinished, 'aria-labelledby': labelId, onCheckedChange: (carryUnfinished) => update({ carryUnfinished }) })),
    h(SettingRow, { label: SETTING_NAMES.carryAlertThreshold, note: '回顾里排在最前' }, () => select('carryAlertThreshold', range(1, 20, (count) => `${count} 次`))),
    h(SettingRow, { label: SETTING_NAMES.reviewReminder }, (labelId) => h(Toggle, { checked: settings.reviewReminder, 'aria-labelledby': labelId, onCheckedChange: (reviewReminder) => update({ reviewReminder }) })),
    h(SettingRow, { label: SETTING_NAMES.activeProjectLimit, note: '超出时只提示' }, () => select('activeProjectLimit', range(1, 20, (count) => `${count} 个`))))
}

// Only writes that set or clear the date are checked, so switching one on
// never invalidates what is already there.
function RequiredSection({ settings, version, apply }) {
  const toggle = (key, note) => h(SettingRow, { label: SETTING_NAMES[key], note }, (labelId) => h(Toggle, {
    checked: settings[key], 'aria-labelledby': labelId, onCheckedChange: (value) => apply('settings/update', { expectedVersion: version, patch: { [key]: value } }),
  }))
  return h('div', { className: 'wb-settings' },
    toggle('requirePlannedDate', '新建和清除计划时检查，「将来也许」除外；不追溯已有工作项'),
    toggle('requireProjectTargetDate', '新建项目和清除目标日时检查；不追溯已有项目'))
}

function ArchiveButton({ archived, label, onToggle }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  async function toggle() {
    setBusy(true)
    try {
      await onToggle(!archived)
      setError(null)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  return h(React.Fragment, null,
    h(Button, { variant: 'quiet', size: 'sm', busy, onClick: toggle, 'aria-label': `${archived ? '恢复' : '归档'}${label}` }, archived ? '恢复' : '归档'),
    error === null ? null : h('p', { className: 'wb-field-error wb-row-error', role: 'alert' }, error))
}

// Tags and executors are both a renamable, archivable list of names with a
// usage count; built-in entries cannot be archived.
function LabelList({ noun, entries, create, update }) {
  const [label, setLabel] = useState('')
  const labelId = useId()
  const active = entries.filter((entry) => entry.archivedAt === null)
  const archived = entries.filter((entry) => entry.archivedAt !== null)
  const usage = (entry) => h('span', { className: 'wb-num wb-faint' }, `${entry.usage} 项`)
  return h('div', { className: 'wb-settings' },
    h(AddForm, {
      label: `新建${noun}`,
      disabled: label.trim() === '',
      onSubmit: async () => {
        await create(label.trim())
        setLabel('')
      },
    },
    h('label', { className: 'wb-visually-hidden', htmlFor: labelId }, `${noun}名称`),
    h('input', { id: labelId, className: 'wb-input wb-add-input', value: label, maxLength: 40, placeholder: `${noun}名称`, autoComplete: 'off', onChange: (event) => setLabel(event.target.value) })),
    active.length === 0 ? h('p', { className: 'wb-faint wb-customize-empty' }, `还没有${noun}`) : h('ul', { className: 'wb-def-list', 'aria-label': noun }, active.map((entry) => h('li', { key: entry.id, className: 'wb-def-row' },
      h(CommitInput, { value: entry.label, label: `${noun}名称`, maxLength: 40, className: 'wb-def-name', onCommit: (next) => update(entry, { label: next }) }),
      usage(entry),
      entry.builtin
        ? h('span', { className: 'wb-def-meta wb-faint' }, '内置')
        : h(ArchiveButton, { archived: false, label: `${noun} ${entry.label}`, onToggle: (next) => update(entry, { archived: next }) })))),
    archived.length === 0 ? null : h(Archived, { title: `已归档的${noun}` }, archived.map((entry) => h('li', { key: entry.id, className: 'wb-def-row' },
      h('span', { className: 'wb-def-name wb-secondary' }, entry.label),
      usage(entry),
      h(ArchiveButton, { archived: true, label: `${noun} ${entry.label}`, onToggle: (next) => update(entry, { archived: next }) })))))
}

function TagsSection({ tags, save }) {
  return h(LabelList, {
    noun: '标签',
    entries: tags,
    create: (label) => save('tags/create', { label }),
    update: (tag, patch) => save('tags/update', { tagId: tag.id, expectedVersion: tag.version, patch }),
  })
}

function ExecutorsSection({ executors, save }) {
  return h(LabelList, {
    noun: '执行者',
    entries: executors,
    create: (label) => save('executors/create', { label }),
    update: (executor, patch) => save('executors/update', { executorId: executor.id, expectedVersion: executor.version, patch }),
  })
}

function Archived({ title, children }) {
  const headingId = useId()
  return h('section', { className: 'wb-archived', 'aria-labelledby': headingId },
    h('h4', { id: headingId, className: 'wb-customize-subheading' }, title),
    h('ul', { className: 'wb-def-list' }, children))
}

function SpaceRow({ space, save }) {
  const update = (patch) => save('spaces/update', { spaceId: space.id, expectedVersion: space.version, patch })
  const archive = (archived) => save('spaces/set-archived', { spaceId: space.id, expectedVersion: space.version, archived })
  return h('li', { className: 'wb-def-row' },
    h('span', { className: 'wb-key' }, space.key),
    h(CommitInput, { value: space.name, label: `${space.key} 的名称`, maxLength: 100, className: 'wb-space-name', onCommit: (name) => update({ name }) }),
    h(CommitInput, { value: space.brief, label: `${space.key} 的简介`, required: false, maxLength: 2_000, placeholder: '简介', className: 'wb-grow', onCommit: (brief) => update({ brief }) }),
    h(ArchiveButton, { archived: space.archivedAt !== null, label: `空间 ${space.name}`, onToggle: archive }))
}

function ResolutionRow({ resolution, save }) {
  const update = (patch) => save('resolutions/update', { resolutionId: resolution.id, expectedVersion: resolution.version, patch })
  return h('li', { className: 'wb-def-row' },
    h(CommitInput, { value: resolution.label, label: `结局 ${resolution.label} 的显示名`, maxLength: 40, className: 'wb-def-name', onCommit: (label) => update({ label }) }),
    h('span', { className: 'wb-def-meta' }, `${OUTCOMES[resolution.outcome]}，${SCOPES[resolution.appliesTo]}`),
    resolution.builtin
      ? h('span', { className: 'wb-def-meta wb-faint' }, '内置')
      : h(ArchiveButton, { archived: resolution.archivedAt !== null, label: `结局 ${resolution.label}`, onToggle: (archived) => update({ archived }) }))
}

function NewResolution({ save }) {
  const [label, setLabel] = useState('')
  const [outcome, setOutcome] = useState('not_achieved')
  const [appliesTo, setAppliesTo] = useState('work')
  const labelId = useId()
  return h(AddForm, {
    label: '新增结局',
    disabled: label.trim() === '',
    onSubmit: async () => {
      await save('resolutions/create', { label: label.trim(), outcome, appliesTo })
      setLabel('')
    },
  },
  h('label', { className: 'wb-visually-hidden', htmlFor: labelId }, '结局显示名'),
  h('input', { id: labelId, className: 'wb-input wb-add-input', value: label, maxLength: 40, placeholder: '结局显示名', autoComplete: 'off', onChange: (event) => setLabel(event.target.value) }),
  h(WorkbenchSelect, { label: '计入', value: outcome, options: options(OUTCOMES), onValueChange: setOutcome }),
  h(WorkbenchSelect, { label: '适用', value: appliesTo, options: ['normal', 'issue', 'work'].map((value) => ({ value, label: SCOPES[value] })), onValueChange: setAppliesTo }))
}

function NamesSection({ spaces, resolutions, save }) {
  const liveSpaces = spaces.filter((space) => space.archivedAt === null)
  const archivedSpaces = spaces.filter((space) => space.archivedAt !== null)
  const liveResolutions = resolutions.filter((resolution) => resolution.archivedAt === null)
  const archivedResolutions = resolutions.filter((resolution) => resolution.archivedAt !== null)
  return h('div', { className: 'wb-settings' },
    h('section', { 'aria-labelledby': 'wb-names-spaces' },
      h('h3', { id: 'wb-names-spaces', className: 'wb-customize-heading' }, '空间'),
      h('p', { className: 'wb-field-note' }, '编号前缀建后不能改；还有未结束的工作项或项目时不能归档'),
      liveSpaces.length === 0 ? h('p', { className: 'wb-faint wb-customize-empty' }, '还没有空间') : h('ul', { className: 'wb-def-list' }, liveSpaces.map((space) => h(SpaceRow, { key: space.id, space, save }))),
      archivedSpaces.length === 0 ? null : h(Archived, { title: '已归档的空间' }, archivedSpaces.map((space) => h(SpaceRow, { key: space.id, space, save })))),
    h('section', { 'aria-labelledby': 'wb-names-resolutions' },
      h('h3', { id: 'wb-names-resolutions', className: 'wb-customize-heading' }, '结局'),
      h('ul', { className: 'wb-def-list' }, liveResolutions.map((resolution) => h(ResolutionRow, { key: resolution.id, resolution, save }))),
      h(NewResolution, { save }),
      archivedResolutions.length === 0 ? null : h(Archived, { title: '已归档的结局' }, archivedResolutions.map((resolution) => h(ResolutionRow, { key: resolution.id, resolution, save })))))
}

function Customize({ call, cursor, onChanged }) {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [section, setSection] = useState('types')
  const [saveState, setSaveState] = useState(null)
  const [notice, setNotice] = useState(null)
  const sequence = useRef(0)

  const load = useCallback(async () => {
    const mine = ++sequence.current
    try {
      const value = await call('definitions/get', {})
      if (mine === sequence.current) {
        setData(value)
        setLoadError(null)
      }
    } catch (error) {
      if (mine === sequence.current) setLoadError(error)
    }
  }, [call])

  // Every change anywhere moves the shell cursor, so outside edits arrive here too.
  useEffect(() => { load() }, [load, cursor])

  // Each write carries the version it saw; a stale one is refused whole and
  // the latest definitions are loaded in its place.
  async function save(endpoint, payload) {
    setSaveState('saving')
    try {
      const value = await call(endpoint, payload)
      setSaveState('saved')
      setNotice(null)
      return value
    } catch (error) {
      setSaveState('failed')
      if (error.code === 'conflict' && error.details?.actualVersion !== undefined) setNotice('已被其他操作修改，已载入最新内容')
      throw error
    } finally {
      await load()
      onChanged()
    }
  }

  // For switches and Selects, which have no room for an error of their own.
  function apply(endpoint, payload) {
    return save(endpoint, payload).catch((error) => {
      if (!(error.code === 'conflict' && error.details?.actualVersion !== undefined)) setNotice(error.message)
    })
  }

  let body
  if (data === null) {
    body = loadError === null ? h('p', { className: 'wb-faint wb-customize-empty' }, '正在载入') : h(InlineError, { message: loadError.message, onRetry: load })
  } else {
    body = h(React.Fragment, null,
      h(Tabs.Content, { value: 'types', className: 'wb-customize-pane' }, h(TypesSection, { types: data.types, save, apply })),
      h(Tabs.Content, { value: 'cycle', className: 'wb-customize-pane wb-customize-scroll' }, h(CycleSection, { settings: data.settings, version: data.settingsVersion, apply })),
      h(Tabs.Content, { value: 'required', className: 'wb-customize-pane wb-customize-scroll' }, h(RequiredSection, { settings: data.settings, version: data.settingsVersion, apply })),
      h(Tabs.Content, { value: 'tags', className: 'wb-customize-pane wb-customize-scroll' }, h(TagsSection, { tags: data.tags, save })),
      h(Tabs.Content, { value: 'executors', className: 'wb-customize-pane wb-customize-scroll' }, h(ExecutorsSection, { executors: data.executors, save })),
      h(Tabs.Content, { value: 'names', className: 'wb-customize-pane wb-customize-scroll' }, h(NamesSection, { spaces: data.spaces, resolutions: data.resolutions, save })))
  }

  return h(Tabs.Root, { className: 'wb-customize-frame', value: section, onValueChange: setSection },
    h('div', { className: 'wb-customize-head' },
      h(Dialog.Title, { className: 'wb-dialog-title' }, '自定义'),
      h('span', { className: 'wb-customize-state', role: 'status', 'data-state': saveState ?? undefined }, saveState === null ? '' : SAVE_TEXT[saveState]),
      h(Tabs.List, { className: 'wb-segment', 'aria-label': '自定义内容' }, SECTIONS.map(([value, label]) => h(Tabs.Trigger, { key: value, value, className: 'wb-segment-item' }, label))),
      h('span', { className: 'wb-spacer' }),
      h(Dialog.Close, { asChild: true }, h(IconButton, { label: '关闭自定义', size: 'sm' }, h(CloseIcon)))),
    notice === null ? null : h('p', { className: 'wb-customize-notice', role: 'alert' }, notice),
    body)
}

// Like every workbench dialog it never closes on an outside click (DESIGN §6.8).
// A pointer open focuses the panel, which never draws a ring; Radix would focus
// the first tab, which Chromium rings on the next key press (KB-198).
export function CustomizeDialog({ open, onOpenChange, call, cursor, onChanged, openedByKeyboard, onCloseAutoFocus }) {
  const container = usePortalContainer()
  return h(Dialog.Root, { open, onOpenChange },
    h(Dialog.Portal, { container },
      h(Dialog.Overlay, { className: 'wb-overlay' }),
      h(Dialog.Content, {
        className: 'wb-dialog wb-customize',
        'aria-describedby': undefined,
        onInteractOutside: (event) => event.preventDefault(),
        onOpenAutoFocus: (event) => {
          if (openedByKeyboard) return
          event.preventDefault()
          event.currentTarget.focus()
        },
        onCloseAutoFocus,
      }, h(Customize, { call, cursor, onChanged }))))
}
