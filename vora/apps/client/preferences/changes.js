/** The changelog list that the settings and the update card share. */
import { createElement as h } from 'react'
export const UPDATES_CSS = [
  // One entry: the version and date, the summary, then each topic.
  '.dshp-log{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}',
  '.dshp-log-entry{display:flex;flex-direction:column;padding:16px 0}',
  '.dshp-log-entry+.dshp-log-entry{border-top:1px solid color-mix(in srgb,var(--dshp-border) 72%,transparent)}',
  '.dshp-log-meta{display:flex;align-items:center;gap:10px;font-size:var(--vora-caption);line-height:18px;color:var(--dshp-text-3)}',
  '.dshp-log-version{display:inline-flex;align-items:center;height:22px;padding:0 10px;border-radius:var(--dshp-radius-pill);background:var(--dshp-hover);color:var(--dshp-text-2);font-weight:500;font-variant-numeric:tabular-nums}',
  '.dshp-log-summary{margin:10px 0 0;font-size:var(--vora-text);line-height:20px;color:var(--dshp-text-2);overflow-wrap:anywhere}',
  '.dshp-log-topic{display:flex;flex-direction:column;gap:4px;margin-top:16px}',
  '.dshp-log-topic-head{display:flex;align-items:baseline;justify-content:space-between;gap:16px;min-width:0}',
  '.dshp-log-title{display:flex;align-items:baseline;gap:6px;min-width:0;margin:0;font-size:var(--vora-body);font-weight:600;line-height:22px;color:var(--dshp-text);overflow-wrap:anywhere}',
  '.dshp-log-emoji{flex:none;font-weight:400}',
  '.dshp-log-authors{flex:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--vora-caption);line-height:18px;color:var(--dshp-text-3)}',
  '.dshp-log-body{display:flex;flex-direction:column;gap:4px;font-size:var(--vora-text);line-height:20px;color:var(--dshp-text-2);overflow-wrap:anywhere}',
  '.dshp-log-body p{margin:0}.dshp-log-body ul{margin:0;padding-left:18px;list-style:disc}.dshp-log-body li::marker{color:var(--dshp-text-3)}.dshp-log-body li+li{margin-top:4px}',
  // The 更新公告 dialog.
  '.dshp-whatsnew-scrim{position:fixed;inset:0;z-index:2147482000;background:var(--vora-scrim,var(--vora-scrim,rgba(0,0,0,.4)));-webkit-backdrop-filter:var(--vora-scrim-filter,none);backdrop-filter:var(--vora-scrim-filter,none)}',
  '.dshp-whatsnew{position:fixed;left:50%;top:50%;z-index:2147482001;box-sizing:border-box;display:flex;flex-direction:column;width:min(560px,calc(100vw - 32px));max-height:min(680px,calc(100vh - 32px));transform:translate(-50%,-50%);border:1px solid var(--vora-edge-float,var(--vora-border-l1,rgba(127,127,127,.22)));border-radius:var(--vora-radius-composer,16px);background:var(--vora-elevate,var(--vora-surface,#fff));color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu)}',
  '.dshp-whatsnew-head{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--dshp-border)}',
  '.dshp-whatsnew-title{grid-column:2;margin:0;font-size:15px;font-weight:600;line-height:22px}',
  '.dshp-whatsnew-head>:last-child{justify-self:end}',
  '.dshp-whatsnew .dshp-log{flex:1;min-height:0;overflow-y:auto;padding:4px 24px;scrollbar-width:none}.dshp-whatsnew .dshp-log::-webkit-scrollbar{display:none}',
  '.dshp-whatsnew-foot{display:flex;justify-content:center;gap:8px;padding:12px 16px 14px;border-top:1px solid var(--dshp-border)}',
  '.dshp-version-trigger{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 8px 0 10px;border:1px solid var(--dshp-border);border-radius:var(--dshp-radius-pill);background:transparent;color:var(--dshp-text-2);font:inherit;font-size:var(--vora-caption);font-variant-numeric:tabular-nums;cursor:pointer;transition:background-color var(--dshp-motion-fast)}',
  '.dshp-version-trigger[data-static]{padding:0 10px;cursor:default}',
  '.dshp-version-trigger:not([data-static]):hover,.dshp-version-trigger[data-state=open]{background:var(--dshp-hover);color:var(--dshp-text)}.dshp-version-trigger:focus{outline:none}',
  '.dshp-version-menu{z-index:2147482002;box-sizing:border-box;min-width:120px;max-height:min(320px,var(--radix-dropdown-menu-content-available-height));overflow-y:auto;padding:4px;border-radius:var(--dshp-radius-card);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu);scrollbar-width:none}',
  '.dshp-version-item{display:flex;align-items:center;height:30px;padding:0 10px;border-radius:var(--dshp-radius-inner);font-size:var(--vora-text);font-variant-numeric:tabular-nums;cursor:pointer;outline:none;user-select:none}',
  '.dshp-version-item[data-highlighted]{background:var(--dshp-hover)}.dshp-version-item[data-state=checked]{font-weight:600}',
  '.dshp-whatsnew-scrim[data-state=open]{animation:dshp-fade-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}.dshp-whatsnew-scrim[data-state=closed]{animation:dshp-fade-out 130ms cubic-bezier(.4,0,1,1) forwards}',
  '.dshp-whatsnew[data-state=open]{animation:dshp-dialog-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}.dshp-whatsnew[data-state=closed]{animation:dshp-dialog-out 130ms cubic-bezier(.4,0,1,1) forwards}',
  '@keyframes dshp-fade-in{from{opacity:0}}@keyframes dshp-fade-out{to{opacity:0}}',
  '@keyframes dshp-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px))}}@keyframes dshp-dialog-out{to{opacity:0;transform:translate(-50%,-50%) scale(.95)}}',
  '@media (prefers-reduced-motion:reduce){.dshp-whatsnew[data-state=open]{animation:dshp-fade-in 150ms linear}.dshp-whatsnew[data-state=closed]{animation:dshp-fade-out 130ms linear forwards}}',
  '.dshp-notice-text{margin:6px 0 0;font-size:var(--vora-text);line-height:20px;color:var(--dshp-text-2)}',
  '.dshp-whatsnew-plain{padding:20px 20px 0}',
  // Settings › 更新日志.
  '.dshp-update{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px}',
  '.dshp-update-state{display:flex;align-items:baseline;gap:8px;min-width:0;font-size:var(--vora-text);color:var(--dshp-text-2)}',
  '.dshp-update-state strong{flex:none;font-size:15px;font-weight:600;color:var(--dshp-text);font-variant-numeric:tabular-nums}',
  '.dshp-update-state span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dshp-update-state span[data-tone=warn]{color:var(--dshp-warn)}',
  '.dshp-update-actions{display:flex;flex:none;gap:8px}',
  // The update card: a floating card in the box above the account seat; the seat keeps its full width.
  '.dshp-update-card{box-sizing:border-box;display:flex;flex-direction:column;gap:4px;width:100%;padding:10px 12px 12px;border:1px solid var(--vora-edge-float,var(--vora-border-l1,rgba(127,127,127,.22)));border-radius:var(--dshp-radius-card);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu);transform-origin:bottom center;animation:dshp-card-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}',
  '.dshp-update-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:var(--vora-caption);line-height:18px;color:var(--dshp-text-3);font-variant-numeric:tabular-nums}',
  '.dshp-update-card-close{display:inline-grid;place-items:center;flex:none;width:22px;height:22px;margin:-2px -4px -2px 0;padding:0;border:0;border-radius:var(--dshp-radius-sm);background:transparent;color:var(--dshp-text-3);cursor:pointer;transition:background-color var(--dshp-motion-fast),color var(--dshp-motion-fast)}',
  '.dshp-update-card-close:hover{background:var(--dshp-hover);color:var(--dshp-text)}.dshp-update-card-close:focus{outline:none}',
  '.dshp-update-card-title{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--vora-text);font-weight:600;line-height:20px}',
  '.dshp-update-card-note{margin:0;font-size:var(--vora-caption);line-height:18px;color:var(--dshp-warn)}',
  '.dshp-update-card-actions{display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:6px;margin-top:6px}',
  '.dshp-update-card-actions .dshp-btn{width:100%;min-width:0}',
  '.dshp-update-card-bar{height:3px;margin-top:8px;overflow:hidden;border-radius:var(--dshp-radius-pill);background:var(--dshp-hover)}',
  '.dshp-update-card-bar>span{display:block;height:100%;border-radius:inherit;background:var(--dshp-accent);transition:width var(--dshp-motion-base) var(--dshp-ease-move)}',
  '@keyframes dshp-card-in{from{opacity:0;transform:translateY(6px) scale(.98)}}',
  '@media (prefers-reduced-motion:reduce){.dshp-update-card{animation:dshp-fade-in 150ms linear}}',
].join('\n')


