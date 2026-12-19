// @dsh-plugins/dsh-assistant —— 浏览器半边：左侧主导航（产品入口、伙伴、项目与对话）、伙伴聊天面板与任务。
//
// 伙伴聊天与产品页都是插件自己的 main 面板，只读写伙伴消息库：产品页叠在 Vora 的
// 聊天之上，伴随小窗就是 Vora 的主任务。由 scripts/build-clients.mjs 构建为 client.js。
import * as react from 'react'
import { createPortal } from 'react-dom'
import * as primitives from '@deepseek-ai/dsh-client-ui-primitives'
import { HugeiconsIcon } from '@hugeicons/react'
import { BubbleChatIcon, Folder01Icon, FolderAddIcon } from '@hugeicons/core-free-icons'
import { AvatarCache, PartnerAvatar, createAvatarCache } from './ui/avatars.js'
import { createChatStore } from './ui/chat-store.js'
import { PARTNER_CHAT_CSS } from './ui/chat-styles.js'
import { DraftComposer, PartnerChat, UNTITLED_TASK } from './ui/chat.js'
import { Button, Hint, PortalContainer, TooltipProvider } from './ui/controls.js'
import { CreatePartnerDialog } from './ui/settings.js'
import { CodexSource } from './ui/codex-source.js'
import { AntigravitySource } from './ui/antigravity-source.js'
import { APP_NAV_CSS, ActionMenu, AppRail, AppRows, EMPTY_APP_NAVIGATION, NavCustomize } from './ui/app-nav.js'
import { plainText } from './ui/timeline.js'

var CHANNEL = '/dsh-assistant'
var PARTNER_PANEL = 'assistant-partner'
var CSS_ID = '@dsh-plugins/dsh-assistant/client.css'
var state = {
  partners: [],
  hiddenPartners: [],
  creatingPartner: false,
  partnersPhase: 'loading',
  partnersError: '',
  activePartnerId: null,
  // Tasks: the user's own work with an engine, no partner identity, in a project or a dialogue (partners-plan §4.3).
  // While one is open the partner panel shows it instead of the active partner.
  tasks: [],
  tasksPhase: 'loading',
  tasksError: '',
  activeTaskId: null,
  // Where the new conversation's draft works (a project's folder, or null for a dialogue) and on which engine it
  // starts (null for the default); each request to start a task counts up, so the same target asked again reopens it.
  newTask: { workingDir: null, engine: null, request: 0 },
  partnerPanelOpen: false,
  navigation: { collapsed: { partners: false, projects: false, dialogues: false }, apps: EMPTY_APP_NAVIGATION },
  navigationError: '',
  error: '',
}
var listeners = new Set()
var appSnapshot = { version: 0, activeId: null, entries: [] }
var appListeners = new Set()
var appEntries = new Map()
var appTrigger = null

function publishApps(next) {
  appSnapshot = Object.assign({}, appSnapshot, next, {
    version: appSnapshot.version + 1,
    entries: Array.from(appEntries.values()).sort(function (left, right) {
      return (left.order || 0) - (right.order || 0) || left.id.localeCompare(right.id)
    }),
  })
  appListeners.forEach(function (listener) { listener() })
}

var changeWatchers = new Set()

function watchChanges({ readVersion, refresh, onError }) {
  var stopped = false, running = false, pending = false, version, loaded = false, needsRefresh = false, timer, controller
  async function check() {
    if (stopped || document.visibilityState === 'hidden') return
    if (running) { pending = true; return }
    running = true
    window.clearTimeout(timer)
    controller = new AbortController()
    var signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
    try {
      var next = await readVersion(signal)
      signal.throwIfAborted()
      if (!Number.isSafeInteger(next) || next < 0) throw new Error('invalid app change cursor')
      if (!loaded || needsRefresh || next !== version) {
        await refresh(signal, { initial: !loaded })
        signal.throwIfAborted()
        // A watermark acknowledges rendered data, never just a successful version probe.
        version = next
        loaded = true
        needsRefresh = false
      }
    } catch (error) {
      if (!stopped && !controller.signal.aborted) { needsRefresh = true; onError?.(error) }
    } finally {
      running = false
      if (!stopped) {
        var delay = pending ? 0 : 1000
        pending = false
        timer = window.setTimeout(check, delay)
      }
    }
  }
  function visibilityChanged() {
    if (document.visibilityState === 'hidden') { controller?.abort(); window.clearTimeout(timer) }
    else check()
  }
  function stop() {
    stopped = true
    controller?.abort()
    window.clearTimeout(timer)
    window.removeEventListener('focus', check)
    document.removeEventListener('visibilitychange', visibilityChanged)
    changeWatchers.delete(stop)
  }
  changeWatchers.add(stop)
  window.addEventListener('focus', check)
  document.addEventListener('visibilitychange', visibilityChanged)
  check()
  return stop
}

var assistantApps = {
  watchChanges: watchChanges,
  register: function (descriptor) {
    if (!descriptor || typeof descriptor !== 'object') throw new Error('assistant app descriptor must be an object')
    if (!/^[a-z][a-z0-9-]*$/.test(descriptor.id || '')) throw new Error('assistant app id must be kebab-case')
    if (typeof descriptor.label !== 'string' || descriptor.label.trim() === '') throw new Error('assistant app label is required')
    // A product is a page (component) shown over Vora's chat; an action (select) opens its own surface, a dialog say,
    // and never becomes the active page. Both are navigation entries placed and ordered alike.
    var isPage = typeof descriptor.component === 'function'
    if (isPage === (typeof descriptor.select === 'function')) throw new Error('assistant app needs exactly one of component and select')
    if (appEntries.has(descriptor.id)) throw new Error('assistant app already registered: ' + descriptor.id)
    var entry = Object.freeze({
      id: descriptor.id,
      label: descriptor.label.trim(),
      component: isPage ? descriptor.component : null,
      select: isPage ? null : descriptor.select,
      icon: typeof descriptor.icon === 'function' ? descriptor.icon : null,
      order: Number.isFinite(descriptor.order) ? descriptor.order : 0,
      // Products always start in 更多 so the navigation stays clean; only the user's 自定义导航 brings one out.
      placement: 'more',
      companionConversation: descriptor.companionConversation === true,
    })
    appEntries.set(entry.id, entry)
    publishApps({})
    var disposed = false
    return function () {
      if (disposed) return
      disposed = true
      if (appEntries.get(entry.id) !== entry) return
      appEntries.delete(entry.id)
      if (appSnapshot.activeId === entry.id) {
        appTrigger = null
        publishApps({ activeId: null })
      } else publishApps({})
    }
  },
  open: function (id, options) {
    if (!appEntries.get(id)?.component) throw new Error('assistant app page is not registered: ' + id)
    appTrigger = options?.trigger instanceof HTMLElement ? options.trigger : null
    publishApps({ activeId: id })
  },
  close: function (options) {
    if (appSnapshot.activeId === null) return
    var trigger = appTrigger
    appTrigger = null
    publishApps({ activeId: null })
    if (options?.restoreFocus !== false && trigger?.isConnected) queueMicrotask(function () { trigger.focus() })
  },
  subscribe: function (listener) {
    appListeners.add(listener)
    return function () { appListeners.delete(listener) }
  },
  getSnapshot: function () { return appSnapshot },
}

function emit(next) {
  state = Object.assign({}, state, next)
  listeners.forEach(function (listener) {
    listener()
  })
}

function subscribe(listener) {
  listeners.add(listener)
  return function () {
    listeners.delete(listener)
  }
}

function snapshot() {
  return state
}

