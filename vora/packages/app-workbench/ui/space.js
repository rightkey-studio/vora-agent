import * as React from 'react'
import { DropdownMenu, RadioGroup } from 'radix-ui'
import { Avatar, Button, IconButton, MenuCheck, MenuContent, Meter, openerOf, useExecutors, usePortalContainer, useResolutions, WorkbenchSelect } from './controls.js'
import { dashDate } from './format.js'
import { ChevronDownIcon, ChevronRightIcon, CloseIcon, PlusIcon, PriorityFlag, StateGlyph } from './icons.js'
import { ItemLine } from './rows.js'
import { executorLabel, LIVE_PROJECTS, PRIORITY_LABELS, PRIORITY_ORDER, PROJECT_STATUS, rowMeta, STATUS_LABELS, visualState } from './status.js'

const h = React.createElement
const { useState } = React
const GROUPINGS = [{ value: 'status', label: '状态' }, { value: 'priority', label: '优先级' }, { value: 'project', label: '项目' }, { value: 'executor', label: '执行' }]
const STATE_FILTERS = ['doing', 'waiting', 'verify', 'todo', 'done']
const OPEN_STATES = ['doing', 'waiting', 'verify', 'todo']
// Groups, the status filter and its pills share one name per state.
const STATE_NAMES = { ...STATUS_LABELS, done: '已完成' }
const NO_FILTERS = { type: 'all', projects: [], states: [], priorities: [], executors: [], cycle: false }

function matches(item, filters, cycleId, { ignoreType = false } = {}) {
  if (!ignoreType && filters.type !== 'all' && item.typeId !== filters.type) return false
  if (filters.projects.length > 0 && !filters.projects.includes(item.projectId)) return false
  if (filters.states.length > 0 && !filters.states.includes(visualState(item))) return false
  if (filters.priorities.length > 0 && !filters.priorities.includes(item.priority)) return false
  if (filters.executors.length > 0 && !filters.executors.includes(item.executor)) return false
  return !filters.cycle || item.cycleId === cycleId
}

// Finished work always closes the list in its own group, whatever the grouping.
function groupsOf(items, groupBy, projects, executors) {
  const open = items.filter((item) => item.status !== 'done')
  const done = items.filter((item) => item.status === 'done')
  const groups = {
    status: () => OPEN_STATES.map((state) => ({ key: state, label: STATE_NAMES[state], glyph: state, items: open.filter((item) => visualState(item) === state) })),
    priority: () => PRIORITY_ORDER.map((priority) => ({ key: priority, label: priority === 0 ? '无优先级' : PRIORITY_LABELS[priority], priority, items: open.filter((item) => item.priority === priority) })),
    project: () => [...projects.map((project) => ({ key: project.id, label: project.title, items: open.filter((item) => item.projectId === project.id) })), { key: 'none', label: '无项目', items: open.filter((item) => item.projectId === null) }],
    executor: () => executors.map((executor) => ({ key: executor.id, label: executor.label, items: open.filter((item) => item.executor === executor.id) })),
  }[groupBy]()
  return [...groups.filter((group) => group.items.length > 0), ...(done.length === 0 ? [] : [{ key: 'done', label: STATE_NAMES.done, glyph: 'done', items: done }])]
}

function ProjectCard({ project, pressed, onPress }) {
  const status = PROJECT_STATUS[project.status]
  const target = project.targetDate === null ? '无目标日' : `目标日 ${dashDate(project.targetDate)}`
  const { done, total } = project.progress
  return h('button', {
    type: 'button', className: 'wb-project-card', 'aria-pressed': pressed, onClick: onPress,
    'aria-label': `按项目筛选：${project.title}，${status.label}，${target}，完成 ${done}/${total}`,
  },
  h('span', { className: 'wb-project-title' }, project.title),
  h('span', { className: 'wb-project-status' }, h(StateGlyph, { state: status.icon, size: 14 }), status.label, h('span', { className: 'wb-faint' }, target)),
  h('span', { className: 'wb-project-progress' },
    h('span', { className: 'wb-grow', 'aria-hidden': true }, h(Meter, { done, total, label: '项目完成进度' })),
    h('span', { className: 'wb-num wb-secondary' }, `完成 ${done}/${total}`)))
}

