// The top of the left navigation (DESIGN.md §7.1), after Cindy's SidebarTopNav: 新对话, then one row per entry — the
// host's global panels (插件, 自动化任务) and the products alike — and one 更多. An entry can be placed at the top level or
// tucked into 更多, and 自定义导航 orders them and decides where each one sits. The host's panels start at the top
// level; every product starts in 更多, so no plugin pushes into the navigation on its own.
import * as React from 'react'
import { ShortcutKeys } from '@deepseek-ai/dsh-client-ui-primitives'
import { Checkbox, DropdownMenu } from 'radix-ui'
import { MotionConfig, Reorder, useDragControls } from 'motion/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { AddCircleIcon, DragDropVerticalIcon, MoreHorizontalIcon, SlidersHorizontalIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { MENU_ROW, attachMenuHighlight } from './menu-highlight.js'
import { customizedNavigation, defaultPlacement, orderedEntries, placementOf, splitEntries } from './app-nav-model.js'

const h = React.createElement

export { EMPTY_APP_NAVIGATION } from './app-nav-model.js'

const icon = (shape, size) => h(HugeiconsIcon, { icon: shape, size, strokeWidth: 1.5, 'aria-hidden': true })

// One gliding hover layer for a list of rows (U-044); the rows carry MENU_ROW.
function useGlide() {
  const detach = React.useRef(null)
  return React.useCallback(node => {
    detach.current?.()
    detach.current = node ? attachMenuHighlight(node, node.querySelector(':scope > .dshp-nav-glide')) : null
  }, [])
}

const glideLayer = () => h('span', { className: 'dshp-nav-glide', 'aria-hidden': true })

function AppRow({ entry, active, onOpen, defaultIcon }) {
  return h('button', {
    type: 'button',
    className: 'dshp-nav-row',
    [MENU_ROW]: '',
    'data-dshp-assistant-app': entry.id,
    'data-active': active,
    'aria-current': active ? 'page' : undefined,
    onClick: event => onOpen(entry, event),
  },
  h('span', { className: 'dshp-nav-row-icon' }, entry.icon ? entry.icon(h) : defaultIcon(h)),
  h('span', { className: 'dshp-nav-row-label' }, entry.label))
}

// The products in 更多, then 自定义导航 when the panel can be opened from here. It opens beside its trigger. `wrap`
// dresses the trigger from outside (the rail's tooltip, quiet while the menu names itself), so the trigger stays the
// button the menu primitive drives.
function MoreMenu({ trigger, wrap = (element) => element, entries, onOpen, onCustomize, defaultIcon, container }) {
  const glide = useGlide()
  const [open, setOpen] = React.useState(false)
  if (entries.length === 0 && !onCustomize) return null
  return h(DropdownMenu.Root, { modal: false, open, onOpenChange: setOpen },
    wrap(h(DropdownMenu.Trigger, { asChild: true }, trigger), open),
    h(DropdownMenu.Portal, { container },
      h(DropdownMenu.Content, { ref: glide, className: 'dshp-nav-menu', side: 'right', align: 'start', sideOffset: 8, collisionPadding: 8, loop: true },
        glideLayer(),
        entries.map(entry => h(DropdownMenu.Item, { key: entry.id, className: 'dshp-nav-menu-item', [MENU_ROW]: '', 'data-dshp-assistant-app': entry.id, onSelect: event => onOpen(entry, event) },
          h('span', { className: 'dshp-nav-row-icon' }, entry.icon ? entry.icon(h) : defaultIcon(h)),
          h('span', { className: 'dshp-nav-row-label' }, entry.label))),
        onCustomize && entries.length > 0 ? h(DropdownMenu.Separator, { className: 'dshp-nav-menu-separator' }) : null,
        onCustomize ? h(DropdownMenu.Item, { className: 'dshp-nav-menu-item', [MENU_ROW]: '', onSelect: onCustomize },
          h('span', { className: 'dshp-nav-row-icon' }, icon(SlidersHorizontalIcon, 16)),
          h('span', { className: 'dshp-nav-row-label' }, '自定义导航')) : null)))
}