function ensureCss() {
  if (document.querySelector('style[data-plugin-css="' + CSS_ID + '"]') !== null) return
  var tag = document.createElement('style')
  tag.dataset.plugin = '@dsh-plugins/dsh-assistant'
  tag.dataset.pluginCss = CSS_ID
  tag.textContent = [
    '.dshp-assistant-browser,.dshp-assistant-app-host,[data-dshp-assistant-conversation-companion="true"]{--dshp-glass-base:var(--dsw-alias-bg-layer-1,#fff);--dshp-glass-surface:color-mix(in srgb,var(--dshp-glass-base) var(--sdsh-shell-opacity,100%),transparent);--dshp-glass-surface-strong:var(--dshp-glass-base);--dshp-glass-line:var(--vora-edge-float,color-mix(in srgb,var(--dsw-alias-border-l1,rgba(127,127,127,.28)) 74%,transparent));--dshp-glass-filter:var(--sdsh-shell-filter,none);--dshp-glass-shadow:var(--vora-glass-shadow,0 10px 32px rgb(15 23 42 / 9%))}',
    // The official region clips its content; when the products and partners outgrow a short window the whole column scrolls
    // instead, and the workspace tree keeps enough height to stay usable below them.
    '.dshp-assistant-browser{box-sizing:border-box;display:flex;flex:1;flex-direction:column;width:100%;min-width:0;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;background:inherit}',
    '.dshp-assistant-nav{box-sizing:border-box;display:flex;flex:none;flex-direction:column;width:100%;min-width:0;margin-bottom:4px;background:transparent}',
    '.dshp-assistant-nav[data-wide="false"]{width:36px;max-height:none;align-self:flex-start;margin-bottom:0}',
    '.dshp-assistant-nav-chrome{box-sizing:border-box;width:100%;min-width:0;padding-right:var(--dsh-sidebar-inline-padding,8px)}',
    '.dshp-assistant-nav[data-wide="false"] .dshp-assistant-nav-chrome{padding-right:0}',
    '.dshp-assistant-browser{--dshp-motion-instant:80ms;--dshp-motion-fast:150ms;--dshp-motion-base:200ms;--dshp-ease-out:cubic-bezier(.16,1,.3,1);--dshp-ease-in:cubic-bezier(.4,0,1,1)}',
    '.dshp-assistant-group{position:relative;width:100%;min-width:0}',
    '.dshp-assistant-group+.dshp-assistant-group{margin-top:8px}',
    // The head shares the rows' columns: its label starts where a row's icon does (8px) and its action ends where a
    // row's hover action does (4px in), so every trailing button of the sidebar sits in one column.
    '.dshp-assistant-group-head{box-sizing:border-box;display:flex;align-items:center;height:28px;margin:0 0 2px;padding:0 4px 0 6px}',
    '.dshp-assistant-group-toggle{display:inline-flex;align-items:center;gap:4px;height:24px;border:0;border-radius:4px;padding:0 2px;background:transparent;color:var(--dsw-alias-label-tertiary,#888);font:inherit;font-size:11px;font-weight:600;letter-spacing:.02em;line-height:16px;cursor:pointer;transition:color var(--dshp-motion-fast)}',
    '.dshp-assistant-group-toggle:hover{color:var(--dsw-alias-label-secondary,#666)}',
    '.dshp-assistant-group-toggle svg{width:12px;height:12px;flex:none;transition:transform var(--dshp-motion-base) var(--dshp-ease-out)}',
    '.dshp-assistant-group-toggle[aria-expanded="false"] svg{transform:rotate(-90deg)}',
    // The group's one action sits at the head's right edge; the head keeps the toggle's height.
    '.dshp-assistant-group-action{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin-left:auto;border:0;border-radius:var(--vora-radius-sm,var(--dsw-radius-sm));padding:0;background:transparent;color:var(--dsw-alias-label-tertiary,#888);cursor:pointer;transition:background-color var(--dshp-motion-fast),color var(--dshp-motion-fast)}',
    '.dshp-assistant-group-action:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#111)}',
    '.dshp-assistant-group-action svg{width:14px;height:14px}',
    '.dshp-assistant-group-action[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16));color:var(--dsw-alias-label-primary,#111)}',
    '.dshp-assistant-group-action[aria-disabled="true"]{opacity:.45;cursor:default}',
    '.dshp-assistant-group-action[aria-disabled="true"]:hover{background:transparent;color:var(--dsw-alias-label-tertiary,#888)}',
    '.dshp-assistant-hidden-toggle{display:flex;align-items:center;gap:4px;height:28px;margin-top:2px;border:0;border-radius:8px;padding:0 8px;background:transparent;color:var(--dsw-alias-label-secondary,#666);font:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:background-color var(--dshp-motion-fast)}',
    '.dshp-assistant-hidden-toggle:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}',
    '.dshp-assistant-hidden-count{color:var(--dsw-alias-label-secondary,#666);font-weight:400}',
    '.dshp-assistant-hidden-toggle svg{width:12px;height:12px;transition:transform var(--dshp-motion-base) var(--dshp-ease-out)}',
    '.dshp-assistant-hidden-toggle[aria-expanded="false"] svg{transform:rotate(-90deg)}',
    '.dshp-assistant-partner[data-hidden="true"] .dshp-assistant-avatar{opacity:.6}',
    ':is(.dshp-assistant-group-toggle,.dshp-assistant-group-action,.dshp-assistant-hidden-toggle,.dshp-assistant-partner,.dshp-assistant-avatar-button,.dshp-assistant-avatar-more):focus{outline:none}',
    '.dshp-assistant-group-body{overflow:hidden}',
    '.dshp-assistant-group-swap{display:grid;grid-template-columns:minmax(0,1fr)}',
    '.dshp-assistant-group-swap>*{grid-area:1/1;min-width:0}',
    // The hidden view stays mounted so the toggle can animate between the two; visibility also removes it from focus order and the accessibility tree.
    '.dshp-assistant-group[data-expanded="true"] .dshp-assistant-group-collapsed,.dshp-assistant-group[data-expanded="false"] .dshp-assistant-group-expanded{visibility:hidden;height:0;opacity:0;pointer-events:none}',
    '.dshp-assistant-partner-list{display:flex;flex-direction:column;gap:4px}',
    '.dshp-assistant-partner{box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-width:0;min-height:48px;border:0;border-radius:var(--vora-radius-input,12px);padding:6px 8px;background:transparent;color:var(--dsw-alias-label-primary,#111);font:inherit;text-align:left;cursor:pointer;transition:background-color var(--dshp-motion-fast)}',
    '.dshp-assistant-partner:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}',
    '.dshp-assistant-partner[data-active="true"]{background:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)))}',
    // Preview and time are read on the selected row's tint, where the muted label falls under 4.5:1; they take the tint's ink.
    '.dshp-assistant-partner[data-active="true"] .dshp-assistant-partner-name{color:var(--vora-ink,var(--dsw-alias-label-primary,#111));font-weight:500}',
    '.dshp-assistant-partner-main{display:flex;flex:1;flex-direction:column;min-width:0}',
    '.dshp-assistant-partner-line{display:flex;align-items:center;gap:6px;min-width:0}',
    '.dshp-assistant-partner-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:500;line-height:20px}',
    '.dshp-assistant-partner[data-active="true"] .dshp-assistant-partner-name{font-weight:600}',
    '.dshp-assistant-partner-time{flex:none;margin-left:auto;color:var(--dsw-alias-label-secondary,#666);font-size:11px;line-height:16px}',
    '.dshp-assistant-partner-preview{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary,#666);font-size:12px;line-height:18px}',
    // Projects and tasks: one-line rows on the partner rows' radius and tints; a project's tasks sit under its name.
    // Rows sit 4px apart, a project's tasks under its row too, so a hovered row's tint never meets the selected one's (U-103).
    '.dshp-assistant-task-list,.dshp-assistant-project{display:flex;flex-direction:column;gap:4px;min-width:0}',
    '.dshp-assistant-project-head{position:relative;display:flex;align-items:center;min-width:0}',
    '.dshp-assistant-project-toggle,.dshp-assistant-task{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;min-width:0;height:32px;border:0;border-radius:var(--vora-radius-input,12px);padding:0 8px;background:transparent;color:var(--dsw-alias-label-primary,#111);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer;transition:background-color var(--dshp-motion-fast)}',
    '.dshp-assistant-project-toggle>svg{flex:none;color:var(--dsw-alias-label-secondary,#666)}',
    '.dshp-assistant-project-name,.dshp-assistant-task-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.dshp-assistant-task[data-nested="true"]{padding-left:32px}',
    '.dshp-assistant-project-toggle:hover,.dshp-assistant-task:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}',
    '.dshp-assistant-task[data-active="true"]{background:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));font-weight:500}',
    '.dshp-assistant-task-time{flex:none;color:var(--dsw-alias-label-secondary,#666);font-size:11px;line-height:16px}',
    // A project's 新建任务 shows on the row's hover, over the row's end.
    '.dshp-assistant-project-add{position:absolute;right:4px;opacity:0}',
    '.dshp-assistant-project-head:hover .dshp-assistant-project-add,.dshp-assistant-project-add:focus-visible{opacity:1}',
    '.dshp-assistant-project-head:hover .dshp-assistant-project-toggle{padding-right:32px}',
    '.dshp-assistant-partner-empty{margin:0;padding:6px 8px;color:var(--dsw-alias-label-tertiary,#888);font-size:12px;line-height:18px}',
    // Vora's portrait, the gallery faces and uploads are identity images registered in DESIGN.md §12; other partners share the neutral placeholder.
    '.dshp-assistant-avatar{position:relative;box-sizing:border-box;display:inline-flex;flex:none;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:var(--dsw-alias-bg-layer-2,#555);color:var(--dsw-alias-label-secondary,#666)}',
    '.dshp-assistant-avatar img{width:100%;height:100%;border-radius:50%;object-fit:cover}',
    '.dshp-assistant-avatar svg{width:16px;height:16px}',
    // Around the 36px buttons, the first avatar lands where a partner row's avatar is (8px in, centred on the 50px row),
    // so it holds still while the group folds.
    '.dshp-assistant-avatar-row{display:flex;align-items:center;gap:8px;min-width:0;padding:7px 6px}',
    '.dshp-assistant-avatar-button,.dshp-assistant-avatar-more{box-sizing:border-box;display:inline-flex;flex:none;align-items:center;justify-content:center;width:36px;height:36px;border:0;border-radius:50%;padding:2px;background:transparent;cursor:pointer}',
    '.dshp-assistant-avatar-button[data-active="true"]{box-shadow:0 0 0 2px color-mix(in srgb,var(--vora-ink,var(--dsw-alias-label-primary,#111)) 55%,transparent)}',
    '.dshp-assistant-avatar-more{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-secondary,#666);font:inherit;font-size:12px;font-weight:500}',
    '.dshp-assistant-avatar-more:hover{background:var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16));color:var(--dsw-alias-label-primary,#111)}',
    '.dshp-assistant-rail{display:flex;flex-direction:column;align-items:flex-start;gap:6px;margin-bottom:12px}',
    '.dshp-assistant-rail-divider{width:20px;height:1px;margin:2px 8px;background:var(--vora-line,var(--dsw-alias-border-l1,rgba(127,127,127,.28)))}',
    '@media(prefers-reduced-motion:reduce){.dshp-assistant-group-toggle,.dshp-assistant-group-toggle svg,.dshp-assistant-group-action,.dshp-assistant-hidden-toggle,.dshp-assistant-hidden-toggle svg,.dshp-assistant-partner{transition:none}}',
    '.dshp-assistant-app-host{position:relative;display:flex;flex:1;width:100%;height:100%;min-width:0;min-height:0}.dshp-assistant-conversation{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);flex:1;min-width:0;min-height:0}.dshp-assistant-conversation[hidden]{display:none}',
    // App pages sit on the window shell like a chat does: the top bar is the transparent band and only the body the
    // product marks [data-vora-stage-panel] carries the theme-owned stage material (wallpaper-aware, DESIGN.md §7.1).
    '.dshp-assistant-app-surface{position:absolute;inset:0;min-width:0;min-height:0;overflow:hidden;background:transparent;pointer-events:auto}',
    // A product's top bar marked [data-vora-band] is the window band (DESIGN.md §7.2): no fill, no rule, the band's
    // height with its row centred on the window buttons, the title in band type. The view tabs ([data-vora-band-tabs])
    // are one segmented control for every product (§6.4): an ink 6% track, the selected block ink 10% sliding between
    // tabs (trackBandTabs keeps its place), the hover ink 6% that drops at once when a tab is chosen. The product keeps
    // its layout and controls; this owns how the row looks.
    '.dshp-assistant-app-surface [data-vora-band]{box-sizing:border-box;flex:none;display:flex;align-items:center;height:var(--vora-band,50px);min-height:0;margin:0;padding-block:0;border:0;background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-title]{flex:none;margin:0;color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:14px;font-weight:500;line-height:20px;white-space:nowrap}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs]{position:relative;isolation:isolate;box-sizing:border-box;display:inline-flex;flex:none;align-items:center;gap:2px;height:var(--vora-band-control,28px);padding:2px;border:0;border-radius:var(--vora-radius-input,10px);background:color-mix(in srgb,var(--vora-ink,var(--dsw-alias-label-primary)) 6%,transparent)}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs]::before{content:"";position:absolute;z-index:-1;top:0;bottom:0;left:0;width:var(--dshp-band-track,100%);background:color-mix(in srgb,var(--vora-ink,var(--dsw-alias-label-primary)) 10%,transparent);clip-path:inset(2px calc(var(--dshp-band-track,100%) - var(--dshp-band-thumb-x,0px) - var(--dshp-band-thumb-w,0px)) 2px var(--dshp-band-thumb-x,0px) round var(--vora-radius-sm,8px));opacity:0;pointer-events:none}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs][data-dshp-band-current]::before{opacity:1}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs][data-dshp-band-current="sliding"]::before{transition:clip-path 260ms cubic-bezier(0.5,1,0.89,1)}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs]>*{box-sizing:border-box;display:inline-flex;flex:none;align-items:center;justify-content:center;gap:6px;height:100%;margin:0;padding:0 12px;border:0;border-radius:var(--vora-radius-sm,8px);background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary));font:inherit;font-size:13px;font-weight:500;line-height:1;white-space:nowrap;text-decoration:none;cursor:pointer;transition:color var(--vora-duration-feedback,150ms)}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs]>:is([aria-selected="true"],[aria-current="page"],[aria-checked="true"]){color:var(--vora-ink,var(--dsw-alias-label-primary))}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs]>:hover:not([aria-selected="true"],[aria-current="page"],[aria-checked="true"],[data-disabled],[aria-disabled="true"]){background:color-mix(in srgb,var(--vora-ink,var(--dsw-alias-label-primary)) 6%,transparent);color:var(--vora-ink,var(--dsw-alias-label-primary))}',
    '.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs]>:is([data-disabled],[aria-disabled="true"]){cursor:default;opacity:.4}',
    '@media(prefers-reduced-motion:reduce){.dshp-assistant-app-surface [data-vora-band] [data-vora-band-tabs][data-dshp-band-current]::before{transition:none}}',
    '.dshp-assistant-app-surface [data-vora-stage-panel]{border-radius:var(--vora-radius-card,16px);background:var(--vora-stage,var(--dsw-alias-bg-base));box-shadow:0 0 0 1px var(--vora-edge-inner,transparent)}',
    // The panel clips to its corners unless the product scrolls it itself (overflow: auto clips as well).
    ':where(.dshp-assistant-app-surface [data-vora-stage-panel]){overflow:clip}',
    '.dshp-assistant-app-surface[hidden]{display:none}',
    // The page's floating corner: the 对话 launcher on the right, the page's own floats (its floatSlot) to its left, one
    // height, one bottom edge and one material (U-015). A page's floats size and dress themselves with --dshp-float-*;
    // the material is the theme's thick glass, near-solid so the text on them reads over any image behind (U-041).
    '.dshp-assistant-float-rail{--dshp-float-height:36px;--dshp-float-surface:var(--vora-glass-panel,color-mix(in srgb,var(--dshp-glass-base) 90%,transparent));--dshp-float-filter:var(--vora-glass-panel-filter,blur(40px) saturate(1.2));--dshp-float-line:var(--dshp-glass-line);--dshp-float-shadow:var(--dshp-glass-shadow);position:fixed;z-index:31;right:max(18px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));display:flex;align-items:center;gap:8px;pointer-events:none}',
    '.dshp-assistant-float-rail>*{pointer-events:auto}',
    '.dshp-assistant-float-rail[hidden]{display:none}',
    '.dshp-assistant-float-slot{display:flex;align-items:center;gap:8px}',
    '.dshp-assistant-float-slot:empty,.dshp-assistant-float-slot[hidden]{display:none}',
    '.dshp-assistant-companion-launcher{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;flex-direction:row;gap:7px;height:var(--dshp-float-height);border:1px solid var(--dshp-float-line);border-radius:999px;padding:0 13px;background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);box-shadow:var(--dshp-float-shadow);color:var(--dsw-alias-label-primary,#111);font:inherit;cursor:pointer;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .14s ease,box-shadow .16s ease,border-color .16s ease}',
    '.dshp-assistant-companion-launcher:hover{border-color:var(--vora-edge-rail,color-mix(in srgb,var(--dsw-alias-state-business-primary,#3b76f6) 28%,var(--dshp-glass-line)));background:var(--dshp-glass-surface-strong);box-shadow:var(--dsw-shadow-lv3,0 14px 36px rgba(0,0,0,.18))}',
    '.dshp-assistant-companion-launcher:active{transform:scale(.97)}',
    // Adapted from Beautiful UI Loading State (Drive), MIT; see BeautifulUI-LICENSE.md.
    '.dshp-assistant-loading-grid{display:grid;grid-template-columns:repeat(3,3.5px);gap:1.5px;flex:none;color:var(--vora-accent,var(--dsw-alias-state-business-primary,#3b76f6))}',
    '.dshp-assistant-loading-grid i{width:3.5px;height:3.5px;border-radius:1px;background:currentColor;opacity:.15;animation:dshp-assistant-pixel-on 650ms ease-in-out infinite}',
    '.dshp-assistant-companion-launcher[data-working=true] .dshp-assistant-companion-launcher-label{color:transparent;background:linear-gradient(90deg,var(--dsw-alias-label-tertiary,#888) 35%,var(--dsw-alias-label-primary,#111) 50%,var(--dsw-alias-label-tertiary,#888) 65%);background-size:200% 100%;background-clip:text;-webkit-background-clip:text;animation:dshp-assistant-shimmer 1.4s linear infinite}',
    '@keyframes dshp-assistant-pixel-on{0%,100%{opacity:.15}18%,42%{opacity:1}62%{opacity:.15}}',
    '@keyframes dshp-assistant-shimmer{from{background-position:150% center}to{background-position:-50% center}}',
    '@media(prefers-reduced-motion:reduce){.dshp-assistant-loading-grid i,.dshp-assistant-companion-launcher[data-working=true] .dshp-assistant-companion-launcher-label{animation:none}.dshp-assistant-loading-grid i{opacity:.6}.dshp-assistant-companion-launcher[data-working=true] .dshp-assistant-companion-launcher-label{background:none;color:var(--dsw-alias-label-primary,#111)}}',
    '@media(forced-colors:active){.dshp-assistant-loading-grid{color:ButtonText}.dshp-assistant-companion-launcher[data-working=true] .dshp-assistant-companion-launcher-label{background:none;color:ButtonText}}',
    ':is(.dshp-assistant-companion-launcher,.dshp-assistant-companion-action):focus{outline:none}',
    '.dshp-assistant-companion-launcher svg{flex:none;width:16px;height:16px}',
    '.dshp-assistant-companion-launcher-label{font-size:12px;font-weight:500;line-height:18px;letter-spacing:0;white-space:nowrap}',
    '[data-dshp-assistant-conversation-companion="true"]{position:fixed!important;z-index:30!important;inset:auto max(20px,env(safe-area-inset-right)) max(20px,env(safe-area-inset-bottom)) auto!important;box-sizing:border-box!important;width:min(440px,calc(100vw - 40px))!important;height:min(680px,calc(100vh - 40px))!important;min-width:320px!important;min-height:360px!important;border:1px solid var(--dshp-glass-line)!important;border-radius:var(--vora-radius-card,12px)!important;background:var(--dshp-glass-surface-strong)!important;-webkit-backdrop-filter:var(--dshp-glass-filter)!important;backdrop-filter:var(--dshp-glass-filter)!important;box-shadow:var(--dsw-shadow-lv3,0 18px 54px rgba(0,0,0,.2))!important;overflow:hidden!important;overscroll-behavior:contain!important;isolation:isolate}',
    '[data-dshp-assistant-conversation-companion="true"]:focus-within{border-color:var(--dsw-alias-border-l1,rgba(127,127,127,.34))!important}',
    '[data-dshp-assistant-conversation-companion="true"] .pc-bar{padding-inline-end:100px}',
    '.dshp-assistant-companion-controls{position:absolute;z-index:40;top:11px;right:12px;display:flex;align-items:center;gap:8px;pointer-events:auto}',
    '.dshp-assistant-companion-action{display:inline-flex;flex:none;align-items:center;justify-content:center;box-sizing:border-box;width:28px;height:28px;border:0;border-radius:50%;corner-shape:round;padding:6px;background:transparent;color:var(--dsw-alias-label-secondary,#666);font:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
    '.dshp-assistant-companion-action:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}',
    '.dshp-assistant-companion-action:active{background:var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16))}',
    '.dshp-assistant-companion-action svg{width:15px;height:15px}',
    // The new conversation is a task's draft (DESIGN.md §7 新对话首屏): the host's composer card, its context row and its
    // dock give way to the task's composer, which starts where the host's card does. The slot seats carry an inline
    // display:contents, hence the !important.
    '[data-dshp-home="task"]>:is([data-slot="conversation.composer.bar"],[data-slot="conversation.input.dock"],:has(> [data-slot="conversation.hero.workspace"])){display:none!important}',
    '.dshp-hero-task{box-sizing:border-box;width:100%;padding:0 16px}',
    '.dshp-hero-task>.pc-draft{display:flex;flex-direction:column;gap:8px;width:100%}',
    // The draft's dialogs and menus open over the whole window, not inside the hero's composer strip, which would clip
    // the dialog and leave its scrim a band across the page. The layer carries the panel's tokens and lets clicks through.
    // Electron computes app-regions from box geometry and DOM order rather than pointer-events; both platforms mark
    // `body > :not(#root)` as `no-drag` with ID specificity, so the layer resets to `initial !important` (not `none`,
    // which Electron treats as `no-drag`) while its direct children restore `no-drag` for open menus and dialogs.
    '.dshp-partner-panel.dshp-hero-layer{position:fixed;inset:0;z-index:40;display:block;width:auto;height:auto;pointer-events:none;-webkit-app-region:initial!important}',
    '.dshp-hero-layer>*{pointer-events:auto;-webkit-app-region:no-drag}',
    // The head's 28px chips share a midline with the composer's size toggle in the top-right corner (12px in).
    '.dshp-hero-task .pc-composer-head{display:flex;align-items:center;gap:4px;min-width:0;padding:12px 8px 0}',
    '.dshp-hero-task .dshp-hero-chip svg{flex:none}',
    '.dshp-hero-task-offline{display:flex;align-items:center;gap:10px;min-height:var(--pc-composer-row,52px);padding:12px 12px 12px 16px;color:var(--pc-t2)}',
    '.dshp-hero-task-offline>span{flex:1;min-width:0}',
    '.dshp-assistant-error{position:absolute;z-index:20;left:4px;top:30px;width:220px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2-darkmode-thin,rgba(127,127,127,.28));border-radius:12px;padding:8px 10px;background:var(--dsw-specific-input-major,#fff);box-shadow:var(--dsw-shadow-lv2,0 8px 24px rgba(0,0,0,.14));color:var(--dsw-alias-label-primary,#111);font-size:12px;line-height:17px}',
    // The chips at the head of the task's composer: where it works and, in a repository, the branch.
    '.dshp-hero-chip{box-sizing:border-box;min-width:0;max-width:220px;height:28px;display:inline-flex;align-items:center;gap:6px;border:0;border-radius:var(--vora-radius-full,9999px);corner-shape:round;padding:0 8px;background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary,#666));font:inherit;font-size:13px;font-weight:400;line-height:20px;white-space:nowrap;cursor:pointer;transition:background-color .14s,color .14s}',
    '.dshp-hero-chip:hover:not(:disabled),.dshp-hero-chip[aria-expanded="true"]{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1)));color:var(--vora-ink,var(--dsw-alias-label-primary,#111))}',
    '.dshp-hero-chip:disabled{cursor:default;color:var(--vora-faint,var(--dsw-alias-label-quaternary,#999))}',
    '.dshp-hero-chip>svg{flex:none;width:16px;height:16px}',
    '.dshp-hero-chip>svg:last-child{width:12px;height:12px;opacity:.8}',
    '.dshp-hero-chip-label{min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '.dshp-hero-object{position:relative;display:inline-flex;min-width:0}',
    '.dshp-hero-error-dot{position:absolute;top:-2px;right:-2px;width:14px;height:14px;display:grid;place-items:center;border-radius:var(--vora-radius-full,9999px);corner-shape:round;background:var(--vora-error,#CE2C31);color:var(--vora-stage,#fff);font-size:10px;font-weight:700;line-height:1;pointer-events:none}',
    '.dshp-hero-error-card{position:absolute;left:0;bottom:calc(100% + 8px);z-index:3;box-sizing:border-box;width:max-content;max-width:320px;display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:var(--vora-radius-sm,8px);background:var(--vora-error-soft,#FEEBEC);color:var(--vora-ink,#202020);font-size:12px;line-height:17px;transform-origin:16px 100%;transition:transform .2s var(--vora-ease-enter,ease-out),opacity .2s var(--vora-ease-enter,ease-out)}',
    '.dshp-hero-error-card strong{color:var(--vora-error,#CE2C31);font-weight:500}',
    '.dshp-hero-error-card::after{content:"";position:absolute;left:20px;top:100%;border:5px solid transparent;border-top-color:var(--vora-error-soft,#FEEBEC)}',
    '.dshp-hero-error-card[data-open="false"]{opacity:0;transform:scale(.95);pointer-events:none;transition-duration:.13s;transition-timing-function:ease-in}',
    '@starting-style{.dshp-hero-error-card[data-open="true"]{opacity:0;transform:scale(.9)}}',
    '.dshp-hero-divider{flex:none;width:1px;height:14px;margin:0 4px;background:var(--vora-edge-float,rgba(127,127,127,.24))}',
    '@media(forced-colors:active){.dshp-assistant-app-surface,.dshp-assistant-companion-launcher,[data-dshp-assistant-conversation-companion="true"]{border-color:CanvasText!important;background:Canvas!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}}',
    '@media(max-width:720px){.dshp-assistant-float-rail{--dshp-float-height:34px;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom))}.dshp-assistant-companion-launcher{padding:0 12px}[data-dshp-assistant-conversation-companion="true"]{inset:auto max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))!important;width:auto!important;height:min(72vh,620px)!important;height:min(72dvh,620px)!important;min-width:0!important;min-height:320px!important;border-radius:var(--vora-radius-card,var(--dsw-radius-lg))!important}.dshp-assistant-companion-controls{right:8px}}',
    APP_NAV_CSS,
    PARTNER_CHAT_CSS,
  ].join('\n')
  document.head.appendChild(tag)
}

