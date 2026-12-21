import { ContextPanel } from './context-panel.js'
// @dsh-plugins/dsh-hub —— 浏览器半边。
//
// Vora Agent 设置页里的插件部分：「插件」页的 Vora 插件页签、「语音通话」页，以及外观、个性化页里各插件的设置块。
// 插件按 meta.settingsPlacement 放到对应位置（默认「插件」页）；每处都是同一张卡片：状态、启停开关与配置。
// 数据走宿主回环路由 /dsh-plugins/hub；密钥只显示「已保存/未设置」，永不下发。
import { Select as SelectPrimitive, Tooltip as TooltipPrimitive } from 'radix-ui'
import * as react from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Switch as HostSwitch } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  AiChipIcon, ArrowDown01Icon, HelpCircleIcon, HistoryIcon, Mic01Icon, PaintBoardIcon, PuzzleIcon, Settings02Icon, SparklesIcon,
} from '@hugeicons/core-free-icons'
import { setPluginEnabled } from './lifecycle.js'
import { PreviewAudio } from './preview-audio.js'
import { UPDATES_CSS, UpdateNotice, UpdatesSection, WhatsNew } from './updates-client.js'

    var h = react.createElement
    var useEffect = react.useEffect
    var useState = react.useState
    var useRef = react.useRef

    // The Plugins page's two groups: the apps in the sidebar, and everything that extends what Vora can do.
    var PLUGIN_GROUPS = [
      ['apps', '插件应用', function (plugin) { return plugin.layer === 'product' }],
      ['extensions', '扩展能力', function (plugin) { return plugin.layer !== 'product' }],
    ]
    // Each placement outside the Plugins page renders its plugins' panels through its own slot: one slot has one
    // declarer, and each page is a separate registration.
    function panelSlotFor(placement) {
      return placement === 'plugins' ? 'dsh-plugins.panel' : 'dsh-plugins.panel.' + placement
    }
    // Nav icons for every settings page, so the rail draws from one icon set (DESIGN.md §6.10).
    var SECTION_ICONS = {
      general: Settings02Icon,
      appearance: PaintBoardIcon,
      personalization: SparklesIcon,
      models: AiChipIcon,
      voice: Mic01Icon,
      plugins: PuzzleIcon,
      'vora-updates': HistoryIcon,
    }
    var PLUGIN_TITLES = {
      'assistant': '个人助理',
      'dsh-call': '语音通话',
      'dsh-workbench': '工作台',
      'dsh-content': '内容运营',
      'dsh-health': '健身饮食',
      'dsh-news': '资讯热点',
      'home': '米家智能家居',
      'agent-desktop': '桌面控制',
      'dsh-remote': '手机互联',
      'theme': 'Vora 主题',
      'win-aigc': '本地生成',
      'xiaohongshu': '小红书',
      'douyin': '抖音',
    }
    var NS = 'dsh-plugins'
    var zh = {
      tab: 'Vora 插件',
      voice: '语音通话',
      voiceSwitch: '开启语音通话',
      voiceNotReadyHint: '语音通话与角色互动暂未开放，敬请期待',
      updates: '更新日志',
      notifications: '通知',
      notificationsHint: '任务完成、伙伴消息时提醒你',
      notReady: '暂未开放',
      notInstalled: '未安装',
      themeHint: '关闭后回到 DSH 官方外观',
      assistantRules: 'Vora 主任务与伙伴',
      empty: '未发现已安装的 Vora 插件。',
      errorPrefix: '加载失败：',
      loading: '加载中…',
      enabled: '已启用',
      disabled: '已禁用',
      phaseActive: '运行中',
      phaseFailed: '异常',
      phasePending: '等待中',
      phaseLoading: '加载中',
      phaseUnloading: '卸载中',
      stageBeta: 'Beta',
      versionUnknown: '未知版本',
      descriptionEmpty: '',
      toggleEnable: '启用',
      toggleDisable: '禁用',
      apiKey: 'API 密钥',
      apiKeyStored: '已保存，留空不改动',
      apiKeyUnset: '未设置',
      saving: '保存中…',
      saved: '已保存',
      unsaved: '未保存',
      retry: '重试',
      restoreDefaults: '恢复默认',
      confirmRestoreDefaults: '确认恢复默认',
      restoreFieldDefault: '恢复默认',
      invalidInteger: '请输入整数',
      invalidFormat: '格式不正确',
      outOfRange: '取值范围 {min}–{max}',
      zeroOrMin: '填 0，或不小于 {min}',
      invalidFields: '有字段未通过校验，修正后自动保存',
      field: '字段',
      searchOptions: '搜索音色',
      noOptions: '无匹配项',
      preview: '试听',
      stopPreview: '停止',
      previousPreview: '上一个',
      nextPreview: '下一个',
      previewLoading: '生成试听中…',
      previewPlaying: '正在试听',
      previewHint: '',
      open: '展开',
      close: '收起',
      unknownField: '未知字段',
    }
    var en = {
      tab: 'Vora plugins',
      voice: 'Voice calls',
      voiceSwitch: 'Turn on voice calls',
      voiceNotReadyHint: 'Voice calls and character interaction are coming soon.',
      updates: 'Changelog',
      notifications: 'Notifications',
      notificationsHint: 'Alerts when a task finishes or a partner messages you',
      notReady: 'Not available yet',
      notInstalled: 'Not installed',
      themeHint: 'Turn off to return to the official DSH look',
      assistantRules: 'Vora main task and partners',
      empty: 'No Vora plugins found.',
      errorPrefix: 'Failed to load: ',
      loading: 'Loading…',
      enabled: 'Enabled',
      disabled: 'Disabled',
      phaseActive: 'Active',
      phaseFailed: 'Failed',
      phasePending: 'Pending',
      phaseLoading: 'Loading',
      phaseUnloading: 'Unloading',
      stageBeta: 'Beta',
      versionUnknown: 'unknown version',
      descriptionEmpty: '',
      toggleEnable: 'Enable',
      toggleDisable: 'Disable',
      apiKey: 'API key',
      apiKeyStored: 'stored, leave empty to keep',
      apiKeyUnset: 'not set',
      saving: 'Saving…',
      saved: 'Saved',
      unsaved: 'Unsaved',
      retry: 'Retry',
      restoreDefaults: 'Restore defaults',
      confirmRestoreDefaults: 'Confirm restore',
      restoreFieldDefault: 'Restore default',
      invalidInteger: 'Enter a whole number',
      invalidFormat: 'Invalid format',
      outOfRange: 'Allowed range {min}–{max}',
      zeroOrMin: 'Enter 0 or at least {min}',
      invalidFields: 'Fix the highlighted fields; they save automatically',
      field: 'Field',
      searchOptions: 'Search options',
      noOptions: 'No matching options.',
      preview: 'Preview',
      stopPreview: 'Stop',
      previousPreview: 'Previous',
      nextPreview: 'Next',
      previewLoading: 'Generating preview…',
      previewPlaying: 'Playing preview',
      previewHint: '',
      open: 'Expand',
      close: 'Collapse',
      unknownField: 'Unknown field',
    }

    // Components read only the --dshp-* layer. It maps the Vora contract published by dsh-theme (`--vora-*`) with the
    // official DSH tokens as fallbacks, so the form looks official without the theme. Portaled popovers and tooltips
    // carry the same layer.
    var SETTINGS_CSS = [
      '.dshp-section,.dshp-pref-row,.dshp-select-popover,.dshp-tooltip,.dshp-whatsnew,.dshp-update-card,.dshp-version-menu{--dshp-accent:var(--vora-primary,var(--dsw-alias-state-business-primary,#3b76f6));--dshp-on-accent:var(--vora-on-primary,#fff);--dshp-text:var(--vora-ink,var(--dsw-alias-label-primary));--dshp-text-2:var(--vora-muted,var(--dsw-alias-label-secondary));--dshp-text-3:var(--vora-faint,var(--dsw-alias-label-tertiary,rgba(127,127,127,.8)));--dshp-border:var(--vora-line,var(--dsw-alias-border-l1,rgba(127,127,127,.22)));--dshp-border-strong:var(--vora-line-strong,var(--dsw-alias-border-l2,rgba(127,127,127,.34)));--dshp-ground:var(--vora-elevate,var(--dsw-alias-bg-layer-2,#fff));--dshp-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08)));--dshp-switch-off:var(--vora-line-strong,var(--dsw-alias-interactive-bg-hover-accent,rgba(127,127,127,.28)));--dshp-danger:var(--vora-error,var(--dsw-alias-state-error-primary,#d73a49));--dshp-ok:var(--vora-success,var(--dsw-alias-state-success-primary,#2a9d63));--dshp-warn:var(--vora-warning,var(--dsw-alias-state-warn-label,var(--dshp-text-2)));--dshp-primary-fill:var(--vora-primary,var(--dsw-alias-button-primary-fill,#171c26));--dshp-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));--dshp-primary-pressed:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));--dshp-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,#fff));--dshp-tooltip-bg:var(--vora-ink,var(--dsw-alias-tooltip-bg,#2e3440));--dshp-tooltip-text:var(--vora-canvas,var(--dsw-static-neutral-bluish-00,#fff));--dshp-radius-pill:var(--vora-radius-full,9999px);--dshp-radius-action:var(--vora-radius-button,var(--dsw-radius-sm,8px));--dshp-radius-inner:var(--vora-radius-input,8px);--dshp-radius-sm:var(--vora-radius-sm,8px);--dshp-radius-card:var(--vora-radius-card,12px);--dshp-motion-instant:80ms;--dshp-motion-fast:var(--vora-duration-feedback,150ms);--dshp-motion-base:200ms;--dshp-ease-out:cubic-bezier(.16,1,.3,1);--dshp-ease-move:cubic-bezier(.4,0,.2,1);--dshp-float-surface:var(--vora-glass-panel,var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1,#fff)));--dshp-float-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));--dshp-shadow-menu:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 12px 32px rgba(0,0,0,.18)))}',
      '.dshp-section{max-width:720px;color:var(--dshp-text);display:flex;flex-direction:column;gap:14px}',
      '.dshp-heading{margin:0;font-size:18px;font-weight:600;line-height:1.4}',
      '.dshp-panel{min-width:0;display:flex;flex-direction:column;gap:12px}',
      '.dshp-layer{display:flex;flex-direction:column;gap:8px;margin-top:6px}.dshp-layer-heading{margin:0;padding:0 2px;font-size:12px;font-weight:600;color:var(--dshp-text-3);letter-spacing:.02em}',
      '.dshp-empty,.dshp-note{color:var(--dshp-text-3);margin:0;font-size:12px;line-height:1.5}.dshp-empty{font-size:13px}',
      '.dshp-alert{margin:0;padding:8px 12px;border-radius:var(--dshp-radius-inner);background:color-mix(in srgb,var(--dshp-danger) 9%,transparent);color:var(--dshp-danger);font-size:12px;line-height:1.5;overflow-wrap:anywhere}',
      // Card: the header row carries identity, the form actions and the enable switch; it sticks while the form scrolls.
      '.dshp-card{border:1px solid var(--dshp-border);background:transparent;border-radius:var(--dshp-radius-card);transition:border-color var(--dshp-motion-fast)}',
      '.dshp-card[data-open=true]{border-color:var(--dshp-border-strong)}',
      '.dshp-card-header{display:flex;align-items:center;flex-wrap:wrap;column-gap:12px;row-gap:8px;min-height:48px;padding:8px 16px;box-sizing:border-box;border-radius:inherit}',
      '.dshp-card[data-open=true] .dshp-card-header{position:sticky;top:0;z-index:2;background:var(--dshp-ground);border-radius:var(--dshp-radius-card) var(--dshp-radius-card) 0 0}',
      '.dshp-card-lead{flex:1 1 220px;min-width:0;display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;min-height:32px}.dshp-card-lead[data-clickable=true]{cursor:pointer}',
      '.dshp-row-main{min-width:0;display:flex;align-items:center;gap:8px}',
      '.dshp-card-trail{display:flex;align-items:center;gap:12px;flex:none;margin-left:auto}',
      '.dshp-card-toggle{appearance:none;display:grid;place-items:center;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:var(--dshp-radius-inner);background:none;color:var(--dshp-text-3);font:inherit}',
      'button.dshp-card-toggle{cursor:pointer}button.dshp-card-toggle:hover{background:var(--dshp-hover);color:var(--dshp-text)}',
      '.dshp-card-hint{flex-basis:100%;color:var(--dshp-text-3);font-size:12px;line-height:1.5}',
      // A row on a host page (通用 › 通知) matches the host's own preference rows.
      '.dshp-pref-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:16px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}',
      '.dshp-pref-title{display:flex;align-items:center;gap:8px;font-size:14px;line-height:20px}',
      '.dshp-pref-hint{margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
      '.dshp-pref-row[aria-disabled=true] .dshp-pref-title,.dshp-pref-row[aria-disabled=true] .dshp-pref-hint{opacity:.55}',
      '.dshp-appearance{padding:16px 0}',
      '.dshp-row-name{font-size:14px;font-weight:600;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dshp-badge{white-space:nowrap;background:var(--dshp-hover);color:var(--dshp-text-2);border-radius:var(--dshp-radius-pill);padding:1px 8px;font-size:11px;font-weight:500;line-height:17px;flex:none}',
      '.dshp-badge-bad{background:color-mix(in srgb,var(--dshp-danger) 14%,transparent);color:var(--dshp-danger)}',
      '.dshp-unsaved{display:inline-flex;align-items:center;gap:5px;flex:none;color:var(--dshp-text-2);font-size:11px;font-weight:500;line-height:17px}.dshp-unsaved::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--dshp-accent)}',
      '.dshp-chevron{flex:none;transition:transform var(--dshp-motion-base) var(--dshp-ease-move)}.dshp-card[data-open=true] .dshp-chevron{transform:rotate(180deg)}',
      '.dshp-card-status{color:var(--dshp-text-3);font-size:12px;line-height:1.5;white-space:nowrap}.dshp-card-status:empty{display:none}',
      '.dshp-card-alert{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 16px 8px}',
      '.dshp-card-body{border-top:1px solid var(--dshp-border);margin:0 16px;padding:4px 0 12px}',
      // Fields
      '.dshp-field{display:flex;flex-direction:column;gap:6px;padding:10px 0}',
      '.dshp-field[data-inline=true]{flex-direction:row;align-items:center;justify-content:space-between;gap:6px 16px;min-height:44px;padding:6px 0;flex-wrap:wrap}',
      '.dshp-field+.dshp-field{border-top:1px solid color-mix(in srgb,var(--dshp-border) 72%,transparent)}',
      '.dshp-field-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.dshp-field-label{display:flex;align-items:center;gap:4px;color:var(--dshp-text);font-size:13px;font-weight:500;line-height:1.5}',
      '.dshp-help{appearance:none;display:inline-grid;place-items:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:none;color:var(--dshp-text-3);cursor:help;flex:none}.dshp-help:hover,.dshp-help[data-state=delayed-open],.dshp-help[data-state=instant-open]{color:var(--dshp-text)}',
      // Matches the official tooltip bubble; it portals above the settings overlay.
      '.dshp-tooltip{z-index:1002;box-sizing:border-box;max-width:min(320px,calc(100vw - 24px));padding:6px 10px;border-radius:var(--dshp-radius-sm);background:var(--dshp-tooltip-bg);color:var(--dshp-tooltip-text);font-size:12px;font-weight:500;line-height:18px;white-space:pre-line;box-shadow:var(--dshp-shadow-menu)}',
      '.dshp-row-value{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;min-width:0;margin-left:auto}',
      '.dshp-row-text{color:var(--dshp-text-2);font-size:12px;line-height:1.5;font-variant-numeric:tabular-nums}.dshp-row-text[data-tone=ok]{color:var(--dshp-ok)}.dshp-row-text[data-tone=warn]{color:var(--dshp-warn)}',
      '.dshp-field[data-inline=true]>.dshp-field-label{flex:1;min-width:140px}',
      '.dshp-field[data-inline=true]>.dshp-input,.dshp-field[data-inline=true]>.dshp-select-root,.dshp-field[data-inline=true]>.dshp-range,.dshp-row-value>.dshp-range{width:min(260px,100%);flex:none}',
      '.dshp-field-error{color:var(--dshp-danger);font-size:12px;line-height:1.5;flex-basis:100%;text-align:right}',
      '.dshp-input,.dshp-textarea{border:1px solid var(--dshp-border-strong);background:transparent;font:inherit;color:var(--dshp-text);border-radius:var(--dshp-radius-inner);font-size:13px;line-height:1.5;box-sizing:border-box;width:100%}',
      '.dshp-input{height:32px;padding:0 14px;border-radius:var(--dshp-radius-action)}',
      '.dshp-textarea{min-height:84px;padding:8px 12px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;tab-size:2}',
      '.dshp-input::placeholder,.dshp-textarea::placeholder{color:var(--dshp-text-3)}',
      // Number fields show no browser spinner (U-001); the value is typed and checked against the declared range.
      '.dshp-input[type=number]{-moz-appearance:textfield;appearance:textfield}.dshp-input[type=number]::-webkit-inner-spin-button,.dshp-input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}',
      '.dshp-input,.dshp-textarea{transition:border-color var(--dshp-motion-fast)}.dshp-input:focus,.dshp-textarea:focus{border-color:var(--dshp-text-2)}',
      '.dshp-input[aria-invalid=true],.dshp-textarea[aria-invalid=true]{border-color:var(--dshp-danger)}',
      '.dshp-range{display:flex;align-items:center;gap:12px}.dshp-range input{flex:1;min-width:0;accent-color:var(--dshp-accent)}.dshp-range output{min-width:56px;text-align:right;font-size:12px;color:var(--dshp-text-2);font-variant-numeric:tabular-nums}',
      // Groups are disclosure rows on the card, not boxes sunk into it (U-101): transparent, set off by the row line.
      '.dshp-config-group{border-top:1px solid var(--dshp-border)}',
      // The disclosure marker is our own chevron, not the browser's triangle (U-001).
      '.dshp-config-group summary{display:flex;align-items:center;gap:8px;list-style:none;cursor:pointer;font-size:13px;font-weight:600;padding:14px 0;color:var(--dshp-text);user-select:none;border-radius:var(--dshp-radius-inner)}.dshp-config-group summary::-webkit-details-marker{display:none}',
      '.dshp-config-group summary::before{content:"";flex:none;width:5px;height:5px;margin:0 2px;border-right:1.5px solid var(--dshp-text-3);border-bottom:1.5px solid var(--dshp-text-3);transform:rotate(-45deg);transition:transform var(--dshp-motion-base) var(--dshp-ease-move)}.dshp-config-group[open]>summary::before{transform:rotate(45deg)}',
      '.dshp-config-group[open]>summary{border-bottom:1px solid var(--dshp-border)}',
      // Switch
      '.dshp-switch{appearance:none;font:inherit;cursor:pointer;border:none;background:none;padding:0;position:relative;width:28px;height:16px;border-radius:var(--dshp-radius-pill);flex:none}',
      '.dshp-switch-track{position:absolute;inset:0;border-radius:var(--dshp-radius-pill);background:color-mix(in srgb,var(--vora-ink) 18%,transparent);transition:background var(--dshp-motion-fast)}',
      '.dshp-switch[aria-checked=true] .dshp-switch-track{background:var(--vora-primary)}.dshp-switch[aria-checked=true] .dshp-switch-knob{background:var(--vora-on-primary)}',
      '.dshp-switch-knob{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:var(--dshp-radius-pill);background:var(--vora-elevate);box-shadow:0 1px 2px rgba(0,0,0,.25);transition:transform var(--dshp-motion-base) var(--dshp-ease-move)}',
      '.dshp-switch[aria-checked=true] .dshp-switch-knob{transform:translateX(12px)}',
      '.dshp-switch:disabled{cursor:default;opacity:.5}.dshp-switch::after{content:"";position:absolute;inset:-6px;border-radius:inherit}',
      // Buttons: primary follows the official black/white primary so a 12px label keeps AA contrast on every theme.
      // Pill buttons (DESIGN.md §6.1): only the ::before face layer moves on press; label, icon and hit area stay put.
      '.dshp-btn{--dshp-btn-face:transparent;--dshp-btn-line:transparent;appearance:none;position:relative;isolation:isolate;font:inherit;cursor:pointer;border:0;border-radius:var(--dshp-radius-action);height:32px;padding:0 24px;font-size:13px;font-weight:500;line-height:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;color:var(--dshp-text);background:none;flex:none;transition:color var(--dshp-motion-fast)}',
      '.dshp-btn::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:inherit;border:1px solid var(--dshp-btn-line);background:var(--dshp-btn-face);transition:inset var(--dshp-motion-instant) var(--dshp-ease-out),background-color var(--dshp-motion-fast),border-color var(--dshp-motion-fast)}',
      '.dshp-btn:active:not(:disabled)::before{inset:1px}',
      '.dshp-btn:disabled{cursor:default;opacity:.4}',
      '.dshp-btn-sm{height:28px;padding:0 12px}',
      '.dshp-btn-ghost{--dshp-btn-line:var(--dshp-border-strong)}',
      '.dshp-btn-ghost:hover:not(:disabled),.dshp-btn-quiet:hover:not(:disabled){--dshp-btn-face:var(--dshp-hover)}',
      '.dshp-btn-ghost:active:not(:disabled),.dshp-btn-quiet:active:not(:disabled){--dshp-btn-face:var(--dsw-alias-interactive-bg-active,var(--dshp-hover))}',
      '.dshp-btn-quiet{color:var(--dshp-text-2)}.dshp-btn-quiet:hover:not(:disabled){color:var(--dshp-text)}',
      '.dshp-btn-primary{--dshp-btn-face:var(--dshp-primary-fill);color:var(--dshp-on-primary)}',
      '.dshp-btn-primary:hover:not(:disabled){--dshp-btn-face:var(--dshp-primary-hover)}.dshp-btn-primary:active:not(:disabled){--dshp-btn-face:var(--dshp-primary-pressed)}',
      '.dshp-btn-danger{--dshp-btn-line:var(--dshp-border-strong);color:var(--dshp-danger)}.dshp-btn-danger:hover:not(:disabled){--dshp-btn-face:color-mix(in srgb,var(--dshp-danger) 10%,transparent)}',
      '.dshp-btn[aria-pressed=true]{--dshp-btn-face:var(--dshp-hover);--dshp-btn-line:var(--dshp-border-strong);color:var(--dshp-text)}',
      // No focus rings (DESIGN.md §6.2, U-034): only a text field marks focus, with its own 1px border.
      '.dshp-section :focus,.dshp-select-popover :focus,.dshp-section :focus-visible,.dshp-select-popover :focus-visible{outline:none}',
      // Panels contributed through dsh-plugins.panel
      '.dshp-panel-section{display:flex;flex-direction:column;padding:12px 0 0}.dshp-panel-section-head{padding-bottom:2px}.dshp-panel-section+.dshp-panel-section,.dshp-field+.dshp-panel-section{border-top:1px solid color-mix(in srgb,var(--dshp-border) 72%,transparent)}',
      '.dshp-panel-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.dshp-panel-section-title{display:flex;align-items:center;gap:4px;margin:0;font-size:12px;font-weight:600;line-height:1.5;color:var(--dshp-text-3);letter-spacing:.02em}',
      // Select (Radix)
      '.dshp-select-root{position:relative;display:flex;width:100%;min-width:0}',
      '.dshp-select-search{display:grid;grid-template-columns:minmax(140px,180px) minmax(0,1fr);gap:8px;min-width:0}',
      '.dshp-audio-preview{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:8px}.dshp-preview-controls{display:flex;align-items:center;flex-wrap:wrap;gap:6px}.dshp-preview-position{color:var(--dshp-text-3);font-size:12px;font-variant-numeric:tabular-nums}',
      '.dshp-select-trigger{box-sizing:border-box;display:flex;width:100%;height:32px;min-width:0;align-items:center;gap:8px;padding:0 12px 0 14px;border:1px solid var(--dshp-border-strong);border-radius:var(--dshp-radius-action);transition:background-color var(--dshp-motion-fast),border-color var(--dshp-motion-fast);background:transparent;color:var(--dshp-text);font:inherit;font-size:13px;line-height:1.5;text-align:left;cursor:pointer}',
      '.dshp-select-trigger:hover:not(:disabled){background:var(--dshp-hover)}',
      '.dshp-select-trigger:disabled{cursor:not-allowed;opacity:.48}',
      '.dshp-select-value{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshp-select-chevron{flex:none;color:var(--dshp-text-3);transition:transform var(--dshp-motion-base) var(--dshp-ease-move)}',
      '.dshp-select-trigger[data-state=open] .dshp-select-chevron{transform:rotate(180deg)}',
      // The body Portal must sit above DSH's settings overlay (z-index: 1000).
      '.dshp-select-popover{z-index:1001;box-sizing:border-box;width:var(--radix-select-trigger-width);max-height:var(--radix-select-content-available-height);overflow:hidden;border:0;border-radius:var(--dshp-radius-card);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);box-shadow:var(--dshp-shadow-menu);color:var(--dshp-text);transform-origin:var(--radix-select-content-transform-origin)}',
      '.dshp-select-viewport{padding:4px}',
      '.dshp-select-option{display:flex;width:100%;min-height:34px;align-items:center;gap:8px;padding:6px 8px;border-radius:var(--dshp-radius-inner);font-size:13px;line-height:20px;cursor:pointer;user-select:none;box-sizing:border-box}',
      '.dshp-select-option[data-highlighted]{background:var(--dshp-hover);outline:none}',
      '.dshp-select-option[data-disabled]{cursor:not-allowed;opacity:.45}',
      '.dshp-select-option-label{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshp-select-check{width:16px;flex:none;text-align:center;color:var(--dshp-text)}',
      '.dshp-select-scroll{display:flex;height:24px;align-items:center;justify-content:center;color:var(--dshp-text-3)}',
      '@media (prefers-reduced-motion:reduce){.dshp-card,.dshp-chevron,.dshp-config-group summary::before,.dshp-switch-track,.dshp-switch-knob,.dshp-select-chevron,.dshp-btn,.dshp-btn::before,.dshp-input,.dshp-textarea,.dshp-select-trigger{transition:none}.dshp-btn:active:not(:disabled)::before{inset:0}}',
    ].join('\n')

    var cssTagId = '@dsh-plugins/dsh-hub/settings.css'
    function ensureCss() {
      if (document.querySelector('style[data-plugin-css="' + cssTagId + '"]') === null) {
        var tag = document.createElement('style')
        tag.dataset.plugin = '@dsh-plugins/dsh-hub'
        tag.dataset.pluginCss = cssTagId
        tag.textContent = SETTINGS_CSS + '\n' + UPDATES_CSS
        document.head.appendChild(tag)
      }
    }

    function labels() {
      var lang = (document.documentElement.lang || navigator.language || 'en').toLowerCase()
      return lang.indexOf('zh') === 0 ? zh : en
    }

    function loadSummary() {
      return fetch('/dsh-plugins/hub').then((res) =>
        res.json().then((body) => {
          if (!res.ok) throw new Error(body.error || 'load failed')
          return body
        }),
      )
    }

    function postAction(payload) {
      return fetch('/dsh-plugins/hub', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((res) =>
        res.json().then((body) => {
          if (!res.ok) throw new Error(body.error || 'save failed')
          return body
        }),
      )
    }

    function supportsTextSecurity() {
      try {
        return typeof CSS === 'object' && CSS !== null && typeof CSS.supports === 'function' && CSS.supports('-webkit-text-security', 'disc') === true
      } catch {
        return false
      }
    }

    function secretFieldProps() {
      // 真 password 输入会勾出 iCloud 钥匙串保存弹窗（对一个永远为空的字段）；
      // text-security 只在视觉上掩码，钥匙串与无障碍树的代价换来不打扰。
      if (!supportsTextSecurity()) return { type: 'password', autoComplete: 'off' }
      return {
        type: 'text',
        autoComplete: 'off',
        autoCorrect: 'off',
        autoCapitalize: 'off',
        spellCheck: false,
        style: { WebkitTextSecurity: 'disc' },
      }
    }

    function pristineFieldValue(plugin, field) {
      if (field.key in plugin.config) return plugin.config[field.key]
      if (Object.prototype.hasOwnProperty.call(field, 'default')) return field.default
      return ''
    }

    function seedDraft(plugin) {
      var draft = {}
      var fields = plugin.schema ? plugin.schema.fields || [] : []
      for (var i = 0; i < fields.length; i++) {
        var field = fields[i]
        draft[field.key] = field.type === 'secret' ? '' : pristineFieldValue(plugin, field)
      }
      return draft
    }

    function defaultFieldValue(field) {
      return Object.prototype.hasOwnProperty.call(field, 'default') ? field.default : ''
    }

    function sameValue(a, b) {
      return String(a) === String(b)
    }

    // Visibility is declared by each plugin's schema; Hub never names plugin fields. Only visible fields count as edits
    // and only they are saved, so a value hidden by switching a controlling select is never written behind the user's back.
    function isFieldVisible(schema, field, draft) {
      if (field.hidden === true) return false
      if (field.contextRule && schema.contextRulesHidden === true) return false
      var when = field.visibleWhen
      if (!when) return true
      var value = draft[when.key]
      if (Array.isArray(when.in)) return when.in.includes(value)
      if (Array.isArray(when.notIn)) return !when.notIn.includes(value)
      return true
    }

    function format(template, values) {
      return template.replace(/\{(\w+)\}/g, function (match, name) { return name in values ? String(values[name]) : match })
    }

    // Mirrors the host's integer bounds (each number field declares its own) and text patterns, so a save never fails
    // after the fact.
    function fieldError(field, value, t2) {
      if (field.type === 'text' && typeof field.pattern === 'string') return new RegExp(field.pattern).test(String(value).trim()) ? '' : t2.invalidFormat
      if (field.type !== 'number') return ''
      var number = typeof value === 'number' ? value : String(value).trim() === '' ? NaN : Number(value)
      if (!Number.isSafeInteger(number)) return t2.invalidInteger
      if (number < field.min || number > field.max) return format(t2.outOfRange, { min: field.min, max: field.max })
      if (Number.isSafeInteger(field.zeroOrMin) && number !== 0 && number < field.zeroOrMin) return format(t2.zeroOrMin, { min: field.zeroOrMin })
      return ''
    }

    function isFieldEdited(plugin, field, draft) {
      return field.type === 'secret' ? draft[field.key] !== '' : !sameValue(draft[field.key], pristineFieldValue(plugin, field))
    }

    // A text rule equal to its built-in default is stored as "no override", so it keeps following future default updates.
    function configPatch(plugin, fields, draft) {
      var config = {}
      for (var i = 0; i < fields.length; i++) {
        var field = fields[i]
        if (!isFieldEdited(plugin, field, draft)) continue
        var value = draft[field.key]
        if (field.type === 'number') value = Number(value)
        else if (field.emptyUsesDefault === true && sameValue(value, defaultFieldValue(field))) value = ''
        config[field.key] = value
      }
      return config
    }

    function defaultsDraft(fields, draft) {
      var next = Object.assign({}, draft)
      for (var i = 0; i < fields.length; i++) {
        if (fields[i].type !== 'secret') next[fields[i].key] = defaultFieldValue(fields[i])
      }
      return next
    }

    var TYPING_IDLE_MS = 600

    function apply(ctx) {
      ctx.inject(['slots', 'locale', 'connection'], (scope) => {
        ctx.effect(() => scope.locale.register(NS, { zh, en }), 'dsh-hub: dictionaries')
        var t = scope.locale.bind(NS)
        ensureCss()

        function Switch(props) {
          var trackProps = { className: 'dshp-switch-track' }
          var knobProps = { className: 'dshp-switch-knob' }
          return h(
            'button',
            {
              type: 'button',
              role: 'switch',
              'aria-checked': props.checked,
              'aria-label': props.label,
              title: props.label,
              className: 'dshp-switch',
              disabled: props.disabled === true,
              onClick: props.onToggle,
            },
            h('span', trackProps),
            h('span', knobProps),
          )
        }

        function Select(props) {
          var options = Array.isArray(props.options) ? props.options : []
          var valueId = props.value === undefined || props.value === null ? '' : String(props.value)
          var selectedIndex = options.findIndex(function (option) { return String(option.value) === valueId })
          var radixValue = selectedIndex < 0 ? '' : 'option:' + selectedIndex

          function change(nextValue) {
            var index = Number(nextValue.slice('option:'.length))
            var option = options[index]
            if (option && option.disabled !== true) props.onValueChange(option.value)
          }

          return h(
            SelectPrimitive.Root,
            { value: radixValue, disabled: props.disabled === true || options.length === 0, onValueChange: change },
            h(
              'span',
              { className: 'dshp-select-root', 'data-slot': 'select' },
              h(
                SelectPrimitive.Trigger,
                {
                  id: props.id,
                  name: props.name,
                  'aria-label': props.ariaLabel,
                  'aria-required': props.required === true ? 'true' : undefined,
                  className: 'dshp-select-trigger',
                  'data-slot': 'select-trigger',
                },
                // Radix drops className on Value and ItemText, so the layout classes sit on a wrapping span.
                h('span', { className: 'dshp-select-value' }, h(SelectPrimitive.Value, { placeholder: props.placeholder || '请选择' })),
                h(SelectPrimitive.Icon, { asChild: true }, h(HugeiconsIcon, { icon: ArrowDown01Icon, size: 14, className: 'dshp-select-chevron', strokeWidth: 1.5, 'aria-hidden': true })),
              ),
            ),
            h(SelectPrimitive.Portal, null,
              h(SelectPrimitive.Content, { className: 'dshp-select-popover', position: 'popper', align: 'start', sideOffset: 4, collisionPadding: 12, onEscapeKeyDown: function (event) { event.stopPropagation() } },
                h(SelectPrimitive.ScrollUpButton, { className: 'dshp-select-scroll', 'aria-hidden': true }, '⌃'),
                h(SelectPrimitive.Viewport, { className: 'dshp-select-viewport' },
                  options.map(function (option, index) {
                    return h(SelectPrimitive.Item, { key: 'option:' + index, value: 'option:' + index, disabled: option.disabled === true, className: 'dshp-select-option', 'data-slot': 'select-item' },
                      h('span', { className: 'dshp-select-option-label' }, h(SelectPrimitive.ItemText, null, option.label)),
                      h(SelectPrimitive.ItemIndicator, { className: 'dshp-select-check', 'aria-hidden': true }, '✓'),
                    )
                  }),
                ),
                h(SelectPrimitive.ScrollDownButton, { className: 'dshp-select-scroll', 'aria-hidden': true }, '⌄'),
              ),
            ),
          )
        }

        function AudioPreview(props) {
          var playback = useState({ phase: 'idle', error: '' })
          var request = useState(null)
          var audio = useRef(null)
          var player = useState(function () { return new PreviewAudio(playback[1], { createAudio: function () { return audio.current } }) })[0]
          var payload = JSON.stringify(props.values)
          var path = props.path
          useEffect(function () {
            player.stop()
            if (request[0] && request[0].payload === payload) player.play(path, payload)
            return function () { player.stop() }
          }, [path, payload, request[0], player])
          var index = props.options.findIndex(function (option) { return option.value === props.value })
          var busy = playback[0].phase === 'loading' || playback[0].phase === 'playing'
          function move(offset) {
            var option = props.options[index + offset]
            if (!option) return
            var values = Object.assign({}, props.values, { [props.fieldKey]: option.value })
            props.onValueChange(option.value)
            request[1]({ payload: JSON.stringify(values) })
          }
          return h('div', { className: 'dshp-audio-preview' },
            h('audio', { ref: audio, preload: 'none' }),
            h('div', { className: 'dshp-preview-controls' },
              h('button', { type: 'button', className: 'dshp-btn dshp-btn-ghost dshp-btn-sm', onClick: function () { request[1](busy ? null : { payload: payload }) } }, busy ? props.t.stopPreview : props.t.preview),
              h('button', { type: 'button', className: 'dshp-btn dshp-btn-ghost dshp-btn-sm', disabled: index <= 0, onClick: function () { move(-1) } }, props.t.previousPreview),
              h('button', { type: 'button', className: 'dshp-btn dshp-btn-ghost dshp-btn-sm', disabled: index < 0 || index >= props.options.length - 1, onClick: function () { move(1) } }, props.t.nextPreview),
              h('span', { className: 'dshp-preview-position' }, (index + 1) + ' / ' + props.options.length)),
            h('p', { className: 'dshp-note', role: 'status' }, playback[0].phase === 'loading' ? props.t.previewLoading : playback[0].phase === 'playing' ? props.t.previewPlaying : props.t.previewHint),
            playback[0].error ? h('p', { className: 'dshp-note', role: 'alert' }, playback[0].error) : null)
        }

        function SearchableSelect(props) {
          var search = useState('')
          var query = search[0].trim().toLocaleLowerCase()
          var matches = props.options.filter(function (option) { return option.label.toLocaleLowerCase().includes(query) })
          var selected = props.options.find(function (option) { return option.value === props.value })
          var options = selected && !matches.includes(selected) ? [selected].concat(matches) : matches
          return h('div', { className: 'dshp-select-search' },
            h('input', {
              type: 'search', className: 'dshp-input', value: search[0],
              'aria-label': props.t.searchOptions + ' · ' + props.ariaLabel,
              placeholder: props.t.searchOptions, disabled: props.disabled === true,
              onChange: function (event) { search[1](event.target.value) },
            }),
            h(Select, Object.assign({}, props, { options: options, onValueChange: function (value) { props.onValueChange(value); search[1]('') } })),
            query && matches.length === 0 ? h('p', { className: 'dshp-note', role: 'status' }, props.t.noOptions) : null,
          )
        }

        function stageBadge(plugin, t2) {
          if (plugin.stage !== 'beta') return null
          return h('span', { className: 'dshp-badge', 'data-stage': 'beta' }, t2.stageBeta)
        }

        function phaseBadge(plugin, t2) {
          if (plugin.fiberPhase !== 'failed') return null
          return h('span', { className: 'dshp-badge dshp-badge-bad' }, t2.phaseFailed)
        }

        function PanelButton(props) {
          var variant = props.variant || 'ghost'
          var rest = Object.assign({}, props)
          delete rest.variant
          delete rest.size
          // Settings actions are compact (sm, 28px) unless a panel asks for the md size.
          return h('button', Object.assign({ type: 'button' }, rest, { className: 'dshp-btn dshp-btn-' + variant + (props.size === 'md' ? '' : ' dshp-btn-sm') }))
        }

        // Explanations live behind a hover/focus help icon so every row stays one line: label, control.
        function Help(props) {
          if (!props.text) return null
          return h(TooltipPrimitive.Provider, { delayDuration: 120 },
            h(TooltipPrimitive.Root, null,
              h(TooltipPrimitive.Trigger, { asChild: true },
                h('button', { type: 'button', className: 'dshp-help', 'aria-label': (props.label ? props.label + ' · ' : '') + '说明', onClick: function (event) { event.preventDefault() } },
                  h(HugeiconsIcon, { icon: HelpCircleIcon, size: 14, strokeWidth: 1.5, 'aria-hidden': true }))),
              h(TooltipPrimitive.Portal, null,
                h(TooltipPrimitive.Content, { className: 'dshp-tooltip', side: 'top', align: 'start', sideOffset: 6, collisionPadding: 12 }, props.text))))
        }

        function Label(props) {
          return h('div', { className: 'dshp-field-label' }, h('span', null, props.label), h(Help, { text: props.help, label: props.label }))
        }

        // One settings row, identical to a schema field row: label (+ help) on the left, value and controls on the right.
        function PanelRow(props) {
          return h('div', { className: 'dshp-field', 'data-inline': 'true' },
            h(Label, { label: props.label, help: props.help }),
            h('div', { className: 'dshp-row-value' },
              props.value !== undefined && props.value !== null ? h('span', { className: 'dshp-row-text', 'data-tone': props.tone }, props.value) : null,
              props.children))
        }

        function PanelSection(props) {
          return h('section', { className: 'dshp-panel-section', 'aria-label': props.title },
            props.title ? h('div', { className: 'dshp-panel-section-head' },
              h('h4', { className: 'dshp-panel-section-title' }, props.title, h(Help, { text: props.help, label: props.title })),
              props.actions || null) : null,
            props.children)
        }

        function Range(props) {
          var unit = props.unit ? ' ' + props.unit : ''
          return h('div', { className: 'dshp-range' },
            h('input', { type: 'range', 'aria-label': props.label, 'aria-valuetext': props.value + unit, min: props.min, max: props.max, step: props.step, value: props.value, disabled: props.disabled === true, onChange: function (event) { props.onChange(Number(event.target.value)) } }),
            h('output', { 'aria-hidden': true }, props.value + unit))
        }

        // Plugins compose their panel from these so it shares the form's rows, buttons, rhythm and theme tokens.
        var PANEL_UI = { Button: PanelButton, Section: PanelSection, Row: PanelRow, Help: Help, Range: Range }

        function FieldControl(props) {
          var field = props.field
          var value = props.value
          var labelText = props.label
          var change = props.onChange
          var invalid = props.error ? 'true' : undefined
          function settleOnEnter(event) { if (event.key === 'Enter') props.onSettle() }
          if (field.type === 'select') {
            var options = (field.options || []).map(function (option) { return { value: option.value, label: option.label || option.value } })
            var select = h(field.searchable === true ? SearchableSelect : Select, { value: value, options: options, ariaLabel: labelText, t: props.t, onValueChange: change })
            if (!field.preview) return select
            var previewValues = Object.fromEntries(field.preview.fields.map(function (name) { return [name, props.draft[name]] }))
            return h('div', null, select, h(AudioPreview, { path: field.preview.path, values: previewValues, options: options, value: value, fieldKey: field.key, t: props.t, onValueChange: change }))
          }
          if (field.type === 'textarea') {
            return h('textarea', {
              className: 'dshp-textarea', 'aria-label': labelText, value: value, spellCheck: false, onBlur: props.onSettle,
              rows: Number.isSafeInteger(field.rows) ? field.rows : 6,
              maxLength: Number.isSafeInteger(field.maxLength) ? field.maxLength : undefined,
              placeholder: field.placeholder || '',
              onChange: function (event) { change(event.target.value) },
            })
          }
          if (field.type === 'secret') {
            return h('input', Object.assign({}, secretFieldProps(), {
              className: 'dshp-input', 'aria-label': labelText, value: value, onBlur: props.onSettle, onKeyDown: settleOnEnter,
              placeholder: props.hasSecret ? props.t.apiKeyStored : props.t.apiKeyUnset,
              onChange: function (event) { change(event.target.value) },
            }))
          }
          if (field.type === 'boolean') return h(Switch, { label: labelText, checked: value === true, onToggle: function () { change(value !== true) } })
          var unit = field.unit ? ' ' + field.unit : ''
          if (field.type === 'number' && field.control === 'range') {
            return h(Range, { label: labelText, unit: field.unit, min: field.min, max: field.max, step: field.step, value: value, onChange: function (next) {
              if (field.zeroOrMin && next > 0 && next < field.zeroOrMin) next = next > value ? field.zeroOrMin : 0
              change(next)
            } })
          }
          return h('input', {
            className: 'dshp-input', 'aria-label': labelText, 'aria-invalid': invalid,
            type: field.type === 'number' ? 'number' : 'text', inputMode: field.type === 'number' ? 'numeric' : undefined,
            min: field.min, max: field.max, step: field.step, value: value, placeholder: field.placeholder || '',
            onBlur: props.onSettle, onKeyDown: settleOnEnter,
            onChange: function (event) {
              var next = event.target.value
              change(field.type === 'text' && field.maxLength ? [...next].slice(0, field.maxLength).join('') : next)
            },
          })
        }

        function PluginCard(props) {
          var plugin = props.plugin
          var t2 = props.t
          var busy = props.busy === true
          var openState = useState(false)
          // Settings apply as they change: the form is the stored config overlaid with the user's edits, and every edit
          // that is complete and valid is saved. Edits are dropped once stored, so the form then follows the host again.
          var editsState = useState({})
          // Typed values are saved once the user pauses or leaves the field; secrets only on leaving it or Enter, so a
          // half-typed key is never validated or stored.
          var typingState = useState({})
          var statusState = useState({ phase: 'idle', message: '', key: '' })
          var confirmState = useState(false)
          var waitTick = useState(0)
          var running = useRef(null)
          var waiters = useRef([])
          var latest = useRef(null)
          var status = statusState[0]
          var edits = editsState[0]
          var typing = typingState[0]
          var schema = plugin.schema || {}
          var fields = schema.fields || []
          var draft = Object.assign(seedDraft(plugin), edits)
          var visible = fields.filter(function (field) { return isFieldVisible(schema, field, draft) })
          var configurable = plugin.enabled && (visible.length > 0 || plugin.panel !== null && plugin.panel !== undefined)
          // A plugin with a page of its own (voice, a block on Appearance or Personalization) shows its settings whenever it is on.
          var standalone = props.standalone === true
          var open = configurable && (standalone || openState[0])
          var dirty = visible.some(function (field) { return isFieldEdited(plugin, field, draft) })
          var atDefaults = visible.every(function (field) { return field.type === 'secret' || sameValue(draft[field.key], defaultFieldValue(field)) })
          var errors = Object.fromEntries(visible.map(function (field) { return [field.key, fieldError(field, draft[field.key], t2)] }))
          var invalid = visible.some(function (field) { return errors[field.key] && isFieldEdited(plugin, field, draft) })
          var saving = status.phase === 'saving'
          var ready = visible.filter(function (field) { return !typing[field.key] && !errors[field.key] })
          var patch = plugin.contextError ? {} : configPatch(plugin, ready, draft)
          var patchKey = Object.keys(patch).length ? JSON.stringify(patch) : ''
          var held = visible.some(function (field) { return field.type === 'secret' && typing[field.key] && isFieldEdited(plugin, field, draft) })
          var typingKey = JSON.stringify(typing)
          latest.current = { plugin: plugin, flush: plugin.contextError ? {} : configPatch(plugin, visible.filter(function (field) { return !errors[field.key] }), draft) }

          useEffect(function () {
            if (status.phase !== 'saved') return
            var timer = setTimeout(function () { statusState[1]({ phase: 'idle', message: '', key: '' }) }, 2400)
            return function () { clearTimeout(timer) }
          }, [status])

          useEffect(function () {
            var keys = Object.keys(typing).filter(function (key) { return !fields.some(function (field) { return field.key === key && field.type === 'secret' }) })
            if (!keys.length) return
            var timer = setTimeout(function () { settle(keys) }, TYPING_IDLE_MS)
            return function () { clearTimeout(timer) }
          }, [JSON.stringify(edits), typingKey])

          useEffect(function () {
            if (!confirmState[0]) return
            var timer = setTimeout(function () { confirmState[1](false) }, 4000)
            return function () { clearTimeout(timer) }
          }, [confirmState[0]])

          // One save at a time; edits made meanwhile are saved next. A patch carries only the fields the user changed and
          // the host merges it into the current settings, so live saves need no revision: a change made elsewhere to
          // another field is kept, and the same field takes the latest edit. A failed save is not retried until the
          // edits change or the user retries, so a rejected value cannot loop.
          useEffect(function () {
            if (running.current) return
            if (patchKey && !(status.phase === 'error' && status.key === patchKey)) { commit(); return }
            if (!waiters.current.length || typingKey !== '{}') return
            var pending = waiters.current
            waiters.current = []
            var failure = status.phase === 'error' ? status.message : invalid ? t2.invalidFields : ''
            pending.forEach(function (waiter) { if (failure) waiter.reject(new Error(failure)); else waiter.resolve() })
          }, [patchKey, status, typingKey, waitTick[0]])

          // Closing the settings saves what is left, after any save still in flight.
          useEffect(function () {
            return function () {
              var last = latest.current
              if (!Object.keys(last.flush).length) return
              props.onSave(last.plugin.id, last.flush).catch(function (error) { console.error('[dsh-hub] settings were not saved on close', error) })
            }
          }, [])

          function commit() {
            var sent = patch, key = patchKey
            var values = Object.fromEntries(Object.keys(sent).map(function (name) { return [name, draft[name]] }))
            statusState[1]({ phase: 'saving', message: '', key: key })
            running.current = props.onSave(plugin.id, sent).then(
              function (body) {
                running.current = null
                editsState[1](function (current) {
                  var next = Object.assign({}, current)
                  Object.keys(values).forEach(function (name) { if (next[name] === values[name]) delete next[name] })
                  return next
                })
                statusState[1]({ phase: 'saved', message: '', key: '' })
                return body
              },
              function (error) {
                running.current = null
                statusState[1]({ phase: 'error', message: String(error && error.message ? error.message : error), key: key })
                throw error
              },
            )
            running.current.catch(function () {})
          }

          function settle(keys) {
            typingState[1](function (current) {
              var next = Object.assign({}, current)
              ;(keys || Object.keys(next)).forEach(function (name) { delete next[name] })
              return next
            })
          }
          // Functional so several edits in one event (a panel picking an upload, then selecting it) all land.
          function setField(key, value, typed) {
            editsState[1](function (current) { return Object.assign({}, current, { [key]: value }) })
            typingState[1](function (current) {
              var next = Object.assign({}, current)
              if (typed) next[key] = true
              else delete next[key]
              return next
            })
          }
          function reset() {
            editsState[1]({})
            typingState[1]({})
            statusState[1]({ phase: 'idle', message: '', key: '' })
          }
          // Panels call this before acting on stored settings: it saves any pending edit now and settles once stored.
          function save() {
            return new Promise(function (resolve, reject) {
              waiters.current.push({ resolve: resolve, reject: reject })
              settle()
              waitTick[1](function (tick) { return tick + 1 })
            })
          }
          function retry() { statusState[1]({ phase: 'idle', message: '', key: '' }) }
          function restoreDefaults() {
            if (!confirmState[0]) { confirmState[1](true); return }
            confirmState[1](false)
            var defaults = defaultsDraft(fields, draft)
            editsState[1](function (current) { return Object.assign({}, current, Object.fromEntries(fields.filter(function (field) { return field.type !== 'secret' }).map(function (field) { return [field.key, defaults[field.key]] }))) })
            typingState[1]({})
          }

          function fieldRow(field) {
            var key = field.key
            var labelText = field.label || t2.field
            var isInline = field.type === 'boolean' || field.type === 'number' || field.type === 'text' || field.type === 'secret' || (field.type === 'select' && !field.searchable && !field.preview)
            var typed = field.type === 'textarea' || field.type === 'secret' || field.type === 'text' || field.type === 'number' && field.control !== 'range'
            var labelNode = h(Label, { label: labelText, help: field.description })
            if (field.contextRule) {
              labelNode = h('div', { className: 'dshp-field-head' }, labelNode,
                h(PanelButton, { variant: 'quiet', size: 'sm', disabled: sameValue(draft[key], defaultFieldValue(field)), onClick: function () { setField(key, defaultFieldValue(field)) } }, t2.restoreFieldDefault))
            }
            return h('div', { key: key, className: 'dshp-field', 'data-inline': isInline ? 'true' : undefined },
              labelNode,
              h(FieldControl, {
                field: field, value: draft[key], draft: draft, label: labelText, t: t2, error: errors[key],
                hasSecret: plugin.hasSecrets?.[key] === true || (key === 'apiKey' && plugin.hasKey === true),
                onChange: function (value) { setField(key, value, typed) },
                onSettle: function () { settle([key]) },
              }),
              errors[key] ? h('div', { className: 'dshp-field-error', role: 'alert' }, errors[key]) : null)
          }

          var body = null
          if (open) {
            var panelGroup = plugin.panel && plugin.panel.group ? plugin.panel.group : null
            var panel = plugin.panel ? props.renderSlot(props.panelSlot, { plugin: plugin, draft: draft, dirty: dirty, save: save, setField: setField, ui: PANEL_UI }, { entryKey: plugin.id, fallback: null }) : null
            // `control: 'panel'` fields are edited by the plugin's panel through setField and apply the same way.
            var rows = visible.filter(function (field) { return field.control !== 'panel' })
            var groups = []
            rows.forEach(function (field) { if (field.group && !groups.includes(field.group)) groups.push(field.group) })
            if (panelGroup && !groups.includes(panelGroup)) groups.push(panelGroup)
            body = h('div', { className: 'dshp-card-body' },
              plugin.contextError ? h('p', { className: 'dshp-alert', role: 'alert' }, plugin.contextError) : null,
              rows.filter(function (field) { return !field.group }).map(fieldRow),
              groups.map(function (group) {
                return h('details', { key: group, className: 'dshp-config-group' }, h('summary', null, group),
                  rows.filter(function (field) { return field.group === group }).map(fieldRow),
                  group === panelGroup ? panel : null)
              }),
              panelGroup ? null : panel,
              plugin.contextRpc ? h(ContextPanel, { plugin: plugin, Select: Select, rpc: props.rpc }) : null)
          }

          var displayName = props.title || PLUGIN_TITLES[plugin.id] || plugin.name
          var collapsible = configurable && !standalone
          var toggleOpen = function () { openState[1](!open) }
          var hasForm = configurable && visible.length > 0
          // Edits that cannot apply yet: invalid, a secret still being entered, or a failed save.
          var unsaved = dirty && !saving && (invalid || held || status.phase === 'error')
          // Left: identity and save state. Right, fixed: restore defaults, chevron, switch.
          var lead = h('div', {
            className: 'dshp-card-lead', 'data-clickable': collapsible ? 'true' : undefined,
            onClick: collapsible ? function (event) { if (!event.target.closest('button')) toggleOpen() } : undefined,
          },
            h('div', { className: 'dshp-row-main' },
              h('span', { className: 'dshp-row-name' }, displayName),
              stageBadge(plugin, t2),
              phaseBadge(plugin, t2),
              unsaved ? h('span', { className: 'dshp-unsaved' }, t2.unsaved) : null,
              h('span', { className: 'dshp-card-status', role: 'status' }, saving ? t2.saving : status.phase === 'saved' ? t2.saved : '')),
            props.hint ? h('span', { className: 'dshp-card-hint' }, props.hint) : null)
          var trail = h('div', { className: 'dshp-card-trail' },
            hasForm && open ? h(PanelButton, { variant: confirmState[0] ? 'primary' : 'ghost', disabled: atDefaults && !confirmState[0], onClick: restoreDefaults }, confirmState[0] ? t2.confirmRestoreDefaults : t2.restoreDefaults) : null,
            standalone ? null : configurable
              ? h('button', { type: 'button', 'aria-expanded': open, 'aria-label': displayName + '：' + (open ? t2.close : t2.open), className: 'dshp-card-toggle', onClick: toggleOpen },
                  h(HugeiconsIcon, { icon: ArrowDown01Icon, size: 16, className: 'dshp-chevron', strokeWidth: 1.5, 'aria-hidden': true }))
              : h('span', { className: 'dshp-card-toggle', 'aria-hidden': true }),
            h(Switch, {
              checked: plugin.enabled,
              disabled: busy,
              label: displayName + '：' + (plugin.enabled ? t2.toggleDisable : t2.toggleEnable),
              onToggle: function () {
                props.onToggle(plugin.id, !plugin.enabled).then(function () {
                  if (plugin.enabled) {
                    openState[1](false)
                    reset()
                  }
                }, function () {})
              },
            }))
          return h('div', { id: 'dshp-plugin-' + plugin.id, className: 'dshp-card', 'data-open': open },
            h('div', { className: 'dshp-card-header' }, lead, trail),
            status.phase === 'error' ? h('div', { className: 'dshp-alert dshp-card-alert', role: 'alert' },
              h('span', null, status.message),
              status.key ? h(PanelButton, { variant: 'ghost', onClick: retry }, t2.retry) : null) : null,
            body)
        }

        // One summary of the managed plugins for whichever settings page is open, kept fresh while it is shown; toggles
        // and saves go through it so a stale poll never rolls a card back.
        function usePluginHub() {
          var summaryState = useState(null)
          var errorState = useState('')
          var loadErrorState = useState('')
          var busyState = useState(false)
          var summary = summaryState[0]
          var requests = react.useRef({ generation: 0, busy: false })
          useEffect(function () {
            var alive = true
            var loading = false
            function reconcile() {
              if (loading || requests.current.busy || document.visibilityState === 'hidden') return
              loading = true
              var generation = requests.current.generation
              loadSummary().then(function (body) {
                if (alive && generation === requests.current.generation) {
                  summaryState[1](body)
                  loadErrorState[1]('')
                }
              }, function (err) {
                if (alive && generation === requests.current.generation) loadErrorState[1](String(err.message || err))
              }).finally(function () { loading = false })
            }
            reconcile()
            var timer = setInterval(reconcile, 3000)
            window.addEventListener('focus', reconcile)
            document.addEventListener('visibilitychange', reconcile)
            return function () {
              alive = false
              clearInterval(timer)
              window.removeEventListener('focus', reconcile)
              document.removeEventListener('visibilitychange', reconcile)
            }
          }, [])
          var toggle = function (id, enabled) {
            if (requests.current.busy) return Promise.reject(new Error('操作进行中'))
            var plugin = (summary.plugins || []).find(function (row) { return row.id === id })
            requests.current.busy = true
            requests.current.generation += 1
            busyState[1](true)
            errorState[1]('')
            return setPluginEnabled(plugin.package, enabled).then(function (result) {
              return loadSummary().then(function (body) {
                if (result.refresh) window.location.reload()
                return body
              })
            }).then(
              function (body) {
                requests.current.busy = false
                busyState[1](false)
                summaryState[1](body)
                return body
              },
              function (err) {
                requests.current.busy = false
                busyState[1](false)
                errorState[1](String(err && err.message ? err.message : err))
                throw err
              },
            )
          }
          // Saves run one after another. Each stored save discards every summary polled before it landed, so a stale poll
          // can never roll a card back to values older than a live edit.
          var saves = react.useRef(Promise.resolve())
          var save = function (id, config) {
            var run = saves.current.then(function () {
              var plugin = (summary.plugins || []).find(function (row) { return row.id === id })
              var path = plugin?.schema?.validationPath
              var validation = path ? Promise.resolve().then(async function () {
                if (!/^\/(?!\/)[\w/-]+$/.test(path)) throw new Error('Invalid configuration validation path')
                var response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(config), signal: AbortSignal.timeout(10000) })
                var result = await response.json()
                if (!response.ok || !result.ok) throw new Error(result.error || '配置校验失败')
              }) : Promise.resolve()
              return validation.then(function () { return postAction({ action: 'save-config', plugin: id, config: config }) }).then(function (body) {
                requests.current.generation += 1
                summaryState[1](body)
                return body
              })
            })
            saves.current = run.catch(function () {})
            return run
          }
          var rpc = async function (channel, endpoint, payload) {
            if (!/^\/dsh-[a-z-]+$/.test(channel)) throw Error('上下文通道无效')
            var result = await scope.connection.rpc.call(channel, endpoint, payload, AbortSignal.timeout(15000))
            if (!result.ok) throw Error(result.error?.message || '上下文读取失败')
            return result.value
          }
          return {
            plugins: summary ? summary.plugins || [] : null,
            error: errorState[0] || loadErrorState[0],
            busy: busyState[0],
            toggle: toggle,
            save: save,
            rpc: rpc,
          }
        }

        function hubCard(hub, plugin, props) {
          return h(PluginCard, Object.assign({
            key: plugin.id, plugin: plugin, t: labels(), busy: hub.busy, onToggle: hub.toggle, onSave: hub.save, rpc: hub.rpc,
          }, props))
        }

        function hubAlert(hub) {
          return hub.error !== '' ? h('p', { className: 'dshp-alert', role: 'alert' }, hub.error) : null
        }

        // 插件 › Vora 插件: every plugin without a page of its own, grouped by what it is to the user.
        function PluginsTab(props) {
          var hub = usePluginHub()
          var placed = hub.plugins === null ? null : hub.plugins.filter(function (plugin) { return plugin.placement === 'plugins' })
          var body
          if (placed === null) body = h('p', { className: 'dshp-note' }, t('loading'))
          else if (placed.length === 0) body = h('p', { className: 'dshp-empty' }, t('empty'))
          else body = PLUGIN_GROUPS.map(function ([id, label, belongs]) {
            var rows = placed.filter(belongs)
            if (!rows.length) return null
            return h('section', { key: id, className: 'dshp-layer', 'aria-label': label },
              h('h3', { className: 'dshp-layer-heading' }, label),
              rows.map(function (plugin) { return hubCard(hub, plugin, { renderSlot: props.renderSlot, panelSlot: panelSlotFor('plugins') }) }))
          })
          return h('div', { className: 'dshp-section' }, hubAlert(hub), h('div', { className: 'dshp-panel' }, body))
        }

        // The plugins whose settings belong on another page, each as an always-open card there.
        function placedCards(hub, placement, props) {
          if (hub.plugins === null) return h('p', { className: 'dshp-note' }, t('loading'))
          var rows = hub.plugins.filter(function (plugin) { return plugin.placement === placement })
          if (!rows.length) return h('p', { className: 'dshp-empty' }, t('notInstalled'))
          return rows.map(function (plugin) {
            return hubCard(hub, plugin, Object.assign({ standalone: true, renderSlot: props.renderSlot, panelSlot: panelSlotFor(placement) }, props.card))
          })
        }

        function PlacedBlock(props) {
          var hub = usePluginHub()
          return h('div', { className: 'dshp-section' },
            props.heading ? h('h2', { className: 'dshp-heading' }, props.heading) : null,
            hubAlert(hub),
            placedCards(hub, props.placement, props))
        }

        // 语音通话: locked across platforms while dsh-call awaits compatibility and optimization.
        function VoiceSection() {
          return h('div', { className: 'dshp-section' },
            h('h2', { className: 'dshp-heading' }, t('voice')),
            h('div', { className: 'dshp-pref-row', 'aria-disabled': 'true' },
              h('div', null,
                h('div', { className: 'dshp-pref-title' }, t('voiceSwitch'), h('span', { className: 'dshp-badge' }, t('notReady'))),
                h('div', { className: 'dshp-pref-hint' }, t('voiceNotReadyHint'))),
              h(HostSwitch, { checked: false, disabled: true, label: t('voiceSwitch'), onChange: function () {} })))
        }

        // 外观: the product theme follows the host's own rows. Its switch is the plugin's, so turning the theme off
        // returns every surface to the official look.
        function AppearanceBlock(props) {
          return h('div', { className: 'dshp-appearance' },
            h(PlacedBlock, { placement: 'appearance', renderSlot: props.renderSlot, card: { hint: t('themeHint') } }))
        }

        function PersonalizationBlock(props) {
          return h(PlacedBlock, { placement: 'personalization', heading: PLUGIN_TITLES.assistant, renderSlot: props.renderSlot, card: { title: t('assistantRules') } })
        }

        // 通用 › 通知: shown before it exists so people know where it will be (U-125).
        function NotificationsRow() {
          return h('div', { className: 'dshp-pref-row', 'aria-disabled': 'true' },
            h('div', null,
              h('div', { className: 'dshp-pref-title' }, t('notifications'), h('span', { className: 'dshp-badge' }, t('notReady'))),
              h('div', { className: 'dshp-pref-hint' }, t('notificationsHint'))),
            h(HostSwitch, { checked: false, disabled: true, label: t('notifications'), onChange: function () {} }))
        }

        function sectionIcon(icon) {
          return function (props) {
            return h(HugeiconsIcon, { icon: icon, size: props.size, strokeWidth: 1.5, 'aria-hidden': true })
          }
        }

        scope.slots.inject('settings.plugins.tab', function* () {
          yield scope.slots.register(
            { name: 'settings.plugins.tab', id: 'vora', order: 0, label: () => t('tab'), locale: NS, children: { 'dsh-plugins.panel': { kind: 'keyed', scope: 'root' } } },
            PluginsTab,
          )
        })
        scope.slots.inject('settings.section', function* () {
          yield scope.slots.register(
            { name: 'settings.section', id: 'voice', order: 12, label: () => t('voice'), locale: NS, children: { 'dsh-plugins.panel.voice': { kind: 'keyed', scope: 'root' } } },
            VoiceSection,
          )
        })
        scope.slots.inject('settings.appearance.item', function* () {
          yield scope.slots.register(
            { name: 'settings.appearance.item', id: 'vora-theme', order: 20, children: { 'dsh-plugins.panel.appearance': { kind: 'keyed', scope: 'root' } } },
            AppearanceBlock,
          )
        })
        scope.slots.inject('settings.personalization.item', function* () {
          yield scope.slots.register(
            { name: 'settings.personalization.item', id: 'assistant', order: 10, children: { 'dsh-plugins.panel.personalization': { kind: 'keyed', scope: 'root' } } },
            PersonalizationBlock,
          )
        })
        scope.slots.inject('settings.general.item', function* () {
          yield scope.slots.register({ name: 'settings.general.item', id: 'notifications', order: 40 }, NotificationsRow)
        })
        scope.slots.inject('settings.section', function* () {
          yield scope.slots.register(
            { name: 'settings.section', id: 'vora-updates', order: 100, label: () => t('updates'), locale: NS, children: { 'settings.updates.item': { kind: 'list', scope: 'root' } } },
            UpdatesSection,
          )
        })
        scope.slots.inject('settings.section.icon', function* () {
          for (var id of Object.keys(SECTION_ICONS)) {
            yield scope.slots.register({ name: 'settings.section.icon', id: id }, sectionIcon(SECTION_ICONS[id]))
          }
        })
        scope.slots.inject('shell.overlay', function* () {
          yield scope.slots.register({ name: 'shell.overlay', id: 'dsh-hub-whatsnew', order: 100, label: t('updates') }, WhatsNew)
          yield scope.slots.register({ name: 'shell.overlay', id: 'dsh-hub-update-notice', order: 101, label: t('updates') }, UpdateNotice)
        })
      })
    }

    export { apply }
    export var inject = []