// A short list of actions on the sidebar's glass with the same gliding hover (U-044): a Codex session's 重命名 and 删除,
// the project a new Codex session starts in. An item may carry an icon and a quiet note after its label. `wrap`
// dresses the trigger from outside (a tooltip), as 更多 does.
export function ActionMenu({ trigger, wrap = element => element, items, label, side = 'bottom', align = 'end', container }) {
  const glide = useGlide()
  return h(DropdownMenu.Root, { modal: false },
    wrap(h(DropdownMenu.Trigger, { asChild: true }, trigger)),
    h(DropdownMenu.Portal, { container },
      h(DropdownMenu.Content, { ref: glide, className: 'dshp-nav-menu', 'aria-label': label, side, align, sideOffset: 6, collisionPadding: 8, loop: true },
        glideLayer(),
        items.map(item => h(DropdownMenu.Item, { key: item.id, className: 'dshp-nav-menu-item', [MENU_ROW]: '', 'data-tone': item.tone, onSelect: item.onSelect },
          item.icon ? h('span', { className: 'dshp-nav-row-icon' }, item.icon) : null,
          h('span', { className: 'dshp-nav-row-label' }, item.label),
          item.note ? h('span', { className: 'dshp-nav-menu-note' }, item.note) : null)))))
}

export const NEW_CHAT_LABEL = '新对话'

// The one raised button of the app (DESIGN.md §6.1): a solid key floating on the rail, outside the rows' shared hover.
// Its keycap shows the host's own binding for 新会话, so it follows the user's shortcut settings and disappears when
// the command is unbound.
function NewChatRow({ onNewChat, keys }) {
  return h('button', { type: 'button', className: 'dshp-nav-row', 'data-new-chat': '', onClick: onNewChat },
    h('span', { className: 'dshp-nav-row-icon' }, icon(AddCircleIcon, 16)),
    h('span', { className: 'dshp-nav-row-label' }, NEW_CHAT_LABEL),
    keys && keys.length > 0 ? h('span', { className: 'dshp-nav-kbd', 'aria-hidden': true }, h(ShortcutKeys, { keys })) : null)
}

// The wide sidebar: 新对话 (when the host lets this page start sessions), the placed entries as rows, then 更多.
// 新对话 stays outside the rows' gliding layer: the layer follows the row nearest the pointer, so inside it the raised
// button would light up the row below.
export function AppRows({ entries, saved, activeId, onOpen, onNewChat, newChatKeys, onCustomize, defaultIcon, container }) {
  const glide = useGlide()
  const { top, more } = splitEntries(entries, saved)
  return h('nav', { className: 'dshp-nav-rows', 'aria-label': '导航' },
    onNewChat ? h(NewChatRow, { onNewChat, keys: newChatKeys }) : null,
    h('div', { ref: glide, className: 'dshp-nav-rows-list' },
      glideLayer(),
      top.map(entry => h(AppRow, { key: entry.id, entry, active: activeId === entry.id, onOpen, defaultIcon })),
      h(MoreMenu, {
        entries: more, onOpen, onCustomize, defaultIcon, container,
        trigger: h('button', { type: 'button', className: 'dshp-nav-row', 'data-more': '', [MENU_ROW]: '', 'data-active': more.some(entry => entry.id === activeId) },
          h('span', { className: 'dshp-nav-row-icon' }, icon(MoreHorizontalIcon, 16)),
          h('span', { className: 'dshp-nav-row-label' }, '更多')),
      })))
}