function removeCss() {
  document.querySelector('style[data-plugin-css="' + CSS_ID + '"]')?.remove()
}

// Hugeicons Stroke Rounded free icons from @hugeicons/core-free-icons@4.2.2 (MIT).
var assistantIconShapes = {
  Chat01Icon: [
    ["path", { d: "M7.5 8.5H16.5M7.5 12.5H13", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
    ["path", { d: "M2 10.5C2 9.72921 2.01346 8.97679 2.03909 8.2503C2.12282 5.87683 2.16469 4.69009 3.13007 3.71745C4.09545 2.74481 5.3157 2.6926 7.7562 2.58819C9.09517 2.5309 10.5209 2.5 12 2.5C13.4791 2.5 14.9048 2.5309 16.2438 2.58819C18.6843 2.6926 19.9046 2.74481 20.8699 3.71745C21.8353 4.69009 21.8772 5.87683 21.9609 8.2503C21.9865 8.97679 22 9.72921 22 10.5C22 11.2708 21.9865 12.0232 21.9609 12.7497C21.8772 15.1232 21.8353 16.3099 20.8699 17.2826C19.9046 18.2552 18.6843 18.3074 16.2437 18.4118C15.5098 18.4432 14.7498 18.4667 13.9693 18.4815C13.2282 18.4955 12.8576 18.5026 12.532 18.6266C12.2064 18.7506 11.9325 18.9855 11.3845 19.4553L9.20503 21.3242C9.07273 21.4376 8.90419 21.5 8.72991 21.5C8.32679 21.5 8 21.1732 8 20.7701V18.4219C7.91842 18.4186 7.83715 18.4153 7.75619 18.4118C5.31569 18.3074 4.09545 18.2552 3.13007 17.2825C2.16469 16.3099 2.12282 15.1232 2.03909 12.7497C2.01346 12.0232 2 11.2708 2 10.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
  ],
  FullScreenIcon: [
    ["path", { d: "M15.5 21C16.8956 21 17.5933 21 18.1611 20.8278C19.4395 20.44 20.44 19.4395 20.8278 18.1611C21 17.5933 21 16.8956 21 15.5M21 8.5C21 7.10444 21 6.40666 20.8278 5.83886C20.44 4.56046 19.4395 3.56004 18.1611 3.17224C17.5933 3 16.8956 3 15.5 3M8.5 21C7.10444 21 6.40666 21 5.83886 20.8278C4.56046 20.44 3.56004 19.4395 3.17224 18.1611C3 17.5933 3 16.8956 3 15.5M3 8.5C3 7.10444 3 6.40666 3.17224 5.83886C3.56004 4.56046 4.56046 3.56004 5.83886 3.17224C6.40666 3 7.10444 3 8.5 3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
  ],
  Cancel01Icon: [
    ["path", { d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
  ],
  NotebookIcon: [
    ["path", { d: "M10 11H13.5M10 7H17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
    ["path", { d: "M13 2H12.5C8.72877 2 6.84314 2 5.67157 3.17158C4.5 4.34315 4.5 6.22877 4.5 10V14C4.5 17.7712 4.5 19.6569 5.67157 20.8284C6.84315 22 8.72876 22 12.5 22H13C16.7712 22 18.6569 22 19.8284 20.8284C21 19.6569 21 17.7712 21 14V10C21 6.22877 21 4.34315 19.8284 3.17157C18.6569 2 16.7712 2 13 2Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
    ["path", { d: "M6 6H3M6 12H3M6 18H3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
  ],
  ArrowDown01Icon: [
    ["path", { d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
  ],
  PlusSignIcon: [
    ["path", { d: "M12 4V20M20 12H4", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
  ],
  GitBranchIcon: [
    ["path", { d: "M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
    ["path", { d: "M5 7L5 17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
    ["circle", { cx: "5", cy: "5", r: "2", stroke: "currentColor", strokeWidth: "1.5", key: "2" }],
    ["circle", { cx: "19", cy: "5", r: "2", stroke: "currentColor", strokeWidth: "1.5", key: "3" }],
    ["circle", { cx: "5", cy: "19", r: "2", stroke: "currentColor", strokeWidth: "1.5", key: "4" }]
  ],
}

function hugeicon(h, shape) {
  return h('svg', { viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', 'aria-hidden': true },
    ...shape.map(function (part) { return h(part[0], part[1]) }))
}

function chevronIcon(h) { return hugeicon(h, assistantIconShapes.ArrowDown01Icon) }
function companionChatIcon(h) { return hugeicon(h, assistantIconShapes.Chat01Icon) }
function companionExpandIcon(h) { return hugeicon(h, assistantIconShapes.FullScreenIcon) }
function companionCloseIcon(h) { return hugeicon(h, assistantIconShapes.Cancel01Icon) }
function organizerDefaultIcon(h) { return hugeicon(h, assistantIconShapes.NotebookIcon) }
function branchIcon(h) { return hugeicon(h, assistantIconShapes.GitBranchIcon) }
function plusIcon(h) { return hugeicon(h, assistantIconShapes.PlusSignIcon) }

function formatRelativeTime(value, now) {
  if (!Number.isFinite(value) || value <= 0) return ''
  var minutes = Math.floor((now - value) / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return minutes + ' 分钟'
  var hours = Math.floor(minutes / 60)
  if (hours < 24) return hours + ' 小时'
  var days = Math.floor(hours / 24)
  if (days < 7) return days + ' 天'
  var date = new Date(value)
  return (date.getMonth() + 1) + '/' + date.getDate()
}

// The sidebar line under a partner's name: its newest words, or what it was sent.
function partnerPreview(partner) {
  var preview = partner.preview
  if (!preview) return partner.description || ''
  var text = plainText(preview.text)
  var prefix = preview.role === 'user' ? '你：' : ''
  return prefix + (text || (preview.images ? '[图片]' : ''))
}

// The host sidebar's own top entries — 新会话 and the global panels (插件, 自动化任务) with their 更多 — drawn as rows of this
// navigation instead, so the top of the sidebar is one list with one 更多 (DESIGN.md §7.1). `startSession` is set while
// the host's 新会话 seat is mounted, which it is only when this page may start sessions; until then (or on a host
// without these seats) the host's own controls stay and nothing is duplicated.
var hostNavSnapshot = { startSession: null, pickDirectory: null, panels: [], activePanelId: null, shortcuts: null }
var hostNavListeners = new Set()
var hostNav = {
  subscribe: function (listener) {
    hostNavListeners.add(listener)
    return function () { hostNavListeners.delete(listener) }
  },
  getSnapshot: function () { return hostNavSnapshot },
  publish: function (next) {
    hostNavSnapshot = Object.assign({}, hostNavSnapshot, next)
    hostNavListeners.forEach(function (listener) { listener() })
  },
}
// Settings · Models, once dsh-vora provides it.
var partnerUi = { openModels: null }
var NO_SHORTCUTS = []
var noShortcuts = { subscribe: function () { return function () {} }, getSnapshot: function () { return NO_SHORTCUTS } }
var PANEL_PREFIX = 'panel:'
// The host's seats this navigation replaces: an emptied 新会话 row and the global panel list that sits right before the
// sidebar section. Both are found by the renderer's slot anchors, never by the host's hashed class names.
var HOST_NAV_CSS = [
  ':has(> [data-slot="sidebar.session.action"]:empty){display:none}',
  'nav:has(+ * [data-slot="sidebar.workspaces"]){display:none}',
].join('\n')

function unwrap(result, operation) {
  if (result && result.ok === true) return result.value
  if (result && result.ok === false) throw Object.assign(new Error(result.error.message || operation + ' failed'), { code: result.error.code })
  throw new Error(operation + ' returned an invalid response')
}

function apply(ctx) {
  if (typeof ctx.inject !== 'function') return
  ctx.provide('assistantApps', assistantApps)
  // Vora's chat as a component another plugin can mount (dsh-call's immersive scene), or
  // null while the partner UI is not running. The component is this plugin's own chat
  // with its own store, so what is typed or shown there is Vora's one conversation.
  var evaChat = { component: null, listeners: new Set() }
  function setEvaChat(component) {
    evaChat.component = component
    evaChat.listeners.forEach(function (listener) { listener() })
  }
  ctx.provide('assistantEvaChat', Object.freeze({
    version: 1,
    subscribe: function (listener) { evaChat.listeners.add(listener); return function () { evaChat.listeners.delete(listener) } },
    getSnapshot: function () { return evaChat.component },
  }))
  // For other plugins (dsh-vora's way to a model 用本机 Codex): `startNew({ engine })` opens the new conversation with
  // its draft on that engine's default model, where the composer, or the way to connect the engine, shows. Rejects
  // while this page may not start one.
  ctx.provide('assistantTasks', Object.freeze({
    version: 1,
    startNew: function (options) {
      var engine = options?.engine ?? null
      if (engine !== null && typeof engine !== 'string') return Promise.reject(new TypeError('engine 必须是引擎 ID'))
      var start = hostNav.getSnapshot().startSession
      if (start === null) return Promise.reject(new Error('现在不能新建对话'))
      start({ workingDir: null, engine: engine })
      return Promise.resolve()
    },
  }))
  // Settings · Models (dsh-vora) is where every model source lives, Codex included; a source that offers nothing opens it.
  ctx.inject(['voraSettings'], function (scope) {
    scope.effect(function () {
      partnerUi.openModels = function () { scope.voraSettings.open('models') }
      return function () { partnerUi.openModels = null }
    }, 'dsh-assistant: models settings')
  })
  // The host's shortcut catalog, for the 新对话 keycap; a host without shortcuts shows none.
  ctx.inject(['shortcuts'], function (scope) {
    scope.effect(function () {
      hostNav.publish({ shortcuts: scope.shortcuts.catalog })
      return function () { hostNav.publish({ shortcuts: null }) }
    }, 'dsh-assistant: shortcut catalog')
  })
  ctx.inject(['slots', 'layout', 'uiWorkspace'], function (scope) {
    function panelEntries() {
      var entries = typeof scope.slots.entriesOfSlot === 'function' ? scope.slots.entriesOfSlot('sidebar.panellist') : []
      return entries.map(function (entry) {
        var options = entry.options || entry
        var label = typeof options.label === 'function' ? options.label() : options.label
        var component = entry.component
        return {
          id: PANEL_PREFIX + options.id,
          panelId: options.id,
          label: typeof label === 'string' && label.trim() !== '' ? label.trim() : options.id,
          order: Number.isFinite(options.order) ? options.order : 0,
          placement: 'top',
          icon: function (create) {
            var injected = typeof options.inject === 'function' ? options.inject() : {}
            return create(component, Object.assign({}, injected, { size: 16, active: false }))
          },
        }
      }).sort(function (left, right) { return left.order - right.order })
    }
    function syncPanels() { hostNav.publish({ panels: panelEntries() }) }
    function syncActivePanel() { hostNav.publish({ activePanelId: scope.layout.panelInfo?.getSnapshot?.().activePanelId ?? null }) }
    // The new conversation is a task's draft: `target` says where it works and on which engine it starts, the
    // default (a dialogue on the default engine) when absent.
    function startSession(target) {
      assistantApps.close({ restoreFocus: false })
      emit({ newTask: { workingDir: target?.workingDir ?? null, engine: target?.engine ?? null, request: state.newTask.request + 1 } })
      scope.uiWorkspace.startSession()
    }
    // The host's folder chooser; null when it chose nothing.
    function pickDirectory() { return scope.uiWorkspace.pickDirectory() }
    // Mounted by the host only where 新会话 would be: it marks that sessions may be started and leaves the seat empty.
    function NewSessionSeat() {
      react.useEffect(function () {
        hostNav.publish({ startSession: startSession, pickDirectory: pickDirectory })
        return function () { hostNav.publish({ startSession: null, pickDirectory: null }) }
      }, [])
      return null
    }
    scope.effect(function () {
      var style = document.createElement('style')
      style.dataset.plugin = '@dsh-plugins/dsh-assistant'
      style.textContent = HOST_NAV_CSS
      document.head.appendChild(style)
      var stopPanels = scope.slots.subscribe('sidebar.panellist', syncPanels)
      var stopActive = scope.layout.panelInfo?.subscribe?.(syncActivePanel)
      syncPanels()
      syncActivePanel()
      return function () {
        style.remove()
        stopPanels()
        stopActive?.()
        hostNav.publish({ startSession: null, pickDirectory: null, panels: [], activePanelId: null })
      }
    }, 'dsh-assistant: host navigation')
    // The outermost layer of the 新会话 seat (lowest order), so no other layer adds controls beside an empty row.
    scope.slots.inject('sidebar.session.action', function () {
      return scope.slots.register({ name: 'sidebar.session.action', id: 'dsh-assistant-new-chat', order: -1000 }, NewSessionSeat)
    })
  })
  ctx.inject(['connection', 'workspaces', 'slots', 'layout'], (scope) => {
    var connection = scope.connection
    var workspaces = scope.workspaces
    var h = react.createElement
    var useEffect = react.useEffect
    var useLayoutEffect = react.useLayoutEffect
    var useRef = react.useRef
    var useState = react.useState
    var useSyncExternalStore = react.useSyncExternalStore
    ensureCss()

    function call(endpoint, payload, signal) {
      return connection.rpc.call(CHANNEL, endpoint, payload, signal).then(function (result) {
        return unwrap(result, endpoint)
      })
    }

    // Vora lists the partner store, never the preset roster. Engine sessions of every partner are hidden from the
    // official tree: a partner's DSH Session is its engine handle, not a conversation of its own (KB-119).
    function loadPartners() {
      return call('partners/list', {})
        .then(function (value) {
          emit({
            partners: Array.isArray(value.partners) ? value.partners : [],
            hiddenPartners: Array.isArray(value.hidden) ? value.hidden : [],
            partnersPhase: 'ready',
            partnersError: '',
          })
          return value
        })
        .catch(function (error) {
          emit({ partnersError: error.message || String(error) })
          throw error
        })
    }

    // A task started from the new conversation is listed by the Host only once its first message is stored; until
    // then a list read in between would drop the task just opened, so it is kept in.
    var startingTask = null
    function loadTasks() {
      return call('tasks/list', {})
        .then(function (value) {
          var tasks = Array.isArray(value.tasks) ? value.tasks : []
          if (startingTask !== null && !tasks.some(function (row) { return row.id === startingTask.id })) tasks = [startingTask].concat(tasks)
          emit({ tasks: tasks, tasksPhase: 'ready', tasksError: '' })
          return value
        })
        .catch(function (error) {
          emit({ tasksError: error.message || String(error) })
          throw error
        })
    }

    function loadChats() {
      return Promise.all([loadPartners(), loadTasks()])
    }

    // Chat events and the window coming back refresh the sidebar at once; a slow poll covers chats nobody watches.
    var partnerRefresh = null
    function schedulePartnerRefresh() {
      if (partnerRefresh !== null) return
      partnerRefresh = setTimeout(function () {
        partnerRefresh = null
        loadChats().catch(function () {})
      }, 400)
    }
    var partnerPoll = setInterval(function () {
      if (document.visibilityState !== 'hidden') loadChats().catch(function () {})
    }, 15000)
    var chatStore = createChatStore({ call: call, onActivity: schedulePartnerRefresh })
    var avatarCache = createAvatarCache(function (partnerId) { return call('partners/avatar', { partnerId: partnerId }) })

    var confirmedNavigation = state.navigation
    var navigationRequest = 0

    function loadNavigation() {
      return call('navigation/get', {}).then(function (value) {
        confirmedNavigation = value
        emit({ navigation: value })
        return value
      })
    }

    // The toggle applies at once; the Host file only remembers it. The Host writes in order and every write carries
    // the whole state, so only the newest write decides what is shown: success clears an earlier failure, failure
    // falls back to the last saved state. Older outcomes are already covered by the newest write.
    function saveNavigation(next) {
      var request = ++navigationRequest
      emit({ navigation: next })
      return call('navigation/set', { collapsed: next.collapsed, apps: next.apps })
        .then(function (value) {
          confirmedNavigation = value
          if (request === navigationRequest) emit({ navigationError: '' })
        })
        .catch(function (error) {
          if (request === navigationRequest) emit({ navigation: confirmedNavigation, navigationError: error.message || String(error) })
        })
    }

    function setGroupCollapsed(group, collapsed) {
      var folded = Object.assign({}, state.navigation.collapsed)
      folded[group] = collapsed
      return saveNavigation(Object.assign({}, state.navigation, { collapsed: folded }))
    }

    function setAppNavigation(apps) {
      return saveNavigation(Object.assign({}, state.navigation, { apps: apps }))
    }

    function loadHiEva() {
      return Promise.all([
        loadPartners().catch(function () {}),
        loadTasks().catch(function () {}),
        // A navigation that cannot be read stays at its defaults.
        loadNavigation().catch(function () {}),
      ])
    }

    // A partner's chat is this plugin's own main panel; opening a DSH session elsewhere returns the layout to the
    // conversation, which closes it.
    function openPartner(partner) {
      emit({ activePartnerId: partner.id, activeTaskId: null, error: '' })
      assistantApps.close({ restoreFocus: false })
      scope.layout.selectPanel(PARTNER_PANEL)
    }

    function openTask(sessionId) {
      emit({ activeTaskId: sessionId, error: '' })
      assistantApps.close({ restoreFocus: false })
      scope.layout.selectPanel(PARTNER_PANEL)
    }

    function projectLabel(project) {
      return project.title || project.path.split('/').pop() || project.path
    }

    // A new partner is named in a dialog over the partner panel.
    function createPartner() {
      emit({ creatingPartner: true, activeTaskId: null, error: '' })
      assistantApps.close({ restoreFocus: false })
      scope.layout.selectPanel(PARTNER_PANEL)
    }

    // Vora may be hidden from the roster (as Cindy can be); she still hosts the product pages.
    function evaOf(partners) {
      return partners.find(function (partner) { return partner.kind === 'default' }) ?? null
    }

    // A product page opens over Vora's chat, as it did over the Main before: its
    // companion is her main task and closing the page leaves her chat in view.
    function openAssistantApp(entry, event) {
      var eva = evaOf(state.partners.concat(state.hiddenPartners))
      emit(eva ? { activePartnerId: eva.id, activeTaskId: null, error: '' } : { activeTaskId: null, error: '' })
      assistantApps.open(entry.id, { trigger: event.currentTarget })
      scope.layout.selectPanel(PARTNER_PANEL)
    }

    // A host panel (插件, 自动化任务) replaces whatever the main area shows, a product page included.
    // An action entry leaves the main area as it is and opens its own surface.
    function openNavEntry(entry, event) {
      if (entry.select) return entry.select({ trigger: event.currentTarget })
      if (entry.panelId === undefined) return openAssistantApp(entry, event)
      assistantApps.close({ restoreFocus: false })
      scope.layout.selectPanel(entry.panelId)
    }

    // One list for the top of the sidebar: the host's panels first, then the products.
    function navEntries(apps, host) { return host.panels.concat(apps.entries) }

    // An open product page wins; otherwise the host panel in the main area, unless it is this plugin's own.
    function navActiveId(apps, host) {
      if (apps.activeId !== null) return apps.activeId
      return host.activePanelId !== null && host.activePanelId !== PARTNER_PANEL ? PANEL_PREFIX + host.activePanelId : null
    }

    function prefersReducedMotion() {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }

    function motionToken(element, name) {
      return getComputedStyle(element).getPropertyValue(name).trim()
    }

    // The expanded view hangs from the group header: it drops out from under it while the body grows and retracts
    // into it while the body shrinks, translating by the height delta so its bottom edge rides the body's clip edge.
    // The collapsed view only fades, out before the drop and in after the retract.
    function animateGroup(body, from, expanded) {
      var to = body.offsetHeight
      if (from === to) return
      var expandedView = body.querySelector('.dshp-assistant-group-expanded')
      var collapsedView = body.querySelector('.dshp-assistant-group-collapsed')
      var base = parseFloat(motionToken(body, '--dshp-motion-base'))
      var fast = parseFloat(motionToken(body, '--dshp-motion-fast'))
      // Both views stay where they are and cross-fade while the body's height follows: the first avatar sits on the
      // same spot in both, so it holds still and only what differs fades. Sliding a view by the height difference
      // showed the list's lower rows over the avatars for the first frames.
      var held = { visibility: 'visible', height: 'auto' }
      var leaving = expanded ? collapsedView : expandedView
      var entering = expanded ? expandedView : collapsedView
      body.animate([{ height: from + 'px' }, { height: to + 'px' }], { duration: base, easing: motionToken(body, '--dshp-ease-out') })
      leaving.animate([Object.assign({ opacity: 1 }, held), Object.assign({ opacity: 0 }, held)], { duration: fast, easing: motionToken(body, '--dshp-ease-in') })
      entering.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fast, easing: motionToken(body, '--dshp-ease-out') })
    }

    function NavGroup(props) {
      var body = useRef(null)
      var startHeight = useRef(null)
      var bodyId = 'dshp-assistant-group-' + props.id
      var expanded = !props.collapsed

      useLayoutEffect(function () {
        var from = startHeight.current
        startHeight.current = null
        if (from === null || body.current === null || prefersReducedMotion()) return
        animateGroup(body.current, from, expanded)
      }, [expanded])

      function toggle() {
        startHeight.current = body.current.offsetHeight
        setGroupCollapsed(props.id, expanded)
      }

      // The task just opened (`reveal`, while it is one of this group's) is shown: a folded group opens to it.
      useEffect(function () {
        if (props.reveal == null || expanded) return
        startHeight.current = body.current.offsetHeight
        setGroupCollapsed(props.id, false)
      }, [props.reveal])

      return h(
        'section',
        { className: 'dshp-assistant-group', 'data-dshp-assistant-group': props.id, 'data-expanded': String(expanded), 'aria-label': props.title },
        h(
          'div',
          { className: 'dshp-assistant-group-head' },
          h('button', { type: 'button', className: 'dshp-assistant-group-toggle', 'aria-expanded': expanded, 'aria-controls': bodyId, onClick: toggle }, h('span', null, props.title), chevronIcon(h)),
          props.action ?? null,
        ),
        props.notice,
        h(
          'div',
          { ref: body, id: bodyId, className: 'dshp-assistant-group-body' },
          h(
            'div',
            { className: 'dshp-assistant-group-swap' },
            h('div', { className: 'dshp-assistant-group-expanded' }, props.expandedView),
            h('div', { className: 'dshp-assistant-group-collapsed' }, props.renderCollapsed(toggle)),
          ),
        ),
      )
    }

    function withTooltip(label, child, disabled) {
      return h(primitives.Tooltip, { label: label, delayMs: 500, disabled: disabled === true }, child)
    }

    function PartnerRow(props) {
      var partner = props.partner
      return h(
        'button',
        {
          type: 'button',
          className: 'dshp-assistant-partner',
          'data-dshp-assistant-partner': partner.id,
          'data-active': props.active,
          'data-hidden': partner.hidden ? 'true' : undefined,
          'aria-current': props.active ? 'page' : undefined,
          onClick: function () { openPartner(partner) },
        },
        h(PartnerAvatar, { partner: partner }),
        h(
          'span',
          { className: 'dshp-assistant-partner-main' },
          h(
            'span',
            { className: 'dshp-assistant-partner-line' },
            h('span', { className: 'dshp-assistant-partner-name' }, partner.name),
            partner.running
              ? h('span', { className: 'dshp-assistant-loading-grid dshp-assistant-partner-time', role: 'img', 'aria-label': '正在回复' }, Array.from({ length: 9 }, function (_, index) { return h('i', { key: index }) }))
              : h('span', { className: 'dshp-assistant-partner-time' }, partner.status === 'paused' ? '已暂停' : formatRelativeTime(partner.updatedAt, Date.now())),
          ),
          h(
            'span',
            { className: 'dshp-assistant-partner-line' },
            h('span', { className: 'dshp-assistant-partner-preview' }, partnerPreview(partner)),
          ),
        ),
      )
    }

    var AVATAR_SLOT = 36
    var AVATAR_GAP = 8

    function PartnerAvatarButton(props) {
      var partner = props.partner
      return withTooltip(partner.name, h(
        'button',
        {
          type: 'button',
          className: 'dshp-assistant-avatar-button',
          'data-dshp-assistant-partner': partner.id,
          'data-active': props.active,
          'aria-current': props.active ? 'page' : undefined,
          'aria-label': partner.name,
          onClick: function () { openPartner(partner) },
        },
        h(PartnerAvatar, { partner: partner }),
      ))
    }

    function PartnerAvatarRow(props) {
      var row = useRef(null)
      var _slots = useState(props.partners.length)
      var slots = _slots[0]
      var setSlots = _slots[1]
      useLayoutEffect(function () {
        var element = row.current
        function measure() { setSlots(Math.max(1, Math.floor((element.clientWidth + AVATAR_GAP) / (AVATAR_SLOT + AVATAR_GAP)))) }
        measure()
        var observer = new ResizeObserver(measure)
        observer.observe(element)
        return function () { observer.disconnect() }
      }, [])
      var overflow = props.partners.length > slots
      var visible = overflow ? props.partners.slice(0, slots - 1) : props.partners
      return h(
        'div',
        { ref: row, className: 'dshp-assistant-avatar-row' },
        visible.map(function (partner) {
          return h(react.Fragment, { key: partner.id }, h(PartnerAvatarButton, { partner: partner, active: props.isActive(partner) }))
        }),
        overflow
          ? withTooltip('展开全部伙伴', h('button', {
              type: 'button',
              className: 'dshp-assistant-avatar-more',
              'aria-label': '还有 ' + String(props.partners.length - visible.length) + ' 个伙伴，展开全部',
              onClick: props.onExpand,
            }, '+' + String(props.partners.length - visible.length)))
          : null,
      )
    }

    // Hidden partners stay reachable under the roster, folded by default.
    function HiddenPartners(props) {
      var _open = useState(false)
      var open = _open[0] || props.partners.some(props.isActive)
      var setOpen = _open[1]
      if (props.partners.length === 0) return null
      return h(
        react.Fragment,
        null,
        h('button', {
          type: 'button',
          className: 'dshp-assistant-hidden-toggle',
          'aria-expanded': open,
          'aria-controls': 'dshp-assistant-hidden-partners',
          onClick: function () { setOpen(!open) },
        }, h('span', null, '已隐藏'), h('span', { className: 'dshp-assistant-hidden-count' }, String(props.partners.length)), chevronIcon(h)),
        open
          ? h('div', { id: 'dshp-assistant-hidden-partners', className: 'dshp-assistant-partner-list' }, props.partners.map(function (partner) {
              return h(PartnerRow, { key: partner.id, partner: partner, active: props.isActive(partner) })
            }))
          : null,
      )
    }

    function PartnerGroup(props) {
      var error = props.assistant.error || props.assistant.navigationError || props.assistant.partnersError
      return h(NavGroup, {
        id: 'partners',
        title: '伙伴',
        collapsed: props.assistant.navigation.collapsed.partners,
        notice: error ? h('div', { className: 'dshp-assistant-error', role: 'alert' }, error) : null,
        action: withTooltip('新建伙伴', h('button', { type: 'button', className: 'dshp-assistant-group-action', 'aria-label': '新建伙伴', onClick: createPartner }, plusIcon(h))),
        expandedView: h(
          'div',
          { className: 'dshp-assistant-partner-list' },
          props.partners.length === 0 && props.assistant.partnersPhase === 'ready'
            ? h('p', { className: 'dshp-assistant-partner-empty' }, '还没有伙伴')
            : props.partners.map(function (partner) {
                return h(PartnerRow, { key: partner.id, partner: partner, active: props.isActive(partner) })
              }),
          h(HiddenPartners, { partners: props.assistant.hiddenPartners, isActive: props.isActive }),
        ),
        renderCollapsed: function (expand) {
          return h(PartnerAvatarRow, { partners: props.partners, isActive: props.isActive, onExpand: expand })
        },
      })
    }

    // One task in the sidebar: its title, and its time, or the working lamp while it replies.
    function TaskRow(props) {
      var task = props.task
      return h(
        'button',
        {
          type: 'button',
          className: 'dshp-assistant-task',
          'data-dshp-assistant-task': task.id,
          'data-nested': props.nested ? 'true' : undefined,
          'data-active': props.active,
          'aria-current': props.active ? 'page' : undefined,
          onClick: function () { openTask(task.id) },
        },
        h('span', { className: 'dshp-assistant-task-title' }, task.title || UNTITLED_TASK),
        task.running
          ? h('span', { className: 'dshp-assistant-loading-grid dshp-assistant-task-time', role: 'img', 'aria-label': '正在回复' }, Array.from({ length: 9 }, function (_, index) { return h('i', { key: index }) }))
          : h('span', { className: 'dshp-assistant-task-time' }, formatRelativeTime(task.updatedAt, Date.now())),
      )
    }

    function useProjects() {
      var list = useSyncExternalStore(
        function (listener) { return workspaces.list.subscribe(listener) },
        function () { return workspaces.list.getSnapshot() },
        function () { return workspaces.list.getSnapshot() },
      )
      return (list.items || []).filter(function (item) { return typeof item.path === 'string' })
    }

    // A folder joins the host's project list the way the host's own 添加项目 does (partners-plan §4.3: the projects
    // are the host's workspaces). Null when the chooser was cancelled. The chooser is the host's, published where
    // uiWorkspace is injected (this scope does not declare it, and an undeclared service is not handed over).
    function addFolder() {
      return hostNav.getSnapshot().pickDirectory().then(function (path) {
        return path === null ? null : workspaces.create({ path: path }).then(function (workspace) { return workspace.path })
      })
    }

    function startTask(target) {
      var start = hostNav.getSnapshot().startSession
      if (start !== null) start(target)
    }

    // The open task is gone (deleted here or elsewhere): the new conversation takes its place, as 新对话 would open it.
    function leaveTask() {
      emit({ activeTaskId: null })
      startTask({ workingDir: null })
    }

    // A project and its tasks: the row folds them, its 新建任务 starts one in this folder.
    function ProjectRow(props) {
      var project = props.project
      var host = useSyncExternalStore(hostNav.subscribe, hostNav.getSnapshot, hostNav.getSnapshot)
      var label = projectLabel(project)
      var listId = 'dshp-assistant-project-' + project.path.replace(/[^A-Za-z0-9_-]/g, '_')
      return h(
        'div',
        { className: 'dshp-assistant-project', 'data-dshp-assistant-project': project.path },
        h(
          'div',
          { className: 'dshp-assistant-project-head' },
          h('button', {
            type: 'button',
            className: 'dshp-assistant-project-toggle',
            'aria-expanded': props.tasks.length === 0 ? undefined : !props.folded,
            'aria-controls': props.tasks.length === 0 ? undefined : listId,
            onClick: props.onToggle,
          }, h(HugeiconsIcon, { icon: Folder01Icon, size: 16, 'aria-hidden': true }), h('span', { className: 'dshp-assistant-project-name' }, label)),
          host.startSession === null
            ? null
            : withTooltip('在 ' + label + ' 里新建任务', h('button', { type: 'button', className: 'dshp-assistant-group-action dshp-assistant-project-add', 'aria-label': '在 ' + label + ' 里新建任务', onClick: function () { startTask({ workingDir: project.path }) } }, plusIcon(h))),
        ),
        props.folded || props.tasks.length === 0
          ? null
          : h('div', { id: listId, className: 'dshp-assistant-task-list' }, props.tasks.map(function (task) {
              return h(TaskRow, { key: task.id, task: task, nested: true, active: props.isActive(task.id) })
            })),
      )
    }

    // 项目: the host's registered folders with the tasks in each, then folders of tasks whose project is no longer
    // registered. 添加文件夹 registers one and starts a task in it.
    function ProjectsGroup(props) {
      var assistant = props.assistant
      var projects = useProjects()
      var _folded = useState(function () { return new Set() })
      var folded = _folded[0]
      var setFolded = _folded[1]
      var _failure = useState('')
      var failure = _failure[0]
      var setFailure = _failure[1]
      var host = useSyncExternalStore(hostNav.subscribe, hostNav.getSnapshot, hostNav.getSnapshot)
      var tasks = assistant.tasks.filter(function (task) { return task.kind === 'project' && task.project })
      var known = new Set(projects.map(function (project) { return project.path }))
      var gone = []
      tasks.forEach(function (task) {
        if (known.has(task.project.path)) return
        known.add(task.project.path)
        gone.push({ path: task.project.path, title: task.project.name })
      })
      function toggle(path) {
        var next = new Set(folded)
        if (next.has(path)) next.delete(path)
        else next.add(path)
        setFolded(next)
      }
      function add() {
        setFailure('')
        addFolder().then(
          function (path) { if (path !== null) startTask({ workingDir: path }) },
          function (error) { setFailure('没能添加文件夹：' + (error.message || String(error))) },
        )
      }
      var error = failure || assistant.tasksError
      var rows = projects.concat(gone)
      var opened = tasks.find(function (task) { return task.id === assistant.activeTaskId }) ?? null
      var openedPath = opened === null ? null : opened.project.path
      // The task just opened shows under its project, whether it is a new one or picked elsewhere.
      useEffect(function () {
        if (openedPath === null) return
        setFolded(function (current) {
          if (!current.has(openedPath)) return current
          var next = new Set(current)
          next.delete(openedPath)
          return next
        })
      }, [assistant.activeTaskId, openedPath])
      return h(NavGroup, {
        id: 'projects',
        title: '项目',
        collapsed: assistant.navigation.collapsed.projects,
        reveal: opened === null ? null : opened.id,
        notice: error ? h('div', { className: 'dshp-assistant-error', role: 'alert' }, error) : null,
        action: host.pickDirectory && host.startSession !== null
          ? withTooltip('添加文件夹', h('button', { type: 'button', className: 'dshp-assistant-group-action', 'aria-label': '添加文件夹', onClick: add }, h(HugeiconsIcon, { icon: FolderAddIcon, size: 14, 'aria-hidden': true })))
          : null,
        expandedView: h(
          'div',
          { className: 'dshp-assistant-task-list' },
          rows.length === 0
            ? h('p', { className: 'dshp-assistant-partner-empty' }, '还没有项目')
            : rows.map(function (project) {
                return h(ProjectRow, {
                  key: project.path,
                  project: project,
                  tasks: tasks.filter(function (task) { return task.project.path === project.path }),
                  folded: folded.has(project.path),
                  onToggle: function () { toggle(project.path) },
                  isActive: props.isActive,
                })
              }),
        ),
        renderCollapsed: function () { return null },
      })
    }

    // 对话: tasks with no project folder, newest first.
    function DialoguesGroup(props) {
      var assistant = props.assistant
      var host = useSyncExternalStore(hostNav.subscribe, hostNav.getSnapshot, hostNav.getSnapshot)
      var dialogues = assistant.tasks.filter(function (task) { return task.kind === 'dialogue' })
      if (dialogues.length === 0 && assistant.tasksPhase === 'loading') return null
      return h(NavGroup, {
        id: 'dialogues',
        title: '对话',
        collapsed: assistant.navigation.collapsed.dialogues,
        reveal: dialogues.some(function (task) { return task.id === assistant.activeTaskId }) ? assistant.activeTaskId : null,
        notice: null,
        action: host.startSession === null
          ? null
          : withTooltip('新对话', h('button', { type: 'button', className: 'dshp-assistant-group-action', 'aria-label': '新对话', onClick: function () { startTask({ workingDir: null }) } }, plusIcon(h))),
        expandedView: h(
          'div',
          { className: 'dshp-assistant-task-list' },
          dialogues.length === 0
            ? h('p', { className: 'dshp-assistant-partner-empty' }, '还没有对话')
            : dialogues.map(function (task) {
                return h(TaskRow, { key: task.id, task: task, active: props.isActive(task.id) })
              }),
        ),
        renderCollapsed: function () { return null },
      })
    }

    // The 56px rail: the placed products, 更多, then Vora; other partners are picked from the expanded sidebar.
    function RailNavigation(props) {
      return h(
        'nav',
        { className: 'dshp-assistant-rail', 'aria-label': '导航' },
        h(AppRail, { entries: navEntries(props.apps, props.host), saved: props.saved, activeId: navActiveId(props.apps, props.host), onOpen: openNavEntry, onNewChat: props.host.startSession === null ? null : function () { startTask(null) }, defaultIcon: organizerDefaultIcon, withTooltip: withTooltip }),
        props.eva ? h('span', { className: 'dshp-assistant-rail-divider', 'aria-hidden': true }) : null,
        props.eva ? h(PartnerAvatarButton, { partner: props.eva, active: props.evaActive }) : null,
      )
    }

    function AssistantNavigation(props) {
      var assistant = useSyncExternalStore(subscribe, snapshot, snapshot)
      var apps = useSyncExternalStore(assistantApps.subscribe, assistantApps.getSnapshot, assistantApps.getSnapshot)
      var host = useSyncExternalStore(hostNav.subscribe, hostNav.getSnapshot, hostNav.getSnapshot)
      var shortcutRows = useSyncExternalStore(host.shortcuts?.subscribe ?? noShortcuts.subscribe, host.shortcuts?.getSnapshot ?? noShortcuts.getSnapshot)
      var newChatKeys = shortcutRows.find(function (row) { return row.id === 'session.new' })?.keys
      var _customizing = useState(false)
      var customizing = _customizing[0] && props.wide
      var setCustomizing = _customizing[1]
      var partners = assistant.partners
      var eva = evaOf(partners)
      var savedApps = assistant.navigation.apps
      // 新对话, the host's panels and the products come first, as Cindy's sidebar does; the partners follow as their own group.
      var entries = navEntries(apps, host)
      var products = entries.length === 0 && host.startSession === null
        ? null
        : customizing
          ? h(NavCustomize, {
              entries: entries,
              saved: savedApps,
              defaultIcon: organizerDefaultIcon,
              onCancel: function () { setCustomizing(false) },
              onSave: function (next) { setCustomizing(false); setAppNavigation(next) },
            })
          : h(AppRows, { entries: entries, saved: savedApps, activeId: navActiveId(apps, host), onOpen: openNavEntry, onNewChat: host.startSession === null ? null : function () { startTask(null) }, newChatKeys: newChatKeys, defaultIcon: organizerDefaultIcon, onCustomize: function () { setCustomizing(true) } })
      var navigation = props.wide
        ? h(
            react.Fragment,
            null,
            products,
            h(PartnerGroup, { partners: partners, assistant: assistant, isActive: isPartnerActive }),
            h(ProjectsGroup, { assistant: assistant, isActive: isTaskActive }),
            h(DialoguesGroup, { assistant: assistant, isActive: isTaskActive }),
          )
        : h(RailNavigation, { eva: eva, apps: apps, host: host, saved: savedApps, evaActive: eva !== null && isPartnerActive(eva) })

      // A product page covers the chat, so no partner reads as open while one is shown.
      function isPartnerActive(partner) {
        return assistant.partnerPanelOpen && apps.activeId === null && assistant.activeTaskId === null && assistant.activePartnerId === partner.id
      }

      function isTaskActive(sessionId) {
        return assistant.partnerPanelOpen && apps.activeId === null && assistant.activeTaskId === sessionId
      }

      return h(AvatarCache.Provider, { value: avatarCache }, h(
        'div',
        { className: 'dshp-assistant-browser', 'data-dshp-assistant-browser': true, 'data-wide': props.wide ? 'true' : 'false' },
        h(
          'div',
          { className: 'dshp-assistant-nav', 'data-wide': props.wide ? 'true' : 'false' },
          h('div', { className: 'dshp-assistant-nav-chrome' }, navigation),
        ),
      ))
    }

    // The open product page over Vora's chat. Pages that offer a companion get
    // Vora's chat in a floating window: her main task, so what is said there
    // lands in her timeline and her product tools answer (A-110). The window
    // keeps the chat mounted while it is collapsed only as long as the page is open.
    // The band's segmented view tabs slide their selected block (DESIGN.md §7.2): the block is the tab row's ::before,
    // clipped to the current tab, so the host only keeps the tab's place in custom properties on the row. The first
    // placement of a shown row lands in place; later changes slide. A hidden row (an inactive product) forgets its
    // place, so showing it again does not slide from a stale one.
    var BAND_CURRENT_TAB = '[aria-selected="true"],[aria-current="page"],[aria-checked="true"]'
    function trackBandTabs(root) {
      var rows = new Set()
      var frame = 0
      var resize = new ResizeObserver(schedule)
      var mutation = new MutationObserver(schedule)
      function place(row) {
        var current = Array.prototype.find.call(row.children, function (tab) { return tab.matches(BAND_CURRENT_TAB) })
        if (current === undefined || row.offsetWidth === 0) {
          row.removeAttribute('data-dshp-band-current')
          return
        }
        row.style.setProperty('--dshp-band-track', row.scrollWidth + 'px')
        row.style.setProperty('--dshp-band-thumb-x', current.offsetLeft + 'px')
        row.style.setProperty('--dshp-band-thumb-w', current.offsetWidth + 'px')
        if (!row.hasAttribute('data-dshp-band-current')) {
          row.setAttribute('data-dshp-band-current', 'placed')
          requestAnimationFrame(function () { if (row.hasAttribute('data-dshp-band-current')) row.setAttribute('data-dshp-band-current', 'sliding') })
        }
      }
      function update() {
        frame = 0
        rows.forEach(function (row) {
          if (row.isConnected) return
          resize.unobserve(row)
          rows.delete(row)
        })
        root.querySelectorAll('[data-vora-band-tabs]').forEach(function (row) {
          if (!rows.has(row)) {
            rows.add(row)
            resize.observe(row)
          }
          place(row)
        })
      }
      function schedule() {
        if (frame === 0) frame = requestAnimationFrame(update)
      }
      // Watching the row's attributes as well would feed back on the custom properties written here.
      mutation.observe(root, { subtree: true, childList: true, attributeFilter: ['aria-selected', 'aria-current', 'aria-checked', 'hidden'] })
      update()
      return function () {
        cancelAnimationFrame(frame)
        resize.disconnect()
        mutation.disconnect()
      }
    }

    function AppStage(props) {
      var apps = props.apps
      var eva = props.eva
      var hostRef = useRef(null)
      var companionLauncherRef = useRef(null)
      var companionRef = useRef(null)
      var previousCompanionExpandedRef = useRef(false)
      var companionExpandedState = useState(false)
      var companionExpanded = companionExpandedState[0]
      // Each page gets its own element in the floating corner to portal its floats into; only the active page's shows.
      var floatSlotsState = useState({})
      var floatSlots = floatSlotsState[0]
      var floatSlotRefs = useRef(new Map())
      function floatSlotRef(id) {
        if (!floatSlotRefs.current.has(id)) {
          floatSlotRefs.current.set(id, function (node) {
            floatSlotsState[1](function (current) { return current[id] === node ? current : Object.assign({}, current, { [id]: node }) })
          })
        }
        return floatSlotRefs.current.get(id)
      }
      var activeEntry = apps.entries.find(function (entry) { return entry.id === apps.activeId })
      var offersCompanion = activeEntry?.companionConversation === true && eva !== null
      var showCompanion = offersCompanion && companionExpanded
      function readEvaChat() { return eva ? chatStore.get(eva.id) : null }
      var evaChat = useSyncExternalStore(chatStore.subscribe, readEvaChat, readEvaChat)
      var evaRunning = evaChat?.running === true

      // The launcher shows Vora working even while her chat is not on screen.
      useEffect(function () {
        if (!offersCompanion) return undefined
        return chatStore.watch(eva.id)
      }, [offersCompanion, eva?.id])

      useEffect(function () {
        companionExpandedState[1](false)
      }, [apps.activeId])

      useEffect(function () {
        return hostRef.current === null ? undefined : trackBandTabs(hostRef.current)
      }, [])

      useEffect(function () {
        function onKeyDown(event) {
          if (event.key !== 'Escape' || event.defaultPrevented) return
          // A dialog or menu inside the page or the chat closes on its own Esc.
          if (event.target instanceof Element && event.target.closest('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]')) return
          if (showCompanion) companionExpandedState[1](false)
          else assistantApps.close()
        }
        window.addEventListener('keydown', onKeyDown)
        return function () {
          window.removeEventListener('keydown', onKeyDown)
        }
      }, [showCompanion])

      useEffect(function () {
        var frame = requestAnimationFrame(function () {
          var surface = hostRef.current?.querySelector('[data-assistant-app-active="true"]')
          var target = surface?.querySelector('[data-app-autofocus],input,textarea,select,button,[tabindex]:not([tabindex="-1"])')
          target?.focus()
        })
        return function () {
          cancelAnimationFrame(frame)
        }
      }, [apps.activeId])

      useEffect(function () {
        if (!offersCompanion) {
          previousCompanionExpandedRef.current = false
          return undefined
        }
        var wasExpanded = previousCompanionExpandedRef.current
        previousCompanionExpandedRef.current = showCompanion
        if (wasExpanded === showCompanion) return undefined
        // An opened companion is for talking: the composer takes focus, not a control whose tooltip would pop up.
        var frame = requestAnimationFrame(function () {
          if (showCompanion) companionRef.current?.querySelector('.pc-input')?.focus()
          else companionLauncherRef.current?.focus()
        })
        return function () { cancelAnimationFrame(frame) }
      }, [offersCompanion, showCompanion])

      // Full screen is Vora's own chat: the page closes over it.
      function openEvaChat() {
        assistantApps.close({ restoreFocus: false })
        requestAnimationFrame(function () {
          document.querySelector('.dshp-partner-panel .pc-input')?.focus()
        })
      }

      var companionControls = showCompanion
        ? h(
              'div',
              { className: 'dshp-assistant-companion-controls', role: 'toolbar', 'aria-label': '小窗操作' },
              h(Hint, { label: '全屏' }, h(
                'button',
                {
                  type: 'button',
                  className: 'dshp-assistant-companion-action',
                  'aria-label': '全屏打开与 ' + eva.name + ' 的对话',
                  onClick: openEvaChat,
                },
                companionExpandIcon(h),
              )),
              h(Hint, { label: '收起' }, h(
                'button',
                {
                  type: 'button',
                  className: 'dshp-assistant-companion-action',
                  'aria-label': '收起小窗',
                  onClick: function () { companionExpandedState[1](false) },
                },
                companionCloseIcon(h),
              )),
            )
        : null

      return h(
        'div',
        {
          ref: hostRef,
          className: 'dshp-assistant-app-host',
          'data-dshp-assistant-app-host': true,
          'data-assistant-app-open': 'true',
        },
        showCompanion
          ? h('div', { ref: companionRef, className: 'dshp-assistant-conversation', 'data-dshp-assistant-conversation-companion': 'true' },
              h(PartnerChat, { store: chatStore, chatId: eva.id, partner: eva, settings: props.settings }),
              companionControls)
          : null,
        // The open companion covers the corner, so the whole rail steps aside while it is up.
        h('div', { className: 'dshp-assistant-float-rail', hidden: showCompanion || undefined },
          apps.entries.filter(function (entry) { return entry.component !== null }).map(function (entry) {
            return h('div', { key: entry.id, ref: floatSlotRef(entry.id), className: 'dshp-assistant-float-slot', hidden: apps.activeId !== entry.id || undefined })
          }),
          offersCompanion
          ? h(
              'button',
              {
                ref: companionLauncherRef,
                type: 'button',
                className: 'dshp-assistant-companion-launcher',
                'aria-label': evaRunning ? eva.name + ' 处理中，打开小窗' : '打开与 ' + eva.name + ' 的小窗',
                'data-working': evaRunning ? 'true' : 'false',
                onClick: function () { companionExpandedState[1](true) },
              },
              evaRunning ? h('span', { className: 'dshp-assistant-loading-grid', 'aria-hidden': true }, Array.from({ length: 9 }, function (_, index) { return h('i', { key: index, style: { animationDelay: ((index % 3 + Math.abs(Math.floor(index / 3) - 1)) * 90) + 'ms' } }) })) : companionChatIcon(h),
              h('span', { className: 'dshp-assistant-companion-launcher-label', role: 'status' }, evaRunning ? '处理中' : '对话'),
            )
          : null),
        apps.entries.filter(function (entry) { return entry.component !== null }).map(function (entry) {
          var selected = apps.activeId === entry.id
          return h(
            'section',
            {
              key: entry.id,
              className: 'dshp-assistant-app-surface',
              hidden: !selected,
              inert: selected ? undefined : '',
              'data-assistant-app': entry.id,
              'data-assistant-app-active': selected ? 'true' : 'false',
              'data-dshp-ui-effect': 'glass',
              'aria-label': entry.label,
            },
            h(entry.component, { active: selected, close: assistantApps.close, floatSlot: floatSlots[entry.id] || null }),
          )
        }),
      )
    }

    // DESIGN.md §7.4: the branch the project is on, switchable to its local branches. Read again whenever the window
    // comes back, since the branch also changes outside Vora Agent.
    function BranchChip(props) {
      var path = props.path
      var _repo = useState(null)
      var repo = _repo[0]
      var setRepo = _repo[1]
      var _open = useState(false)
      var open = _open[0]
      var setOpen = _open[1]
      var _busy = useState(false)
      var busy = _busy[0]
      var setBusy = _busy[1]
      // A refused switch is an error on this chip (DESIGN.md §6.9, object level): an error dot on its corner and a card
      // above it saying what happened and what to do. The card shows at once, again on hover, and goes on Esc or a
      // click elsewhere; the dot stays until the menu is opened again.
      var _error = useState(null)
      var error = _error[0]
      var setError = _error[1]
      var _card = useState(false)
      var card = _card[0]
      var setCard = _card[1]
      var seat = useRef(null)
      useEffect(function () {
        if (!card) return undefined
        function onKey(event) { if (event.key === 'Escape') setCard(false) }
        function onPointer(event) { if (!seat.current?.contains(event.target)) setCard(false) }
        document.addEventListener('keydown', onKey)
        document.addEventListener('pointerdown', onPointer)
        return function () {
          document.removeEventListener('keydown', onKey)
          document.removeEventListener('pointerdown', onPointer)
        }
      }, [card])
      useEffect(function () {
        var live = true
        function read() {
          call('git/branches', { path: path })
            .then(function (value) { if (live) setRepo(value) })
            .catch(function () { if (live) setRepo({ repository: false }) })
        }
        function onVisible() { if (document.visibilityState === 'visible') read() }
        read()
        window.addEventListener('focus', read)
        document.addEventListener('visibilitychange', onVisible)
        return function () {
          live = false
          window.removeEventListener('focus', read)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [path])
      if (!repo || !repo.repository) return null
      var label = repo.current || repo.commit || ''
      function choose(branch) {
        setOpen(false)
        if (branch === repo.current) return
        setBusy(true)
        function refuse(reason) {
          setError({ title: '没有切换到 ' + branch, reason: reason })
          setCard(true)
        }
        call('git/switch', { path: path, branch: branch })
          .then(function (result) {
            setRepo(result.state)
            if (!result.ok) refuse(result.reason)
          })
          .catch(function (reason) { refuse(reason.message || String(reason)) })
          .finally(function () { setBusy(false) })
      }
      return h(
        react.Fragment,
        null,
        h('span', { className: 'dshp-hero-divider', 'aria-hidden': true }),
        h(
          'span',
          {
            ref: seat,
            className: 'dshp-hero-object',
            'data-error': error ? 'true' : undefined,
            onPointerEnter: function () { if (error && !open) setCard(true) },
          },
          h(primitives.Menu, {
          open: open,
          onClose: function () { setOpen(false) },
          items: repo.branches.map(function (branch) { return { id: branch, label: branch } }),
          selectedId: repo.current || undefined,
          onSelect: choose,
          align: 'start',
          portal: true,
          anchor: h(
            'button',
            {
              type: 'button',
              className: 'dshp-hero-chip',
              'data-dshp-hero-branch': true,
              'aria-haspopup': 'menu',
              'aria-expanded': open,
              'aria-label': '分支 ' + label,
              'aria-invalid': error ? true : undefined,
              'aria-describedby': error ? 'dshp-hero-branch-error' : undefined,
              disabled: busy || repo.branches.length === 0,
              onClick: function () {
                setError(null)
                setCard(false)
                setOpen(!open)
              },
            },
            branchIcon(h),
            h('span', { className: 'dshp-hero-chip-label' }, label),
            chevronIcon(h),
          ),
          }),
          error ? h('span', { className: 'dshp-hero-error-dot', 'aria-hidden': true }, '!') : null,
          error
            ? h(
                'span',
                { id: 'dshp-hero-branch-error', role: 'alert', className: 'dshp-hero-error-card', 'data-open': card ? 'true' : 'false' },
                h('strong', null, error.title),
                h('span', null, error.reason),
              )
            : null,
        ),
      )
    }

    function officialWorkspaceBrowserEntry() {
      return scope.slots.entries('sidebar.workspaces').find(function (entry) {
        return entry && entry.component !== undefined
      })
    }

    function workspaceBrowserOptions(entry) {
      var options = { name: 'sidebar.workspaces', priority: -100 }
      if (entry.store !== undefined) options.store = entry.store
      if (entry.inject !== undefined) options.inject = entry.inject
      if (entry.locale !== undefined) options.locale = entry.locale
      return options
    }

    function installWorkspaceBrowserComposition() {
      var stopped = false
      var disposeShadow

      function reconcile() {
        if (stopped || disposeShadow !== undefined) return
        var next = officialWorkspaceBrowserEntry()
        if (next === undefined) return
        // The host's workspace tree lists its own sessions, which are not tasks (partners-plan §4.3): this navigation
        // takes its seat, and the projects are listed with their tasks instead.
        disposeShadow = scope.slots.register(workspaceBrowserOptions(next), AssistantNavigation)
      }

      var unsubscribe = scope.slots.subscribe('sidebar.workspaces', reconcile)
      reconcile()
      return function () {
        stopped = true
        unsubscribe()
        disposeShadow?.()
      }
    }

    scope.slots.inject('sidebar.workspaces', installWorkspaceBrowserComposition)
    // The panel tells the sidebar whether a partner is shown. A panel restored without a choice opens the first
    // partner of the roster.
    // The panel carries the partner UI's token layer and portal root, so the
    // new-partner dialog sits over the chat with the chat's look.
    // A product page lives in this panel too: leaving the panel for a DSH session closes it.
    // What a partner's settings do to the roster, wherever its chat is shown.
    var partnerSettings = {
      call: call,
      openModels: function () { if (partnerUi.openModels) partnerUi.openModels() },
      onProfile: function () { schedulePartnerRefresh() },
      onDeleted: function (partnerId) {
        if (state.activePartnerId === partnerId) emit({ activePartnerId: null })
        loadPartners().catch(function () {})
      },
    }
    // What a task's bar does to the sidebar: rename it, delete it. A failure is the chat's notice.
    var taskSettings = {
      call: call,
      openModels: partnerSettings.openModels,
      renameTask: function (sessionId, title) {
        return call('tasks/rename', { sessionId: sessionId, title: title })
          .then(function () { return loadTasks() })
          .catch(function (error) { chatStore.notify(sessionId, '没能改名：' + (error.message || String(error))) })
      },
      deleteTask: function (sessionId) {
        return call('tasks/delete', { sessionId: sessionId })
          .then(function () {
            emit({ tasks: state.tasks.filter(function (row) { return row.id !== sessionId }) })
            if (state.activeTaskId === sessionId) leaveTask()
            return loadTasks()
          })
          .catch(function (error) { chatStore.notify(sessionId, '没能删除：' + (error.message || String(error))) })
      },
    }
    // Vora's chat on its own, with the token layer and portal root the partner panel gives it.
    function EvaChat() {
      var assistant = useSyncExternalStore(subscribe, snapshot, snapshot)
      var _container = useState(null)
      var eva = evaOf(assistant.partners.concat(assistant.hiddenPartners))
      return h(AvatarCache.Provider, { value: avatarCache },
        h(PortalContainer.Provider, { value: _container[0] },
          h(TooltipProvider, null,
            h('div', { ref: _container[1], className: 'dshp-partner-panel' },
              eva
                ? h(PartnerChat, { store: chatStore, chatId: eva.id, partner: eva, settings: partnerSettings })
                : h('section', { className: 'dshp-partner-chat', 'aria-label': 'Vora' },
                    h('div', { className: 'pc-empty-page' },
                      h('p', { className: 'pc-empty' }, assistant.partnersPhase === 'ready' ? '还没有 Vora' : '正在读取伙伴…')))))))
    }
    scope.effect(function () {
      setEvaChat(EvaChat)
      return function () { setEvaChat(null) }
    })
    function PartnerPanel() {
      var assistant = useSyncExternalStore(subscribe, snapshot, snapshot)
      var apps = useSyncExternalStore(assistantApps.subscribe, assistantApps.getSnapshot, assistantApps.getSnapshot)
      var _container = useState(null)
      var container = _container[0]
      var setContainer = _container[1]
      useEffect(function () {
        emit({ partnerPanelOpen: true })
        return function () {
          emit({ partnerPanelOpen: false })
          assistantApps.close({ restoreFocus: false })
        }
      }, [])
      var known = assistant.partners.concat(assistant.hiddenPartners)
      var partner = known.find(function (row) { return row.id === assistant.activePartnerId }) ?? null
      useEffect(function () {
        if (partner === null && assistant.partners.length > 0) emit({ activePartnerId: assistant.partners[0].id })
      }, [partner, assistant.partners])
      var settings = partnerSettings
      var task = assistant.tasks.find(function (row) { return row.id === assistant.activeTaskId }) ?? null
      useEffect(function () {
        if (assistant.activeTaskId !== null && task === null && assistant.tasksPhase === 'ready') leaveTask()
      }, [assistant.activeTaskId, task, assistant.tasksPhase])
      var activeApp = apps.entries.find(function (entry) { return entry.id === apps.activeId })
      // A product page fills the whole frame: its own top bar is the band and its body is the stage panel
      // ([data-vora-stage-panel], DESIGN.md §7.2), so the product's title and tools share one row.
      var body = activeApp !== undefined
        ? h('div', { className: 'dshp-app-frame' },
            h(AppStage, { apps: apps, eva: evaOf(assistant.partners.concat(assistant.hiddenPartners)), settings: settings }))
        : task !== null
        ? h(PartnerChat, { key: task.id, store: chatStore, chatId: task.id, task: task, settings: taskSettings })
        : assistant.activePartnerId === null
        ? h('section', { className: 'dshp-partner-chat', 'aria-label': 'Vora' },
            h('div', { className: 'pc-empty-page' },
              h('p', { className: 'pc-empty' }, assistant.partnersPhase === 'ready' ? '还没有伙伴' : '正在读取伙伴…'),
              assistant.partnersPhase === 'ready' ? h('button', { type: 'button', className: 'pc-button', 'data-variant': 'primary', onClick: createPartner }, '新建伙伴') : null))
        : h(PartnerChat, { key: assistant.activePartnerId, store: chatStore, chatId: assistant.activePartnerId, partner: partner, settings: settings })
      return h(AvatarCache.Provider, { value: avatarCache },
        h(PortalContainer.Provider, { value: container },
          h(TooltipProvider, null,
            h('div', { ref: setContainer, className: 'dshp-partner-panel', 'data-vora-stage-frame': '' },
              body,
              h(CreatePartnerDialog, {
                open: assistant.creatingPartner,
                onOpenChange: function (open) { emit({ creatingPartner: open }) },
                call: call,
                // The new partner joins the roster at once; otherwise the panel, not finding it yet, would open the first partner.
                onCreated: function (created) {
                  emit({ partners: state.partners.concat(created), activePartnerId: created.id })
                  loadPartners().catch(function () {})
                },
              })))))
    }

    // ── The new conversation: a task's draft (DESIGN.md §7 新对话首屏, partners-plan §4.3) ──
    var DIALOGUE = 'dshp-dialogue'
    var ADD_FOLDER = 'dshp-add-folder'

    // Where the new task works, in the shape of the host's own workspace picker: a dialogue (no folder), one of the
    // host's projects, or a folder added to them here.
    function FolderPicker(props) {
      var current = props.projects.find(function (project) { return project.path === props.path })
      var label = props.path === null ? '对话' : current ? projectLabel(current) : '选择项目'
      var trigger = h('button', { type: 'button', className: 'dshp-hero-chip', 'aria-label': '在哪里工作：' + label },
        h(HugeiconsIcon, { icon: props.path === null ? BubbleChatIcon : Folder01Icon, size: 16, 'aria-hidden': true }),
        h('span', { className: 'dshp-hero-chip-label' }, label),
        chevronIcon(h))
      var folder = function (path) { return path === props.path ? '当前' : undefined }
      return h(ActionMenu, {
        label: '在哪里工作',
        side: 'bottom',
        align: 'start',
        trigger: trigger,
        items: [{ id: DIALOGUE, label: '对话', note: folder(null), icon: h(HugeiconsIcon, { icon: BubbleChatIcon, size: 16, 'aria-hidden': true }), onSelect: function () { props.onChange(null) } }]
          .concat(props.projects.map(function (project) {
            return { id: project.path, label: projectLabel(project), note: folder(project.path), icon: h(HugeiconsIcon, { icon: Folder01Icon, size: 16, 'aria-hidden': true }), onSelect: function () { props.onChange(project.path) } }
          }))
          .concat(props.onAdd ? [{ id: ADD_FOLDER, label: '添加文件夹…', icon: h(HugeiconsIcon, { icon: FolderAddIcon, size: 16, 'aria-hidden': true }), onSelect: props.onAdd }] : []),
      })
    }

    // Each folder (with its engine) keeps one draft task until its first message goes, so the draft fetched last is
    // the one the next `tasks/draft` returns: the composer shows it at once instead of collapsing while the call runs.
    var heroDrafts = new Map()
    function heroDraftKey(path, engine) { return (path ?? '') + '\n' + (engine ?? '') }

    // The new conversation's composer: the draft task of the chosen folder, written to in place. Nothing is listed
    // until the first message goes; then the task opens like any other. Remounted for every request to start a task.
    // Until another folder's draft arrives the previous composer stays, so the hero never loses its height.
    function HeroTask(props) {
      var host = useSyncExternalStore(hostNav.subscribe, hostNav.getSnapshot, hostNav.getSnapshot)
      var projects = useProjects()
      var chosen = useState(props.target.workingDir)
      var path = chosen[0] !== null && !projects.some(function (project) { return project.path === chosen[0] }) ? null : chosen[0]
      var engine = props.target.engine
      var draft = useState(function () { return heroDrafts.get(heroDraftKey(path, engine)) ?? null })
      var failure = useState('')
      var layer = useState(null)
      useEffect(function () {
        var live = true
        var key = heroDraftKey(path, engine)
        var cached = heroDrafts.get(key)
        if (cached) draft[1](cached)
        var payload = Object.assign(path === null ? {} : { workingDir: path }, engine === null ? {} : { engine: engine })
        call('tasks/draft', payload).then(
          function (value) {
            var fetched = { path: path, task: value, error: '' }
            heroDrafts.set(key, fetched)
            if (live) draft[1](function (current) { return current !== null && current.path === path && current.task?.id === value.id ? current : fetched })
          },
          function (error) {
            heroDrafts.delete(key)
            if (live) draft[1]({ path: path, task: null, error: error.message || String(error) })
          },
        )
        return function () { live = false }
      }, [path])

      function sent(sending) {
        var task = draft[0].task
        heroDrafts.delete(heroDraftKey(draft[0].path, engine))
        startingTask = task
        emit({ tasks: [task].concat(state.tasks.filter(function (row) { return row.id !== task.id })), newTask: { workingDir: null, engine: null, request: state.newTask.request } })
        openTask(task.id)
        function settle() {
          if (startingTask === task) startingTask = null
          loadTasks().catch(function () {})
        }
        sending.then(settle, settle)
      }
      function openModels() { if (partnerUi.openModels) partnerUi.openModels() }
      function add() {
        failure[1]('')
        addFolder().then(
          function (added) { if (added !== null) chosen[1](added) },
          function (error) { failure[1]('没能添加文件夹：' + (error.message || String(error))) },
        )
      }
      var head = h(react.Fragment, null,
        h(FolderPicker, { projects: projects, path: path, onChange: chosen[1], onAdd: host.pickDirectory ? add : null }),
        path === null ? null : h(BranchChip, { key: path, path: path }))
      var current = draft[0]
      var body = null
      if (current?.error) {
        body = h('div', { className: 'pc-composer dshp-hero-task-offline', role: 'status' },
          h('span', null, '没能准备新任务：' + current.error),
          h(Button, { variant: 'secondary', onClick: openModels }, '查看模型'))
      } else if (current?.task) {
        body = h(DraftComposer, {
          key: current.task.id, store: chatStore, chatId: current.task.id, settings: { call: call, openModels: openModels }, onSend: sent, head: head,
        })
      }
      return h(PortalContainer.Provider, { value: layer[0] },
        h('div', { className: 'dshp-partner-panel dshp-hero-task' },
          failure[0] ? h('div', { className: 'pc-error', role: 'alert' }, h('span', null, failure[0])) : null,
          body),
        createPortal(h('div', { ref: layer[1], className: 'dshp-partner-panel dshp-hero-layer' }), document.body))
    }

    // Mounted with the hero (conversation.hero.options lives exactly as long as it): the task's composer takes the host
    // card's place, which is found from this entry's own spot by the renderer's slot anchors, never by the host's
    // hashed class names. The host's own composer starts a host session, which is not a task, so it never shows.
    function HeroHome() {
      var assistant = useSyncExternalStore(subscribe, snapshot, snapshot)
      var anchor = useRef(null)
      var seat = useState(null)
      useLayoutEffect(function () {
        var content = anchor.current?.closest('[data-conversation-content]')
        if (!content) return undefined
        function find() {
          var stack = content.querySelector(':has(> [data-slot="conversation.composer.bar"])')
          if (stack === null) return false
          seat[1](stack)
          return true
        }
        if (find()) return undefined
        var observer = new MutationObserver(function () { if (find()) observer.disconnect() })
        observer.observe(content, { childList: true, subtree: true })
        return function () { observer.disconnect() }
      }, [])
      var stack = seat[0]
      useLayoutEffect(function () {
        if (stack === null) return undefined
        stack.setAttribute('data-dshp-home', 'task')
        return function () { stack.removeAttribute('data-dshp-home') }
      }, [stack])
      return h(react.Fragment, null,
        h('span', { ref: anchor, hidden: true }),
        stack ? createPortal(h(HeroTask, { key: assistant.newTask.request, target: assistant.newTask }), stack) : null)
    }
    scope.slots.inject('conversation.hero.options', function* () {
      yield scope.slots.register({ name: 'conversation.hero.options', id: 'assistant-new-task', label: '新任务' }, HeroHome)
    })

    // The local Codex and Antigravity are model sources: their rows sit in Settings → Models, in the list dsh-vora declares there.
    scope.slots.inject('vora.models.sources', function* () {
      yield scope.slots.register({ name: 'vora.models.sources', id: 'local-codex', order: 20, label: '本机 Codex' }, function (props) {
        return h(CodexSource, Object.assign({}, props, { call: call }))
      })
      yield scope.slots.register({ name: 'vora.models.sources', id: 'local-antigravity', order: 25, label: '本机 Antigravity' }, function (props) {
        return h(AntigravitySource, Object.assign({}, props, { call: call }))
      })
    })

    scope.slots.inject('main', function* () {
      yield scope.slots.register({ name: 'main', key: PARTNER_PANEL, label: 'Vora 伙伴' }, PartnerPanel)
    })

    var onFocus = function () {
      loadHiEva()
    }
    window.addEventListener('focus', onFocus)
    scope.effect(function () {
      return function () {
        window.removeEventListener('focus', onFocus)
        clearInterval(partnerPoll)
        clearTimeout(partnerRefresh)
        chatStore.dispose()
        listeners.clear()
        appListeners.clear()
        changeWatchers.forEach(function (stop) { stop() })
        appEntries.clear()
        appSnapshot = { version: appSnapshot.version + 1, activeId: null, entries: [] }
        removeCss()
      }
    }, 'dsh-assistant: browser lifecycle')
    loadHiEva()
  })
}

export { apply }
export const inject = []