function Projects({ projects, filters, onPress }) {
  const [showFinished, setShowFinished] = useState(false)
  const live = projects.filter((project) => LIVE_PROJECTS.includes(project.status))
  const finished = projects.filter((project) => !LIVE_PROJECTS.includes(project.status))
  if (projects.length === 0) return null
  const shown = showFinished ? [...live, ...finished] : live
  return h('section', { className: 'wb-projects', 'aria-labelledby': 'wb-projects-title' },
    h('div', { className: 'wb-section-head' },
      h('h2', { id: 'wb-projects-title', className: 'wb-section-title' }, '项目'),
      h('span', { className: 'wb-num wb-faint' }, live.length),
      h('span', { className: 'wb-spacer' }),
      finished.length === 0 ? null : h(Button, { variant: 'quiet', size: 'sm', 'aria-expanded': showFinished, onClick: () => setShowFinished(!showFinished) }, `已完成的项目 ${finished.length}`)),
    shown.length === 0 ? null : h('div', { className: 'wb-project-grid' },
      shown.map((project) => h(ProjectCard, { key: project.id, project, pressed: filters.projects.includes(project.id), onPress: (event) => onPress(project, event) }))))
}

// Executors with no work in this space are left out of the menu.
function FilterMenu({ items, projects, filters, toggle, setCycle }) {
  const container = usePortalContainer()
  const executors = useExecutors().filter((executor) => items.some((item) => item.executor === executor.id))
  const count = (predicate) => items.filter(predicate).length
  const checkbox = (key, label, checked, onChange, note) => h(DropdownMenu.CheckboxItem, {
    key, className: 'wb-menu-item', checked, onCheckedChange: onChange,
    // Several conditions are usually picked in a row; the menu stays open.
    onSelect: (event) => event.preventDefault(),
  }, h(MenuCheck), h('span', { className: 'wb-menu-text' }, label), note === undefined ? null : h('span', { className: 'wb-menu-note wb-num' }, note))
  const sub = (label, children) => h(DropdownMenu.Sub, null,
    h(DropdownMenu.SubTrigger, { className: 'wb-menu-item' }, h('span', { className: 'wb-menu-text' }, label), h(ChevronRightIcon, { className: 'wb-menu-note' })),
    h(DropdownMenu.Portal, { container }, h(DropdownMenu.SubContent, { className: 'wb-menu', sideOffset: 4, collisionPadding: 12 }, children)))
  return h(DropdownMenu.Root, { modal: false },
    h(DropdownMenu.Trigger, { asChild: true }, h(Button, { variant: 'quiet', size: 'sm', className: 'wb-filter-button' }, h(PlusIcon), '筛选')),
    h(MenuContent, { 'aria-label': '筛选条件' },
      projects.length === 0 ? null : sub('项目', projects.map((project) => checkbox(project.id, project.title, filters.projects.includes(project.id), () => toggle('projects', project.id), count((item) => item.projectId === project.id)))),
      sub('状态', STATE_FILTERS.map((state) => checkbox(state, STATE_NAMES[state], filters.states.includes(state), () => toggle('states', state), count((item) => visualState(item) === state)))),
      sub('优先级', PRIORITY_ORDER.map((priority) => checkbox(priority, PRIORITY_LABELS[priority], filters.priorities.includes(priority), () => toggle('priorities', priority), count((item) => item.priority === priority)))),
      sub('执行', executors.map((executor) => checkbox(executor.id, executor.label, filters.executors.includes(executor.id), () => toggle('executors', executor.id), count((item) => item.executor === executor.id)))),
      h(DropdownMenu.Separator, { className: 'wb-menu-separator' }),
      checkbox('cycle', '本期', filters.cycle, (checked) => setCycle(checked))))
}

function FilterPill({ name, value, onRemove }) {
  return h('span', { className: 'wb-pill' },
    h('span', { className: 'wb-pill-key' }, `${name} 是`),
    h('span', { className: 'wb-pill-value' }, value),
    h(IconButton, { label: `移除筛选：${name} 是 ${value}`, size: 'xs', className: 'wb-pill-remove', onClick: onRemove }, h(CloseIcon)))
}

