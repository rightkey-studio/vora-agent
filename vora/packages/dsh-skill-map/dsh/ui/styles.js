// Every value maps to the Vora contract published by dsh-theme (`--vora-*`, DESIGN.md §0, §2) with the official
// DSH alias as fallback. The page paints no background of its own: the map sits on the app surface. The canvas
// reads its neutrals through the --skm-* layer (engine/stage.js); category hues are the registered exception (§12).
export const SKILL_MAP_CSS = `
.dshp-skill-map{
  --skm-t1:var(--vora-ink,var(--dsw-alias-label-primary,light-dark(#171c26,#f1f4f9)));
  --skm-t2:var(--vora-muted,var(--dsw-alias-label-secondary,light-dark(#39465b,#c3ccdb)));
  --skm-t3:var(--vora-faint,var(--dsw-alias-label-tertiary,light-dark(#586579,#aab7ca)));
  --skm-line:var(--vora-line,var(--dsw-alias-border-l1,light-dark(#e0e5ec,#35404e)));
  --skm-line2:var(--vora-line-strong,var(--dsw-alias-border-l2,light-dark(#b8c1cd,#56616f)));
  --skm-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,light-dark(rgb(23 28 38 / 5%),rgb(241 244 249 / 6%))));
  --skm-press:var(--dsw-alias-interactive-bg-active,light-dark(rgb(23 28 38 / 9%),rgb(241 244 249 / 10%)));
  --skm-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));
  --skm-surface:var(--vora-surface,var(--dsw-alias-bg-layer-1,light-dark(#fff,#151c25)));
  --skm-link:var(--vora-accent-text,var(--dsw-alias-link,light-dark(#245bdb,#8eafff)));
  --skm-primary:var(--vora-primary,var(--dsw-alias-button-primary-fill,#171c26));
  --skm-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));
  --skm-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,#fff));
  --skm-warn:var(--vora-warning,var(--dsw-alias-state-warn-primary,light-dark(#a15c00,#ffb300)));
  --skm-error:var(--vora-error,var(--dsw-alias-state-error-primary,light-dark(#c2261b,#ff6b5e)));
  --skm-shelf1:color-mix(in srgb,var(--skm-t1) 3%,transparent);
  --skm-shelf2:color-mix(in srgb,var(--skm-t1) 5%,transparent);
  --skm-radius-action:var(--vora-radius-button,var(--dsw-radius-sm,8px));
  --skm-radius-input:var(--vora-radius-input,8px);--skm-radius-sm:var(--vora-radius-sm,8px);--skm-radius-card:var(--vora-radius-card,12px);
  --skm-float:var(--vora-glass-panel,var(--dsw-specific-menu,var(--skm-surface)));
  --skm-float-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));
  --skm-float-shadow:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 4px 16px rgb(0 0 0 / 15%)));
  --skm-mono:ui-monospace,"SF Mono",Menlo,monospace;
  --skm-layer-sheet:3;--skm-layer-scrim:60;--skm-layer-modal:61;--skm-layer-float:70;
  --skm-instant:80ms;--skm-fast:150ms;--skm-base:200ms;
  --skm-ease-out:cubic-bezier(.16,1,.3,1);--skm-ease-in:cubic-bezier(.4,0,1,1);--skm-ease-move:cubic-bezier(.4,0,.2,1);
  container:skillmap/inline-size;
  position:relative;display:block;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow:clip;
  background:transparent;color:var(--skm-t1);
  font:400 13px/1.5 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif)
}
.dshp-skill-map *,.dshp-skill-map *::before,.dshp-skill-map *::after{box-sizing:border-box}
.dshp-skill-map:focus,.dshp-skill-map :focus,.dshp-skill-map:focus-visible,.dshp-skill-map :focus-visible{outline:none}
:where(.dshp-skill-map) :where(button){font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
:where(.dshp-skill-map) :where(button:not(:disabled)){cursor:pointer}
.dshp-skill-map [hidden]{display:none!important}

.skm-frame{display:flex;flex-direction:column;height:100%;min-height:0}
/* macOS Desktop puts the window controls over the top-left corner once the sidebar collapses. */
.skm-bar{--skm-bar-gutter:20px;container:bar/inline-size;gap:12px;min-width:0;padding-inline:max(var(--skm-bar-gutter),var(--dsh-frame-leading-clearance,0px)) var(--skm-bar-gutter)}
.skm-title{flex:none;margin:0;font-size:15px;font-weight:600;white-space:nowrap}
.skm-spacer{flex:1;min-width:0}
.skm-tools{display:flex;flex:none;gap:4px}
.skm-bar .skm-icon-button{width:28px;height:28px}
.skm-segment{display:inline-flex;flex:none;gap:2px;height:32px;padding:2px;border-radius:var(--skm-radius-input);background:color-mix(in srgb,var(--skm-t1) 6%,transparent)}
.skm-segment-item{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:28px;padding:0 12px;border:1px solid transparent;border-radius:var(--skm-radius-sm);background:transparent;color:var(--skm-t2);font-size:13px;font-weight:500;white-space:nowrap;transition:background-color var(--skm-base) var(--skm-ease-move),color var(--skm-fast) var(--skm-ease-out)}
.skm-segment-item:hover{color:var(--skm-t1)}
.skm-segment-item[data-state="active"]{background:color-mix(in srgb,var(--skm-t1) 10%,transparent);color:var(--skm-t1)}

.skm-select-trigger{display:inline-flex;flex:none;align-items:center;gap:6px;height:32px;padding:0 10px 0 12px;border:1px solid transparent;border-radius:var(--skm-radius-action);background:transparent;color:var(--skm-t1);font-size:13px;font-weight:500;white-space:nowrap}
.skm-select-trigger:hover,.skm-select-trigger[data-state="open"]{background:var(--skm-hover)}
.skm-chevron{flex:none;color:var(--skm-t3);transition:transform var(--skm-base) var(--skm-ease-out)}
[data-state="open"]>.skm-chevron,[aria-expanded="true"]>.skm-chevron{transform:rotate(180deg)}

.skm-search{position:relative;display:flex;flex:0 1 240px;align-items:center;min-width:120px;height:32px;padding:0 8px 0 10px;border-radius:var(--skm-radius-input);background:color-mix(in srgb,var(--skm-t1) 6%,transparent)}
.skm-search-icon{flex:none;color:var(--skm-t3)}
.skm-search-input{flex:1;min-width:0;height:100%;margin:0 6px;padding:0;border:0;background:transparent;color:var(--skm-t1);font:inherit;outline:none}
.skm-search-input::placeholder{color:var(--skm-t3)}
.skm-search-input::-webkit-search-cancel-button{display:none}
.skm-search-input:focus+.skm-search-key{display:none}
.skm-kbd{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;margin-left:6px;padding:0 4px;border-radius:4px;background:color-mix(in srgb,currentColor 14%,transparent);font:500 11px/1 var(--skm-mono)}
.skm-search-key{margin-left:0;color:var(--skm-t3)}
.skm-menu.skm-hits{width:min(360px,calc(100vw - 24px));max-width:min(360px,calc(100vw - 24px));max-height:420px}
.skm-menu-item.skm-hit{flex-direction:column;align-items:flex-start;justify-content:center;gap:0;width:100%;min-height:44px;padding:6px 10px;border:0;background:transparent;text-align:left}
.skm-hit:is(:hover,:focus){background:var(--skm-hover)}
.skm-hit b{font-weight:600}
.skm-hit small{max-width:100%;overflow:hidden;color:var(--skm-t2);font-size:12px;text-overflow:ellipsis;white-space:nowrap}
.skm-hits-empty{margin:0;padding:10px;color:var(--skm-t3)}

.skm-button{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;height:32px;padding:0 24px;border:1px solid transparent;border-radius:var(--skm-radius-action);background:transparent;color:var(--skm-t1);font-size:13px;font-weight:500;line-height:1;white-space:nowrap;transition:background-color var(--skm-fast) var(--skm-ease-out),color var(--skm-fast) var(--skm-ease-out)}
.skm-button-label{display:inline-flex;align-items:center;gap:6px}
.skm-button[data-size="sm"]{height:28px;padding:0 12px}
.skm-button[data-variant="primary"]{background:var(--skm-primary);color:var(--skm-on-primary)}
.skm-button[data-variant="primary"]:hover:not(:disabled,[aria-busy="true"]){background:var(--skm-primary-hover)}
.skm-button[data-variant="secondary"]{border-color:var(--skm-line2)}
.skm-button[data-variant="quiet"]{color:var(--skm-t2)}
.skm-button[data-variant="danger"]{border-color:var(--skm-line2);color:var(--skm-error)}
.skm-button:is([data-variant="secondary"],[data-variant="quiet"],[data-variant="danger"]):hover:not(:disabled,[aria-busy="true"]){background:var(--skm-hover)}
.skm-button:active:not(:disabled,[aria-busy="true"]){background-clip:padding-box}
.skm-button:disabled{opacity:.4}
.skm-button[aria-busy="true"]{cursor:progress}
.skm-button[aria-busy="true"] .skm-button-label{opacity:0}
.skm-button-spinner{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.skm-spin{animation:skm-spin 1s linear infinite}
@keyframes skm-spin{to{transform:rotate(360deg)}}
.skm-icon-button{display:inline-flex;flex:none;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--skm-t2);transition:background-color var(--skm-fast) var(--skm-ease-out),color var(--skm-fast) var(--skm-ease-out)}
.skm-icon-button[data-size="sm"]{width:32px;height:32px}
.skm-icon-button[data-size="xs"]{width:24px;height:24px}
.skm-icon-button:hover:not(:disabled){background:var(--skm-hover);color:var(--skm-t1)}
.skm-icon-button:active:not(:disabled){background:var(--skm-press)}
.skm-icon-button:disabled{opacity:.4}
.skm-icon-button[aria-busy="true"]{cursor:progress}
.skm-tooltip{z-index:var(--skm-layer-float);display:flex;align-items:center;max-width:320px;padding:4px 8px;border-radius:var(--skm-radius-sm);background:var(--vora-ink,var(--dsw-alias-tooltip-bg,#171c26));color:var(--vora-canvas,#fff);font-size:12px;font-weight:500;line-height:1.5;animation:skm-fade-in var(--skm-fast) var(--skm-ease-out)}
.skm-link{color:var(--skm-link);text-decoration:none}
.skm-link:hover{text-decoration:underline;text-underline-offset:3px}

.skm-menu{z-index:var(--skm-layer-float);min-width:max(8em,var(--radix-popover-trigger-width,0px));max-width:min(320px,calc(100vw - 24px));overflow:auto;padding:6px;border:0;border-radius:var(--skm-radius-card);background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);box-shadow:var(--skm-float-shadow);color:var(--skm-t1);font-size:13px;animation:skm-fade-in var(--skm-fast) var(--skm-ease-out)}
.skm-menu[data-state="closed"]{animation:skm-fade-out var(--skm-instant) var(--skm-ease-in)}
.skm-select-content{min-width:var(--radix-select-trigger-width);max-height:var(--radix-select-content-available-height)}
.skm-menu-item{position:relative;display:flex;align-items:center;gap:8px;min-height:34px;padding:0 10px;border-radius:var(--skm-radius-input);outline:none;cursor:pointer;user-select:none}
.skm-menu-item[data-highlighted]{background:var(--skm-hover)}
.skm-menu-check{display:inline-flex;flex:none;width:14px;margin-left:auto;color:var(--skm-link)}
@keyframes skm-fade-in{from{opacity:0;transform:translateY(-4px)}}
@keyframes skm-fade-out{to{opacity:0}}
@keyframes skm-fade{from{opacity:0}}

.skm-stage{position:relative;flex:1;display:flex;flex-direction:column;min-height:0;min-width:0}
.skm-body{position:relative;flex:1;display:flex;min-height:0;min-width:0}
.skm-canvas-box{position:relative;flex:1;min-width:0;min-height:0;overflow:hidden}
.skm-canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
.skm-canvas.is-over{cursor:pointer}
.skm-canvas.is-dragging{cursor:grabbing}
.skm-fly{pointer-events:none}
.skm-probe{position:absolute;width:0;height:0;overflow:hidden;pointer-events:none}
/* Not covered by reduced motion: the transition only signals a theme change to the canvas. */
.dshp-skill-map .skm-probe-watch{color:var(--skm-t1);transition:color 1ms linear!important}
.skm-names{position:absolute;inset:0;pointer-events:none}
.skm-island{position:absolute;top:0;left:0;display:inline-flex;align-items:baseline;gap:6px;padding:2px 10px;border:0;border-radius:999px;background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);color:var(--skm-t1);font-size:13px;font-weight:600;white-space:nowrap;pointer-events:auto;transition:opacity var(--skm-base) var(--skm-ease-out)}
.skm-island:hover{background:var(--skm-surface)}
.skm-island span{color:var(--skm-t3);font-size:12px;font-weight:400}
.skm-peek{position:absolute;top:0;left:0;z-index:2;width:max-content;max-width:280px;padding:8px 12px;border-radius:var(--skm-radius-card);background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);box-shadow:var(--skm-float-shadow);opacity:0;pointer-events:none;transition:opacity var(--skm-fast) var(--skm-ease-out)}
.skm-peek.is-on{opacity:1}
.skm-peek b{display:block;font-weight:600}
.skm-peek p{display:-webkit-box;margin:2px 0 0;overflow:hidden;color:var(--skm-t2);font-size:12px;-webkit-box-orient:vertical;-webkit-line-clamp:3}
.skm-wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--skm-t3);animation:skm-fade var(--skm-base) var(--skm-ease-out) 160ms both}
.skm-load-error{position:absolute;top:50%;left:50%;display:flex;align-items:center;gap:8px;max-width:min(480px,calc(100% - 32px));padding:12px 16px;border-radius:var(--skm-radius-card);background:var(--skm-surface);color:var(--skm-error);transform:translate(-50%,-50%)}

.skm-legend{position:absolute;top:16px;bottom:16px;left:16px;display:flex;flex-direction:column;width:208px;overflow:auto;padding:6px;border-radius:var(--skm-radius-card);background:var(--skm-surface);scrollbar-width:none}
.skm-legend:not(:hover) .skm-legend-group{opacity:.92}
.skm-legend-groups{display:flex;flex-direction:column;gap:6px}
.skm-legend-group{display:flex;flex-direction:column}
.skm-legend-group+.skm-legend-group{padding-top:6px;border-top:1px solid var(--skm-line)}
.skm-legend-row{display:flex;align-items:center;gap:8px;min-height:30px;padding:0 10px;border:0;border-radius:var(--skm-radius-input);background:transparent;color:var(--skm-t2);text-align:left}
.skm-legend-row:hover{background:var(--skm-hover);color:var(--skm-t1)}
.skm-legend-row[aria-pressed="true"]{background:var(--skm-selected);color:var(--skm-t1);font-weight:500}
.skm-legend-row[data-empty="true"]{opacity:.45}
.skm-legend-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.skm-legend-count{flex:none;color:var(--skm-t3);font-size:12px;font-variant-numeric:tabular-nums}
.skm-legend-popover{width:240px;max-height:min(480px,var(--radix-popover-content-available-height))}
.skm-filter-button{position:absolute;top:12px;left:12px;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;border:0;border-radius:var(--skm-radius-action);background:var(--skm-surface);color:var(--skm-t1);font-size:13px;font-weight:500}
.skm-filter-button span{color:var(--skm-t2)}
.skm-zoom{position:absolute;right:16px;bottom:16px;display:flex;flex-direction:column;gap:2px;padding:4px;border-radius:999px;background:var(--skm-surface)}

.skm-detail{flex:0 0 440px;display:flex;flex-direction:column;min-width:0;min-height:0;border-left:1px solid var(--skm-line);background:var(--skm-surface);outline:none}
.skm-detail[data-sheet="true"]{position:absolute;inset:0 0 0 auto;z-index:var(--skm-layer-sheet);width:min(440px,100%);background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);box-shadow:var(--skm-float-shadow);animation:skm-sheet-in var(--skm-base) var(--skm-ease-out)}
@keyframes skm-sheet-in{from{opacity:0;transform:translateX(8px)}}
.skm-detail-head{flex:none;display:flex;align-items:center;gap:8px;height:52px;padding:0 12px 0 20px;border-bottom:1px solid var(--skm-line)}
.skm-detail-title{flex:1;min-width:0;margin:0;overflow:hidden;font-size:16px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
.skm-detail-scroll{flex:1;display:flex;flex-direction:column;gap:20px;min-height:0;overflow:auto;padding:16px 20px 24px}
.skm-detail-foot{padding-top:4px}
.skm-section{display:flex;flex-direction:column;gap:8px;min-width:0}
.skm-section-title{margin:0;color:var(--skm-t3);font-size:12px;font-weight:500}
.skm-status{display:flex;flex-direction:column;gap:4px}
.skm-status p,.skm-update p,.skm-section p{margin:0;overflow-wrap:anywhere}
.skm-status:empty{display:none}
.skm-bad{color:var(--skm-error)}
.skm-chips{display:flex;flex-wrap:wrap;gap:6px}
.skm-chip{display:inline-flex;align-items:center;gap:4px;height:28px;max-width:100%;padding:0 10px;border:1px solid var(--skm-line);border-radius:999px;background:transparent;color:var(--skm-t1);font-size:12.5px;white-space:nowrap;transition:background-color var(--skm-fast) var(--skm-ease-out)}
.skm-chip:hover:not(:disabled){background:var(--skm-hover)}
.skm-chip[aria-pressed="true"]{border-color:transparent;background:var(--skm-selected);font-weight:500}
.skm-chip:disabled{opacity:.45}
.skm-chip.is-off{color:var(--skm-t3)}
.skm-chip-count{color:var(--skm-t3)}
.skm-kind::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--skm-tone)}
.skm-kind[aria-pressed="true"].is-guess{border-color:var(--skm-line2);border-style:dashed;background:transparent}
.skm-tag{padding-right:6px}
.skm-tag svg{color:var(--skm-t3)}
.skm-newtag{width:88px;height:28px;padding:0 10px;border:1px dashed var(--skm-line2);border-radius:999px;background:transparent;color:var(--skm-t1);font:inherit;font-size:12.5px;outline:none}
.skm-newtag:focus{border-style:solid}
.skm-textarea{width:100%;min-height:56px;padding:8px 10px;border:1px solid var(--skm-line2);border-radius:var(--skm-radius-input);background:transparent;color:var(--skm-t1);font:inherit;resize:vertical;outline:none}
.skm-textarea:focus{border-color:var(--skm-t2)}
.skm-update{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:10px 12px;border-radius:var(--skm-radius-card);background:color-mix(in srgb,var(--skm-t1) 4%,transparent)}
.skm-command{display:flex;align-items:center;gap:4px;width:100%;padding:4px 4px 4px 10px;border-radius:var(--skm-radius-input);background:color-mix(in srgb,var(--skm-t1) 6%,transparent)}
.skm-command code{flex:1;min-width:0;overflow:hidden;font:12px var(--skm-mono);text-overflow:ellipsis;white-space:nowrap}
.skm-copy{display:flex;align-items:flex-start;gap:8px}
.skm-copy+.skm-copy{padding-top:8px;border-top:1px solid var(--skm-line)}
.skm-copy-text{flex:1;min-width:0}
.skm-copy-text p{color:var(--skm-t2);font-size:12px}
.skm-copy-text em{margin-left:8px;color:var(--skm-warn);font-size:12px;font-style:normal}
.skm-path{font-family:var(--skm-mono);overflow-wrap:anywhere}
.skm-desc{color:var(--skm-t2)}
.skm-disclosure{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;padding:0;border:0;background:transparent;color:var(--skm-t2);font-weight:500}
.skm-disclosure:hover{color:var(--skm-t1)}
.skm-text{max-height:420px;margin:0;overflow:auto;padding:12px;border-radius:var(--skm-radius-card);background:color-mix(in srgb,var(--skm-t1) 4%,transparent);font:12px/1.6 var(--skm-mono);white-space:pre-wrap;overflow-wrap:anywhere}

.skm-overlay{position:absolute;inset:0;z-index:var(--skm-layer-scrim);background:var(--vora-scrim,var(--dsw-alias-bg-mask-1,light-dark(rgb(0 0 0 / 50%),rgb(0 0 0 / 70%))));-webkit-backdrop-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,blur(4px)));backdrop-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,blur(4px)));animation:skm-fade var(--skm-fast) var(--skm-ease-out)}
.skm-overlay[data-state="closed"]{animation:skm-fade-out var(--skm-fast) var(--skm-ease-in)}
.skm-dialog{position:absolute;top:50%;left:50%;z-index:var(--skm-layer-modal);display:flex;flex-direction:column;gap:16px;width:min(560px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;padding:20px;border:1px solid var(--vora-edge-float,var(--skm-line));border-radius:var(--skm-radius-card);background:var(--vora-elevate,var(--dsw-alias-bg-layer-1,light-dark(#fff,#151c25)));box-shadow:var(--skm-float-shadow);color:var(--skm-t1);transform:translate(-50%,-50%);outline:none;animation:skm-dialog-in 250ms var(--skm-ease-out)}
.skm-dialog[data-state="closed"]{animation:skm-fade-out var(--skm-fast) var(--skm-ease-in)}
@keyframes skm-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px)) scale(.96)}}
.skm-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-4px -8px -4px 0}
.skm-dialog-title{margin:0;font-size:16px;font-weight:600;line-height:1.5}
.skm-source{display:flex;gap:8px}
.skm-input{flex:1;min-width:0;height:32px;padding:0 10px;border:1px solid var(--skm-line2);border-radius:var(--skm-radius-input);background:transparent;color:var(--skm-t1);font:inherit;outline:none}
.skm-input:focus{border-color:var(--skm-t2)}
.skm-found-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:28px;color:var(--skm-t2)}
.skm-found{display:flex;flex-direction:column;max-height:300px;overflow:auto;margin:-4px -6px}
.skm-found-item{display:grid;grid-template-columns:20px 1fr auto;column-gap:8px;align-items:center;padding:8px 6px;border:0;border-radius:var(--skm-radius-input);background:transparent;text-align:left}
.skm-found-item:hover:not(:disabled){background:var(--skm-hover)}
.skm-found-item:disabled{opacity:.55;cursor:default}
.skm-found-item small{grid-column:2/4;display:-webkit-box;overflow:hidden;color:var(--skm-t2);font-size:12px;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.skm-found-item em{color:var(--skm-t3);font-size:12px;font-style:normal;white-space:nowrap}
.skm-found-check{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border:1px solid var(--skm-line2);border-radius:4px;color:var(--skm-on-primary)}
.skm-found-item[aria-pressed="true"] .skm-found-check{border-color:transparent;background:var(--skm-primary)}
.skm-install-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.skm-hint{margin:-8px 0 0;color:var(--skm-t3);font-size:12px}
.skm-bin{display:flex;flex-direction:column}
.skm-bin-row{display:flex;align-items:center;gap:12px;min-height:40px;border-top:1px solid var(--skm-line)}
.skm-bin-row b{flex:1;min-width:0;overflow:hidden;font-weight:500;text-overflow:ellipsis;white-space:nowrap}
.skm-bin-row small{color:var(--skm-t3)}

.skm-toast{position:absolute;bottom:24px;left:50%;z-index:var(--skm-layer-float);display:flex;align-items:center;gap:12px;max-width:min(560px,calc(100% - 32px));min-height:40px;overflow:hidden;padding:8px 8px 8px 16px;border:1px solid var(--vora-edge-float,var(--skm-line));border-radius:var(--skm-radius-card);background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);box-shadow:var(--skm-float-shadow);transform:translateX(-50%);animation:skm-toast-in var(--skm-base) var(--skm-ease-out)}
.skm-toast:not(:has(.skm-toast-action)){padding-right:16px}
@keyframes skm-toast-in{from{opacity:0;transform:translate(-50%,8px)}}
.skm-toast-text{min-width:0}
.skm-toast-action{flex:none;height:28px;padding:0 12px;border:0;border-radius:var(--skm-radius-action);background:transparent;color:var(--skm-link);font-weight:500}
.skm-toast-action:hover{background:var(--skm-hover)}
.skm-toast-timer{position:absolute;left:0;bottom:0;width:100%;height:2px;background:color-mix(in srgb,var(--skm-t1) 24%,transparent);transform-origin:left;animation:skm-countdown linear forwards}
.skm-toast[data-paused="true"] .skm-toast-timer{animation-play-state:paused}
@keyframes skm-countdown{to{transform:scaleX(0)}}

@container skillmap (max-width:640px){
  .skm-bar{--skm-bar-gutter:16px;gap:8px}
  .skm-search{flex-basis:160px}
}
@container bar (max-width:560px){
  .skm-bar>.skm-title{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
}
@container bar (max-width:440px){
  .skm-search-key{display:none}
  .skm-search{min-width:80px}
}
@media (pointer:coarse){
  .skm-icon-button[data-size="xs"]{position:relative}
  .skm-icon-button[data-size="xs"]::after{content:"";position:absolute;inset:-12px}
}
@media (prefers-reduced-motion:reduce){
  .dshp-skill-map *,.dshp-skill-map *::before,.dshp-skill-map *::after{transition:none!important;animation:none!important}
}
`