export function compareVersions(a, b) {
  const parse = value => (/^\d+\.\d+\.\d+$/.test(value ?? '') ? value.split('.').map(Number) : [-1, -1, -1])
  const left = parse(a)
  const right = parse(b)
  for (let index = 0; index < 3; index++) if (left[index] !== right[index]) return left[index] - right[index]
  return 0
}

// The Desktop's own bridge; absent outside the Desktop.

function Body({ text }) {
  const blocks = []
  for (const line of text.split('\n').map(item => item.trim()).filter(Boolean)) {
    if (line.startsWith('- ')) {
      const last = blocks.at(-1)
      if (last?.list) last.items.push(line.slice(2))
      else blocks.push({ list: true, items: [line.slice(2)] })
    } else blocks.push({ list: false, text: line })
  }
  return h('div', { className: 'dshp-log-body' }, blocks.map((block, index) => block.list
    ? h('ul', { key: index }, block.items.map((item, at) => h('li', { key: at }, item)))
    : h('p', { key: index }, block.text)))
}

const longDate = date => {
  const [year, month, day] = date.split('-').map(Number)
  return `${year}年${month}月${day}日`
}

function Topic({ emoji, title, authors, children }) {
  return h('div', { className: 'dshp-log-topic' },
    h('div', { className: 'dshp-log-topic-head' },
      h('h4', { className: 'dshp-log-title' }, emoji ? h('span', { className: 'dshp-log-emoji', 'aria-hidden': true }, emoji) : null, h('span', null, title)),
      authors?.length ? h('span', { className: 'dshp-log-authors' }, authors.map(name => '@' + name).join(' · ')) : null),
    children)
}

function Entry({ entry }) {
  return h('li', { className: 'dshp-log-entry' },
    h('div', { className: 'dshp-log-meta' },
      h('span', { className: 'dshp-log-version' }, entry.version),
      h('time', { dateTime: entry.date }, longDate(entry.date))),
    entry.format === 2
      ? [h('p', { key: 'summary', className: 'dshp-log-summary' }, entry.summary),
          ...entry.sections.map((section, index) => h(Topic, { key: index, ...section },
            h(Body, { text: section.detail })))]
      : h(Topic, { title: entry.title }, h(Body, { text: entry.body })))
}

export function ChangelogList({ entries }) {
  return h('ul', { className: 'dshp-log' }, entries.map(entry => h(Entry, { key: entry.version, entry })))
}
