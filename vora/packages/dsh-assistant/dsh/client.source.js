// @dsh-plugins/dsh-assistant —— 浏览器半边：左侧主导航（产品入口与伙伴）、伙伴聊天面板、产品入口与置顶项目。
//
// 伙伴聊天与产品页都是插件自己的 main 面板，只读写伙伴消息库：产品页叠在 Eva 的
// 聊天之上，伴随小窗就是 Eva 的主任务。由 scripts/build-clients.mjs 构建为 client.js。
import * as react from 'react'
import * as primitives from '@deepseek-ai/dsh-client-ui-primitives'
import { AvatarCache, PartnerAvatar, createAvatarCache } from './ui/avatars.js'
import { createChatStore } from './ui/chat-store.js'
import { PARTNER_CHAT_CSS } from './ui/chat-styles.js'
import { PartnerChat } from './ui/chat.js'
import { Hint, PortalContainer, TooltipProvider } from './ui/controls.js'
import { CreatePartnerDialog } from './ui/settings.js'
import { APP_NAV_CSS, AppRail, AppRows, EMPTY_APP_NAVIGATION, NavCustomize } from './ui/app-nav.js'
import { plainText } from './ui/timeline.js'

var CHANNEL = '/dsh-assistant'
var ASSISTANT_PRESET = 'assistant'
var PARTNER_PANEL = 'assistant-partner'
var CSS_ID = '@dsh-plugins/dsh-assistant/client.css'
var HERO_ROW = ':has(> [data-slot="conversation.hero.workspace"])'
var HERO_STACK = ':has(> * > [data-slot="conversation.hero.workspace"])'
var state = {
  presets: [],
  presetCurrent: '',
  presetBusy: false,
  presetError: '',
  pinnedWorkspaceIds: [],
  pinsPhase: 'loading',
  pinsBusy: false,
  pinsError: '',
  partners: [],
  hiddenPartners: [],
  creatingPartner: false,
  partnersPhase: 'loading',
  partnersError: '',
  partnerEngineSessionIds: [],
  activePartnerId: null,
  partnerPanelOpen: false,
  navigation: { collapsed: { partners: false }, apps: EMPTY_APP_NAVIGATION },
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
    // A product is a page (component) shown over Eva's chat; an action (select) opens its own surface, a dialog say,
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
    '.dshp-assistant-browser{box-sizing:border-box;display:flex;flex:1;flex-direction:column;width:100%;min-width:0;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--dsh-scrollbar-thumb,transparent) transparent;background:inherit}',
    '.dshp-assistant-pinned{box-sizing:border-box;display:flex;flex:none;flex-direction:column;width:100%;min-width:0;margin-bottom:4px;background:transparent}',
    '.dshp-assistant-pinned[data-wide="false"]{width:36px;max-height:none;align-self:flex-start;margin-bottom:0}',
    '.dshp-assistant-pinned-chrome{box-sizing:border-box;width:100%;min-width:0;padding-right:var(--dsh-sidebar-inline-padding,8px)}',
    '.dshp-assistant-pinned[data-wide="false"] .dshp-assistant-pinned-chrome{padding-right:0}',
    '.dshp-assistant-pinned-header{box-sizing:border-box;display:flex;align-items:center;height:28px;margin:8px -4px 2px 0;padding-left:4px;color:var(--dsw-alias-label-tertiary,#888);font-size:11px;font-weight:600;letter-spacing:.02em;line-height:16px}',
    '.dshp-assistant-browser{--dshp-motion-instant:80ms;--dshp-motion-fast:150ms;--dshp-motion-base:200ms;--dshp-ease-out:cubic-bezier(.16,1,.3,1);--dshp-ease-in:cubic-bezier(.4,0,1,1)}',
    '.dshp-assistant-group{position:relative;width:100%;min-width:0}',
    '.dshp-assistant-group+.dshp-assistant-group{margin-top:8px}',
    '.dshp-assistant-group-head{box-sizing:border-box;display:flex;align-items:center;height:28px;margin:0 -4px 2px 0;padding-left:4px}',
    '.dshp-assistant-group-toggle{display:inline-flex;align-items:center;gap:4px;height:24px;border:0;border-radius:4px;padding:0 2px;background:transparent;color:var(--dsw-alias-label-tertiary,#888);font:inherit;font-size:11px;font-weight:600;letter-spacing:.02em;line-height:16px;cursor:pointer;transition:color var(--dshp-motion-fast)}',
    '.dshp-assistant-group-toggle:hover{color:var(--dsw-alias-label-secondary,#666)}',
    '.dshp-assistant-group-toggle svg{width:12px;height:12px;flex:none;transition:transform var(--dshp-motion-base) var(--dshp-ease-out)}',
    '.dshp-assistant-group-toggle[aria-expanded="false"] svg{transform:rotate(-90deg)}',
    // The group's one action sits at the head's right edge; the head keeps the toggle's height.
    '.dshp-assistant-group-action{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin-left:auto;border:0;border-radius:6px;padding:0;background:transparent;color:var(--dsw-alias-label-tertiary,#888);cursor:pointer;transition:background-color var(--dshp-motion-fast),color var(--dshp-motion-fast)}',
    '.dshp-assistant-group-action:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#111)}',
    '.dshp-assistant-group-action svg{width:14px;height:14px}',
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
    '.dshp-assistant-partner-list{display:flex;flex-direction:column;gap:2px}',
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
    '.dshp-assistant-partner-empty{margin:0;padding:6px 8px;color:var(--dsw-alias-label-tertiary,#888);font-size:12px;line-height:18px}',
    // Eva's portrait, the gallery faces and uploads are identity images registered in DESIGN.md §12; other partners share the neutral placeholder.
    '.dshp-assistant-avatar{position:relative;box-sizing:border-box;display:inline-flex;flex:none;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:var(--dsw-alias-bg-layer-2,#555);color:var(--dsw-alias-label-secondary,#666)}',
    '.dshp-assistant-avatar img{width:100%;height:100%;border-radius:50%;object-fit:cover}',
    '.dshp-assistant-avatar svg{width:16px;height:16px}',
    '.dshp-assistant-avatar-row{display:flex;align-items:center;gap:8px;min-width:0;padding:2px 2px 4px}',
    '.dshp-assistant-avatar-button,.dshp-assistant-avatar-more{box-sizing:border-box;display:inline-flex;flex:none;align-items:center;justify-content:center;width:36px;height:36px;border:0;border-radius:50%;padding:2px;background:transparent;cursor:pointer}',
    '.dshp-assistant-avatar-button[data-active="true"]{box-shadow:0 0 0 2px color-mix(in srgb,var(--vora-ink,var(--dsw-alias-label-primary,#111)) 55%,transparent)}',
    '.dshp-assistant-avatar-more{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-secondary,#666);font:inherit;font-size:12px;font-weight:500}',
    '.dshp-assistant-avatar-more:hover{background:var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16));color:var(--dsw-alias-label-primary,#111)}',
    '.dshp-assistant-rail{display:flex;flex-direction:column;align-items:flex-start;gap:6px;margin-bottom:12px}',
    '.dshp-assistant-rail-divider{width:20px;height:1px;margin:2px 8px;background:var(--vora-line,var(--dsw-alias-border-l1,rgba(127,127,127,.28)))}',
    '@media(prefers-reduced-motion:reduce){.dshp-assistant-group-toggle,.dshp-assistant-group-toggle svg,.dshp-assistant-group-action,.dshp-assistant-hidden-toggle,.dshp-assistant-hidden-toggle svg,.dshp-assistant-partner{transition:none}}',
    '.dshp-assistant-app-host{position:relative;display:flex;flex:1;width:100%;height:100%;min-width:0;min-height:0}.dshp-assistant-conversation{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);flex:1;min-width:0;min-height:0}.dshp-assistant-conversation[hidden]{display:none}',
    // App pages are the same page as the main conversation: the surface carries the theme-owned page material, so
    // wallpaper and solid fallbacks reach every product page, and product pages paint no page background of their own.
    '.dshp-assistant-app-surface{position:absolute;inset:0;min-width:0;min-height:0;overflow:hidden;background:var(--sdsh-page-surface,var(--dsw-alias-bg-base));-webkit-backdrop-filter:var(--sdsh-page-filter,none);backdrop-filter:var(--sdsh-page-filter,none);box-shadow:var(--sdsh-page-shadow,none);pointer-events:auto}',
    '.dshp-assistant-app-surface[hidden]{display:none}',
    '.dshp-assistant-companion-launcher{position:fixed;z-index:31;right:max(18px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;flex-direction:row;gap:7px;height:36px;border:1px solid var(--dshp-glass-line);border-radius:999px;padding:0 13px;background:var(--dshp-glass-surface-strong);-webkit-backdrop-filter:var(--dshp-glass-filter);backdrop-filter:var(--dshp-glass-filter);box-shadow:var(--dshp-glass-shadow);color:var(--dsw-alias-label-primary,#111);font:inherit;cursor:pointer;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .14s ease,box-shadow .16s ease,border-color .16s ease}',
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
    '.dshp-assistant-companion-action{display:inline-flex;flex:none;align-items:center;justify-content:center;box-sizing:border-box;width:28px;height:28px;border:0;border-radius:28px;padding:6px;background:transparent;color:var(--dsw-alias-label-secondary,#666);font:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
    '.dshp-assistant-companion-action:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}',
    '.dshp-assistant-companion-action:active{background:var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16))}',
    '.dshp-assistant-companion-action svg{width:15px;height:15px}',
    '.dshp-assistant-workspaces-official{display:flex;flex:1;min-width:0;min-height:min(240px,40vh)}',
    '.dshp-assistant-workspaces-official>div{box-sizing:border-box;flex:1;width:100%;min-width:0}',
    '.dshp-assistant-browser[data-wide="true"] .dshp-assistant-workspaces-official [role="tree"]{display:flex;flex-direction:column}',
    '.dshp-assistant-browser[data-wide="true"] .dshp-assistant-workspaces-official [role="tree"]>[data-dshp-workspace-group]{order:3}',
    '.dshp-assistant-browser[data-wide="true"] .dshp-assistant-workspaces-official [role="tree"]>[data-dshp-pinned="true"]{order:1}',
    '.dshp-assistant-browser[data-wide="true"] .dshp-assistant-workspaces-official [role="tree"]>[data-dshp-workspaces-header]{order:2}',
    '.dshp-assistant-error{position:absolute;z-index:20;left:4px;top:30px;width:220px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2-darkmode-thin,rgba(127,127,127,.28));border-radius:12px;padding:8px 10px;background:var(--dsw-specific-input-major,#fff);box-shadow:var(--dsw-shadow-lv2,0 8px 24px rgba(0,0,0,.14));color:var(--dsw-alias-label-primary,#111);font-size:12px;line-height:17px}',
    // The context row of the new conversation (DESIGN.md §7.4): the official hero row (workspace picker, then this
    // plugin's mode and branch chips) is drawn inside the top of the composer card instead of above it. Both sit in
    // the hero's composer stack, 8px apart; the row overlaps the card by its own height plus that gap and 6px, and the
    // card opens room for it.
    HERO_ROW + '{position:relative;z-index:2;gap:0;margin-bottom:-42px;padding:0 calc(var(--dsh-composer-side-clearance,16px) + 8px)}',
    HERO_STACK + ' [data-composer-card]{padding-top:38px}',
    HERO_ROW + '>button,.dshp-hero-chip{box-sizing:border-box;min-width:0;max-width:220px;height:28px;display:inline-flex;align-items:center;gap:6px;border:0;border-radius:var(--vora-radius-full,9999px);corner-shape:round;padding:0 8px;background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary,#666));font:inherit;font-size:13px;font-weight:400;line-height:20px;white-space:nowrap;cursor:pointer;transition:background-color .14s,color .14s}',
    HERO_ROW + '>button:hover,' + HERO_ROW + '>button[aria-expanded="true"],.dshp-hero-chip:hover:not(:disabled),.dshp-hero-chip[aria-expanded="true"]{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1)));color:var(--vora-ink,var(--dsw-alias-label-primary,#111))}',
    HERO_ROW + '>button>span{color:inherit;font-weight:inherit}',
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
    '.dshp-assistant-preset-item{display:flex;flex-direction:column;gap:2px;max-width:280px}',
    '.dshp-assistant-preset-name{color:var(--dsw-alias-label-primary,#111);font-size:13px;line-height:20px}',
    '.dshp-assistant-preset-desc{color:var(--dsw-alias-label-caption,#777);white-space:normal;font-size:12px;line-height:16px}',
    '@media(forced-colors:active){.dshp-assistant-app-surface,.dshp-assistant-companion-launcher,[data-dshp-assistant-conversation-companion="true"]{border-color:CanvasText!important;background:Canvas!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}}',
    '@media(max-width:720px){.dshp-assistant-companion-launcher{right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));height:34px;padding:0 12px}[data-dshp-assistant-conversation-companion="true"]{inset:auto max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))!important;width:auto!important;height:min(72vh,620px)!important;height:min(72dvh,620px)!important;min-width:0!important;min-height:320px!important;border-radius:14px!important}.dshp-assistant-companion-controls{right:8px}}',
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
  AiChat02Icon: [
    ["path", { d: "M14.1706 20.8905C18.3536 20.6125 21.6856 17.2332 21.9598 12.9909C22.0134 12.1607 22.0134 11.3009 21.9598 10.4707C21.6856 6.22838 18.3536 2.84913 14.1706 2.57107C12.7435 2.47621 11.2536 2.47641 9.8294 2.57107C5.64639 2.84913 2.31441 6.22838 2.04024 10.4707C1.98659 11.3009 1.98659 12.1607 2.04024 12.9909C2.1401 14.536 2.82343 15.9666 3.62791 17.1746C4.09501 18.0203 3.78674 19.0758 3.30021 19.9978C2.94941 20.6626 2.77401 20.995 2.91484 21.2351C3.05568 21.4752 3.37026 21.4829 3.99943 21.4982C5.24367 21.5285 6.08268 21.1757 6.74868 20.6846C7.1264 20.4061 7.31527 20.2668 7.44544 20.2508C7.5756 20.2348 7.83177 20.3403 8.34401 20.5513C8.8044 20.7409 9.33896 20.8579 9.8294 20.8905C11.2536 20.9852 12.7435 20.9854 14.1706 20.8905Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
    ["path", { d: "M7.5 15L9.34189 9.47434C9.43631 9.19107 9.7014 9 10 9C10.2986 9 10.5637 9.19107 10.6581 9.47434L12.5 15M15.5 9V15M8.5 13H11.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
  ],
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
  PinIcon: [
    ["path", { d: "M3 21L8 16", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
    ["path", { d: "M13.2585 18.8714C9.51516 18.0215 5.97844 14.4848 5.12853 10.7415C4.99399 10.1489 4.92672 9.85266 5.12161 9.37197C5.3165 8.89129 5.55457 8.74255 6.03071 8.44509C7.10705 7.77265 8.27254 7.55888 9.48209 7.66586C11.1793 7.81598 12.0279 7.89104 12.4512 7.67048C12.8746 7.44991 13.1622 6.93417 13.7376 5.90269L14.4664 4.59604C14.9465 3.73528 15.1866 3.3049 15.7513 3.10202C16.316 2.89913 16.6558 3.02199 17.3355 3.26771C18.9249 3.84236 20.1576 5.07505 20.7323 6.66449C20.978 7.34417 21.1009 7.68401 20.898 8.2487C20.6951 8.8134 20.2647 9.05346 19.4039 9.53358L18.0672 10.2792C17.0376 10.8534 16.5229 11.1406 16.3024 11.568C16.0819 11.9955 16.162 12.8256 16.3221 14.4859C16.4399 15.7068 16.2369 16.88 15.5555 17.9697C15.2577 18.4458 15.1088 18.6839 14.6283 18.8786C14.1477 19.0733 13.8513 19.006 13.2585 18.8714Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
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

function mainIcon(h) { return hugeicon(h, assistantIconShapes.AiChat02Icon) }
function chevronIcon(h) { return hugeicon(h, assistantIconShapes.ArrowDown01Icon) }
function companionChatIcon(h) { return hugeicon(h, assistantIconShapes.Chat01Icon) }
function companionExpandIcon(h) { return hugeicon(h, assistantIconShapes.FullScreenIcon) }
function companionCloseIcon(h) { return hugeicon(h, assistantIconShapes.Cancel01Icon) }
function organizerDefaultIcon(h) { return hugeicon(h, assistantIconShapes.NotebookIcon) }
function branchIcon(h) { return hugeicon(h, assistantIconShapes.GitBranchIcon) }
function pinIcon(h) { return hugeicon(h, assistantIconShapes.PinIcon) }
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
var hostNavSnapshot = { startSession: null, panels: [], activePanelId: null, shortcuts: null }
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
  // Eva's chat as a component another plugin can mount (dsh-call's immersive scene), or
  // null while the partner UI is not running. The component is this plugin's own chat
  // with its own store, so what is typed or shown there is Eva's one conversation.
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
    function startSession() {
      assistantApps.close({ restoreFocus: false })
      scope.uiWorkspace.startSession()
    }
    // Mounted by the host only where 新会话 would be: it marks that sessions may be started and leaves the seat empty.
    function NewSessionSeat() {
      react.useEffect(function () {
        hostNav.publish({ startSession: startSession })
        return function () { hostNav.publish({ startSession: null }) }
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
        hostNav.publish({ startSession: null, panels: [], activePanelId: null })
      }
    }, 'dsh-assistant: host navigation')
    // The outermost layer of the 新会话 seat (lowest order), so no other layer adds controls beside an empty row.
    scope.slots.inject('sidebar.session.action', function () {
      return scope.slots.register({ name: 'sidebar.session.action', id: 'dsh-assistant-new-chat', order: -1000 }, NewSessionSeat)
    })
  })
  ctx.inject(['connection', 'sessions', 'uiSession', 'workspaces', 'slots', 'layout', 'locale', 'remote', 'remote.agentPresets'], (scope) => {
    var connection = scope.connection
    var sessions = scope.sessions
    var workspaces = scope.workspaces
    var uiSession = scope.get?.('uiSession', false)
    var mainBinding = uiSession?.current
    var selection = mainBinding || sessions.list
    var presetText = scope.locale.bind('settings.agentPreset')
    function selectedSessionId() {
      var value = selection.getSnapshot()
      return (mainBinding ? value.key : value.current) || null
    }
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

    function adoptPins(value) {
      var ids = Array.isArray(value.workspaceIds) ? value.workspaceIds.filter(function (workspaceId, index, all) {
        return typeof workspaceId === 'string' && workspaceId !== '' && all.indexOf(workspaceId) === index
      }) : []
      emit({ pinnedWorkspaceIds: ids, pinsPhase: 'ready', pinsBusy: false, pinsError: '' })
      return value
    }

    function loadPins() {
      return call('pins/list', {})
        .then(adoptPins)
        .catch(function (error) {
          emit({ pinsPhase: 'error', pinsBusy: false, pinsError: error.message || String(error) })
          throw error
        })
    }

    function savePins(workspaceIds) {
      emit({ pinsBusy: true, pinsError: '' })
      return call('pins/set', { workspaceIds: workspaceIds })
        .then(adoptPins)
        .catch(function (error) {
          emit({ pinsBusy: false, pinsError: error.message || String(error) })
          return null
        })
    }

    // HiEva lists the partner store, never the preset roster. Engine sessions of every partner are hidden from the
    // official tree: a partner's DSH Session is its engine handle, not a conversation of its own (KB-119).
    function loadPartners() {
      return call('partners/list', {})
        .then(function (value) {
          emit({
            partners: Array.isArray(value.partners) ? value.partners : [],
            hiddenPartners: Array.isArray(value.hidden) ? value.hidden : [],
            partnerEngineSessionIds: Array.isArray(value.engineSessionIds) ? value.engineSessionIds : [],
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

    // Chat events and the window coming back refresh the roster at once; a slow poll covers partners nobody watches.
    var partnerRefresh = null
    function schedulePartnerRefresh() {
      if (partnerRefresh !== null) return
      partnerRefresh = setTimeout(function () {
        partnerRefresh = null
        loadPartners().catch(function () {})
      }, 400)
    }
    var partnerPoll = setInterval(function () {
      if (document.visibilityState !== 'hidden') loadPartners().catch(function () {})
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
      return saveNavigation({ collapsed: folded, apps: state.navigation.apps })
    }

    function setAppNavigation(apps) {
      return saveNavigation({ collapsed: state.navigation.collapsed, apps: apps })
    }

    var WORKSPACE_PIN_MENU_ID = 'assistant.workspace.pin'

    function mapReactElements(value, visit) {
      if (Array.isArray(value)) {
        var arrayChanged = false
        var mappedArray = value.map(function (item) {
          var mapped = mapReactElements(item, visit)
          if (mapped !== item) arrayChanged = true
          return mapped
        })
        return arrayChanged ? mappedArray : value
      }
      if (!react.isValidElement(value)) return value

      var replaced = visit(value)
      if (replaced !== value) return replaced

      var patch
      Object.keys(value.props).forEach(function (name) {
        var current = value.props[name]
        var mapped = mapReactElements(current, visit)
        if (mapped === current) return
        if (patch === undefined) patch = {}
        patch[name] = mapped
      })
      return patch === undefined ? value : react.cloneElement(value, patch)
    }

    function isOfficialWorkspaceTree(element) {
      var elementProps = element.props
      return typeof element.type === 'function'
        && Array.isArray(elementProps.workspaces)
        && typeof elementProps.onRenameRequest === 'function'
        && typeof elementProps.onDeleteRequest === 'function'
        && typeof elementProps.setGroupExpanded === 'function'
    }

    function isOfficialWorkspaceRow(element) {
      var elementProps = element.props
      return typeof element.type === 'function'
        && typeof elementProps.group?.workspaceId === 'string'
        && typeof elementProps.actions?.rename === 'function'
        && typeof elementProps.actions?.delete === 'function'
        && typeof elementProps.onToggle === 'function'
    }

    function isOfficialWorkspaceMenu(element) {
      if (element.type !== primitives.Menu || !Array.isArray(element.props.items)) return false
      var ids = element.props.items.map(function (item) { return item.id })
      return ids.includes('rename') && ids.includes('delete')
    }

    // The Assistant Main and every partner session are reached from HiEva, so the official browser never lists them.
    // The browser reads the session list once through useSessions and derives every tree, bucket and search from it.
    // Selectors such as (state) => state compare by identity, so each store snapshot maps to one stable filtered copy.
    var filteredSessionSnapshots = new WeakMap()

    function hideSessionsFromWorkspaceBrowser(useSessions, hiddenSessionIds) {
      if (typeof useSessions !== 'function' || hiddenSessionIds.length === 0) return useSessions
      var hidden = new Set(hiddenSessionIds)
      var hiddenKey = hiddenSessionIds.slice().sort().join('\u0000')
      function filter(snapshot) {
        if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.ids) || !snapshot.ids.some(function (sessionId) { return hidden.has(sessionId) })) return snapshot
        var cached = filteredSessionSnapshots.get(snapshot)
        if (cached !== undefined && cached.hiddenKey === hiddenKey) return cached.value
        var value = Object.assign({}, snapshot, {
          ids: snapshot.ids.filter(function (sessionId) { return !hidden.has(sessionId) }),
        })
        filteredSessionSnapshots.set(snapshot, { hiddenKey: hiddenKey, value: value })
        return value
      }
      return function (selector, equal) {
        return useSessions(function (snapshot) {
          var visible = filter(snapshot)
          return typeof selector === 'function' ? selector(visible) : visible
        }, equal)
      }
    }

    function OfficialWorkspaceRowWithPinMenu(props) {
      var OriginalWorkspaceRow = props.OriginalWorkspaceRow
      var workspaceId = props.workspaceId
      var pinned = props.pinned
      var pinsReady = props.pinsReady
      var onTogglePin = props.onTogglePin
      var rowProps = Object.assign({}, props)
      delete rowProps.OriginalWorkspaceRow
      delete rowProps.workspaceId
      delete rowProps.pinned
      delete rowProps.pinsReady
      delete rowProps.onTogglePin

      return mapReactElements(OriginalWorkspaceRow(rowProps), function (element) {
        if (!isOfficialWorkspaceMenu(element)) return element
        var items = element.props.items.slice()
        var deleteIndex = items.findIndex(function (item) { return item.id === 'delete' })
        items.splice(deleteIndex, 0, {
          id: WORKSPACE_PIN_MENU_ID,
          label: pinned ? '取消置顶' : '置顶',
          icon: pinIcon(h),
          disabled: !pinsReady,
        })
        return react.cloneElement(element, {
          items: items,
          onSelect: function (id) {
            if (id !== WORKSPACE_PIN_MENU_ID) {
              element.props.onSelect(id)
              return
            }
            element.props.onClose()
            if (pinsReady) onTogglePin(workspaceId, !pinned)
          },
        })
      })
    }

    function OfficialWorkspaceTreeWithPinMenus(props) {
      var OriginalWorkspaceTree = props.OriginalWorkspaceTree
      var pinnedWorkspaceIds = props.pinnedWorkspaceIds
      var pinsReady = props.pinsReady
      var onTogglePin = props.onTogglePin
      var treeProps = Object.assign({}, props)
      delete treeProps.OriginalWorkspaceTree
      delete treeProps.pinnedWorkspaceIds
      delete treeProps.pinsReady
      delete treeProps.onTogglePin

      return mapReactElements(OriginalWorkspaceTree(treeProps), function (element) {
        if (!isOfficialWorkspaceRow(element)) return element
        var workspaceId = element.props.group.workspaceId
        var pinRowProps = Object.assign({}, element.props, {
          OriginalWorkspaceRow: element.type,
          workspaceId: workspaceId,
          pinned: pinnedWorkspaceIds.includes(workspaceId),
          pinsReady: pinsReady,
          onTogglePin: onTogglePin,
        })
        if (element.key !== null) pinRowProps.key = element.key
        return h(OfficialWorkspaceRowWithPinMenu, pinRowProps)
      })
    }

    function OfficialWorkspaceBrowserWithPinMenus(props) {
      var OriginalBrowser = props.OriginalBrowser
      var pinnedWorkspaceIds = props.pinnedWorkspaceIds
      var pinsReady = props.pinsReady
      var onTogglePin = props.onTogglePin
      var hiddenSessionIds = props.hiddenSessionIds
      var browserProps = Object.assign({}, props)
      delete browserProps.OriginalBrowser
      delete browserProps.OfficialBrowser
      delete browserProps.pinnedWorkspaceIds
      delete browserProps.pinsReady
      delete browserProps.onTogglePin
      delete browserProps.hiddenSessionIds
      browserProps.useSessions = hideSessionsFromWorkspaceBrowser(browserProps.useSessions, hiddenSessionIds)

      return mapReactElements(OriginalBrowser(browserProps), function (element) {
        if (!isOfficialWorkspaceTree(element)) return element
        var pinTreeProps = Object.assign({}, element.props, {
          OriginalWorkspaceTree: element.type,
          pinnedWorkspaceIds: pinnedWorkspaceIds,
          pinsReady: pinsReady,
          onTogglePin: onTogglePin,
        })
        if (element.key !== null) pinTreeProps.key = element.key
        return h(OfficialWorkspaceTreeWithPinMenus, pinTreeProps)
      })
    }

    function loadHiEva() {
      return Promise.all([
        loadPins().catch(function () {}),
        loadPartners().catch(function () {}),
        loadNavigation().catch(function () {}),
      ])
    }

    // A partner's chat is this plugin's own main panel; opening a DSH session elsewhere returns the layout to the
    // conversation, which closes it.
    function openPartner(partner) {
      emit({ activePartnerId: partner.id, error: '' })
      assistantApps.close({ restoreFocus: false })
      scope.layout.selectPanel(PARTNER_PANEL)
    }

    // A new partner is named in a dialog over the partner panel.
    function createPartner() {
      emit({ creatingPartner: true, error: '' })
      assistantApps.close({ restoreFocus: false })
      scope.layout.selectPanel(PARTNER_PANEL)
    }

    // Eva may be hidden from the roster (as Cindy can be); she still hosts the product pages.
    function evaOf(partners) {
      return partners.find(function (partner) { return partner.kind === 'default' }) ?? null
    }

    // A product page opens over Eva's chat, as it did over the Main before: its
    // companion is her main task and closing the page leaves her chat in view.
    function openAssistantApp(entry, event) {
      var eva = evaOf(state.partners.concat(state.hiddenPartners))
      emit(eva ? { activePartnerId: eva.id, error: '' } : { error: '' })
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
      var slide = { duration: base, easing: motionToken(body, '--dshp-ease-out') }
      var tucked = 'translateY(' + String(-Math.abs(to - from)) + 'px)'
      var held = { visibility: 'visible', height: 'auto', opacity: 1 }
      body.animate([{ height: from + 'px' }, { height: to + 'px' }], slide)
      if (expanded) {
        expandedView.animate([{ transform: tucked }, { transform: 'none' }], slide)
        collapsedView.animate([held, Object.assign({}, held, { opacity: 0 })], { duration: fast, easing: motionToken(body, '--dshp-ease-in') })
      } else {
        expandedView.animate([Object.assign({}, held, { transform: 'none' }), Object.assign({}, held, { transform: tucked })], slide)
        collapsedView.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fast, delay: base - fast, easing: motionToken(body, '--dshp-ease-out'), fill: 'backwards' })
      }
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

    // The 56px rail: the placed products, 更多, then Eva; other partners are picked from the expanded sidebar.
    function RailNavigation(props) {
      return h(
        'nav',
        { className: 'dshp-assistant-rail', 'aria-label': '导航' },
        h(AppRail, { entries: navEntries(props.apps, props.host), saved: props.saved, activeId: navActiveId(props.apps, props.host), onOpen: openNavEntry, onNewChat: props.host.startSession, defaultIcon: organizerDefaultIcon, withTooltip: withTooltip }),
        props.eva ? h('span', { className: 'dshp-assistant-rail-divider', 'aria-hidden': true }) : null,
        props.eva ? h(PartnerAvatarButton, { partner: props.eva, active: props.evaActive }) : null,
      )
    }

    function PinnedNavigation(props) {
      var assistant = useSyncExternalStore(subscribe, snapshot, snapshot)
      var apps = useSyncExternalStore(assistantApps.subscribe, assistantApps.getSnapshot, assistantApps.getSnapshot)
      var host = useSyncExternalStore(hostNav.subscribe, hostNav.getSnapshot, hostNav.getSnapshot)
      var shortcutRows = useSyncExternalStore(host.shortcuts?.subscribe ?? noShortcuts.subscribe, host.shortcuts?.getSnapshot ?? noShortcuts.getSnapshot)
      var newChatKeys = shortcutRows.find(function (row) { return row.id === 'session.new' })?.keys
      var workspaceList = useSyncExternalStore(
        function (listener) { return workspaces.list.subscribe(listener) },
        function () { return workspaces.list.getSnapshot() },
        function () { return workspaces.list.getSnapshot() },
      )
      var officialBrowserHost = useRef(null)
      var officialWorkspaceHeader = useRef(null)
      var pinToastAnchor = useRef(null)
      var _customizing = useState(false)
      var customizing = _customizing[0] && props.wide
      var setCustomizing = _customizing[1]
      var pinnedIds = new Set(assistant.pinnedWorkspaceIds)
      var pinKey = assistant.pinnedWorkspaceIds.join('\u0000')

      function togglePin(workspaceId, checked) {
        var next = checked
          ? assistant.pinnedWorkspaceIds.concat(workspaceId)
          : assistant.pinnedWorkspaceIds.filter(function (id) { return id !== workspaceId })
        return savePins(next)
      }

      useLayoutEffect(function () {
        if (!props.wide) return undefined
        var host = officialBrowserHost.current
        var officialRoot = host?.firstElementChild
        if (!officialRoot) return undefined
        var markedGroups = []

        function clearGroupMarkers() {
          markedGroups.forEach(function (group) {
            delete group.dataset.dshpWorkspaceGroup
            delete group.dataset.dshpWorkspaceId
            delete group.dataset.dshpPinned
          })
          markedGroups = []
        }

        function restoreHeader() {
          var header = officialWorkspaceHeader.current
          if (!header || header.parentElement === officialRoot) return
          officialRoot.insertBefore(header, officialRoot.firstElementChild)
        }

        function arrange() {
          clearGroupMarkers()
          var header = officialWorkspaceHeader.current
          if (!header || !header.isConnected) {
            header = officialRoot.firstElementChild
            officialWorkspaceHeader.current = header
          }
          if (!header) return

          var tree = officialRoot.querySelector('[role="tree"]')
          var groups = tree
            ? Array.from(tree.children).filter(function (node) {
                return !node.matches('[role="treeitem"]')
                  && node.querySelector('[role="treeitem"]') !== null
              })
            : []
          if (groups.length < workspaceList.items.length || workspaceList.items.length === 0) {
            delete header.dataset.dshpWorkspacesHeader
            restoreHeader()
            return
          }

          header.dataset.dshpWorkspacesHeader = ''
          if (header.parentElement !== tree) tree.appendChild(header)
          groups.forEach(function (group, index) {
            var workspace = workspaceList.items[index]
            group.dataset.dshpWorkspaceGroup = ''
            if (workspace) group.dataset.dshpWorkspaceId = workspace.workspaceId
            group.dataset.dshpPinned = workspace && pinnedIds.has(workspace.workspaceId) ? 'true' : 'false'
            markedGroups.push(group)
          })
        }

        arrange()
        var observer = new MutationObserver(arrange)
        observer.observe(officialRoot, { childList: true, subtree: true })
        return function () {
          observer.disconnect()
          clearGroupMarkers()
          var header = officialWorkspaceHeader.current
          if (header) delete header.dataset.dshpWorkspacesHeader
          restoreHeader()
        }
      }, [props.wide, pinKey, workspaceList.items])

      var partners = assistant.partners
      var eva = evaOf(partners)
      var hiddenSessionIds = assistant.partnerEngineSessionIds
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
          : h(AppRows, { entries: entries, saved: savedApps, activeId: navActiveId(apps, host), onOpen: openNavEntry, onNewChat: host.startSession, newChatKeys: newChatKeys, defaultIcon: organizerDefaultIcon, onCustomize: function () { setCustomizing(true) } })
      var navigation = props.wide
        ? h(
            react.Fragment,
            null,
            products,
            h(PartnerGroup, { partners: partners, assistant: assistant, isActive: isPartnerActive }),
          )
        : h(RailNavigation, { eva: eva, apps: apps, host: host, saved: savedApps, evaActive: eva !== null && isPartnerActive(eva) })

      // A product page covers the chat, so no partner reads as open while one is shown.
      function isPartnerActive(partner) {
        return assistant.partnerPanelOpen && apps.activeId === null && assistant.activePartnerId === partner.id
      }

      return h(AvatarCache.Provider, { value: avatarCache }, h(
        'div',
        { className: 'dshp-assistant-browser', 'data-dshp-assistant-browser': true, 'data-wide': props.wide ? 'true' : 'false' },
        h(
          'section',
          { ref: pinToastAnchor, className: 'dshp-assistant-pinned', 'data-dshp-assistant-pinned': true, 'data-wide': props.wide ? 'true' : 'false', 'aria-label': '置顶' },
          h(
            'div',
            { className: 'dshp-assistant-pinned-chrome' },
            navigation,
            props.wide
              ? h('div', { className: 'dshp-assistant-pinned-header' }, h('span', null, '置顶项目'))
              : null,
          ),
        ),
        assistant.pinsError
          ? h(primitives.Toast, {
              text: assistant.pinsError,
              icon: h('svg', { viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor', 'aria-hidden': true }, h('path', { d: 'M12 3 2 21h20L12 3Z M12 9v5 M12 17v1' })),
              anchor: pinToastAnchor.current,
              onDone: function () { emit({ pinsError: '' }) },
            })
          : null,
        h(
          'div',
          { ref: officialBrowserHost, className: 'dshp-assistant-workspaces-official' },
          h(OfficialWorkspaceBrowserWithPinMenus, Object.assign({}, props, {
            OriginalBrowser: props.OfficialBrowser,
            pinnedWorkspaceIds: assistant.pinnedWorkspaceIds,
            pinsReady: assistant.pinsPhase === 'ready' && !assistant.pinsBusy,
            onTogglePin: togglePin,
            hiddenSessionIds: hiddenSessionIds,
          })),
        ),
      ))
    }

    // The open product page over Eva's chat. Pages that offer a companion get
    // Eva's chat in a floating window: her main task, so what is said there
    // lands in her timeline and her product tools answer (A-110). The window
    // keeps the chat mounted while it is collapsed only as long as the page is open.
    function AppStage(props) {
      var apps = props.apps
      var eva = props.eva
      var hostRef = useRef(null)
      var companionLauncherRef = useRef(null)
      var companionRef = useRef(null)
      var previousCompanionExpandedRef = useRef(false)
      var companionExpandedState = useState(false)
      var companionExpanded = companionExpandedState[0]
      var activeEntry = apps.entries.find(function (entry) { return entry.id === apps.activeId })
      var offersCompanion = activeEntry?.companionConversation === true && eva !== null
      var showCompanion = offersCompanion && companionExpanded
      function readEvaChat() { return eva ? chatStore.get(eva.id) : null }
      var evaChat = useSyncExternalStore(chatStore.subscribe, readEvaChat, readEvaChat)
      var evaRunning = evaChat?.running === true

      // The launcher shows Eva working even while her chat is not on screen.
      useEffect(function () {
        if (!offersCompanion) return undefined
        return chatStore.watch(eva.id)
      }, [offersCompanion, eva?.id])

      useEffect(function () {
        companionExpandedState[1](false)
      }, [apps.activeId])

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

      // Full screen is Eva's own chat: the page closes over it.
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
              h(PartnerChat, { store: chatStore, partnerId: eva.id, partner: eva, settings: props.settings }),
              companionControls)
          : null,
        offersCompanion && !showCompanion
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
          : null,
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
            h(entry.component, { active: selected, close: assistantApps.close }),
          )
        }),
      )
    }

    var presetFallback = ''
    var stagedPreset

    function currentSession() {
      var list = sessions.list.getSnapshot()
      var id = selectedSessionId()
      return id ? list.byId[id] : undefined
    }

    function visiblePresets(presets) {
      return presets.filter(function (preset) {
        return preset && preset.id !== ASSISTANT_PRESET && preset.broken === undefined
      })
    }

    // Built-in presets ship without metadata; their copy lives in the official agent-preset dictionary.
    var BUILT_IN_PRESET_COPY = { standard: 'Standard', ptc: 'Ptc', minimal: 'Minimal', cordis: 'Cordis' }

    function displayPreset(preset) {
      var key = preset.name === undefined && Object.hasOwn(BUILT_IN_PRESET_COPY, preset.id) ? BUILT_IN_PRESET_COPY[preset.id] : undefined
      if (key !== undefined) return { name: presetText('preset' + key + 'Name'), description: presetText('preset' + key + 'Description') }
      return { name: preset.name || preset.id, description: preset.description || '' }
    }

    function applyPreset() {
      var requested = stagedPreset
      var session = currentSession()
      if (!requested || !session) return Promise.resolve()
      if (!session.blank || session.projectionValues?.agentPreset === requested) {
        stagedPreset = undefined
        return Promise.resolve()
      }
      emit({ presetBusy: true, presetError: '' })
      return scope.remote.agentPresets.select(session.id, requested)
        .then(function (response) {
          var value = unwrap(response, 'agentPreset.select')
          stagedPreset = undefined
          emit({ presetBusy: false, presetCurrent: value, presetError: '' })
        })
        .catch(function (error) {
          stagedPreset = undefined
          emit({ presetBusy: false, presetCurrent: presetFallback, presetError: error.message || String(error) })
        })
    }

    function loadPresets() {
      return scope.remote.agentPresets.list()
        .then(function (response) {
          var value = unwrap(response, 'agentPreset.list')
          var options = visiblePresets(value.presets || [])
          presetFallback = options.find(function (preset) { return preset.isDefault })?.id || options[0]?.id || ''
          var session = currentSession()
          var selected = stagedPreset || (session?.projectionValues?.agentPreset !== ASSISTANT_PRESET ? session?.projectionValues?.agentPreset : '') || presetFallback
          emit({ presets: options, presetCurrent: selected, presetError: '' })
          if (session?.blank && session.projectionValues?.agentPreset === ASSISTANT_PRESET && presetFallback) {
            stagedPreset = presetFallback
            return applyPreset()
          }
          return undefined
        })
        .catch(function (error) {
          emit({ presetError: error.message || String(error) })
        })
    }

    function selectPreset(id) {
      if (id === ASSISTANT_PRESET || state.presetBusy) return
      stagedPreset = id
      emit({ presetCurrent: id, presetError: '' })
      applyPreset()
    }

    function PresetChip() {
      var assistant = useSyncExternalStore(subscribe, snapshot, snapshot)
      var _open = useState(false)
      var open = _open[0]
      var setOpen = _open[1]
      var anchor = useRef(null)
      useEffect(function () {
        loadPresets()
      }, [])
      if (assistant.presets.length === 0 || assistant.presetCurrent === '') return null
      var selected = assistant.presets.find(function (preset) { return preset.id === assistant.presetCurrent })
      var label = selected ? displayPreset(selected).name : assistant.presetCurrent
      return h(
        react.Fragment,
        null,
        h(primitives.Menu, {
          open: open,
          onClose: function () { setOpen(false) },
          items: assistant.presets.map(function (preset) {
            var copy = displayPreset(preset)
            return {
              id: preset.id,
              label: h(
                'span',
                { className: 'dshp-assistant-preset-item' },
                h('span', { className: 'dshp-assistant-preset-name' }, copy.name),
                h('span', { className: 'dshp-assistant-preset-desc' }, copy.description),
              ),
            }
          }),
          selectedId: assistant.presetCurrent,
          onSelect: function (id) {
            setOpen(false)
            selectPreset(id)
          },
          align: 'start',
          portal: true,
          anchor: h(
            'button',
            {
              ref: anchor,
              type: 'button',
              className: 'dshp-hero-chip',
              'data-dshp-assistant-preset': true,
              'aria-haspopup': 'menu',
              'aria-expanded': open,
              disabled: assistant.presetBusy,
              onClick: function () { setOpen(!open) },
            },
            mainIcon(h),
            h('span', { className: 'dshp-hero-chip-label' }, label),
            chevronIcon(h),
          ),
        }),
        assistant.presetError
          ? h(primitives.Toast, { text: '模式没有切换成功：' + assistant.presetError, icon: h(primitives.IconWarningOutlineRegular), anchor: anchor.current?.closest('[data-composer-card]') ?? anchor.current, onDone: function () { emit({ presetError: '' }) } })
          : null,
      )
    }

    // The folder the new conversation works in, as the official hero shows it: the workspace holding the session.
    function useSessionFolder() {
      var sessionId = useSyncExternalStore(
        function (listener) { return selection.subscribe(listener) },
        selectedSessionId,
        selectedSessionId,
      )
      var list = useSyncExternalStore(
        function (listener) { return workspaces.list.subscribe(listener) },
        function () { return workspaces.list.getSnapshot() },
        function () { return workspaces.list.getSnapshot() },
      )
      if (!sessionId) return null
      var workspace = (list.items || []).find(function (item) {
        return Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId)
      })
      return workspace && typeof workspace.path === 'string' ? workspace.path : null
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

    // The context row of the new conversation (DESIGN.md §7.4): after the official workspace picker come the mode and
    // the branch, separated as the design draws them.
    function HeroContext() {
      var path = useSessionFolder()
      return h(
        react.Fragment,
        null,
        h('span', { className: 'dshp-hero-divider', 'aria-hidden': true }),
        h(PresetChip),
        path ? h(BranchChip, { key: path, path: path }) : null,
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

      function renderWorkspaceChild(name, owner) {
        if (name !== 'sidebar.workspaces.directoryFlow') return null
        var entry = scope.slots.entries(name)[0]
        if (!entry || entry.component === undefined) return null
        var injected = typeof entry.inject === 'function' ? entry.inject() : {}
        return h(entry.component, Object.assign({}, injected, owner))
      }

      function reconcile() {
        if (stopped || disposeShadow !== undefined) return
        var next = officialWorkspaceBrowserEntry()
        if (next === undefined) return
        function AssistantWorkspaceBrowser(props) {
          return h(PinnedNavigation, Object.assign({}, props, {
            OfficialBrowser: next.component,
            renderSlot: renderWorkspaceChild,
          }))
        }
        disposeShadow = scope.slots.register(workspaceBrowserOptions(next), AssistantWorkspaceBrowser)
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
    scope.slots.inject('conversation.hero.agentPreset', function* () {
      yield scope.slots.register(
        { name: 'conversation.hero.agentPreset', id: 'assistant-hero-context', priority: -10, label: 'Agent preset and branch' },
        HeroContext,
      )
    })
    // The panel tells the sidebar whether a partner is shown. A panel restored without a choice opens the first
    // partner of the roster.
    // The panel carries the partner UI's token layer and portal root, so the
    // new-partner dialog sits over the chat with the chat's look.
    // A product page lives in this panel too: leaving the panel for a DSH session closes it.
    // What a partner's settings do to the roster, wherever its chat is shown.
    var partnerSettings = {
      call: call,
      onProfile: function () { schedulePartnerRefresh() },
      onDeleted: function (partnerId) {
        if (state.activePartnerId === partnerId) emit({ activePartnerId: null })
        loadPartners().catch(function () {})
      },
    }
    // Eva's chat on its own, with the token layer and portal root the partner panel gives it.
    function EvaChat() {
      var assistant = useSyncExternalStore(subscribe, snapshot, snapshot)
      var _container = useState(null)
      var eva = evaOf(assistant.partners.concat(assistant.hiddenPartners))
      return h(AvatarCache.Provider, { value: avatarCache },
        h(PortalContainer.Provider, { value: _container[0] },
          h(TooltipProvider, null,
            h('div', { ref: _container[1], className: 'dshp-partner-panel' },
              eva
                ? h(PartnerChat, { store: chatStore, partnerId: eva.id, partner: eva, settings: partnerSettings })
                : h('section', { className: 'dshp-partner-chat', 'aria-label': 'Eva' },
                    h('div', { className: 'pc-empty-page' },
                      h('p', { className: 'pc-empty' }, assistant.partnersPhase === 'ready' ? '还没有 Eva' : '正在读取伙伴…')))))))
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
      var activeApp = apps.entries.find(function (entry) { return entry.id === apps.activeId })
      // A product page gets the same band and panel as a chat: the band names the product (DESIGN.md §7.1).
      var body = activeApp !== undefined
        ? [
            h('header', { key: 'band', className: 'dshp-stage-band', 'data-window-drag': true }, h('h2', { className: 'pc-title' }, activeApp.label)),
            h('div', { key: 'stage', className: 'dshp-stage' },
              h(AppStage, { apps: apps, eva: evaOf(assistant.partners.concat(assistant.hiddenPartners)), settings: settings })),
          ]
        : assistant.activePartnerId === null
        ? h('section', { className: 'dshp-partner-chat', 'aria-label': 'HiEva' },
            h('div', { className: 'pc-empty-page' },
              h('p', { className: 'pc-empty' }, assistant.partnersPhase === 'ready' ? '还没有伙伴' : '正在读取伙伴…'),
              assistant.partnersPhase === 'ready' ? h('button', { type: 'button', className: 'pc-button', 'data-variant': 'primary', onClick: createPartner }, '新建伙伴') : null))
        : h(PartnerChat, { key: assistant.activePartnerId, store: chatStore, partnerId: assistant.activePartnerId, partner: partner, settings: settings })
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

    scope.slots.inject('main', function* () {
      yield scope.slots.register({ name: 'main', key: PARTNER_PANEL, label: 'HiEva 伙伴' }, PartnerPanel)
    })

    var stopPresetApply = sessions.list.subscribe(function () {
      applyPreset()
    })
    var stopSelection = selection.subscribe(function () {
      applyPreset()
    })
    var onFocus = function () {
      loadHiEva()
    }
    window.addEventListener('focus', onFocus)
    scope.effect(function () {
      return function () {
        stopPresetApply()
        stopSelection()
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
