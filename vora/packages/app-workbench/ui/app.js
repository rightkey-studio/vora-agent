import * as React from 'react'
import { DropdownMenu, Tabs, Tooltip } from 'radix-ui'
import { Executors, IconButton, InlineError, LastPress, MenuCheck, MenuContent, PortalContainer, Resolutions, openerOf, returnFocus } from './controls.js'
import { CustomizeDialog } from './customize.js'
import { DetailPanel } from './detail.js'
import { ChevronDownIcon, CloseIcon, CustomizeIcon, PlusIcon } from './icons.js'
import { ReviewPage } from './review.js'
import { SpacePage } from './space.js'
import { CreateSpaceDialog } from './space-create.js'
import { createSequencer, isAbort, readStoredView, storeView } from './sync.js'
import { TodayPage } from './today.js'

const h = React.createElement
const { useCallback, useEffect, useMemo, useRef, useState } = React
const PAGES = [['today', '今天'], ['space', '空间'], ['review', '回顾']]
// Below this content width the detail panel covers the page as a sheet.
const SHEET_BELOW = 960
const NO_RESOLUTIONS = {}
const NO_EXECUTORS = []

function spaceMeta(space) {
  return space.openIssueCount > 0 ? `${space.openCount} 项，${space.openIssueCount} 缺陷` : `${space.openCount} 项`
}

function SpaceSwitcher({ spaces, spaceId, onSelect, onCreate }) {
  const opensDialog = useRef(null)
  const current = spaces.find((space) => space.id === spaceId)
  if (current === undefined) return null
  // The dialog opens only once the menu has unmounted. A menu still closing
  // takes focus back from the dialog (its content refocuses itself when the
  // overlay slides under the pointer) and then drops it to the document as
  // it leaves. The dialog returns focus to the switcher itself.
  const onCloseAutoFocus = (event) => {
    if (opensDialog.current === null) return
    const { keyboard } = opensDialog.current
    opensDialog.current = null
    event.preventDefault()
    onCreate(keyboard)
  }
  return h(DropdownMenu.Root, { modal: false },
    h(DropdownMenu.Trigger, { className: 'wb-switcher', 'aria-label': `切换空间，当前 ${current.name}` },
      h('span', { className: 'wb-switcher-name' }, current.name), h(ChevronDownIcon, { className: 'wb-chevron' })),
    h(MenuContent, { className: 'wb-space-menu', 'aria-label': '切换空间', onCloseAutoFocus },
      h(DropdownMenu.RadioGroup, { value: spaceId, onValueChange: onSelect },
        spaces.map((space) => h(DropdownMenu.RadioItem, { key: space.id, value: space.id, className: 'wb-menu-item' },
          h(MenuCheck),
          h('span', { className: 'wb-menu-text' }, space.name),
          h('span', { className: 'wb-menu-note' }, spaceMeta(space))))),
      h(DropdownMenu.Separator, { className: 'wb-menu-separator' }),
      // Radix selects an item through a click, synthetic (detail 0) from the keyboard.
      h(DropdownMenu.Item, { className: 'wb-menu-item', onClick: (event) => { opensDialog.current = { keyboard: event.detail === 0 } } },
        h('span', { className: 'wb-menu-check' }, h(PlusIcon)),
        h('span', { className: 'wb-menu-text' }, '新建空间'))))
}

function measureNarrow(node) {
  const width = node?.getBoundingClientRect().width ?? 0
  return width > 0 && width < SHEET_BELOW
}