function SpaceView({ data, actions, selectedId }) {
  const resolutions = useResolutions()
  const executors = useExecutors()
  const [filters, setFilters] = useState(NO_FILTERS)
  const [groupBy, setGroupBy] = useState('status')
  const [collapsed, setCollapsed] = useState({})
  const { items, projects, types, cycle } = data
  const projectById = new Map(projects.map((project) => [project.id, project]))

  function toggle(dimension, value) {
    setFilters((current) => ({ ...current, [dimension]: current[dimension].includes(value) ? current[dimension].filter((entry) => entry !== value) : [...current[dimension], value] }))
  }

  function pressProject(project, event) {
    const selecting = !filters.projects.includes(project.id)
    toggle('projects', project.id)
    if (selecting) actions.openProject(project.id, { title: project.title }, event)
  }

  const typeCandidates = items.filter((item) => matches(item, filters, cycle.id, { ignoreType: true }))
  const visible = typeCandidates.filter((item) => filters.type === 'all' || item.typeId === filters.type)
  const groups = groupsOf(visible, groupBy, projects, executors)
  const pills = [
    ...filters.projects.filter((projectId) => projectById.has(projectId)).map((projectId) => ({ key: `p:${projectId}`, name: '项目', value: projectById.get(projectId).title, remove: () => toggle('projects', projectId) })),
    ...filters.states.map((state) => ({ key: `s:${state}`, name: '状态', value: STATE_NAMES[state], remove: () => toggle('states', state) })),
    ...filters.priorities.map((priority) => ({ key: `r:${priority}`, name: '优先级', value: PRIORITY_LABELS[priority], remove: () => toggle('priorities', priority) })),
    ...filters.executors.map((executor) => ({ key: `e:${executor}`, name: '执行', value: executorLabel(executors, executor), remove: () => toggle('executors', executor) })),
    ...(filters.cycle ? [{ key: 'cycle', name: '周期', value: '本期', remove: () => setFilters((current) => ({ ...current, cycle: false })) }] : []),
  ]
  const isCollapsed = (group) => collapsed[`${groupBy}:${group.key}`] ?? group.key === 'done'

  return h('div', { className: 'wb-space' },
    h(Projects, { projects, filters, onPress: pressProject }),
    h('section', { className: 'wb-panel wb-list-panel', 'aria-labelledby': 'wb-items-title' },
      h('div', { className: 'wb-toolbar' },
        h('h2', { id: 'wb-items-title', className: 'wb-panel-title' }, '工作项'),
        h(RadioGroup.Root, { className: 'wb-segment wb-segment-sm', 'aria-label': '按类型筛选', value: filters.type, onValueChange: (type) => setFilters((current) => ({ ...current, type })), orientation: 'horizontal', loop: true },
          [{ id: 'all', name: '全部' }, ...types].map((type) => h(RadioGroup.Item, { key: type.id, value: type.id, className: 'wb-segment-item' },
            type.name, h('span', { className: 'wb-segment-count wb-num' }, type.id === 'all' ? typeCandidates.length : typeCandidates.filter((item) => item.typeId === type.id).length)))),
        pills.map((pill) => h(FilterPill, { key: pill.key, name: pill.name, value: pill.value, onRemove: pill.remove })),
        h(FilterMenu, { items, projects, filters, toggle, setCycle: (checked) => setFilters((current) => ({ ...current, cycle: checked })) }),
        h('span', { className: 'wb-spacer' }),
        h(WorkbenchSelect, { label: '分组', value: groupBy, options: GROUPINGS, onValueChange: setGroupBy })),
      groups.length === 0
        ? h('p', { className: 'wb-empty-line' }, items.length === 0 ? '这个空间还没有工作项' : '没有符合筛选的工作项')
        : groups.map((group) => {
          const closed = isCollapsed(group)
          const headingId = `wb-group-${groupBy}-${group.key}`
          return h('div', { key: `${groupBy}:${group.key}`, className: 'wb-group' },
            h('h3', { className: 'wb-group-heading' },
              h('button', { type: 'button', id: headingId, className: 'wb-group-head', 'aria-expanded': !closed, onClick: () => setCollapsed((current) => ({ ...current, [`${groupBy}:${group.key}`]: !closed })) },
                group.glyph === undefined ? null : h(StateGlyph, { state: group.glyph }),
                group.priority > 0 ? h(PriorityFlag, { priority: group.priority }) : null,
                h('span', { className: 'wb-group-label' }, group.label),
                h('span', { className: 'wb-num wb-faint' }, group.items.length),
                h('span', { className: 'wb-group-chevron' }, closed ? h(ChevronRightIcon) : h(ChevronDownIcon)))),
            closed ? null : h('ul', { className: 'wb-rows', 'aria-labelledby': headingId }, group.items.map((item) => h('li', { key: item.id, className: 'wb-row' },
              h('button', { type: 'button', className: 'wb-row-main', 'aria-current': item.id === selectedId || undefined, onClick: (event) => actions.openItem(item.id, item, event) },
                h(ItemLine, { item, meta: rowMeta(item, resolutions, data.date) }),
                h(Avatar, { executor: item.executor }))))))
        })))
}

export function SpacePage({ hasSpaces, spaceId, data, actions, selectedId }) {
  if (hasSpaces === false) {
    return h('div', { className: 'wb-scroll' },
      h('div', { className: 'wb-empty-page' },
        h('p', { className: 'wb-empty-text' }, '还没有空间'),
        h(Button, { variant: 'primary', onClick: (event) => actions.startCreateSpace(openerOf(event)) }, h(PlusIcon), '新建空间')))
  }
  if (data === null) return h('div', { className: 'wb-scroll' }, h('div', { className: 'wb-space', 'aria-busy': true }))
  // Filters and groups belong to one space; switching starts clean.
  return h('div', { className: 'wb-scroll' }, h(SpaceView, { key: spaceId, data, actions, selectedId }))
}