// The 56px rail: 新对话, the placed entries as round icons, then 更多 for the rest. Customizing needs the wide sidebar.
export function AppRail({ entries, saved, activeId, onOpen, onNewChat, defaultIcon, container, withTooltip }) {
  const { top, more } = splitEntries(entries, saved)
  return h(React.Fragment, null,
    onNewChat ? withTooltip(NEW_CHAT_LABEL, h('button', { type: 'button', className: 'dshp-nav-rail-button', 'data-new-chat': '', 'aria-label': NEW_CHAT_LABEL, onClick: onNewChat }, icon(AddCircleIcon, 16))) : null,
    top.map(entry => h(React.Fragment, { key: entry.id }, withTooltip(entry.label, h('button', {
      type: 'button',
      className: 'dshp-nav-rail-button',
      'data-dshp-assistant-app': entry.id,
      'data-active': activeId === entry.id,
      'aria-current': activeId === entry.id ? 'page' : undefined,
      'aria-label': entry.label,
      onClick: event => onOpen(entry, event),
    }, entry.icon ? entry.icon(h) : defaultIcon(h))))),
    h(MoreMenu, {
      entries: more, onOpen, defaultIcon, container,
      wrap: (trigger, open) => withTooltip('更多', trigger, open),
      trigger: h('button', { type: 'button', className: 'dshp-nav-rail-button', 'aria-label': '更多', 'data-active': more.some(entry => entry.id === activeId) }, icon(MoreHorizontalIcon, 16)),
    }))
}

const MOVE_KEYS = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 }

function CustomizeRow({ entry, checked, onToggle, onMove, defaultIcon }) {
  const drag = useDragControls()
  return h(Reorder.Item, { value: entry.id, as: 'li', className: 'dshp-nav-custom-row', dragListener: false, dragControls: drag, onClick: () => onToggle(entry.id) },
    h(Checkbox.Root, { className: 'dshp-nav-check', checked, 'aria-label': entry.label, onClick: event => event.stopPropagation(), onCheckedChange: () => onToggle(entry.id) },
      h(Checkbox.Indicator, { className: 'dshp-nav-check-mark' }, icon(Tick02Icon, 12))),
    h('span', { className: 'dshp-nav-row-icon' }, entry.icon ? entry.icon(h) : defaultIcon(h)),
    h('span', { className: 'dshp-nav-row-label' }, entry.label),
    h('button', {
      type: 'button',
      className: 'dshp-nav-custom-handle',
      'aria-label': '拖动调整「' + entry.label + '」的位置，或按上下键',
      'aria-keyshortcuts': 'ArrowUp ArrowDown',
      onClick: event => event.stopPropagation(),
      onPointerDown: event => drag.start(event),
      onKeyDown: event => {
        const step = event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ? undefined : MOVE_KEYS[event.code]
        if (step === undefined) return
        event.preventDefault()
        onMove(entry.id, step)
      },
    }, icon(DragDropVerticalIcon, 16)))
}

// 自定义导航 opens in place of the rows. Checked products sit at the top level, the rest in 更多; the order is shared by
// both. Nothing is saved until 完成; Esc leaves the saved navigation as it was.
export function NavCustomize({ entries, saved, onSave, onCancel, defaultIcon }) {
  const [draft, setDraft] = React.useState(() => ({
    order: orderedEntries(entries, saved).map(entry => entry.id),
    placement: Object.fromEntries(entries.map(entry => [entry.id, placementOf(entry, saved)])),
  }))
  const byId = new Map(entries.map(entry => [entry.id, entry]))
  // Products registered or removed while the panel is open join or leave the list.
  const order = draft.order.filter(id => byId.has(id)).concat(entries.filter(entry => !draft.order.includes(entry.id)).map(entry => entry.id))
  const placement = id => draft.placement[id] ?? defaultPlacement(byId.get(id))
  const toggle = id => setDraft(current => ({ ...current, placement: { ...current.placement, [id]: placement(id) === 'top' ? 'more' : 'top' } }))
  const move = (id, step) => {
    const index = order.indexOf(id)
    const target = index + step
    if (target < 0 || target >= order.length) return
    const next = order.filter(other => other !== id)
    next.splice(target, 0, id)
    setDraft(current => ({ ...current, order: next }))
  }
  const reset = () => setDraft({
    order: entries.map(entry => entry.id),
    placement: Object.fromEntries(entries.map(entry => [entry.id, defaultPlacement(entry)])),
  })
  const save = () => onSave(customizedNavigation(saved, entries, { order, placement: Object.fromEntries(order.map(id => [id, placement(id)])) }))
  return h('section', {
    className: 'dshp-nav-custom',
    'aria-labelledby': 'dshp-nav-custom-title',
    onKeyDown: event => { if (event.key === 'Escape') { event.stopPropagation(); onCancel() } },
  },
  h('div', { className: 'dshp-nav-custom-head' },
    h('h2', { id: 'dshp-nav-custom-title', className: 'dshp-nav-custom-title' }, '自定义导航'),
    h('button', { type: 'button', className: 'dshp-nav-custom-done', onClick: save }, '完成')),
  h('p', { className: 'dshp-nav-custom-hint' }, '勾选的放在导航里，其余收进「更多」'),
  // Rows make room for the dragged one with a short slide; under reduced motion they move into place at once.
  h(MotionConfig, { reducedMotion: 'user' },
    h(Reorder.Group, { as: 'ul', axis: 'y', values: order, onReorder: next => setDraft(current => ({ ...current, order: next })), className: 'dshp-nav-custom-list' },
      order.map(id => h(CustomizeRow, { key: id, entry: byId.get(id), checked: placement(id) === 'top', onToggle: toggle, onMove: move, defaultIcon })))),
  h('button', { type: 'button', className: 'dshp-nav-custom-reset', onClick: reset }, '恢复默认'))
}

