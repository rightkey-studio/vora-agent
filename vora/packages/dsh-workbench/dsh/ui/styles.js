// Every value maps to the Vora contract published by dsh-theme (`--vora-*`, DESIGN.md §0, §2) with the official
// DSH alias as fallback; the literal fallbacks only matter outside DSH, such as the isolated preview.
// The page paints no background of its own: the app surface shows through (KB-159, KB-160).
export const WORKBENCH_CSS = `
.dshp-workbench{
  --wb-t1:var(--vora-ink,var(--dsw-alias-label-primary,light-dark(#171c26,#f1f4f9)));
  --wb-t2:var(--vora-muted,var(--dsw-alias-label-secondary,light-dark(#39465b,#c3ccdb)));
  --wb-t3:var(--vora-faint,var(--dsw-alias-label-tertiary,light-dark(#586579,#aab7ca)));
  --wb-line:var(--vora-line,var(--dsw-alias-border-l1,light-dark(#e0e5ec,#35404e)));
  --wb-line2:var(--vora-line-strong,var(--dsw-alias-border-l2,light-dark(#b8c1cd,#56616f)));
  --wb-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,light-dark(rgb(23 28 38 / 5%),rgb(241 244 249 / 6%))));
  --wb-press:var(--dsw-alias-interactive-bg-active,light-dark(rgb(23 28 38 / 9%),rgb(241 244 249 / 10%)));
  --wb-surface:var(--vora-surface,var(--dsw-alias-bg-layer-1,light-dark(#fff,#151c25)));
  --wb-inset:var(--vora-control,var(--dsw-alias-bg-layer-2,light-dark(#f7f8fa,#1c2633)));
  --wb-accent:var(--vora-accent,var(--dsw-alias-state-business-primary,#3b76f6));
  --wb-on-accent:var(--vora-on-accent,#fff);
  --wb-link:var(--vora-accent-text,var(--dsw-alias-link,light-dark(#245bdb,#8eafff)));
  /* The progress track under the meter's accent fill (DESIGN.md §2.3). */
  --wb-accent-soft:var(--vora-accent-soft,color-mix(in srgb,var(--wb-accent) 14%,transparent));
  /* Selected rows and the active tab: neutral, a step deeper than hover; filter chips sit on ink 6% (DESIGN.md §2.3). */
  --wb-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));
  --wb-filter:color-mix(in srgb,var(--wb-t1) 6%,transparent);
  --wb-primary:var(--vora-primary,var(--dsw-alias-button-primary-fill,#171c26));
  --wb-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));
  --wb-primary-pressed:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));
  --wb-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,#fff));
  --wb-warn:var(--vora-warning,var(--dsw-alias-state-warn-primary,light-dark(#a15c00,#ffb300)));
  --wb-error:var(--vora-error,var(--dsw-alias-state-error-primary,light-dark(#c2261b,#ff6b5e)));
  --wb-ok:var(--vora-success,var(--dsw-alias-state-success-primary,light-dark(#15803d,#4bff9a)));
  --wb-radius-action:var(--vora-radius-button,var(--dsw-radius-sm,8px));
  --wb-radius-input:var(--vora-radius-input,8px);--wb-radius-sm:var(--vora-radius-sm,8px);--wb-radius-card:var(--vora-radius-card,12px);
  --wb-float:var(--vora-glass-panel,var(--dsw-specific-menu,var(--wb-surface)));
  --wb-float-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));
  --wb-float-shadow:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 4px 16px rgb(0 0 0 / 15%)));
  --wb-mono:ui-monospace,"SF Mono",Menlo,monospace;
  /* One stack for every layer: menus and tooltips can open inside a dialog, so they sit above it. */
  --wb-layer-sheet:3;--wb-layer-scrim:60;--wb-layer-modal:61;--wb-layer-float:70;
  --wb-instant:80ms;--wb-fast:150ms;--wb-base:200ms;
  --wb-ease-out:cubic-bezier(.16,1,.3,1);--wb-ease-in:cubic-bezier(.4,0,1,1);--wb-ease-move:cubic-bezier(.4,0,.2,1);
  container:workbench/inline-size;
  position:relative;display:block;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow:clip;
  background:transparent;color:var(--wb-t1);
  font:400 13px/1.5 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif)
}
.dshp-workbench *,.dshp-workbench *::before,.dshp-workbench *::after{box-sizing:border-box}
.dshp-workbench:focus,.dshp-workbench :focus,.dshp-workbench:focus-visible,.dshp-workbench :focus-visible{outline:none}
/* Zero specificity so component classes always win over the reset. */
:where(.dshp-workbench) :where(button){font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
:where(.dshp-workbench) :where(button:not(:disabled)){cursor:pointer}
.dshp-workbench [hidden]{display:none!important}

.wb-frame{display:flex;flex-direction:column;height:100%;min-height:0}
/* macOS Desktop puts the window controls over the top-left corner once the sidebar collapses. */
.wb-bar{--wb-bar-gutter:20px;container:bar/inline-size;flex:none;display:flex;align-items:center;gap:12px;height:56px;min-width:0;padding:0 var(--wb-bar-gutter);padding-inline-start:max(var(--wb-bar-gutter),var(--dsh-frame-leading-clearance,0px));border-bottom:1px solid var(--vora-edge-float,var(--wb-line));background:var(--vora-glass-bar,var(--wb-surface));-webkit-backdrop-filter:var(--vora-glass-bar-filter,none);backdrop-filter:var(--vora-glass-bar-filter,none)}
.wb-title{margin:0;font-size:16px;font-weight:600;line-height:1.5;white-space:nowrap}
/* Segmented control (DESIGN.md §6.4): an ink 6% track, the selected block another ink 10% with no edge or shadow. */
.wb-segment{display:inline-flex;flex:none;gap:2px;height:32px;padding:2px;border-radius:var(--wb-radius-input);background:color-mix(in srgb,var(--wb-t1) 6%,transparent)}
.wb-segment-item{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:28px;padding:0 12px;border:1px solid transparent;border-radius:var(--wb-radius-sm);background:transparent;color:var(--wb-t2);font-size:13px;font-weight:500;white-space:nowrap;transition:background-color var(--wb-base) var(--wb-ease-move),color var(--wb-fast) var(--wb-ease-out)}
.wb-segment-item:hover{color:var(--wb-t1)}
.wb-segment-item:is([data-state="active"],[data-state="checked"]){background:color-mix(in srgb,var(--wb-t1) 10%,transparent);color:var(--wb-t1)}
.wb-segment-sm .wb-segment-item{font-size:12px}
.wb-segment-count{margin-left:2px;color:var(--wb-t3);font-size:11px;font-weight:400}
.wb-crumb{flex:none;color:var(--wb-line2);font-size:18px;font-weight:400}
.wb-switcher{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:240px;height:32px;margin-left:-8px;padding:0 8px 0 12px;border:1px solid transparent;border-radius:var(--wb-radius-action);background:transparent;font-size:14px;font-weight:600}
.wb-switcher:hover,.wb-switcher[data-state="open"]{border-color:var(--wb-line2);background:var(--wb-hover)}
.wb-switcher-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-chevron{flex:none;color:var(--wb-t3);transition:transform var(--wb-base) var(--wb-ease-out)}
/* Only the trigger's own chevron: an open dialog also carries data-state="open". */
[data-state="open"]>.wb-chevron{transform:rotate(180deg)}
.wb-notice-bar{flex:none;padding:8px 20px;border-bottom:1px solid var(--wb-line)}

.wb-body{position:relative;flex:1;display:flex;min-height:0;min-width:0}
.wb-content{container:content/inline-size;flex:1;display:flex;min-width:0;min-height:0}
.wb-page{flex:1;display:flex;min-width:0;min-height:0;outline:none}
.wb-scroll{flex:1;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain}

.wb-button{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;height:32px;padding:0 24px;border:1px solid transparent;border-radius:var(--wb-radius-action);background:transparent;color:var(--wb-t1);font-size:13px;font-weight:500;line-height:1;white-space:nowrap;transition:background-color var(--wb-fast) var(--wb-ease-out),color var(--wb-fast) var(--wb-ease-out),box-shadow var(--wb-instant) var(--wb-ease-out)}
.wb-button-label{display:inline-flex;align-items:center;gap:6px}
.wb-button[data-size="sm"]{height:28px;padding:0 12px}
.wb-button[data-size="lg"]{height:36px}
.wb-button[data-variant="primary"]{background:var(--wb-primary);color:var(--wb-on-primary)}
.wb-button[data-variant="primary"]:hover:not(:disabled,[aria-busy="true"]){background:var(--wb-primary-hover)}
.wb-button[data-variant="primary"]:active:not(:disabled,[aria-busy="true"]){background:var(--wb-primary-pressed)}
.wb-button[data-variant="secondary"]{border-color:var(--wb-line2)}
.wb-button[data-variant="quiet"]{color:var(--wb-t2)}
.wb-button:is([data-variant="secondary"],[data-variant="quiet"]):hover:not(:disabled,[aria-busy="true"]){background:var(--wb-hover);color:var(--wb-t1)}
/* Pressing shrinks the fill inside the 1px border, never by painting a card-colored ring. */
.wb-button:active:not(:disabled,[aria-busy="true"]){background-clip:padding-box}
.wb-button:disabled{opacity:.4}
.wb-button[aria-busy="true"]{opacity:1;cursor:progress}
.wb-button[aria-busy="true"] .wb-button-label{opacity:0}
.wb-button-spinner{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.wb-spin{animation:wb-spin 1s linear infinite}
@keyframes wb-spin{to{transform:rotate(360deg)}}
.wb-icon-button{display:inline-flex;flex:none;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--wb-t2);transition:background-color var(--wb-fast) var(--wb-ease-out),color var(--wb-fast) var(--wb-ease-out)}
.wb-icon-button[data-size="sm"]{width:32px;height:32px}
.wb-icon-button[data-size="xs"]{width:24px;height:24px}
.wb-icon-button:hover:not(:disabled){background:var(--wb-hover);color:var(--wb-t1)}
.wb-icon-button:active:not(:disabled){background:var(--wb-press)}
.wb-icon-button:disabled{opacity:.4}
.wb-tooltip{z-index:var(--wb-layer-float);max-width:320px;padding:4px 8px;border-radius:var(--wb-radius-sm);background:var(--vora-ink,var(--dsw-alias-tooltip-bg,#171c26));color:var(--vora-canvas,#fff);font-size:12px;font-weight:500;line-height:1.5;animation:wb-fade-in var(--wb-fast) var(--wb-ease-out)}
.wb-link{display:inline;padding:0;border:0;border-radius:4px;background:none;color:var(--wb-link);font:inherit;text-align:left}
.wb-link:hover{text-decoration:underline;text-underline-offset:3px}

.wb-panel{min-width:0;border:1px solid var(--wb-line);border-radius:var(--wb-radius-card);background:var(--wb-surface)}
.wb-list-panel{overflow:hidden}
.wb-panel-title{margin:0;font-size:14px;font-weight:600;white-space:nowrap}
.wb-list-head{display:flex;align-items:center;gap:16px;min-height:48px;padding:8px 16px}
.wb-list-meter{flex:1 1 0;max-width:240px}
.wb-rows{margin:0;padding:0;list-style:none}
.wb-row{display:flex;align-items:center;min-width:0;border-top:1px solid var(--wb-line);transition:background-color var(--wb-fast) var(--wb-ease-out)}
.wb-row:hover{background:var(--wb-hover)}
.wb-row[aria-current="true"],.wb-row-main[aria-current="true"]{background:var(--wb-selected);color:var(--wb-t1);font-weight:500}
.wb-row-status{display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;margin-left:10px;padding:0;border:0;border-radius:50%;background:transparent}
button.wb-row-status:hover{background:var(--wb-hover)}
.wb-row-main{flex:1;display:flex;align-items:center;gap:12px;min-width:0;min-height:44px;padding:0 16px;border:0;background:transparent;text-align:left}
.wb-row-status+.wb-row-main{min-height:48px;padding-left:8px}
.wb-key{flex:none;min-width:56px;color:var(--wb-t3);font-family:var(--wb-mono);font-size:12px;white-space:nowrap}
.wb-row-title{flex:1;display:flex;align-items:center;gap:8px;min-width:0}
.wb-row-title-text{flex:1;min-width:0;overflow:hidden;font-size:14px;font-weight:500;text-overflow:ellipsis;white-space:nowrap}
.wb-row-meta{flex:none;max-width:40%;overflow:hidden;color:var(--wb-t3);font-size:12px;text-overflow:ellipsis;white-space:nowrap}
.wb-row-meta[data-tone="warn"]{color:var(--wb-warn)}
.wb-bug{display:inline-flex;flex:none;color:var(--wb-warn)}
.wb-priority{display:inline-flex;flex:none;width:14px;color:var(--wb-t3)}
.wb-priority[data-priority="1"]{color:var(--wb-error)}
.wb-priority[data-priority="2"]{color:var(--wb-warn)}
.wb-priority[data-priority="3"]{color:var(--wb-t2)}
.wb-empty-line{margin:0;padding:16px;border-top:1px solid var(--wb-line);color:var(--wb-t3)}
.wb-empty-page{display:flex;flex-direction:column;align-items:center;gap:16px;max-width:480px;margin:0 auto;padding:64px 24px;color:var(--wb-t2);text-align:center}
.wb-empty-text{margin:0}

.wb-glyph{display:block;flex:none;overflow:visible}
.wb-glyph-ring{fill:none;stroke:var(--wb-t3);stroke-width:1.5}
.wb-glyph-dashed{stroke-dasharray:2.4 2.2}
.wb-glyph-fill{fill:var(--wb-t2)}
.wb-glyph-check{fill:none;stroke:var(--wb-on-accent);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
[data-state-glyph="doing"] .wb-glyph-ring{stroke:var(--wb-accent)}
[data-state-glyph="doing"] .wb-glyph-fill,[data-state-glyph="done"] .wb-glyph-fill{fill:var(--wb-accent)}
[data-state-glyph="waiting"] .wb-glyph-ring{stroke:var(--wb-warn)}
[data-state-glyph="verify"] .wb-glyph-ring{stroke:var(--wb-t2)}
[data-state-glyph="dropped"] .wb-glyph-fill{fill:var(--wb-t3)}

.wb-meter{position:relative;display:block;min-width:48px;height:6px;background:var(--wb-accent-soft);-webkit-mask:repeating-linear-gradient(90deg,#000 0 calc(100% / var(--wb-segments) - 2px),transparent 0 calc(100% / var(--wb-segments)));mask:repeating-linear-gradient(90deg,#000 0 calc(100% / var(--wb-segments) - 2px),transparent 0 calc(100% / var(--wb-segments)))}
.wb-meter>i{position:absolute;inset:0 auto 0 0;background:var(--wb-accent);transition:width var(--wb-base) var(--wb-ease-move)}
.wb-avatar{display:inline-flex;flex:none;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;font-size:11px;font-weight:600;line-height:1}
.wb-avatar[data-executor="me"]{border:1px solid var(--wb-line2);background:var(--wb-inset);color:var(--wb-t2)}
.wb-avatar[data-executor="agent"]{background:var(--wb-inset);color:var(--wb-t1)}
.wb-tag{display:inline-flex;flex:none;align-items:center;height:22px;padding:0 8px;border:1px solid var(--wb-line);border-radius:var(--wb-radius-action);color:var(--wb-t2);font-size:12px;font-weight:500;white-space:nowrap}
.wb-inline-error{display:flex;align-items:center;gap:8px;min-width:0;min-height:36px;padding:4px 4px 4px 12px;border:1px solid var(--wb-line);border-radius:var(--wb-radius-card);background:var(--wb-surface)}
.wb-inline-error-icon{flex:none;color:var(--wb-error)}
.wb-inline-error-text{flex:1;min-width:0;overflow-wrap:anywhere}
.wb-num{font-family:var(--wb-mono);font-variant-numeric:tabular-nums}
span.wb-num{font-size:12px}
.wb-faint{color:var(--wb-t3)}
.wb-secondary{color:var(--wb-t2)}
.wb-spacer{flex:1 1 0}
.wb-grow{flex:1 1 0;min-width:0}

.wb-today{display:flex;flex-direction:column;gap:32px;max-width:820px;margin:0 auto;padding:48px 24px 64px}
.wb-day{display:flex;flex-direction:column;gap:20px}
.wb-day-head{display:flex;flex-wrap:wrap;align-items:flex-start;gap:16px}
.wb-day-text{flex:1 1 320px;display:flex;flex-direction:column;gap:8px;min-width:0}
.wb-day-title{margin:0;font-size:24px;font-weight:600;line-height:1.35}
.wb-motto{display:flex;align-items:center;gap:12px;margin:0;color:var(--wb-t2);font-size:16px;overflow-wrap:anywhere}
.wb-motto-dash{flex:none;width:16px;height:2px;background:var(--wb-t1)}
.wb-cycle-line{display:flex;align-items:center;gap:12px;width:100%;max-width:440px;margin-top:4px;padding:4px 0;border:0;border-radius:8px;background:transparent;color:var(--wb-t2);font-size:12px;text-align:left;white-space:nowrap}
.wb-cycle-line:hover{color:var(--wb-t1)}
.wb-cycle-meter{flex:1 1 0;min-width:48px}
.wb-advice{display:flex;flex-direction:column;gap:12px;padding:16px}
.wb-advice-head{display:flex;align-items:center;gap:8px;min-width:0}
.wb-advice-list{display:flex;flex-direction:column;gap:12px;margin:0;padding:0;list-style:none}
.wb-advice-row{display:flex;align-items:flex-start;gap:12px}
.wb-advice-text{flex:1;min-width:0;font-size:14px;line-height:1.6;overflow-wrap:anywhere}
.wb-advice-empty{margin:0;color:var(--wb-t3)}
.wb-key-link{margin-left:6px;font-family:var(--wb-mono);font-size:12px}
.wb-chips{display:flex;flex-wrap:wrap;gap:8px}
.wb-chip{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border:1px solid var(--wb-line2);border-radius:var(--wb-radius-action);background:var(--wb-surface);font-size:13px;font-weight:500;transition:background-color var(--wb-fast) var(--wb-ease-out),border-color var(--wb-fast) var(--wb-ease-out)}
.wb-chip b{color:var(--wb-link);font-weight:600}
.wb-chip:hover{background:var(--wb-hover)}
.wb-chip[aria-pressed="true"]{border-color:transparent;background:var(--wb-filter);color:var(--wb-t1);font-weight:500}

.wb-space{display:flex;flex-direction:column;gap:16px;min-width:0;padding:20px 24px 40px}
.wb-projects{display:flex;flex-direction:column;gap:12px}
.wb-section-head{display:flex;align-items:center;gap:8px;min-height:28px}
.wb-section-title{margin:0;font-size:13px;font-weight:600}
.wb-project-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr));gap:12px}
.wb-project-card{display:flex;flex-direction:column;gap:8px;min-width:0;padding:12px 16px;border:1px solid var(--wb-line);border-radius:var(--wb-radius-card);background:var(--wb-surface);text-align:left;transition:border-color var(--wb-fast) var(--wb-ease-out),box-shadow var(--wb-fast) var(--wb-ease-out)}
.wb-project-card:hover{border-color:var(--wb-line2)}
.wb-project-card[aria-pressed="true"]{border-color:var(--wb-line2);box-shadow:inset 0 0 0 1px var(--wb-line2)}
.wb-project-title{overflow:hidden;font-size:14px;font-weight:500;text-overflow:ellipsis;white-space:nowrap}
.wb-project-status{display:flex;align-items:center;gap:6px;min-width:0;color:var(--wb-t2);font-size:12px;white-space:nowrap}
.wb-project-status .wb-faint{margin-left:4px}
.wb-project-progress{display:flex;align-items:center;gap:12px}
.wb-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 16px}
.wb-pill{display:inline-flex;align-items:center;min-width:0;max-width:100%;height:28px;padding-left:12px;border:1px solid var(--wb-line);border-radius:var(--wb-radius-action);background:var(--wb-filter);font-size:12px}
.wb-pill-key{flex:none;margin-right:6px;color:var(--wb-t2);white-space:nowrap}
.wb-pill-value{min-width:0;max-width:200px;overflow:hidden;font-weight:500;text-overflow:ellipsis;white-space:nowrap}
.wb-pill-remove{margin:0 2px}
.wb-select-trigger{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px 0 12px;border:1px solid var(--wb-line2);border-radius:var(--wb-radius-action);background:transparent;font-size:12px;font-weight:500;white-space:nowrap}
.wb-select-trigger:hover{background:var(--wb-hover)}
.wb-select-key{color:var(--wb-t3);font-weight:400}
.wb-group-heading{margin:0;font-size:13px;font-weight:600}
.wb-group-head{display:flex;align-items:center;gap:12px;width:100%;height:36px;margin:0;padding:0 16px;border:0;border-top:1px solid var(--wb-line);background:var(--wb-inset);font-size:13px;font-weight:600;text-align:left}
.wb-group-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-group-chevron{display:inline-flex;margin-left:auto;color:var(--wb-t3)}

/* Menus fit their content, never narrower than their trigger. The 8em floor only keeps a list of two-character
   options from shrinking to a chip; a wide fixed floor left short menus mostly empty. */
.wb-menu{z-index:var(--wb-layer-float);min-width:max(8em,var(--radix-dropdown-menu-trigger-width,var(--radix-popover-trigger-width,0px)));max-width:min(320px,calc(100vw - 24px));max-height:var(--radix-dropdown-menu-content-available-height,360px);overflow:auto;padding:6px;border:0;border-radius:var(--wb-radius-card);background:var(--wb-float);-webkit-backdrop-filter:var(--wb-float-filter);backdrop-filter:var(--wb-float-filter);box-shadow:var(--wb-float-shadow);color:var(--wb-t1);font-size:13px;animation:wb-fade-in var(--wb-fast) var(--wb-ease-out)}
.wb-menu[data-state="closed"]{animation:wb-fade-out var(--wb-instant) var(--wb-ease-in)}
.wb-select-content{min-width:var(--radix-select-trigger-width);max-height:var(--radix-select-content-available-height)}
.wb-space-menu{width:280px}
.wb-menu-item{position:relative;display:flex;align-items:center;gap:8px;min-height:34px;padding:0 10px;border-radius:var(--wb-radius-input);outline:none;cursor:pointer;user-select:none}
.wb-menu-item[data-highlighted],.wb-menu-item[data-state="open"]{background:var(--wb-hover)}
.wb-menu-item[data-disabled]{opacity:.45;cursor:default}
.wb-menu-check{display:inline-flex;flex:none;width:14px;color:var(--wb-link)}
.wb-select-item .wb-menu-check{margin-left:auto}
.wb-menu-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-menu-note{flex:none;margin-left:auto;color:var(--wb-t3);font-size:12px}
.wb-menu-label{padding:6px 10px 4px;color:var(--wb-t3);font-size:12px}
.wb-menu-separator{height:1px;margin:4px 0;background:var(--wb-line)}
@keyframes wb-fade-in{from{opacity:0;transform:translateY(-4px)}}
/* Modal layer: a scrim over everything, a solid card panel (DESIGN §5, §6.8). */
.wb-overlay{position:absolute;inset:0;z-index:var(--wb-layer-scrim);background:var(--vora-scrim,var(--dsw-alias-bg-mask-1,light-dark(rgb(0 0 0 / 50%),rgb(0 0 0 / 70%))));-webkit-backdrop-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,blur(4px)));backdrop-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,blur(4px)));animation:wb-fade var(--wb-fast) var(--wb-ease-out)}
.wb-overlay[data-state="closed"]{animation:wb-fade-out var(--wb-fast) var(--wb-ease-in)}
.wb-dialog{position:absolute;top:50%;left:50%;z-index:var(--wb-layer-modal);width:min(460px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;padding:20px;border:1px solid var(--vora-edge-float,var(--wb-line));border-radius:var(--wb-radius-card);background:var(--vora-elevate,var(--dsw-alias-bg-layer-1,light-dark(#fff,#151c25)));box-shadow:var(--wb-float-shadow);color:var(--wb-t1);transform:translate(-50%,-50%);outline:none;animation:wb-dialog-in 250ms var(--wb-ease-out)}
.wb-dialog[data-state="closed"]{animation:wb-fade-out var(--wb-fast) var(--wb-ease-in)}
@keyframes wb-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px)) scale(.96)}}
@keyframes wb-fade{from{opacity:0}}
.wb-dialog-form{display:flex;flex-direction:column;gap:16px}
.wb-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-4px -8px -4px 0}
.wb-dialog-title{margin:0;font-size:16px;font-weight:600;line-height:1.5}
.wb-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
.wb-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.wb-field-label{display:flex;align-items:baseline;gap:8px;color:var(--wb-t2);font-size:12px;font-weight:500}
.wb-field-optional{color:var(--wb-t3);font-weight:400}
.wb-field-note{margin:0;color:var(--wb-t3);font-size:12px}
.wb-field-error{margin:0;color:var(--wb-error);font-size:12px}
.wb-input,.wb-textarea{width:100%;min-width:0;border:1px solid var(--wb-line2);background:var(--wb-surface);color:var(--wb-t1);font:inherit;font-size:13px;outline:none;transition:border-color var(--wb-fast) var(--wb-ease-out)}
.wb-input{height:32px;padding:0 14px;border-radius:var(--wb-radius-input)}
.wb-input-key{max-width:160px;font-family:var(--wb-mono);letter-spacing:.04em}
.wb-textarea{min-height:72px;padding:8px 14px;border-radius:var(--wb-radius-input);line-height:1.5;resize:vertical}
.wb-input::placeholder,.wb-textarea::placeholder{color:var(--wb-t3)}
/* A text field marks focus only by turning its own 1px border muted (DESIGN.md §6.2, U-034). */
.dshp-workbench .wb-input:focus,.dshp-workbench .wb-textarea:focus{border-color:var(--wb-t2)}
.dshp-workbench .wb-input[aria-invalid="true"]{border-color:var(--wb-error)}
@keyframes wb-fade-out{to{opacity:0}}

.wb-visually-hidden{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.wb-tags{display:flex;flex-wrap:wrap;gap:6px;min-width:0}
.wb-switch{position:relative;flex:none;width:36px;height:20px;padding:0;border:0;border-radius:10px;background:var(--wb-line2);transition:background-color var(--wb-fast) var(--wb-ease-out)}
.wb-switch[data-state="checked"]{background:var(--wb-accent)}
.wb-switch:disabled{opacity:.4;cursor:default}
.wb-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--wb-on-accent);box-shadow:0 1px 2px rgb(0 0 0 / 30%);transform:translateX(2px);transition:transform var(--wb-base) var(--wb-ease-out)}
.wb-switch-thumb[data-state="checked"]{transform:translateX(18px)}
/* The customize dialog is the one wide modal: a fixed frame whose panes scroll. */
.wb-dialog.wb-customize{display:flex;flex-direction:column;width:min(920px,calc(100% - 32px));height:min(640px,calc(100% - 32px));padding:0;overflow:hidden}
.wb-customize-frame{display:flex;flex-direction:column;min-height:0;height:100%}
.wb-customize-head{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 12px 12px 24px;border-bottom:1px solid var(--wb-line)}
.wb-customize-state{min-width:48px;color:var(--wb-t3);font-size:12px}
.wb-customize-state[data-state="failed"]{color:var(--wb-error)}
.wb-customize-notice{flex:none;margin:0;padding:8px 24px;border-bottom:1px solid var(--wb-line);background:var(--wb-inset);color:var(--wb-t2);font-size:12px}
.wb-customize-pane{flex:1;display:flex;min-height:0;outline:none}
.wb-customize-scroll{overflow:auto}
.wb-customize-empty{margin:0;padding:12px 0}
.wb-customize-heading{margin:0;padding:20px 0 8px;font-size:14px;font-weight:600}
.wb-customize-subheading{margin:0;padding:16px 0 4px;color:var(--wb-t3);font-size:12px;font-weight:500}
.wb-types{flex:1;display:flex;min-height:0;min-width:0}
.wb-type-list{flex:0 0 232px;display:flex;flex-direction:column;gap:2px;min-height:0;overflow:auto;padding:12px;border-right:1px solid var(--wb-line)}
.wb-type-tab{display:flex;flex-direction:column;align-items:flex-start;gap:0;min-height:48px;padding:6px 12px;border:0;border-radius:8px;background:transparent;text-align:left;transition:background-color var(--wb-fast) var(--wb-ease-out)}
.wb-type-tab:hover{background:var(--wb-hover)}
.wb-type-tab[data-state="active"]{background:var(--wb-selected);color:var(--wb-t1);font-weight:500}
.wb-type-name{max-width:100%;overflow:hidden;font-weight:500;text-overflow:ellipsis;white-space:nowrap}
.wb-type-tab[data-enabled="false"] .wb-type-name{color:var(--wb-t3)}
.wb-type-note{color:var(--wb-t3);font-size:12px}
.wb-type-tab.wb-type-new{flex-direction:row;align-items:center;gap:6px;min-height:36px;margin-top:4px;color:var(--wb-t2);font-weight:500}
.wb-type-pane{flex:1;min-width:0;min-height:0;overflow:auto;outline:none}
.wb-type-editor,.wb-settings{flex:1;display:flex;flex-direction:column;min-width:0;padding:8px 24px 24px}
.wb-setting{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;min-height:52px;padding:8px 0;border-bottom:1px solid var(--wb-line)}
.wb-setting-text{flex:1 1 200px;display:flex;flex-direction:column;min-width:0}
.wb-setting-label{font-weight:500}
.wb-setting-note{color:var(--wb-t3);font-size:12px}
.wb-setting-control{display:flex;flex:0 1 auto;align-items:center;justify-content:flex-end;min-width:0}
.wb-setting-control .wb-commit{width:240px}
/* One width for the whole column: left edges line up and a new value never resizes the trigger. */
.wb-setting-control .wb-select-trigger{width:96px;justify-content:space-between}
.wb-commit{display:flex;flex-direction:column;gap:4px;min-width:0}
.wb-commit .wb-input{height:30px;padding:0 10px}
.wb-field-table{width:100%;border-collapse:collapse;table-layout:fixed}
.wb-field-table th{padding:6px 8px 6px 0;color:var(--wb-t3);font-size:12px;font-weight:500;text-align:left}
.wb-field-table th:last-child{width:120px}
.wb-field-table td{padding:6px 8px 6px 0;border-top:1px solid var(--wb-line);vertical-align:top}
.wb-field-table td>.wb-secondary,.wb-field-table td.wb-faint,.wb-field-static{display:block;padding-top:5px}
.wb-field-static{font-weight:500}
.wb-commit-options{margin-top:6px}
.wb-add-form{display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:640px;padding:12px 0}
.wb-add-input{flex:1 1 160px;width:auto;max-width:240px}
.wb-add-error{flex-basis:100%}
.wb-def-list{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
.wb-def-row{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 12px;min-height:44px;padding:7px 0;border-top:1px solid var(--wb-line)}
.wb-def-row>.wb-key,.wb-def-row>.wb-num,.wb-def-row>.wb-def-meta,.wb-def-row>.wb-secondary{padding-top:5px}
.wb-def-row>.wb-num{flex:1 1 auto}
.wb-def-name{flex:0 1 280px;min-width:0}
.wb-def-meta{flex:1 1 auto;color:var(--wb-t2);font-size:12px}
.wb-def-meta.wb-faint{flex:none;color:var(--wb-t3)}
.wb-space-name{flex:0 1 180px}
.wb-row-error{flex-basis:100%}
.wb-archived{margin-top:8px}

.wb-review{display:flex;flex-direction:column;gap:20px;max-width:960px;margin:0 auto;padding:32px 24px 56px}
.wb-review-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-width:0}
.wb-page-title{margin:0;font-size:24px;font-weight:600;line-height:1.35}
.wb-review-goal{min-width:0;overflow-wrap:anywhere}
.wb-review-summary{display:flex;flex-direction:column;gap:12px;padding:20px}
.wb-review-sentence{margin:0;font-size:16px;line-height:1.8}
.wb-review-sentence b{color:var(--wb-link);font-weight:600}
.wb-review-rate{display:flex;align-items:center;gap:12px;max-width:480px}

.wb-detail{flex:0 0 440px;display:flex;flex-direction:column;min-width:0;min-height:0;border-left:1px solid var(--wb-line);background:var(--wb-surface);outline:none}
/* The sheet floats over the page, so it takes float glass instead of the card material. */
.wb-detail[data-sheet="true"]{position:absolute;inset:0 0 0 auto;z-index:var(--wb-layer-sheet);width:min(440px,100%);background:var(--wb-float);-webkit-backdrop-filter:var(--wb-float-filter);backdrop-filter:var(--wb-float-filter);box-shadow:var(--wb-float-shadow);animation:wb-sheet-in var(--wb-base) var(--wb-ease-out)}
@keyframes wb-sheet-in{from{opacity:0;transform:translateX(8px)}}
.wb-detail-head{flex:none;display:flex;align-items:center;gap:8px;height:52px;padding:0 12px 0 20px;border-bottom:1px solid var(--wb-line)}
.wb-detail-crumbs{flex:1;display:flex;align-items:center;gap:8px;min-width:0;font-size:12px}
.wb-detail-crumbs .wb-key{min-width:0}
.wb-crumb-link{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-detail-scroll{flex:1;display:flex;flex-direction:column;gap:24px;min-height:0;overflow:auto;padding:20px}
.wb-detail-title{margin:0;font-size:20px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}
.wb-detail-notice{margin:0;padding:8px 12px;border:1px solid var(--wb-line);border-radius:var(--wb-radius-card);background:var(--wb-inset);color:var(--wb-t2)}
.wb-props{display:flex;flex-direction:column;gap:2px;margin:0}
.wb-prop{display:grid;grid-template-columns:88px minmax(0,1fr);align-items:center;gap:12px;min-height:32px}
.wb-prop dt{display:flex;align-items:center;gap:2px;color:var(--wb-t3);font-size:12px}
.wb-help{display:inline-flex;flex:none;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--wb-t3);transition:color var(--wb-fast) var(--wb-ease-out),background-color var(--wb-fast) var(--wb-ease-out)}
.wb-help:hover,.wb-help[data-state$="open"]{background:var(--wb-hover);color:var(--wb-t1)}
.wb-help-tip{max-width:260px}
.wb-required{flex:none;padding:0 6px;border:1px solid color-mix(in srgb,var(--wb-warn) 50%,transparent);border-radius:9999px;color:var(--wb-warn);font-size:11px;line-height:18px}
.wb-date-trigger .wb-chevron{opacity:0;transition:opacity var(--wb-fast) var(--wb-ease-out)}
.wb-date-trigger:is(:hover,[data-state="open"]) .wb-chevron{opacity:1}
.wb-date-popover{min-width:0;max-height:none;padding:12px}
.wb-date-popover .rdp-root{--rdp-cell:34px}
.wb-date-popover .rdp-month{display:grid;grid-template-columns:auto 1fr auto;align-items:center;row-gap:8px}
.wb-date-popover .rdp-month_caption{grid-column:2;grid-row:1;text-align:center;font-size:13px;font-weight:600}
.wb-date-popover .rdp-button_previous{grid-column:1;grid-row:1}
.wb-date-popover .rdp-button_next{grid-column:3;grid-row:1}
.wb-date-popover .rdp-month_grid{grid-column:1/-1;border-collapse:collapse}
.wb-date-popover :is(.rdp-button_previous,.rdp-button_next){display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--wb-radius-action);background:transparent;color:var(--wb-t2)}
.wb-date-popover :is(.rdp-button_previous,.rdp-button_next):hover:not(:disabled){background:var(--wb-hover);color:var(--wb-t1)}
.wb-date-popover .rdp-chevron{width:14px;height:14px;fill:currentColor}
.wb-date-popover .rdp-weekday{width:var(--rdp-cell);padding:0 0 4px;color:var(--wb-t3);font-size:12px;font-weight:400;text-align:center}
.wb-date-popover .rdp-day{padding:1px;text-align:center}
.wb-date-popover .rdp-day_button{width:var(--rdp-cell);height:var(--rdp-cell);padding:0;border:1px solid transparent;border-radius:var(--wb-radius-action);background:transparent;color:var(--wb-t1);font-family:inherit;font-size:13px;font-variant-numeric:tabular-nums}
.wb-date-popover .rdp-day_button:hover{background:var(--wb-hover)}
.wb-date-popover .rdp-outside .rdp-day_button{color:var(--wb-t3)}
.wb-date-popover .rdp-today .rdp-day_button{border-color:var(--wb-line2);color:var(--wb-t1);font-weight:600}
.wb-date-popover .rdp-selected .rdp-day_button{border-color:transparent;background:var(--wb-primary);color:var(--wb-on-primary);font-weight:600}
.wb-date-foot{display:flex;justify-content:flex-end;margin-top:8px;padding-top:8px;border-top:1px solid var(--wb-line)}
.wb-prop dd{display:flex;align-items:center;gap:8px;min-width:0;margin:0;overflow-wrap:anywhere}
.wb-prop-status{display:inline-flex;align-items:center;gap:8px;height:28px;margin-left:-8px;padding:0 8px;border:1px solid transparent;border-radius:var(--wb-radius-action);background:transparent}
button.wb-prop-status:not([aria-disabled]):hover,button.wb-prop-status[data-state="open"]{border-color:var(--wb-line2);background:var(--wb-hover)}
button.wb-prop-status[aria-disabled]{cursor:default}
.wb-review-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
.wb-review-bar{display:flex;flex-direction:column;gap:12px;min-width:0}
.wb-review-cause{display:flex;flex-direction:column;gap:6px;min-width:0}
.wb-review-cause-label{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}
.wb-detail-section{display:flex;flex-direction:column;gap:8px;min-width:0}
.wb-detail-section-head{display:flex;align-items:center;gap:12px}
.wb-detail-section-title{margin:0;font-size:13px;font-weight:600;white-space:nowrap}
.wb-detail-text{margin:0;font-size:14px;line-height:1.6;overflow-wrap:anywhere;white-space:pre-wrap}
.wb-linked{margin:0;padding:0;overflow:hidden;border:1px solid var(--wb-line);border-radius:var(--wb-radius-card);list-style:none}
.wb-linked li+li{border-top:1px solid var(--wb-line)}
.wb-linked-row{display:flex;align-items:center;gap:12px;width:100%;min-height:40px;padding:0 12px;border:0;background:transparent;text-align:left}
.wb-linked-row:hover{background:var(--wb-hover)}
.wb-linked-row .wb-row-title-text{font-size:13px}
.wb-markdown{min-width:0;font-size:14px;line-height:1.6;overflow-wrap:anywhere}
.wb-markdown>:first-child{margin-top:0}.wb-markdown>:last-child{margin-bottom:0}
.wb-markdown :is(p,ul,ol,pre,blockquote,table){margin:0 0 8px}
.wb-markdown :is(h1,h2,h3,h4){margin:16px 0 8px;font-size:14px;font-weight:600}
.wb-markdown :is(ul,ol){padding-left:20px}
.wb-markdown a{color:var(--wb-link)}
.wb-markdown code{padding:0 4px;border-radius:4px;background:var(--wb-inset);font-family:var(--wb-mono);font-size:12px}
.wb-markdown pre{overflow:auto;padding:12px;border-radius:8px;background:var(--wb-inset)}
.wb-markdown pre code{padding:0;background:none}
.wb-markdown blockquote{padding-left:12px;border-left:2px solid var(--wb-line2);color:var(--wb-t2)}
.wb-markdown table{display:block;max-width:100%;overflow:auto;border-collapse:collapse}
.wb-markdown :is(th,td){padding:4px 8px;border:1px solid var(--wb-line)}
.wb-steps{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
.wb-step{display:flex;align-items:center;gap:12px;min-height:32px}
.wb-checkbox{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:1.5px solid var(--wb-line2);border-radius:var(--vora-radius-xs,4px);background:transparent;color:var(--wb-on-accent)}
.wb-checkbox[data-state="checked"]{border-color:var(--wb-accent);background:var(--wb-accent)}
.wb-checkbox:disabled{opacity:.4}
.wb-checkbox-mark{display:inline-flex}
.wb-checkbox-mark svg{width:12px;height:12px}
.wb-step-text{min-width:0;overflow-wrap:anywhere;cursor:pointer}
.wb-step[data-done="true"] .wb-step-text{color:var(--wb-t3)}
.wb-occurrences{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}
.wb-occurrences li{display:flex;gap:12px;min-width:0;overflow-wrap:anywhere}
.wb-disclosure{align-self:flex-start;margin-left:-12px}
.wb-feed{display:flex;flex-direction:column;gap:12px;margin:0;padding:0;list-style:none}
.wb-feed-row{display:grid;grid-template-columns:22px minmax(0,1fr);gap:12px}
.wb-feed-body{display:flex;flex-direction:column;gap:4px;min-width:0;overflow-wrap:anywhere}
.wb-feed-meta{display:flex;align-items:baseline;gap:8px}
.wb-feed-name{font-weight:500}
.wb-done-when{display:flex;flex-direction:column;gap:6px;margin:0;padding-left:20px;color:var(--wb-t2);overflow-wrap:anywhere}

.wb-ok{flex:none;color:var(--wb-ok)}
.wb-record-round{margin-left:8px;font-weight:400}
.wb-track{display:flex;gap:4px;margin:0;padding:0;list-style:none}
.wb-track li{flex:1 1 0;min-width:0;padding-top:8px;border-top:3px solid var(--wb-line2);color:var(--wb-t3);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wb-track li[data-state="past"]{border-top-color:var(--wb-line2);color:var(--wb-t2)}
.wb-track li[data-state="now"]{border-top-color:var(--wb-accent);color:var(--wb-t1);font-weight:600}
.wb-severity{flex:none}
.wb-severity rect{fill:var(--wb-line2)}
.wb-severity[data-level="4"] rect[data-on="true"]{fill:var(--wb-error)}
.wb-severity[data-level="3"] rect[data-on="true"]{fill:var(--wb-warn)}
.wb-severity[data-level="2"] rect[data-on="true"]{fill:var(--wb-t2)}
.wb-severity[data-level="1"] rect[data-on="true"]{fill:var(--wb-t3)}
.wb-cause-state{font-size:12px;color:var(--wb-t3)}
.wb-cause-state[data-confirmed="true"]{color:var(--wb-ok)}
.wb-records{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
.wb-record{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:start;gap:12px;padding:10px 0;border-top:1px solid var(--wb-line)}
.wb-record:first-child{border-top:0}
.wb-record[data-current="false"]{opacity:.72}
.wb-record-result{font-size:12px;font-weight:600;color:var(--wb-ok)}
.wb-record-result[data-result="fail"]{color:var(--wb-error)}
.wb-record-result[data-claim]{color:var(--wb-t3)}
.wb-record-body{display:flex;flex-direction:column;gap:2px;min-width:0}
.wb-record-name{font-weight:500}
.wb-record-evidence{color:var(--wb-t3);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.wb-review-note{font-size:12px}
.wb-review-summary{flex-direction:row;flex-wrap:wrap;gap:24px 40px}
.wb-review-stats{flex:1 1 300px;display:flex;flex-direction:column;gap:10px;min-width:0}
.wb-review-spaces{flex:1 1 300px;display:flex;flex-direction:column;gap:8px;min-width:0;margin:0;font-size:12px}
.wb-review-space{display:grid;grid-template-columns:minmax(0,104px) minmax(0,1fr);align-items:center;gap:10px}
.wb-review-space dt{color:var(--wb-t2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-review-space dd{display:grid;grid-template-columns:minmax(0,1fr) 24px;align-items:center;gap:10px;margin:0;text-align:right}
.wb-review-choices{display:inline-flex;flex:none;align-items:center;flex-wrap:wrap;justify-content:flex-end;gap:4px;padding:6px 16px 6px 0}
.wb-review-decided{color:var(--wb-link);font-size:12px}
.wb-review-project-text{display:flex;flex-direction:column;gap:2px;min-width:0;padding:6px 0;font-size:12px}
.wb-review-project-text .wb-row-title-text{font-size:14px;font-weight:500}
.wb-review-goal-field{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:0 16px 14px}
.wb-review-goal-field .wb-input{min-width:min(100%,240px)}
.wb-review-confirm{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:14px 16px;border-top:1px solid var(--wb-line)}
.wb-row>.wb-icon-button{margin-right:12px}

@container workbench (max-width:640px){
  .wb-bar{--wb-bar-gutter:16px;gap:8px}
  .wb-notice-bar{padding:8px 16px}
}
/* The bar's own width, after the host's window-control clearance: the title
   and breadcrumb slash give way so every control, and the space name, stays
   inside the window. */
@container bar (max-width:440px){
  .wb-bar>.wb-title{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  .wb-bar .wb-segment-item{padding:0 8px}
  .wb-bar>.wb-crumb{display:none}
  .wb-bar>.wb-switcher{margin-left:0;padding-left:8px}
}
@container workbench (max-width:720px){
  .wb-types{flex-direction:column}
  .wb-type-list{flex:none;flex-direction:row;overflow-x:auto;border-right:0;border-bottom:1px solid var(--wb-line)}
  .wb-type-tab{flex:none}
  .wb-type-editor,.wb-settings{padding:8px 16px 24px}
  .wb-customize-head{padding:12px 12px 12px 16px}
  .wb-setting-control .wb-commit{width:100%}
  .wb-setting-control{flex:1 1 100%;justify-content:flex-start}
}
@container content (max-width:640px){
  .wb-today{gap:24px;padding:24px 16px 48px}
  .wb-space{padding:16px 16px 32px}
  .wb-review{padding:24px 16px 48px}
  .wb-toolbar{padding:12px}
  .wb-list-head{padding:8px 12px}
  .wb-row-main{padding:0 12px}
}
@media (pointer:coarse){
  .wb-checkbox::after,.wb-icon-button[data-size="xs"]::after{content:"";position:absolute;inset:-12px}
  .wb-icon-button[data-size="xs"]{position:relative}
  .wb-date-trigger .wb-chevron{opacity:1}
  .wb-help{position:relative}
  .wb-help::after{content:"";position:absolute;inset:-6px}
}
@media (forced-colors:active){
  .wb-meter{forced-color-adjust:none;background:Canvas;outline:1px solid CanvasText}
  .wb-meter>i{background:Highlight}
}
@media (prefers-reduced-motion:reduce){
  .dshp-workbench *,.dshp-workbench *::before,.dshp-workbench *::after{transition:none!important;animation:none!important}
}
`
