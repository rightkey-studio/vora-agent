// Vora style contract for the built-in 本地生成 App (DESIGN.md §0–§10).
// Every token reads `--vora-*`; zero theme-owned values,
// zero off-scale radii, zero focus rings, and no backdrop-filter on gallery cards (KB-304).
export const WIN_AIGC_CSS = `
.vora-win-aigc{
  --wa-t1:var(--vora-ink);
  --wa-t2:var(--vora-muted);
  --wa-t3:var(--vora-faint);
  --wa-canvas:var(--vora-canvas);
  --wa-surface:var(--vora-surface);
  --wa-control:var(--vora-control);
  --wa-hover:var(--vora-overlay);
  --wa-elevate:var(--vora-elevate);
  --wa-selected:var(--vora-selected);
  --wa-line:var(--vora-line);
  --wa-line2:var(--vora-line-strong);
  --wa-edge-float:var(--vora-edge-float);
  --wa-edge-inner:var(--vora-edge-inner,color-mix(in srgb,var(--vora-ink) 6%,transparent));
  --wa-primary:var(--vora-primary);
  --wa-primary-hover:var(--vora-primary-hover,color-mix(in srgb,var(--vora-primary) 86%,var(--vora-on-primary)));
  --wa-on-primary:var(--vora-on-primary);
  --wa-accent:var(--vora-primary);
  --wa-on-accent:var(--vora-on-primary,#ffffff);
  --wa-accent-soft:color-mix(in srgb,var(--vora-ink) 10%,transparent);
  --wa-link:var(--vora-accent-text);
  --wa-error:var(--vora-error);
  --wa-error-soft:var(--vora-error-soft,color-mix(in srgb,var(--wa-error) 12%,transparent));
  --wa-ok:var(--vora-success);
  --wa-ok-soft:var(--vora-success-soft,color-mix(in srgb,var(--wa-ok) 12%,transparent));
  --wa-warn:var(--vora-warning);
  --wa-warn-soft:var(--vora-warning-soft,color-mix(in srgb,var(--wa-warn) 14%,transparent));
  --wa-frame:var(--vora-frame,#111111);
  --wa-on-media:var(--vora-on-media,#ffffff);
  --wa-glass-thin:var(--vora-glass-thin,var(--wa-surface));
  --wa-glass-thin-filter:var(--vora-glass-thin-filter,var(--vora-blur-thin));
  --wa-glass-panel:var(--vora-glass-panel);
  --wa-glass-panel-filter:var(--vora-glass-panel-filter,var(--vora-blur-panel));
  --wa-glass-shadow:var(--vora-glass-shadow,var(--vora-shadow));
  --wa-scrim:var(--vora-scrim);
  --wa-scrim-filter:var(--vora-scrim-filter,blur(4px));
  --wa-radius-xs:var(--vora-radius-xs,4px);
  --wa-radius-sm:var(--vora-radius-sm,8px);
  --wa-radius-input:var(--vora-radius-input,10px);
  --wa-radius-button:var(--vora-radius-button,12px);
  --wa-radius-card:var(--vora-radius-card,16px);
  --wa-radius-composer:var(--vora-radius-composer,20px);
  --wa-radius-full:var(--vora-radius-full,9999px);
  --wa-mono:ui-monospace,"IBM Plex Mono","SF Mono",Consolas,monospace;
  --wa-layer-sheet:3;--wa-layer-scrim:60;--wa-layer-modal:61;--wa-layer-float:70;
  --wa-fast:var(--vora-duration-feedback,150ms);
  --wa-pop-in:var(--vora-pop-in,200ms cubic-bezier(.25,1,.5,1));
  --wa-pop-out:var(--vora-pop-out,130ms cubic-bezier(.4,0,1,1));
  --wa-ease-enter:var(--vora-ease-enter,cubic-bezier(.16,1,.3,1));
  --wa-motion-caret:var(--vora-motion-caret,240ms cubic-bezier(.4,0,.2,1));
  --wa-motion-press:var(--vora-motion-press,160ms cubic-bezier(.23,1,.32,1));
  container:winaigc/inline-size;
  position:relative;display:block;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow:clip;
  background:transparent;color:var(--wa-t1);
  font:400 13px/1.5 var(--vora-font);
}
.vora-win-aigc *,.vora-win-aigc *::before,.vora-win-aigc *::after{box-sizing:border-box}
.vora-win-aigc:focus,.vora-win-aigc :focus,.vora-win-aigc:focus-visible,.vora-win-aigc :focus-visible{outline:none}
:where(.vora-win-aigc) :where(button){font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
:where(.vora-win-aigc) :where(button:not(:disabled)){cursor:pointer}
.vora-win-aigc [hidden]{display:none!important}

.wa-frame{display:flex;flex-direction:column;height:100%;min-height:0;min-width:0}

/* Top band: aligns with host window chrome and Windows caption area (DESIGN.md §7.2, KB-294, KB-312). */
.wa-bar{
  --wa-bar-gutter:20px;
  container:wabar/inline-size;
  gap:10px;
  min-width:0;
  padding-inline:max(var(--wa-bar-gutter),var(--vora-frame-leading-clearance,0px)) var(--wa-bar-gutter);
}
.wa-spacer{flex:1 1 0;min-width:4px}
.wa-bar-tools{display:inline-flex;align-items:center;gap:8px;flex:0 1 auto;min-width:0}

/* Compact topbar search input */
.wa-search{
  position:relative;display:inline-flex;align-items:center;
  width:184px;min-width:96px;max-width:220px;height:28px;
  border:1px solid var(--wa-line);border-radius:var(--wa-radius-input);
  background:color-mix(in srgb,var(--wa-t1) 4%,transparent);
  transition:border-color var(--wa-fast),background-color var(--wa-fast);
}
.wa-search:focus-within{background:var(--wa-surface)}
.wa-search-icon{position:absolute;left:9px;color:var(--wa-t3);pointer-events:none;display:inline-flex}
.wa-search-input{
  width:100%;height:100%;padding:0 24px 0 28px;border:0;background:transparent;
  color:var(--wa-t1);font:inherit;font-size:12px;min-width:0;
}
.wa-search-input::placeholder{color:var(--wa-t3)}
.wa-search-input::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none}
.wa-search-clear{
  position:absolute;right:4px;display:inline-flex;align-items:center;justify-content:center;
  width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--wa-t3);
}
.wa-search-clear:hover{background:var(--wa-hover);color:var(--wa-t1)}

/* Environment status capsule (top-right, DESIGN.md §4 capsule for compact single-row group) */
.wa-env-capsule{
  display:inline-flex;align-items:center;gap:7px;flex:none;
  height:28px;padding:0 10px 0 8px;
  border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-full);
  background:color-mix(in srgb,var(--wa-t1) 5%,transparent);
  color:var(--wa-t1);font-size:12px;font-weight:500;white-space:nowrap;
  transition:background-color var(--wa-fast),border-color var(--wa-fast),transform var(--wa-motion-press);
}
.wa-env-capsule:hover,.wa-env-capsule[data-state="open"]{background:var(--wa-hover);border-color:var(--wa-line2)}
.wa-env-capsule:active{transform:scale(.97)}
.wa-env-vram{color:var(--wa-t2);font-family:var(--wa-mono);font-size:11px;font-variant-numeric:tabular-nums}
.wa-vram-ring{display:block;flex:none}
.wa-vram-ring-track{fill:none;stroke:var(--wa-line);stroke-width:2}
.wa-vram-ring-fill{fill:none;stroke:var(--wa-ok);stroke-width:2;stroke-linecap:round;transition:stroke-dashoffset 320ms var(--wa-ease-enter)}
.wa-vram-ring[data-tone="accent"] .wa-vram-ring-fill{stroke:var(--wa-accent)}
.wa-vram-ring[data-tone="warn"] .wa-vram-ring-fill{stroke:var(--wa-warn)}
.wa-vram-ring[data-tone="error"] .wa-vram-ring-fill{stroke:var(--wa-error)}
.wa-vram-ring[data-tone="neutral"] .wa-vram-ring-fill{stroke:var(--wa-t3)}

/* Stage panel (DESIGN.md §7.2: host styles [data-vora-stage-panel]) */
.wa-stage{
  position:relative;flex:1;display:flex;flex-direction:column;min-height:0;min-width:0;overflow:clip;
}
.wa-alert-strip{flex:none;padding:12px 20px 0}
.wa-trash-banner{
  flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:10px 20px;border-bottom:1px solid var(--wa-edge-inner);
  font-size:13px;color:var(--wa-t2);
}

/* Gallery scroll surface */
.wa-gallery-scroll{
  flex:1;min-height:0;min-width:0;overflow:auto;overscroll-behavior:contain;
  display:flex;flex-direction:column;
  padding:18px 20px 184px;
}
.wa-gallery-scroll[data-no-composer="true"]{padding-bottom:36px}
.wa-gallery-rows{display:flex;flex-direction:column;gap:12px;width:100%;min-width:0}
.wa-gallery-row{display:flex;align-items:stretch;gap:12px;width:100%;min-width:0}

/* Cards: NO backdrop-filter on list cards (KB-304) */
.wa-card{
  position:relative;flex:0 0 auto;min-width:0;overflow:hidden;
  border-radius:var(--wa-radius-card);
  border:1px solid var(--wa-edge-inner);
  background:var(--wa-surface);
  transition:border-color var(--wa-fast),transform var(--wa-motion-press);
}
.wa-card-asset{cursor:pointer}
.wa-card-asset:hover{border-color:var(--wa-line2)}
.wa-card-hit{
  position:relative;display:block;width:100%;height:100%;padding:0;border:0;
  background:transparent;text-align:left;overflow:hidden;
}
.wa-card-media{position:relative;width:100%;height:100%;background:var(--wa-control)}
.wa-card-video-preview{
  position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;
}

/* U-113 DecodedImage */
.wa-img-wrap{position:relative;width:100%;height:100%;overflow:hidden;background:var(--wa-control)}
.wa-img-skeleton{
  position:absolute;inset:0;
  background:linear-gradient(110deg,var(--wa-control) 25%,var(--wa-hover) 50%,var(--wa-control) 75%);
  background-size:200% 100%;
  animation:wa-shimmer 1.6s ease-in-out infinite;
}
@keyframes wa-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
.wa-img{
  display:block;width:100%;height:100%;object-fit:cover;
  opacity:0;transition:opacity 180ms var(--wa-ease-enter);
}
.wa-img-wrap[data-ready="true"] .wa-img{opacity:1}
.wa-img-fallback{
  position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
  padding:12px;color:var(--wa-t3);font-size:12px;text-align:center;
}

/* Card overlays (solid dark translucent scrim, never backdrop-filter per KB-304; U-109 badges on top edge) */
.wa-card-top-badges{
  position:absolute;top:8px;left:8px;right:8px;z-index:2;
  display:flex;align-items:center;justify-content:space-between;gap:6px;
  pointer-events:none;
}
.wa-card-badge{
  display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;
  border-radius:var(--wa-radius-full);
  background:rgb(17 17 17 / 68%);color:var(--wa-on-media);
  font-size:11px;font-weight:500;font-variant-numeric:tabular-nums;
}
.wa-card-hover-actions{
  display:inline-flex;align-items:center;gap:4px;margin-left:auto;
  opacity:0;pointer-events:auto;transition:opacity var(--wa-fast);
}
.wa-card-asset:hover .wa-card-hover-actions{opacity:1}
.wa-card-pill-btn{
  display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 10px;
  border:0;border-radius:var(--wa-radius-full);
  background:rgb(17 17 17 / 74%);color:var(--wa-on-media);
  font-size:12px;font-weight:500;white-space:nowrap;
  transition:background-color var(--wa-fast),transform var(--wa-motion-press);
}
.wa-card-pill-btn:hover{background:rgb(17 17 17 / 90%)}
.wa-card-pill-btn:active{transform:scale(.96)}

/* U-110 Video card hover mini controls at bottom-right */
.wa-card-video-controls{
  position:absolute;right:8px;bottom:8px;z-index:3;
  display:inline-flex;align-items:center;gap:6px;
  transition:opacity var(--wa-fast);
}
.wa-card-video-controls[data-still="true"]{opacity:0}
.wa-card-circle-btn{
  display:inline-flex;align-items:center;justify-content:center;
  width:28px;height:28px;padding:0;border:0;border-radius:50%;
  background:rgb(17 17 17 / 72%);color:var(--wa-on-media);
}
.wa-card-circle-btn:hover{background:rgb(17 17 17 / 90%)}

.wa-card-caption{
  position:absolute;left:0;right:0;bottom:0;z-index:1;
  padding:28px 12px 10px;
  background:linear-gradient(180deg,transparent,rgb(0 0 0 / 62%));
  color:var(--wa-on-media);font-size:12px;line-height:1.4;
  opacity:0;pointer-events:none;transition:opacity var(--wa-fast);
}
.wa-card-asset:hover .wa-card-caption{opacity:1}
.wa-card-caption-text{
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
  overflow-wrap:anywhere;
}

/* Live Job Placeholder Card (true aspect ratio, orbit light when running) */
.wa-card-job{
  display:flex;flex-direction:column;justify-content:space-between;
  padding:14px;background:var(--wa-surface);border-color:var(--wa-line);
}
.wa-card-job[data-status="running"]{border-color:color-mix(in srgb,var(--wa-accent) 45%,var(--wa-line))}
.wa-card-job[data-status="failed"]{border-color:color-mix(in srgb,var(--wa-error) 50%,var(--wa-line));background:var(--wa-error-soft)}
.wa-job-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.wa-job-state{
  display:inline-flex;align-items:center;gap:6px;min-width:0;
  font-size:12px;font-weight:500;color:var(--wa-t1);
}
.wa-job-state[data-status="failed"]{color:var(--wa-error)}
.wa-job-pct{font-family:var(--wa-mono);font-size:12px;font-variant-numeric:tabular-nums;color:var(--wa-t2)}
.wa-job-center{display:flex;flex-direction:column;gap:8px;margin:auto 0;padding:8px 0}
.wa-job-prompt{
  margin:0;color:var(--wa-t2);font-size:12px;line-height:1.5;
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;
  overflow-wrap:anywhere;
}
.wa-job-reason{
  margin:0;padding:6px 8px;border-radius:var(--wa-radius-sm);
  background:var(--wa-warn-soft);color:var(--wa-warn);
  font-size:12px;line-height:1.4;overflow-wrap:anywhere;
}
.wa-job-error{
  margin:0;color:var(--wa-error);font-size:12px;line-height:1.45;overflow-wrap:anywhere;
}
.wa-meter{
  position:relative;display:block;width:100%;height:6px;border-radius:var(--wa-radius-full);
  overflow:hidden;background:var(--wa-accent-soft);
}
.wa-meter>i{
  display:block;height:100%;width:0;background:var(--wa-accent);border-radius:var(--wa-radius-full);
  transition:width 260ms var(--wa-ease-enter);
}
.wa-meter[data-indeterminate="true"]>i{
  width:38%;
  animation:wa-meter-slide 1.5s var(--wa-ease-enter) infinite;
}
@keyframes wa-meter-slide{0%{transform:translateX(-100%)}100%{transform:translateX(280%)}}
.wa-job-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.wa-job-meta{
  min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--wa-t3);font-size:11px;font-family:var(--wa-mono);font-variant-numeric:tabular-nums;
}
.wa-job-actions{display:inline-flex;align-items:center;gap:6px;flex:none}

.wa-load-more{display:flex;justify-content:center;padding:24px 0 8px}

/* Bottom floating composer dock (DESIGN.md §5.1 glass on ::after so nested popovers blur cleanly) */
.wa-composer-wrap{
  position:absolute;left:0;right:0;bottom:0;z-index:10;
  display:flex;justify-content:center;padding:12px 96px 16px;
  pointer-events:none;
}
.wa-composer-wrap:has([aria-expanded="true"]){z-index:20}
.wa-composer{
  position:relative;isolation:isolate;pointer-events:auto;
  width:min(760px,100%);min-width:0;
  display:flex;flex-direction:column;gap:8px;
  padding:12px 14px 10px;
  border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-composer);
  box-shadow:var(--wa-glass-shadow);
  transition:border-color var(--wa-fast);
}
.wa-composer::after{
  content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;
  background:var(--wa-glass-panel);
  -webkit-backdrop-filter:var(--wa-glass-panel-filter);
  backdrop-filter:var(--wa-glass-panel-filter);
}
.wa-composer[data-drag-over="true"]{border-color:var(--wa-accent)}

.wa-frame-strip{
  display:flex;align-items:center;gap:10px;flex-wrap:wrap;
  padding:6px 8px;border:1px solid var(--wa-edge-inner);border-radius:var(--wa-radius-button);
  background:color-mix(in srgb,var(--wa-t1) 4%,transparent);
}
.wa-frame-thumb{
  width:40px;height:40px;flex:none;border-radius:var(--wa-radius-sm);overflow:hidden;
  border:1px solid var(--wa-edge-inner);background:var(--wa-control);
}
.wa-frame-info{flex:1 1 140px;min-width:0;display:flex;flex-direction:column;gap:2px}
.wa-frame-title{font-size:12px;font-weight:500;color:var(--wa-t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wa-frame-sub{font-size:11px;color:var(--wa-t3);font-family:var(--wa-mono);font-variant-numeric:tabular-nums}
.wa-frame-actions{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}

.wa-prompt-box{position:relative;display:flex;min-width:0}
.wa-prompt-input{
  width:100%;min-width:0;min-height:42px;max-height:132px;
  padding:4px 2px;border:0;background:transparent;color:var(--wa-t1);
  font:inherit;font-size:14px;line-height:1.5;resize:none;
}
.wa-prompt-input::placeholder{color:var(--wa-t3)}

.wa-composer-bar{
  display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;
}
.wa-composer-spacer{flex:1 1 8px}

/* Mode segmented switch inside composer (DESIGN.md §6.4) */
.wa-segment{
  display:inline-flex;flex:none;gap:2px;height:32px;padding:2px;
  border-radius:var(--wa-radius-input);
  background:color-mix(in srgb,var(--wa-t1) 6%,transparent);
}
.wa-segment-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:5px;
  height:28px;padding:0 10px;border:0;border-radius:var(--wa-radius-sm);
  background:transparent;color:var(--wa-t2);font-size:12px;font-weight:500;white-space:nowrap;
  transition:background-color var(--wa-fast),color var(--wa-fast);
}
.wa-segment-btn:hover:not(:disabled){color:var(--wa-t1)}
.wa-segment-btn[aria-checked="true"]{
  background:color-mix(in srgb,var(--wa-t1) 10%,transparent);color:var(--wa-t1);
}
.wa-segment-btn:disabled{opacity:.45;cursor:default}

.wa-mode-hint{
  padding:6px 10px;border-radius:var(--wa-radius-input);
  background:var(--wa-warn-soft);color:var(--wa-warn);
  font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;
}

/* Buttons (DESIGN.md §6.1) */
.wa-button{
  position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;
  height:32px;padding:0 16px;border:1px solid transparent;border-radius:var(--wa-radius-button);
  background:transparent;color:var(--wa-t1);font-size:13px;font-weight:500;line-height:1;white-space:nowrap;
  transition:background-color var(--wa-fast),color var(--wa-fast),border-color var(--wa-fast),transform var(--wa-motion-press);
}
.wa-button-label{display:inline-flex;align-items:center;gap:6px}
.wa-button[data-size="sm"]{height:28px;padding:0 12px;font-size:12px}
.wa-button[data-size="lg"]{height:36px;padding:0 20px}
.wa-button[data-variant="primary"]{background:var(--wa-primary);color:var(--wa-on-primary)}
.wa-button[data-variant="primary"]:hover:not(:disabled,[aria-busy="true"]){background:var(--wa-primary-hover)}
.wa-button[data-variant="secondary"]{
  border-color:var(--wa-edge-float);
  background:color-mix(in srgb,var(--wa-t1) 5%,transparent);
}
.wa-button[data-variant="secondary"]:hover:not(:disabled,[aria-busy="true"]){
  background:var(--wa-hover);border-color:var(--wa-line2);
}
.wa-button[data-variant="quiet"]{color:var(--wa-t2);padding:0 10px}
.wa-button[data-variant="quiet"]:hover:not(:disabled,[aria-busy="true"]){background:var(--wa-hover);color:var(--wa-t1)}
.wa-button[data-variant="danger"]{border-color:var(--wa-line2);color:var(--wa-error)}
.wa-button[data-variant="danger"]:hover:not(:disabled,[aria-busy="true"]){background:var(--wa-error-soft);border-color:var(--wa-error)}
.wa-button:active:not(:disabled,[aria-busy="true"]){transform:scale(.97)}
.wa-button:disabled{opacity:.4;cursor:default}
.wa-button[aria-busy="true"]{opacity:1;cursor:progress}
.wa-button[aria-busy="true"] .wa-button-label{opacity:0}
.wa-button-spinner{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.wa-spin{animation:wa-spin 1s linear infinite}
@keyframes wa-spin{to{transform:rotate(360deg)}}

.wa-icon-button{
  display:inline-flex;flex:none;align-items:center;justify-content:center;
  width:32px;height:32px;padding:0;border:0;border-radius:var(--wa-radius-button);
  background:transparent;color:var(--wa-t2);
  transition:background-color var(--wa-fast),color var(--wa-fast),transform var(--wa-motion-press);
}
.wa-icon-button[data-size="sm"]{width:28px;height:28px}
.wa-icon-button[data-size="xs"]{width:24px;height:24px;border-radius:50%}
.wa-icon-button:hover:not(:disabled){background:var(--wa-hover);color:var(--wa-t1)}
.wa-icon-button[aria-pressed="true"]{background:var(--wa-selected);color:var(--wa-t1)}
.wa-icon-button:active:not(:disabled){transform:scale(.96)}
.wa-icon-button:disabled{opacity:.4;cursor:default}

/* Select & Popover panels (DESIGN.md §5.1, §6.3: edgeless thick glass, 16px radius, 6px padding) */
.wa-select-trigger{
  display:inline-flex;align-items:center;justify-content:space-between;gap:6px;
  height:28px;max-width:190px;padding:0 8px 0 10px;
  border:0;border-radius:var(--wa-radius-button);
  background:color-mix(in srgb,var(--wa-t1) 5%,transparent);
  color:var(--wa-t1);font-size:12px;font-weight:500;white-space:nowrap;
  transition:background-color var(--wa-fast),transform var(--wa-motion-press);
}
.wa-select-trigger:hover:not(:disabled),.wa-select-trigger[data-state="open"]{background:var(--wa-hover)}
.wa-select-trigger:active:not(:disabled){transform:scale(.97)}
.wa-select-trigger:disabled{opacity:.45;cursor:default}
.wa-select-value{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wa-chevron{flex:none;color:var(--wa-t3);transition:transform var(--wa-motion-caret)}
[data-state="open"]>.wa-chevron{transform:rotate(180deg)}

.wa-menu{
  z-index:var(--wa-layer-float);
  min-width:max(128px,var(--radix-select-trigger-width,var(--radix-popover-trigger-width,0px)));
  max-width:min(360px,calc(100vw - 24px));
  max-height:var(--radix-select-content-available-height,360px);
  overflow:auto;padding:6px;border:0;border-radius:var(--wa-radius-card);
  background:var(--wa-glass-panel);
  -webkit-backdrop-filter:var(--wa-glass-panel-filter);
  backdrop-filter:var(--wa-glass-panel-filter);
  box-shadow:var(--wa-glass-shadow);color:var(--wa-t1);font-size:13px;
  transform-origin:var(--radix-popover-content-transform-origin,var(--radix-select-content-transform-origin,center top));
  animation:wa-pop-in var(--wa-pop-in);
}
.wa-menu[data-state="closed"]{animation:wa-pop-out var(--wa-pop-out)}
@keyframes wa-pop-in{from{opacity:0;transform:scale(.94)}}
@keyframes wa-pop-out{to{opacity:0;transform:scale(.96)}}
.wa-select-viewport{display:flex;flex-direction:column;gap:2px}
.wa-menu-item{
  position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;
  min-height:34px;padding:0 10px;border-radius:var(--wa-radius-input);
  outline:none;cursor:pointer;user-select:none;font-size:13px;font-weight:400;
}
.wa-menu-item[data-highlighted]{background:var(--wa-hover)}
.wa-menu-item[data-state="checked"]{background:var(--wa-selected);font-weight:500}
.wa-menu-item[data-disabled]{opacity:.45;cursor:default}
.wa-menu-main{display:inline-flex;align-items:baseline;gap:8px;min-width:0}
.wa-menu-note{color:var(--wa-t3);font-size:11px;font-family:var(--wa-mono);font-variant-numeric:tabular-nums}
.wa-menu-check{display:inline-flex;flex:none;color:var(--wa-t1)}

/* Switch (DESIGN.md §6.5) */
.wa-switch{
  position:relative;flex:none;width:28px;height:16px;padding:0;border:0;
  border-radius:var(--wa-radius-full);background:color-mix(in srgb,var(--vora-ink) 18%,transparent);
  transition:background-color var(--wa-fast);
}
.wa-switch::after{content:"";position:absolute;inset:-4px 0}
.wa-switch[data-state="checked"]{background:var(--wa-accent)}
.wa-switch:disabled{opacity:.4;cursor:default}
.wa-switch-thumb{
  display:block;width:12px;height:12px;border-radius:50%;
  background:var(--vora-elevate);box-shadow:0 1px 2px rgb(0 0 0 / 28%);
  transform:translateX(2px);transition:transform 180ms var(--wa-ease-enter);
}
.wa-switch-thumb[data-state="checked"]{transform:translateX(14px);background:var(--vora-on-primary)}

/* Popover sections: Env capsule, More params, Asset picker */
.wa-popover-panel{padding:14px;display:flex;flex-direction:column;gap:12px}
.wa-env-popover{width:320px}
.wa-params-popover{width:356px;max-height:min(460px,calc(100vh - 160px))}
.wa-picker-popover{width:348px;max-height:360px}
.wa-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.wa-pop-title{margin:0;font-size:13px;font-weight:600;color:var(--wa-t1)}
.wa-pop-sep{height:1px;background:var(--wa-edge-inner);margin:0}
.wa-pop-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px}
.wa-pop-label{font-size:12px;font-weight:500;color:var(--wa-t2)}
.wa-pop-val{font-size:12px;color:var(--wa-t1);font-family:var(--wa-mono);font-variant-numeric:tabular-nums}
.wa-env-engines{display:flex;flex-direction:column;gap:8px}
.wa-env-engine{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  padding:8px 10px;border-radius:var(--wa-radius-input);
  background:color-mix(in srgb,var(--wa-t1) 4%,transparent);
}
.wa-env-engine-info{display:flex;flex-direction:column;gap:2px;min-width:0}
.wa-env-engine-name{font-size:13px;font-weight:500;color:var(--wa-t1)}
.wa-env-engine-msg{font-size:11px;color:var(--wa-t3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wa-status-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--wa-t3)}
.wa-status-dot[data-tone="ok"]{background:var(--wa-ok)}
.wa-status-dot[data-tone="warn"]{background:var(--wa-warn)}
.wa-status-dot[data-tone="error"]{background:var(--wa-error)}
.wa-env-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}

/* Form inputs inside More params (DESIGN.md §6.2) */
.wa-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.wa-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.wa-field-label{font-size:12px;font-weight:500;color:var(--wa-t2)}
.wa-input{
  width:100%;height:32px;padding:0 10px;min-width:0;
  border:1px solid var(--wa-line2);border-radius:var(--wa-radius-input);
  background:transparent;color:var(--wa-t1);font:inherit;font-size:13px;
  transition:border-color var(--wa-fast);
}
.wa-input[aria-invalid="true"]{border-color:var(--wa-error)}
.wa-input::placeholder{color:var(--wa-t3)}
.wa-input::-webkit-outer-spin-button,.wa-input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.wa-lora-list{display:flex;flex-direction:column;gap:8px}
.wa-lora-row{display:flex;align-items:center;gap:6px;min-width:0}
.wa-lora-select{flex:1 1 0;min-width:0;max-width:none;height:32px}
.wa-lora-weight{width:68px;flex:none;text-align:right;font-family:var(--wa-mono);font-variant-numeric:tabular-nums}
.wa-empty-note{margin:0;color:var(--wa-t3);font-size:12px}

.wa-picker-grid{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;
  max-height:260px;overflow:auto;
}
.wa-picker-item{
  position:relative;aspect-ratio:1/1;padding:0;border:1px solid var(--wa-edge-inner);
  border-radius:var(--wa-radius-sm);overflow:hidden;background:var(--wa-control);
}
.wa-picker-item:hover{border-color:var(--wa-line2)}
.wa-picker-item[aria-pressed="true"]::after{content:"✓";position:absolute;right:4px;bottom:4px;width:18px;line-height:18px;text-align:center;border-radius:50%;background:var(--wa-primary);color:var(--wa-on-primary)}

.wa-params-dot{
  width:6px;height:6px;border-radius:50%;background:var(--wa-accent);flex:none;
}

/* Field error bubble & Panel alert (U-108) */
.wa-field-bubble{
  position:absolute;right:0;bottom:calc(100% + 8px);z-index:var(--wa-layer-float);
  max-width:min(320px,100%);padding:6px 10px;border-radius:var(--wa-radius-sm);
  background:var(--wa-error-soft);border:1px solid color-mix(in srgb,var(--wa-error) 35%,transparent);
  color:var(--wa-error);font-size:12px;font-weight:500;line-height:1.4;
  box-shadow:var(--wa-glass-shadow);animation:wa-pop-in var(--wa-pop-in);
}
.wa-panel-alert{
  display:flex;align-items:center;gap:10px;padding:10px 12px;
  border-radius:var(--wa-radius-card);background:var(--wa-error-soft);
  border:1px solid color-mix(in srgb,var(--wa-error) 30%,transparent);
  color:var(--wa-t1);
}
.wa-panel-alert-icon{flex:none;color:var(--wa-error);display:inline-flex}
.wa-panel-alert-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.wa-panel-alert-title{font-size:13px;font-weight:500;color:var(--wa-error)}
.wa-panel-alert-detail{font-size:12px;color:var(--wa-t2);overflow-wrap:anywhere}

/* Tooltip (DESIGN.md §6.6) */
.wa-tooltip{
  z-index:var(--wa-layer-float);display:inline-flex;align-items:center;gap:6px;
  max-width:300px;padding:5px 9px;border-radius:var(--wa-radius-sm);
  background:var(--wa-t1);color:var(--wa-canvas);
  font-size:12px;font-weight:500;line-height:1.4;
  animation:wa-pop-in var(--wa-pop-in);
}
.wa-kbd{
  display:inline-flex;align-items:center;justify-content:center;
  min-width:18px;height:18px;padding:0 4px;border-radius:var(--wa-radius-xs);
  background:color-mix(in srgb,var(--wa-canvas) 16%,transparent);
  font-family:var(--wa-mono);font-size:11px;font-weight:500;
}

/* Toast (DESIGN.md §8.1): top-center of stage so it never overlaps the bottom floating composer */
.wa-toast{
  position:absolute;left:50%;top:14px;z-index:var(--wa-layer-float);
  transform:translateX(-50%);
  display:inline-flex;align-items:center;gap:10px;
  max-width:min(460px,calc(100% - 32px));min-height:40px;padding:8px 14px;
  overflow:hidden;border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-card);
  background:var(--wa-glass-panel);
  -webkit-backdrop-filter:var(--wa-glass-panel-filter);
  backdrop-filter:var(--wa-glass-panel-filter);
  box-shadow:var(--wa-glass-shadow);color:var(--wa-t1);font-size:13px;
  animation:wa-toast-in 200ms var(--wa-ease-enter);
}
.wa-toast[data-tone="error"] .wa-toast-text{color:var(--wa-error)}
@keyframes wa-toast-in{from{opacity:0;transform:translate(-50%,-8px)}}
.wa-toast-text{min-width:0;overflow-wrap:anywhere}
.wa-toast-action{
  flex:none;height:26px;padding:0 10px;border:0;border-radius:var(--wa-radius-sm);
  background:color-mix(in srgb,var(--wa-t1) 10%,transparent);
  color:var(--wa-t1);font-size:12px;font-weight:500;
}
.wa-toast-action:hover{background:color-mix(in srgb,var(--wa-t1) 16%,transparent)}
.wa-toast-timer{
  position:absolute;left:0;right:0;bottom:0;height:2px;
  background:var(--wa-accent);transform-origin:left;
  animation:wa-toast-bar linear forwards;
}
.wa-toast[data-paused="true"] .wa-toast-timer{animation-play-state:paused}
@keyframes wa-toast-bar{from{transform:scaleX(1)}to{transform:scaleX(0)}}

/* First-run checklist & Unsupported platform views */
.wa-center-view{
  flex:1;min-height:0;overflow:auto;
  display:flex;flex-direction:column;align-items:center;
  padding:40px 24px 56px;
}
.wa-checklist{
  width:min(720px,100%);display:flex;flex-direction:column;gap:20px;
}
.wa-checklist-head{
  display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;
}
.wa-checklist-title{margin:0;font-size:20px;font-weight:600;line-height:1.35;color:var(--wa-t1)}
.wa-checklist-sub{margin:6px 0 0;font-size:13px;color:var(--wa-t2)}
.wa-check-list{
  margin:0;padding:0;list-style:none;
  border:1px solid var(--wa-line);border-radius:var(--wa-radius-card);
  background:var(--wa-surface);overflow:hidden;
}
.wa-check-row{
  display:flex;align-items:flex-start;gap:12px;padding:14px 16px;
}
.wa-check-row+.wa-check-row{border-top:1px solid var(--wa-line)}
.wa-check-icon{flex:none;margin-top:2px;display:inline-flex}
.wa-check-icon[data-status="ok"]{color:var(--wa-ok)}
.wa-check-icon[data-status="warning"]{color:var(--wa-warn)}
.wa-check-icon[data-status="blocked"]{color:var(--wa-error)}
.wa-check-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.wa-check-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wa-check-name{font-size:14px;font-weight:500;color:var(--wa-t1)}
.wa-check-tag{
  display:inline-flex;align-items:center;height:20px;padding:0 8px;
  border-radius:var(--wa-radius-full);font-size:11px;font-weight:500;
}
.wa-check-tag[data-status="ok"]{background:var(--wa-ok-soft);color:var(--wa-ok)}
.wa-check-tag[data-status="warning"]{background:var(--wa-warn-soft);color:var(--wa-warn)}
.wa-check-tag[data-status="blocked"]{background:var(--wa-error-soft);color:var(--wa-error)}
.wa-check-msg{margin:0;font-size:13px;color:var(--wa-t2);overflow-wrap:anywhere}
.wa-check-hint{margin:0;font-size:12px;color:var(--wa-t3);overflow-wrap:anywhere}
.wa-missing-list{
  margin:6px 0 0;padding:8px 10px;list-style:none;
  border-radius:var(--wa-radius-input);background:var(--wa-control);
  display:flex;flex-direction:column;gap:4px;font-size:12px;
}
.wa-missing-item{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;color:var(--wa-t2)}
.wa-missing-file{font-family:var(--wa-mono);color:var(--wa-t1);overflow-wrap:anywhere}
.wa-missing-dir{font-family:var(--wa-mono);font-size:11px;color:var(--wa-t3)}

/* Empty states (DESIGN.md §6.9: centered concise text, max 480px, no illustration) */
.wa-empty{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
  max-width:480px;margin:auto;padding:72px 24px;text-align:center;
}
.wa-empty-title{margin:0;font-size:16px;font-weight:600;color:var(--wa-t1)}
.wa-empty-text{margin:0;font-size:13px;color:var(--wa-t2);line-height:1.6}

/* Asset Viewer overlay (in-stage so companion chat stays usable; click scrim closes per DESIGN.md §6.8) */
.wa-viewer-scrim{
  position:absolute;inset:0;z-index:var(--wa-layer-scrim);
  display:flex;align-items:center;justify-content:center;padding:16px;
  background:var(--wa-scrim);
  -webkit-backdrop-filter:var(--wa-scrim-filter);
  backdrop-filter:var(--wa-scrim-filter);
  animation:wa-fade-in 160ms var(--wa-ease-enter);
}
@keyframes wa-fade-in{from{opacity:0}}
.wa-viewer{
  position:relative;display:flex;width:min(1120px,100%);height:min(760px,100%);
  overflow:hidden;border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-card);
  background:var(--wa-elevate);box-shadow:var(--wa-glass-shadow);color:var(--wa-t1);
}
/* Showcase pane (U-155: full height flush edge, fixed size across navigation per U-033) */
.wa-viewer-media{
  position:relative;flex:1 1 0;min-width:0;min-height:0;
  display:flex;align-items:center;justify-content:center;
  background:var(--wa-frame);overflow:hidden;
}
.wa-viewer-media .wa-img-wrap{background:var(--wa-frame)}
.wa-viewer-media .wa-img{object-fit:contain}
.wa-viewer-nav{
  position:absolute;top:50%;transform:translateY(-50%);z-index:4;
  width:36px;height:36px;border:0;border-radius:50%;
  display:inline-flex;align-items:center;justify-content:center;
  background:rgb(17 17 17 / 62%);color:var(--wa-on-media);
  transition:background-color var(--wa-fast);
}
.wa-viewer-nav:hover{background:rgb(17 17 17 / 86%)}
.wa-viewer-prev{left:12px}
.wa-viewer-next{right:12px}

/* Custom VideoPlayer inside viewer */
.wa-video-player{
  position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;
  background:var(--wa-frame);color:var(--wa-on-media);
}
.wa-video-player video{display:block;width:100%;height:100%;object-fit:contain;cursor:pointer}
.wa-video-big-play{
  position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  width:56px;height:56px;border:0;border-radius:50%;
  display:inline-flex;align-items:center;justify-content:center;
  background:rgb(17 17 17 / 65%);color:var(--wa-on-media);
}
.wa-video-big-play:hover{background:rgb(17 17 17 / 85%)}
.wa-video-bar{
  position:absolute;left:14px;right:14px;bottom:14px;
  display:flex;align-items:center;gap:8px;height:36px;padding:0 8px;
  border-radius:var(--wa-radius-full);background:rgb(17 17 17 / 72%);
  -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
  transition:opacity var(--wa-fast);
}
.wa-video-player[data-still="true"] .wa-video-bar{opacity:0}
.wa-video-btn{
  flex:none;width:28px;height:28px;border:0;border-radius:50%;
  display:inline-flex;align-items:center;justify-content:center;
  background:transparent;color:var(--wa-on-media);
}
.wa-video-btn:hover{background:rgb(255 255 255 / 16%)}
.wa-video-time{
  flex:none;font-size:12px;font-family:var(--wa-mono);font-variant-numeric:tabular-nums;
  color:var(--wa-on-media);opacity:.9;
}
.wa-video-track{position:relative;flex:1;height:20px;cursor:pointer;touch-action:none}
.wa-video-track::before,.wa-video-track i{
  content:"";position:absolute;left:0;right:0;top:50%;height:3px;margin-top:-1.5px;border-radius:2px;
}
.wa-video-track::before{background:rgb(255 255 255 / 26%)}
.wa-video-track i{display:block;background:var(--wa-on-media);transform-origin:left}

/* Viewer right parameter sidebar */
.wa-viewer-side{
  flex:0 0 356px;min-width:0;min-height:0;display:flex;flex-direction:column;
  border-left:1px solid var(--wa-edge-inner);background:var(--wa-elevate);
}
.wa-viewer-head{
  flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;
  height:52px;padding:0 12px 0 18px;border-bottom:1px solid var(--wa-edge-inner);
}
.wa-viewer-head-meta{display:flex;align-items:center;gap:8px;min-width:0}
.wa-viewer-kind{font-size:14px;font-weight:600;color:var(--wa-t1)}
.wa-viewer-time{font-size:12px;color:var(--wa-t3);font-family:var(--wa-mono);font-variant-numeric:tabular-nums}
.wa-viewer-scroll{
  flex:1;min-height:0;overflow:auto;padding:16px 18px;
  display:flex;flex-direction:column;gap:16px;
}

/* Compact multi-column spec grid (U-030) */
.wa-spec-grid{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;
  border:1px solid var(--wa-edge-inner);border-radius:var(--wa-radius-button);
  background:var(--wa-elevate);overflow:hidden;
}
.wa-spec-cell{
  padding:8px 10px;background:var(--wa-elevate);
  box-shadow:inset -1px -1px 0 0 var(--wa-edge-inner);
  display:flex;flex-direction:column;gap:2px;min-width:0;
}
.wa-spec-cell[data-span="full"]{grid-column:1/-1}
.wa-spec-label{font-size:11px;color:var(--wa-t3)}
.wa-spec-value{
  font-size:12px;font-weight:500;color:var(--wa-t1);
  font-family:var(--wa-mono);font-variant-numeric:tabular-nums;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
}

/* Collapsible prompt block (U-031) */
.wa-prompt-section{display:flex;flex-direction:column;gap:8px}
.wa-prompt-toggle{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  width:100%;padding:0 0 8px;border:0;border-bottom:1px solid var(--wa-edge-inner);
  background:transparent;color:var(--wa-t2);font-size:12px;font-weight:500;
}
.wa-prompt-toggle:hover{color:var(--wa-t1)}
.wa-prompt-text{
  margin:0;font-size:13px;line-height:1.6;color:var(--wa-t1);
  white-space:pre-wrap;overflow-wrap:anywhere;
}
.wa-tags{display:flex;flex-wrap:wrap;gap:6px}
.wa-tag{
  display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;
  border:1px solid var(--wa-line);border-radius:var(--wa-radius-full);
  color:var(--wa-t2);font-size:11px;font-family:var(--wa-mono);
}
.wa-source-frame{
  display:flex;align-items:center;gap:10px;padding:8px;
  border:1px solid var(--wa-edge-inner);border-radius:var(--wa-radius-button);
  background:transparent;text-align:left;width:100%;
}
.wa-source-frame:hover{background:var(--wa-hover)}

.wa-viewer-foot{
  flex:none;display:flex;flex-direction:column;gap:8px;
  padding:12px 18px 16px;border-top:1px solid var(--wa-edge-inner);
}
.wa-viewer-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wa-viewer-actions .wa-button{flex:1 1 auto}

/* Responsive container queries (DESIGN.md §7.2–§7.3, U-025) */
@container winaigc (max-width:820px){
  .wa-viewer{flex-direction:column;height:100%}
  .wa-viewer-media{flex:1 1 52%;min-height:220px}
  .wa-viewer-side{flex:0 0 auto;max-height:48%;border-left:0;border-top:1px solid var(--wa-edge-inner)}
}
@container winaigc (max-width:720px){
  .wa-composer-wrap{padding:10px 16px 56px}
}
@container winaigc (max-width:640px){
  .wa-bar{--wa-bar-gutter:14px;gap:6px}
  .wa-gallery-scroll{padding:14px 14px 196px}
  .wa-composer-wrap{padding:8px 12px 12px}
  .wa-search{width:130px}
  .wa-env-vram{display:none}
}
@container wabar (max-width:440px){
  .wa-bar>[data-vora-band-title]{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  .wa-search{width:96px;min-width:72px}
}
@media (pointer:coarse){
  .wa-icon-button[data-size="xs"],.wa-search-clear{position:relative}
  .wa-icon-button[data-size="xs"]::after,.wa-search-clear::after{content:"";position:absolute;inset:-10px}
}
@media (forced-colors:active){
  .wa-meter{forced-color-adjust:none;background:Canvas;outline:1px solid CanvasText}
  .wa-meter>i{background:Highlight}
}
@media (prefers-reduced-motion:reduce){
  .vora-win-aigc .wa-spin,.vora-win-aigc .wa-img-skeleton{animation:none!important}
  .vora-win-aigc *{scroll-behavior:auto!important}
  .wa-menu,.wa-toast,.wa-viewer-scrim,.wa-field-bubble{animation-duration:1ms!important}
}

/* Engine settings dialog (DESIGN.md: solid elevate panel, 16px card radius, 40% scrim) */
.wa-dialog-scrim{
  position:absolute;inset:0;z-index:var(--wa-layer-scrim);
  background:var(--wa-scrim);-webkit-backdrop-filter:var(--wa-scrim-filter);backdrop-filter:var(--wa-scrim-filter);
  animation:wa-fade-in 160ms var(--wa-ease-enter);
}
.wa-dialog{
  position:absolute;top:50%;left:50%;z-index:var(--wa-layer-modal);
  width:min(520px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;padding:20px;
  border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-card);
  background:var(--wa-elevate);box-shadow:var(--wa-glass-shadow);color:var(--wa-t1);
  transform:translate(-50%,-50%);outline:none;animation:wa-dialog-in 250ms var(--wa-ease-enter);
}
@keyframes wa-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px)) scale(.96)}}
.wa-dialog-form{display:flex;flex-direction:column;gap:16px}
.wa-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-4px -8px -4px 0}
.wa-dialog-title{margin:0;font-size:16px;font-weight:600;line-height:1.5}
.wa-dialog-body{display:flex;flex-direction:column;gap:14px}
.wa-dialog-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
.wa-setting{gap:6px}
.wa-setting-control{position:relative}
.wa-setting .wa-input{height:36px;font-family:var(--wa-mono);font-size:12px}
.wa-setting-note{margin:0;font-size:12px;color:var(--wa-t3)}

/* Platform introduction (macOS) */
.wa-intro{width:min(760px,100%);display:flex;flex-direction:column;gap:28px}
.wa-intro-head{display:flex;flex-direction:column;gap:8px}
.wa-intro-eyebrow{font-size:12px;font-weight:500;color:var(--wa-t3);letter-spacing:.02em}
.wa-intro-title{margin:0;font-size:24px;font-weight:600;line-height:1.3;color:var(--wa-t1)}
.wa-intro-lede{margin:0;max-width:600px;font-size:14px;line-height:1.7;color:var(--wa-t2)}
.wa-intro-notice{
  display:flex;align-items:flex-start;gap:10px;padding:12px 14px;
  border:1px solid var(--wa-line);border-radius:var(--wa-radius-card);background:var(--wa-surface);
}
.wa-intro-notice-icon{flex:none;display:inline-flex;margin-top:2px;color:var(--wa-link)}
.wa-intro-notice p{margin:0;font-size:13px;line-height:1.6;color:var(--wa-t1)}
.wa-intro-section{display:flex;flex-direction:column;gap:12px}
.wa-intro-section-title{margin:0;font-size:13px;font-weight:600;color:var(--wa-t2)}
.wa-intro-reqs{
  margin:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));
  border:1px solid var(--wa-line);border-radius:var(--wa-radius-card);background:var(--wa-surface);overflow:hidden;
}
.wa-intro-req{display:flex;flex-direction:column;gap:4px;padding:14px 16px;min-width:0}
.wa-intro-req+.wa-intro-req{border-left:1px solid var(--wa-line)}
.wa-intro-req dt{font-size:12px;color:var(--wa-t3)}
.wa-intro-req dd{margin:0;font-size:13px;font-weight:500;color:var(--wa-t1);overflow-wrap:anywhere}
.wa-intro-grid{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.wa-intro-grid[data-columns="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
.wa-intro-card{
  display:flex;flex-direction:column;gap:6px;padding:16px;min-width:0;
  border:1px solid var(--wa-line);border-radius:var(--wa-radius-card);background:var(--wa-surface);
}
.wa-intro-card-icon{display:inline-flex;margin-bottom:4px;color:var(--wa-t1)}
.wa-intro-card-title{margin:0;font-size:14px;font-weight:600;color:var(--wa-t1)}
.wa-intro-card-text{margin:0;font-size:13px;line-height:1.6;color:var(--wa-t2)}
@container winaigc (max-width:640px){
  .wa-intro-reqs{grid-template-columns:repeat(2,minmax(0,1fr))}
  .wa-intro-req:nth-child(3){border-left:none}
  .wa-intro-req:nth-child(n+3){border-top:1px solid var(--wa-line)}
  .wa-intro-grid,.wa-intro-grid[data-columns="3"]{grid-template-columns:minmax(0,1fr)}
}
@media (prefers-reduced-motion:reduce){
  .wa-dialog,.wa-dialog-scrim{animation-duration:1ms!important}
}
`