export const APP_NAV_CSS = [
  // Rows share the sidebar's ink and one gliding hover; the selected product is the neutral selection, a step deeper (DESIGN §2.3).
  '.dshp-nav-rows,.dshp-nav-menu,.dshp-nav-custom{--pc-instant:180ms;--pc-ease-out:cubic-bezier(.16,1,.3,1);--pc-ease-in:cubic-bezier(.4,0,1,1)}',
  '.dshp-nav-rows,.dshp-nav-rows-list{position:relative;display:flex;flex-direction:column;gap:4px;width:100%;min-width:0}',
  '.dshp-nav-rows{margin:0 0 4px}',
  '.dshp-nav-glide{position:absolute;left:0;top:0;z-index:0;border-radius:var(--vora-radius-input,10px);background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1)));opacity:0;pointer-events:none}',
  '.dshp-nav-row{position:relative;z-index:1;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-width:0;height:34px;border:0;border-radius:var(--vora-radius-input,10px);padding:0 10px;background:transparent;color:var(--vora-ink,var(--dsw-alias-label-primary,#111));font:inherit;font-size:14px;font-weight:400;line-height:20px;text-align:left;white-space:nowrap;cursor:pointer;transition:background-color 150ms,color 150ms}',
  // 新对话 is raised (DESIGN §2.4, §6.1): the theme's gradient, ring and shadows; hover lifts the gradient, press sinks it.
  '.dshp-nav-row[data-new-chat]{background:var(--vora-raised-fill,var(--dsw-alias-bg-layer-1,transparent));box-shadow:var(--vora-raised-shadow,0 0 0 1px var(--dsw-alias-border-l1,rgba(127,127,127,.28)));font-weight:500;transition:background 150ms,box-shadow 150ms,transform 150ms}',
  '.dshp-nav-row[data-new-chat]:hover{background:var(--vora-raised-fill-hover,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1)))}',
  '.dshp-nav-row[data-new-chat]:active{transform:translateY(.5px);box-shadow:var(--vora-raised-shadow-pressed,none)}',
  '.dshp-nav-row[data-new-chat] .dshp-nav-row-icon{color:inherit}',
  '.dshp-nav-kbd{display:inline-flex;flex:none;align-items:center;height:20px;padding:0 5px;border-radius:var(--vora-radius-xs,4px);background:var(--vora-raised-kbd,rgba(127,127,127,.12));color:var(--vora-muted,var(--dsw-alias-label-secondary,#666));font-size:11px;line-height:1}',
  '.dshp-nav-row[data-more]{color:var(--vora-muted,var(--dsw-alias-label-secondary,#666))}',
  '.dshp-nav-row[data-active="true"]{background:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));font-weight:500}',
  '.dshp-nav-row[data-more][data-state="open"]{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1)))}',
  '.dshp-nav-row-icon{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:16px;color:var(--vora-muted,var(--dsw-alias-label-secondary,#666))}',
  '.dshp-nav-row-icon svg{width:16px;height:16px}',
  '.dshp-nav-row[data-active="true"] .dshp-nav-row-icon{color:inherit}',
  '.dshp-nav-row-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}',
  '.dshp-nav-rail-button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border:0;border-radius:50%;padding:0;background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary,#666));cursor:pointer;transition:background-color 150ms,color 150ms}',
  '.dshp-nav-rail-button:hover,.dshp-nav-rail-button[data-state="open"]{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1)));color:var(--vora-ink,var(--dsw-alias-label-primary,#111))}',
  '.dshp-nav-rail-button[data-active="true"]{background:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));color:var(--vora-ink,var(--dsw-alias-label-primary,#111))}',
  '.dshp-nav-rail-button svg{width:16px;height:16px}',
  // 更多 opens beside its row as the thick glass panel of every menu (DESIGN §5.1, §6.3), grown from the trigger side.
  '.dshp-nav-menu{position:relative;z-index:70;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;min-width:180px;max-width:min(320px,calc(100vw - 24px));max-height:var(--radix-dropdown-menu-content-available-height,360px);overflow-y:auto;scrollbar-width:none;padding:6px;border-radius:var(--vora-radius-card,16px);background:var(--vora-glass-panel,light-dark(rgb(251 251 246 / 90%),rgb(21 21 21 / 80%)));-webkit-backdrop-filter:var(--vora-glass-panel-filter,blur(6px));backdrop-filter:var(--vora-glass-panel-filter,blur(6px));box-shadow:var(--vora-glass-shadow,0 4px 16px rgb(0 0 0 / 30%));color:var(--vora-ink,var(--dsw-alias-label-primary,#111));font-size:13px;transform-origin:var(--radix-dropdown-menu-content-transform-origin)}',
  '.dshp-nav-menu[data-state="open"]{animation:dshp-nav-pop-in 200ms cubic-bezier(.25,1,.5,1)}',
  '.dshp-nav-menu[data-state="closed"]{animation:dshp-nav-pop-out 130ms cubic-bezier(.4,0,1,1) forwards;pointer-events:none}',
  '.dshp-nav-menu-item{position:relative;z-index:1;box-sizing:border-box;display:flex;align-items:center;gap:8px;height:34px;border-radius:var(--vora-radius-input,10px);padding:0 10px;white-space:nowrap;cursor:pointer;outline:none}',
  '.dshp-nav-menu-note{min-width:0;margin-left:auto;padding-left:12px;overflow:hidden;text-overflow:ellipsis;color:var(--vora-muted,var(--dsw-alias-label-secondary,#666));font-size:12px}',
  '.dshp-nav-menu-item[data-tone="danger"]{color:var(--vora-error,#ce2c31)}',
  '.dshp-nav-menu-item[data-tone="danger"] .dshp-nav-row-icon{color:inherit}',
  '.dshp-nav-menu-separator{height:1px;margin:0 4px;background:var(--vora-edge-inner,light-dark(rgb(0 0 0 / 8%),rgb(255 255 255 / 10%)))}',
  '@keyframes dshp-nav-pop-in{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:none}}',
  '@keyframes dshp-nav-pop-out{from{opacity:1;transform:none}to{opacity:0;transform:scale(.95)}}',
  // 自定义导航 takes the rows' place in the sidebar, a card on the sidebar's own surface.
  '.dshp-nav-custom{box-sizing:border-box;display:flex;flex-direction:column;gap:4px;margin:8px 0 4px;padding:10px 8px 8px;border:1px solid var(--vora-line,var(--dsw-alias-border-l1,rgba(127,127,127,.28)));border-radius:var(--vora-radius-card,16px);background:var(--vora-surface,var(--dsw-alias-bg-layer-1,#fff));animation:dshp-nav-fade 150ms cubic-bezier(.16,1,.3,1)}',
  '.dshp-nav-custom-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px 0 4px}',
  '.dshp-nav-custom-title{margin:0;color:var(--vora-ink,var(--dsw-alias-label-primary,#111));font-size:13px;font-weight:600;line-height:20px}',
  '.dshp-nav-custom-done{height:28px;border:0;border-radius:var(--vora-radius-button,12px);padding:0 12px;background:var(--vora-primary,#171c26);color:var(--vora-on-primary,#fff);font:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:background-color 150ms}',
  '.dshp-nav-custom-done:hover{background:var(--vora-primary-hover,var(--vora-primary,#39465b))}',
  '.dshp-nav-custom-hint{margin:0 0 2px;padding:0 4px;color:var(--vora-faint,var(--dsw-alias-label-tertiary,#888));font-size:12px;line-height:18px}',
  '.dshp-nav-custom-list{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}',
  '.dshp-nav-custom-row{position:relative;box-sizing:border-box;display:flex;align-items:center;gap:8px;height:36px;border-radius:var(--vora-radius-input,10px);padding:0 2px 0 6px;background:var(--vora-surface,var(--dsw-alias-bg-layer-1,#fff));color:var(--vora-ink,var(--dsw-alias-label-primary,#111));font-size:13px;cursor:pointer;user-select:none;transition:background-color 150ms}',
  '.dshp-nav-custom-row:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1)))}',
  '.dshp-nav-check{box-sizing:border-box;display:inline-grid;flex:none;place-items:center;width:16px;height:16px;border:1.5px solid var(--vora-line-strong,var(--dsw-alias-border-l2,rgba(127,127,127,.5)));border-radius:4px;padding:0;background:transparent;color:var(--vora-on-accent,#fff);cursor:pointer;transition:background-color 150ms,border-color 150ms}',
  '.dshp-nav-check[data-state="checked"]{border-color:var(--vora-accent,#3b76f6);background:var(--vora-accent,#3b76f6)}',
  '.dshp-nav-check-mark{display:inline-flex}',
  '.dshp-nav-check-mark svg{width:12px;height:12px}',
  '.dshp-nav-custom-handle{display:inline-grid;flex:none;place-items:center;width:28px;height:28px;border:0;border-radius:var(--vora-radius-sm,8px);padding:0;background:transparent;color:var(--vora-faint,var(--dsw-alias-label-tertiary,#888));cursor:grab;touch-action:none}',
  '.dshp-nav-custom-handle:hover{color:var(--vora-ink,var(--dsw-alias-label-primary,#111))}',
  '.dshp-nav-custom-reset{align-self:flex-start;height:28px;margin-top:2px;border:0;border-radius:var(--vora-radius-sm,8px);padding:0 8px;background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary,#666));font:inherit;font-size:12px;cursor:pointer;transition:background-color 150ms,color 150ms}',
  '.dshp-nav-custom-reset:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1)));color:var(--vora-ink,var(--dsw-alias-label-primary,#111))}',
  '@keyframes dshp-nav-fade{from{opacity:0}to{opacity:1}}',
  ':is(.dshp-nav-row,.dshp-nav-rail-button,.dshp-nav-menu,.dshp-nav-menu-item,.dshp-nav-check,.dshp-nav-custom-handle,.dshp-nav-custom-done,.dshp-nav-custom-reset):focus{outline:none}',
  '@media(prefers-reduced-motion:reduce){.dshp-nav-menu[data-state="open"],.dshp-nav-custom{animation:dshp-nav-fade 150ms ease-out}.dshp-nav-menu[data-state="closed"]{animation:dshp-nav-fade 130ms ease-in reverse forwards}}',
  '@media(forced-colors:active){.dshp-nav-menu,.dshp-nav-custom{border:1px solid CanvasText;background:Canvas}.dshp-nav-row[data-active="true"]{outline:1px solid Highlight}}',
].join('\n')