export function createWorkbenchApp({ call, watchChanges }) {
  return function WorkbenchApp({ active }) {
    const [root, setRoot] = useState(null)
    const [view, setViewState] = useState(readStoredView)
    const viewRef = useRef(view)
    const [shell, setShell] = useState(null)
    const [today, setToday] = useState(null)
    const [space, setSpace] = useState(null)
    const [review, setReview] = useState(null)
    const [detail, setDetailState] = useState(null)
    const detailRef = useRef(null)
    const [syncError, setSyncError] = useState(null)
    const [retrying, setRetrying] = useState(false)
    const [writeError, setWriteError] = useState(null)
    const [narrow, setNarrow] = useState(false)
    const [creatingSpace, setCreatingSpace] = useState(false)
    const [customizing, setCustomizing] = useState(false)
    const customizeOpener = useRef(null)
    const sequencer = useMemo(createSequencer, [])
    const reloadController = useRef(null)
    const openerRef = useRef(null)
    const restoreFocus = useRef(false)
    const createOpener = useRef(null)
    const lastPress = useRef(null)

    // The ref is the source of truth so loads started in the same tick see it.
    function setDetail(next) {
      const value = typeof next === 'function' ? next(detailRef.current) : next
      detailRef.current = value
      setDetailState(value)
    }

    useEffect(() => {
      if (root === null) return undefined
      const update = () => setNarrow(measureNarrow(root))
      update()
      const observer = new ResizeObserver(update)
      observer.observe(root)
      return () => observer.disconnect()
    }, [root])

    async function loadShell(signal) {
      const sequence = sequencer.begin('shell')
      const value = await call('shell/get', {}, signal)
      if (sequencer.accept('shell', sequence)) setShell(value)
      return value
    }

    // A remembered or vanished space falls back to the first active one.
    function resolveSpace(spaces) {
      const current = viewRef.current
      if (spaces.some((entry) => entry.id === current.spaceId)) return current
      const next = { ...current, spaceId: spaces[0]?.id ?? null }
      viewRef.current = next
      setViewState(next)
      storeView(next)
      return next
    }

    async function loadPage(current, signal) {
      if (current.page === 'today') {
        const sequence = sequencer.begin('today')
        const [day, cycle] = await Promise.all([call('today/get', {}, signal), call('cycle/get', {}, signal)])
        if (sequencer.accept('today', sequence)) setToday({ day, cycle })
      } else if (current.page === 'space') {
        if (current.spaceId === null) return
        const slot = `space:${current.spaceId}`
        const sequence = sequencer.begin(slot)
        const value = await call('space/get', { spaceId: current.spaceId }, signal)
        if (sequencer.accept(slot, sequence) && viewRef.current.spaceId === current.spaceId) setSpace({ spaceId: current.spaceId, value })
      } else {
        const number = current.cycleNumber ?? null
        const slot = `review:${number ?? 'current'}`
        const sequence = sequencer.begin(slot)
        const value = await call('cycle/get', number === null ? {} : { number }, signal)
        if (sequencer.accept(slot, sequence) && (viewRef.current.cycleNumber ?? null) === number) setReview({ number, value })
      }
    }

    // A record that disappears keeps its panel with a notice instead of closing.
    async function loadDetail(target, signal) {
      if (target === null) return
      const sequence = sequencer.begin('detail')
      let data
      try {
        data = target.kind === 'item'
          ? await call('items/get', { itemId: target.ref }, signal)
          : await call('projects/get', { projectId: target.ref }, signal)
      } catch (error) {
        if (error.code !== 'not-found') throw error
        if (detailRef.current?.target === target && sequencer.accept('detail', sequence)) setDetail((previous) => ({ ...previous, missing: true, error: null }))
        return
      }
      if (detailRef.current?.target === target && sequencer.accept('detail', sequence)) setDetail((previous) => ({ ...previous, data, missing: false, error: null }))
    }

    async function refresh(signal) {
      const shellValue = await loadShell(signal)
      const current = viewRef.current.page === 'space' ? resolveSpace(shellValue.spaces) : viewRef.current
      await Promise.all([loadPage(current, signal), loadDetail(detailRef.current?.target ?? null, signal)])
      setSyncError(null)
    }
    const refreshRef = useRef(refresh)
    refreshRef.current = refresh

    const reload = useCallback(() => {
      reloadController.current?.abort()
      const controller = new AbortController()
      reloadController.current = controller
      return refreshRef.current(controller.signal).catch((error) => {
        if (!isAbort(error) && !controller.signal.aborted) setSyncError(error)
      })
    }, [])

    useEffect(() => {
      if (!active) return undefined
      const stop = watchChanges({
        readVersion: (signal) => call('changes/version', {}, signal).then((value) => value.cursor),
        refresh: (signal) => refreshRef.current(signal),
        onError: (error) => setSyncError(error),
      })
      return () => {
        stop()
        reloadController.current?.abort()
      }
    }, [active])

    function changeView(patch) {
      const next = { ...viewRef.current, ...patch }
      viewRef.current = next
      setViewState(next)
      storeView(next)
      reload()
    }

    function openDetail(kind, ref, preview, event) {
      const keyboard = event?.detail === 0
      const active = document.activeElement
      if (root?.contains(active) && !active.closest('.wb-detail')) openerRef.current = { element: active, keyboard }
      const target = { kind, ref }
      setDetail({ target, preview, keyboard, data: null, missing: false, error: null })
      const controller = new AbortController()
      loadDetail(target, controller.signal).catch((error) => {
        if (detailRef.current?.target === target) setDetail((previous) => ({ ...previous, error }))
      })
    }

    function closeDetail() {
      restoreFocus.current = true
      setDetail(null)
    }

    // After the commit, so a sheet's inert backdrop has been released.
    useEffect(() => {
      if (detail !== null || !restoreFocus.current) return
      restoreFocus.current = false
      const opener = openerRef.current
      openerRef.current = null
      returnFocus(opener, root)
    }, [detail])

    async function write(endpoint, payload) {
      try {
        const value = await call(endpoint, payload)
        if (value.item !== undefined && detailRef.current?.data?.item?.id === value.item.id) {
          setDetail((previous) => ({ ...previous, data: { ...previous.data, item: value.item } }))
        }
        setWriteError(null)
        return value
      } finally {
        reload()
      }
    }

    const actions = {
      openItem: (ref, preview, event) => openDetail('item', ref, preview, event),
      openProject: (ref, preview, event) => openDetail('project', ref, preview, event),
      closeDetail,
      transition: (item, option) => write('items/set-status', {
        itemId: item.id, expectedVersion: item.version, status: option.status, ...(option.resolutionId === undefined ? {} : { resolutionId: option.resolutionId }),
      }),
      review: (item, result, method, rootCause) => write('items/review', { itemId: item.id, expectedVersion: item.version, result, method, ...(rootCause === undefined ? {} : { rootCause }) }),
      setPlannedDate: (item, plannedDate) => write('items/set-planned-date', { itemId: item.id, expectedVersion: item.version, plannedDate }),
      setPriority: (item, priority) => write('items/set-priority', { itemId: item.id, expectedVersion: item.version, priority }),
      setProjectTarget: (project, targetDate) => write('projects/set-target-date', { projectId: project.id, expectedVersion: project.version, targetDate }),
      // A draft changes nothing else on the page, so it skips the reload.
      saveCycleDraft: (cycle, expectedRevision, goal, decisions) => call('cycle/save-draft', { cycleId: cycle.id, expectedVersion: cycle.version, expectedRevision, goal, decisions }),
      confirmCycle: (cycle, goal, decisions) => write('cycle/confirm', { cycleId: cycle.id, expectedVersion: cycle.version, goal, decisions }),
      setProjectStatus: (project, status) => write('projects/set-status', { projectId: project.id, expectedVersion: project.version, status }),
      checkStep: (item, step, done) => write('items/check-step', { itemId: item.id, expectedVersion: item.version, checklistItemId: step.id, done }),
      // Row controls have no room for an inline error; the page shows it.
      rowTransition: (item, option) => actions.transition(item, option).catch((error) => setWriteError(error)),
      showReview: (number) => changeView({ page: 'review', cycleNumber: number }),
      // A menu item unmounts as the dialog opens, so focus returns to the
      // element that stays: the switcher, or the empty page's button.
      startCreateSpace: (opener) => {
        createOpener.current = opener
        setCreatingSpace(true)
      },
      createSpace: async (input) => {
        const { space: created } = await call('spaces/create', input)
        createOpener.current = null
        changeView({ page: 'space', spaceId: created.id })
      },
    }

    function retry() {
      setRetrying(true)
      reload().finally(() => setRetrying(false))
    }

    function onKeyDown(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || detailRef.current === null) return
      // The Host closes the whole app on an Escape nobody claimed.
      event.preventDefault()
      closeDetail()
    }

    const spaces = shell?.spaces ?? []
    const resolutions = shell?.resolutions ?? NO_RESOLUTIONS
    const executors = shell?.executors ?? NO_EXECUTORS
    const selectedId = detail?.data?.item?.id ?? detail?.data?.project?.id ?? detail?.target.ref ?? null
    const sheet = narrow && detail !== null
    const pageProps = { call, actions, selectedId }

    return h('main', {
      ref: setRoot,
      className: 'dshp-workbench',
      tabIndex: -1,
      'data-app-autofocus': true,
      'data-dshp-ui-effect': 'glass',
      'data-layout': narrow ? 'narrow' : 'wide',
      'aria-label': '任务看板',
      onKeyDown,
      onPointerDownCapture: (event) => { lastPress.current = { target: event.target, pointer: true } },
      onKeyDownCapture: (event) => { lastPress.current = { target: event.target, pointer: false } },
    },
    h(Tooltip.Provider, { delayDuration: 150, skipDelayDuration: 500 },
      h(PortalContainer.Provider, { value: root }, h(LastPress.Provider, { value: lastPress }, h(Resolutions.Provider, { value: resolutions }, h(Executors.Provider, { value: executors },
        h(Tabs.Root, { className: 'wb-frame', value: view.page, onValueChange: (page) => changeView({ page }) },
          h('header', { className: 'wb-bar', 'data-window-drag': true, 'data-vora-band': true },
            h('h1', { className: 'wb-title', 'data-vora-band-title': true }, '任务看板'),
            h(Tabs.List, { className: 'wb-views', 'aria-label': '任务视图', 'data-vora-band-tabs': true },
              PAGES.map(([value, label]) => h(Tabs.Trigger, { key: value, value, className: 'wb-view' }, label))),
            view.page === 'space' && spaces.length > 0
              ? h(React.Fragment, null,
                h('span', { className: 'wb-crumb', 'aria-hidden': true }, '/'),
                h(SpaceSwitcher, { spaces, spaceId: view.spaceId, onSelect: (spaceId) => changeView({ spaceId }), onCreate: (keyboard) => actions.startCreateSpace({ element: root?.querySelector('.wb-switcher') ?? null, keyboard }) }))
              : null,
            h('span', { className: 'wb-spacer' }),
            h(IconButton, {
              label: '自定义',
              onClick: (event) => {
                customizeOpener.current = openerOf(event)
                setCustomizing(true)
              },
            }, h(CustomizeIcon))),
          h('div', { className: 'wb-stage', 'data-vora-stage-panel': true },
          syncError === null ? null : h('div', { className: 'wb-notice-bar' }, h(InlineError, { message: syncError.message, onRetry: retry, busy: retrying })),
          writeError === null ? null : h('div', { className: 'wb-notice-bar' },
            h('div', { className: 'wb-inline-error', role: 'alert' },
              h('span', { className: 'wb-inline-error-text' }, writeError.message),
              h(IconButton, { label: '关闭提示', size: 'sm', onClick: () => setWriteError(null) }, h(CloseIcon)))),
          h('div', { className: 'wb-body', 'data-sheet': sheet ? 'true' : 'false' },
            h('div', { className: 'wb-content', inert: sheet ? '' : undefined },
              h(Tabs.Content, { value: 'today', className: 'wb-page' },
                h(TodayPage, { ...pageProps, data: today })),
              h(Tabs.Content, { value: 'space', className: 'wb-page' },
                h(SpacePage, { ...pageProps, spaceId: view.spaceId, hasSpaces: shell === null ? null : spaces.length > 0, data: space?.spaceId === view.spaceId ? space.value : null })),
              h(Tabs.Content, { value: 'review', className: 'wb-page' },
                h(ReviewPage, { ...pageProps, data: review?.number === (view.cycleNumber ?? null) ? review.value : null, onCycle: (number) => changeView({ cycleNumber: number }) }))),
            detail === null ? null : h(DetailPanel, { detail, actions, spaces, sheet, onRetry: () => openDetail(detail.target.kind, detail.target.ref, detail.preview) }))),
          h(CreateSpaceDialog, {
            open: creatingSpace,
            onOpenChange: setCreatingSpace,
            onCreate: actions.createSpace,
            onCloseAutoFocus: (event) => {
              event.preventDefault()
              const opener = createOpener.current
              createOpener.current = null
              returnFocus(opener, root)
            },
          }),
          h(CustomizeDialog, {
            open: customizing,
            onOpenChange: setCustomizing,
            call,
            cursor: shell?.cursor ?? null,
            onChanged: reload,
            openedByKeyboard: customizeOpener.current?.keyboard ?? false,
            onCloseAutoFocus: (event) => {
              event.preventDefault()
              const opener = customizeOpener.current
              customizeOpener.current = null
              returnFocus(opener, root)
            },
          }))))))))
  }
}

