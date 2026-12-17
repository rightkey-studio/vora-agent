// First-run environment checklist view (blocked state) and macOS unsupported-platform view.
import * as React from 'react'
import { Button, PanelAlert } from './controls.js'
import { AlertIcon, CheckCircleIcon, RefreshIconGlyph, WarningIcon } from './icons.js'

const h = React.createElement

const STATUS_META = {
  ok: { label: '通过', Icon: CheckCircleIcon },
  warning: { label: '注意', Icon: WarningIcon },
  blocked: { label: '未就绪', Icon: AlertIcon },
}

export function UnsupportedPlatformView({ message }) {
  return h('div', { className: 'wa-center-view' },
    h('div', { className: 'wa-empty' },
      h('h2', { className: 'wa-empty-title' }, message || '本地生成需要 Windows 系统与 NVIDIA 显卡'),
      h('p', { className: 'wa-empty-text' }, '当前设备不支持本地生成，请在装有 12 GB 及以上显存 NVIDIA 显卡的 Windows 电脑上使用。')))
}

export function ChecklistView({
  doctor,
  checking,
  error,
  onRecheck,
  canEnterGallery = false,
  onEnterGallery,
}) {
  const checks = doctor?.checks ?? []
  const blockedCount = checks.filter((c) => c.status === 'blocked').length

  return h('div', { className: 'wa-center-view' },
    h('div', { className: 'wa-checklist' },
      h('div', { className: 'wa-checklist-head' },
        h('div', null,
          h('h2', { className: 'wa-checklist-title' }, '环境检查清单'),
          h('p', { className: 'wa-checklist-sub' },
            blockedCount > 0
              ? `还有 ${blockedCount} 项未就绪，补齐后点击重新检测即可开始使用`
              : '图片与视频引擎均已就绪')),
        h('div', { className: 'wa-env-actions' },
          canEnterGallery
            ? h(Button, { variant: 'secondary', size: 'md', onClick: onEnterGallery }, '返回画廊')
            : null,
          h(Button, { variant: 'primary', size: 'md', busy: checking, onClick: onRecheck },
            h(RefreshIconGlyph, { size: 15 }), '重新检测'))),

      error
        ? h(PanelAlert, {
          message: error.message || '环境检测失败',
          detail: '请确认本地生成核心运行正常，并在设置中核对 ComfyUI 与 Tela 路径。',
          actionLabel: '重试',
          onAction: onRecheck,
          busy: checking,
        })
        : null,

      checks.length
        ? h('ul', { className: 'wa-check-list', 'aria-label': '环境检测结果' },
          checks.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.warning
            const missing = Array.isArray(item.details?.missing) ? item.details.missing : []
            return h('li', { key: item.id, className: 'wa-check-row', 'data-status': item.status },
              h('span', { className: 'wa-check-icon', 'data-status': item.status }, h(meta.Icon, { size: 18 })),
              h('div', { className: 'wa-check-body' },
                h('div', { className: 'wa-check-top' },
                  h('span', { className: 'wa-check-name' }, item.name),
                  h('span', { className: 'wa-check-tag', 'data-status': item.status }, meta.label)),
                h('p', { className: 'wa-check-msg' }, item.message),
                item.hint ? h('p', { className: 'wa-check-hint' }, item.hint) : null,
                missing.length
                  ? h('ul', { className: 'wa-missing-list' },
                    missing.map((m, idx) => h('li', { key: idx, className: 'wa-missing-item' },
                      h('span', { className: 'wa-missing-file' }, m.filename || m.node || m.message),
                      m.target_dir ? h('span', { className: 'wa-missing-dir' }, `放入 ${m.target_dir}`) : null)))
                  : null))
          }))
        : !error
          ? h('div', { className: 'wa-empty' }, h('p', { className: 'wa-empty-text' }, '正在检测本机显卡与引擎环境'))
          : null))
}
