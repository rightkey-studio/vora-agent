import { SETTINGS_CSS } from './settings-styles.js'

// Every value maps to the Vora contract with the official DSH alias as its
// fallback (DESIGN.md §0, §2); the literal fallbacks only matter outside DSH.
// The panel root carries the tokens, so a dialog over the chat reads them too.
export const PARTNER_CHAT_CSS = `
.dshp-partner-panel{
  --pc-t1:var(--vora-ink,var(--dsw-alias-label-primary,light-dark(#171c26,#f1f4f9)));
  --pc-t2:var(--vora-muted,var(--dsw-alias-label-secondary,light-dark(#39465b,#c3ccdb)));
  --pc-t3:var(--vora-faint,var(--dsw-alias-label-tertiary,light-dark(#586579,#aab7ca)));
  --pc-line:var(--vora-edge-float,var(--dsw-alias-border-l1,light-dark(#e0e5ec,#35404e)));
  --pc-line2:var(--vora-line-strong,var(--dsw-alias-border-l2,light-dark(#b8c1cd,#56616f)));
  --pc-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,light-dark(rgb(23 28 38 / 5%),rgb(241 244 249 / 6%))));
  --pc-press:var(--dsw-alias-interactive-bg-active,light-dark(rgb(23 28 38 / 9%),rgb(241 244 249 / 10%)));
  --pc-surface:var(--vora-surface,var(--dsw-alias-bg-layer-1,light-dark(#fff,#151c25)));
  --pc-inset:var(--vora-control,var(--dsw-alias-bg-layer-2,light-dark(#f2f4f7,#1c2633)));
  --pc-bubble:var(--vora-control,var(--dsw-specific-bubble,var(--pc-inset)));
  --pc-input:var(--vora-glass-thin,var(--dsw-specific-input-major,var(--pc-surface)));
  --pc-input-filter:var(--vora-glass-thin-filter,none);
  --pc-content-font:var(--dsh-content-font-size,14px);
  --pc-accent:var(--vora-accent,var(--dsw-alias-state-business-primary,#3b76f6));
  --pc-on-accent:var(--vora-on-accent,var(--dsw-static-neutral-bluish-00,#fff));
  --pc-link:var(--vora-accent-text,var(--dsw-alias-link,light-dark(#245bdb,#8eafff)));
  /* Selection is neutral, a step deeper than hover (DESIGN.md §2.3); mist accent only marks on, progress and unread. */
  --pc-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));
  --pc-primary:var(--vora-primary,var(--dsw-alias-button-primary-fill,#171c26));
  --pc-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));
  --pc-primary-pressed:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));
  --pc-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,#fff));
  --pc-error:var(--vora-error,var(--dsw-alias-state-error-primary,light-dark(#c2261b,#ff6b5e)));
  --pc-ok:var(--vora-success,var(--dsw-alias-state-success-primary,light-dark(#15803d,#4bff9a)));
  --pc-warn:var(--vora-warning,var(--dsw-alias-state-warning-primary,light-dark(#b45309,#f5a15a)));
  --pc-radius-action:var(--vora-radius-button,var(--dsw-radius-sm,8px));
  --pc-radius-input:var(--vora-radius-input,8px);
  --pc-radius-card:var(--vora-radius-card,12px);
  --pc-radius-composer:var(--vora-radius-composer,20px);
  --pc-mono:ui-monospace,"SF Mono",Menlo,monospace;
  --pc-layer-float:70;
  --pc-instant:80ms;--pc-fast:150ms;--pc-base:200ms;
  --pc-ease-out:cubic-bezier(.16,1,.3,1);--pc-ease-in:cubic-bezier(.4,0,1,1);
  --pc-gutter:24px;
  /* Popups from a control are the thick glass with no edge (DESIGN.md §5.1): composer panels for /, @ and +, the model panel. */
  --pc-glass:var(--vora-glass-panel,light-dark(rgb(251 251 246 / 90%),rgb(21 21 21 / 80%)));
  --pc-glass-filter:var(--vora-glass-panel-filter,blur(6px));
  --pc-glass-line:var(--vora-edge-inner,light-dark(rgb(0 0 0 / 8%),rgb(255 255 255 / 10%)));
  --pc-glass-shadow:var(--vora-glass-shadow,0 4px 16px light-dark(rgb(0 0 0 / 15%),rgb(0 0 0 / 50%)));
  --pc-glide:light-dark(rgb(0 0 0 / 5%),rgb(255 255 255 / 9%));
  --pc-meta:var(--vora-muted,light-dark(rgb(0 0 0 / 56%),rgb(255 255 255 / 55%)));
  --pc-placeholder:var(--vora-faint,light-dark(rgb(0 0 0 / 32%),rgb(255 255 255 / 30%)));
  --pc-scrim:var(--vora-scrim,var(--dsw-alias-bg-mask-1,light-dark(rgb(0 0 0 / 50%),rgb(0 0 0 / 70%))));
  --pc-scrim-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,blur(4px)));
  --pc-float:var(--vora-glass-panel,var(--dsw-specific-menu,var(--pc-surface)));
  --pc-float-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));
  --pc-float-shadow:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 4px 16px rgb(0 0 0 / 12%)));
  --pc-card:var(--vora-elevate,var(--dsw-alias-bg-layer-1,light-dark(#fff,#151c25)));
  --pc-layer-modal:60;--pc-layer-confirm:65;
  --pc-enter:250ms;
  --pc-band:var(--vora-band,50px);
  position:relative;display:flex;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;
  color:var(--pc-t1);font:400 13px/1.5 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif)
}
.dshp-partner-chat{
  position:relative;display:flex;flex:1;flex-direction:column;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow:clip;
  background:var(--vora-canvas,var(--dsw-alias-bg-base,light-dark(#f7f8fa,#0f141b)))
}
.dshp-partner-panel *,.dshp-partner-panel *::before,.dshp-partner-panel *::after{box-sizing:border-box}
/* No focus rings anywhere (U-034): text fields show focus by their own 1px border. */
.dshp-partner-panel :focus,.dshp-partner-panel :focus-visible{outline:none}
:where(.dshp-partner-panel) :where(button){font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
:where(.dshp-partner-panel) :where(button:not([aria-disabled="true"])){cursor:pointer}
.dshp-partner-panel [hidden]{display:none!important}

.pc-bar{flex:none;display:flex;align-items:center;gap:10px;height:56px;min-width:0;padding:0 20px;padding-inline-start:max(20px,var(--dsh-frame-leading-clearance,0px));border-bottom:1px solid var(--pc-line);background:var(--vora-glass-bar,var(--dsw-alias-bg-layer-1,transparent));-webkit-backdrop-filter:var(--vora-glass-bar-filter,none);backdrop-filter:var(--vora-glass-bar-filter,none)}
.pc-bar .dshp-assistant-avatar{width:28px;height:28px}
.pc-title{min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px;font-weight:600;line-height:1.5}
.pc-title-field{flex:0 1 320px;height:24px;padding:0;border:0;border-bottom:1px solid var(--pc-line2);border-radius:0;background:transparent;color:var(--pc-t1);font:inherit;font-size:16px;font-weight:600;line-height:1.5;outline:none}
.dshp-partner-panel[data-vora-stage-frame] .pc-title-field{height:20px;font-size:14px;font-weight:500;line-height:20px}
.pc-status{flex:none;padding:0 8px;border-radius:var(--pc-radius-action);background:var(--pc-inset);color:var(--pc-t2);font-size:12px;font-weight:500;line-height:22px}
.pc-bar-spacer{flex:1}
.pc-icon-button.pc-bar-action{width:32px;height:32px}
/* In the main area the panel draws the window's band and inset panel itself ([data-vora-stage-frame], DESIGN.md §7.1):
   the partner's name row is the band, on the shell colour and aligned with the window buttons; the transcript and the
   composer sit on the stage panel below it. The companion window keeps its own bar. */
.dshp-partner-panel[data-vora-stage-frame]{flex-direction:column}
.dshp-partner-panel[data-vora-stage-frame]>.dshp-partner-chat{isolation:isolate;background:transparent}
.dshp-partner-panel[data-vora-stage-frame]>.dshp-partner-chat::before{border-radius:var(--vora-radius-card,var(--pc-radius-card));background:var(--vora-stage,var(--dsw-alias-bg-base));box-shadow:0 0 0 1px var(--vora-edge-inner,transparent)}
.dshp-partner-panel[data-vora-stage-frame]>.dshp-partner-chat::before{content:"";position:absolute;inset:var(--pc-band) 0 0;z-index:-1;pointer-events:none}
.dshp-partner-panel[data-vora-stage-frame]>.dshp-partner-chat>.pc-scroll{border-radius:var(--vora-radius-card,var(--pc-radius-card)) var(--vora-radius-card,var(--pc-radius-card)) 0 0}
.dshp-partner-panel[data-vora-stage-frame]>.dshp-partner-chat>.pc-empty-page{margin-top:calc(20vh + var(--pc-band))}
.dshp-partner-panel[data-vora-stage-frame] .pc-bar{height:var(--pc-band);padding-block:0;border-bottom:none;background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none}
.dshp-partner-panel[data-vora-stage-frame] .pc-bar{gap:8px}
.dshp-partner-panel[data-vora-stage-frame] .pc-bar .dshp-assistant-avatar{width:22px;height:22px}
.dshp-partner-panel[data-vora-stage-frame] .pc-title{font-size:14px;font-weight:500;line-height:20px}
.dshp-partner-panel[data-vora-stage-frame] .pc-icon-button.pc-bar-action{width:28px;height:28px}
/* A product page fills the frame; its own top bar is the band (DESIGN.md §7.2). */
.dshp-app-frame{position:relative;display:flex;flex:1;min-width:0;min-height:0;--dsw-alias-bg-base:var(--vora-stage,var(--dsw-alias-bg-base))}
.pc-empty-page{display:flex;flex-direction:column;align-items:center;gap:16px;max-width:480px;margin:20vh auto 0;padding:0 16px}
.pc-empty-page .pc-empty{margin:0}

/* The chat anchors its own scroll (bottom while pinned, the first row when older rows come in): the browser's anchoring would
   move the view on a reflow and read as the user scrolling away. */
.pc-scroll{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;overflow-anchor:none;overscroll-behavior:contain}
.pc-column{display:flex;flex-direction:column;gap:16px;width:100%;max-width:calc(var(--dsh-chat-content-width,748px) + 2 * var(--pc-gutter));min-width:0;margin:0 auto;padding:24px var(--pc-gutter)}
.pc-dock{flex:none}
.pc-dock .pc-column{gap:8px;padding-top:0;padding-bottom:16px}
.pc-empty{margin:20vh 0 0;color:var(--pc-t3);font-size:14px;text-align:center}
.pc-older{align-self:center}

.pc-row{position:relative;display:flex;flex-direction:column;gap:4px;min-width:0}
.pc-row[data-role="user"]{align-items:flex-end}
/* One 16px inset on every side: the text box is trimmed to cap height and baseline, so the line's leading adds nothing above or below. */
.pc-user{display:flex;flex-direction:column;gap:8px;max-width:min(calc(var(--dsh-chat-content-width,748px) * .7),82%);min-width:0;padding:16px;border-radius:var(--pc-radius-card);background:var(--pc-bubble);transition:box-shadow var(--pc-base) var(--pc-ease-out)}
.pc-user-text{font-size:var(--pc-content-font);line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;text-box:trim-both cap alphabetic}
/* The partner's column: its face (or the same width left empty) and what belongs to it. */
.pc-side{display:flex;flex-direction:row;align-items:flex-start;gap:10px;min-width:0}
.pc-side>.dshp-assistant-avatar{width:28px;height:28px;margin-top:2px}
.pc-side-gap{flex:none;width:28px}
.dshp-partner-chat[data-task] .pc-side-gap{display:none}
.pc-side-body{display:flex;flex:1;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}
.pc-side-body>:is(.pc-card,.pc-work){align-self:stretch}
.pc-side-body>.pc-pending{min-height:32px}
.pc-assistant{width:fit-content;min-width:0;max-width:100%;padding:10px 16px;border:1px solid var(--pc-line);border-radius:var(--pc-radius-card);background:var(--pc-surface);font-size:var(--pc-content-font);line-height:1.6;overflow-wrap:anywhere;transition:box-shadow var(--pc-base) var(--pc-ease-out)}
.pc-assistant :is(pre,table){max-width:100%;overflow-x:auto}
.pc-assistant img{max-width:100%}
.pc-row[data-flash="true"] :is(.pc-user,.pc-assistant){box-shadow:0 0 0 2px var(--pc-line2)}
.pc-meta{color:var(--pc-t3);font-size:12px}
.pc-message-actions{display:flex;gap:2px;opacity:0;transition:opacity var(--pc-fast) var(--pc-ease-out)}
.pc-row:is(:hover,:focus-within) .pc-message-actions{opacity:1}

.pc-quote{display:flex;flex-direction:column;gap:2px;min-width:0;padding:0 0 0 8px;border:0;border-left:2px solid var(--pc-line2);background:transparent;color:var(--pc-t2);text-align:left}
.pc-quote:hover{border-left-color:var(--pc-line2)}
.pc-quote-author{color:var(--pc-t3);font-size:11px;font-weight:500}
.pc-quote-text{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;font-size:12px;line-height:1.5;overflow-wrap:anywhere}

.pc-thumbs{display:flex;flex-wrap:wrap;gap:6px}
.pc-thumb{display:block;width:64px;height:64px;border-radius:8px;background:var(--pc-inset);object-fit:cover}
.pc-thumb[data-state="missing"]{border:1px dashed var(--pc-line2)}
.pc-thumbs[data-produced]{gap:8px;margin-top:8px}
.pc-thumbs[data-produced] .pc-thumb{width:auto;height:auto;max-width:min(280px,100%);max-height:280px;border-radius:12px;border:1px solid var(--pc-line)}
.pc-thumbs[data-produced] .pc-thumb:not(img){width:200px;height:200px}
.pc-thumb-slot{position:relative;display:block}
.pc-icon-button.pc-thumb-remove{position:absolute;top:-6px;right:-6px;width:20px;height:20px;border:1px solid var(--pc-line);background:var(--pc-surface)}

.pc-work{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0}
.pc-work-head{display:inline-flex;align-items:center;gap:6px;max-width:100%;height:28px;padding:0 10px;border:1px solid var(--pc-line);border-radius:var(--pc-radius-action);background:transparent;color:var(--pc-t2);font-size:12px;font-weight:500;transition:background-color var(--pc-fast) var(--pc-ease-out),color var(--pc-fast) var(--pc-ease-out)}
.pc-work-head:hover{background:var(--pc-hover);color:var(--pc-t1)}
.pc-work-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-chevron{flex:none;transition:transform var(--pc-base) var(--pc-ease-out)}
[aria-expanded="true"]>.pc-chevron{transform:rotate(180deg)}
.pc-work-body{display:flex;flex-direction:column;gap:4px;width:100%;min-width:0;margin:0;padding:6px 12px;border-radius:var(--pc-radius-card);background:var(--pc-inset);list-style:none;animation:pc-reveal var(--pc-base) var(--pc-ease-out)}
.pc-step{min-width:0}
.pc-step-head{display:flex;align-items:center;gap:6px;width:100%;min-height:28px;padding:0;border:0;background:transparent;color:var(--pc-t2);font-size:12px;text-align:left}
.pc-step-head[data-static="true"]{cursor:default}
.pc-step-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--pc-mono)}
.pc-step[data-kind="thinking"] .pc-step-name{font-family:inherit}
.pc-step-state{margin-left:auto;color:var(--pc-t3);white-space:nowrap}
.pc-step[data-state="failed"] .pc-step-state{color:var(--pc-error)}
.pc-step-detail{display:flex;flex-direction:column;gap:6px;padding:2px 0 8px}
.pc-thought{margin:0 0 6px;color:var(--pc-t2);font-size:12px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
.pc-code{max-height:240px;margin:0;padding:8px 10px;overflow:auto;border-radius:8px;background:var(--pc-surface);color:var(--pc-t2);font:12px/1.5 var(--pc-mono);white-space:pre-wrap;overflow-wrap:anywhere}
.pc-code[data-error="true"]{color:var(--pc-error)}

.pc-decision{display:flex;align-items:flex-start;gap:6px;min-width:0;color:var(--pc-t2);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.pc-decision svg{flex:none;margin-top:2px}
/* The call an approval was about shows its command in full; its line keeps to two. */
.pc-decision[data-kind="approval"] span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.pc-decision[data-outcome="allowed"] svg,.pc-decision[data-outcome="answered"] svg{color:var(--pc-ok)}
.pc-decision[data-outcome="rejected"] svg{color:var(--pc-error)}
.pc-decision[data-outcome="cancelled"]{color:var(--pc-t3)}
.pc-divider{display:flex;align-items:center;gap:12px;min-width:0;color:var(--pc-t3);font-size:12px}
.pc-divider::before,.pc-divider::after{content:"";flex:1;min-width:24px;height:1px;background:var(--pc-line)}
.pc-divider>span{display:inline-flex;align-items:center;gap:4px;min-width:0;text-align:center}
.pc-switch{display:flex;flex-direction:column;gap:8px}
.pc-handoff{max-height:320px}
.pc-link{padding:0;border:0;background:transparent;color:var(--pc-link);font-size:12px}
.pc-error{display:flex;align-items:center;gap:8px;min-width:0;padding:8px 12px;border:1px solid var(--pc-line);border-radius:var(--pc-radius-card);background:var(--pc-surface);color:var(--pc-t1);font-size:13px;overflow-wrap:anywhere}
.pc-error>svg{flex:none;color:var(--pc-error)}
.pc-error>span{flex:1;min-width:0}
.pc-pending{display:flex;align-items:center;gap:8px;color:var(--pc-t3);font-size:13px}
.pc-pending[data-loading="true"]{animation:pc-fade var(--pc-fast) var(--pc-ease-out) 300ms both}

.pc-card{display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid var(--pc-line);border-radius:var(--pc-radius-card);background:var(--pc-surface);animation:pc-reveal var(--pc-base) var(--pc-ease-out)}
.pc-card-title{margin:0;font-size:14px;font-weight:500;line-height:1.5;overflow-wrap:anywhere}
.pc-card-text{margin:0;color:var(--pc-t2);font-size:13px;line-height:1.6;overflow-wrap:anywhere}
.pc-card-meta{align-self:flex-start;max-width:100%;padding:0 6px;border-radius:4px;background:var(--pc-inset);color:var(--pc-t3);font:12px/20px var(--pc-mono);overflow-wrap:anywhere}
.pc-card-actions{display:flex;justify-content:flex-end;gap:8px}
.pc-question{display:flex;flex-direction:column;align-items:stretch;gap:8px}
.pc-question+.pc-question{padding-top:12px;border-top:1px solid var(--pc-line)}
.pc-chip{align-self:flex-start;padding:0 8px;border-radius:var(--pc-radius-action);background:var(--pc-inset);color:var(--pc-t2);font-size:11px;font-weight:500;line-height:20px}
.pc-options{display:flex;flex-direction:column;gap:6px}
.pc-option{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0;padding:8px 12px;border:1px solid var(--pc-line2);border-radius:var(--pc-radius-input);background:transparent;text-align:left;transition:background-color var(--pc-fast) var(--pc-ease-out),border-color var(--pc-fast) var(--pc-ease-out)}
.pc-option:hover{background:var(--pc-hover)}
.pc-option[aria-pressed="true"]{border-color:var(--pc-line2);background:var(--pc-selected)}
.pc-option-label{font-size:13px;font-weight:500}
.pc-option-description{color:var(--pc-t3);font-size:12px}
.pc-textarea{width:100%;min-height:56px;padding:8px 10px;border:1px solid var(--pc-line2);border-radius:var(--pc-radius-input);background:var(--pc-surface);color:var(--pc-t1);font:inherit;font-size:13px;resize:vertical}
.pc-textarea:focus{outline:none;border-color:var(--pc-t2)}
.pc-textarea::placeholder,.pc-input::placeholder{color:var(--pc-t3)}

.pc-queue{display:flex;flex-direction:column;gap:4px;padding:8px 8px 8px 12px;border:1px solid var(--pc-line);border-radius:var(--pc-radius-card);background:var(--pc-surface);animation:pc-reveal var(--pc-base) var(--pc-ease-out)}
.pc-queue-head{display:flex;align-items:center;gap:8px;min-height:28px}
.pc-queue-title{flex:1;min-width:0;color:var(--pc-t2);font-size:12px;font-weight:500}
.pc-queue-list{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}
.pc-queue-item{display:flex;align-items:center;gap:6px;min-width:0;min-height:32px;border-radius:8px}
.pc-queue-item[data-editing="true"]{background:var(--pc-selected)}
.pc-queue-item .pc-thumbs{flex:none;flex-wrap:nowrap}
.pc-queue-item .pc-thumb{width:28px;height:28px;border-radius:4px}
.pc-queue-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}

/* The composer is a capsule at rest and opens into the text over a toolbar (chat.js Composer). Its add and action buttons
   hold the bottom edge in both shapes, so opening grows the box upwards and only the field, the tray and the corners move. */
.pc-composer{--pc-composer-row:52px;--pc-composer-key:36px;--pc-composer-edge:8px;position:relative;display:flex;flex-direction:column;border:1px solid var(--pc-line);border-radius:var(--pc-radius-composer);background:var(--pc-input);-webkit-backdrop-filter:var(--pc-input-filter);backdrop-filter:var(--pc-input-filter);transition:border-color var(--pc-fast) var(--pc-ease-out)}
/* The card is glass, so its fills are ink washes that let it show through, not the solid overlay (DESIGN.md §2.4). */
.pc-composer{--pc-hover:color-mix(in srgb,var(--pc-t1) 8%,transparent);--pc-press:color-mix(in srgb,var(--pc-t1) 12%,transparent)}
.pc-composer[data-editing="true"]{border-color:var(--pc-line2)}
.pc-composer>:is(.pc-composer-chip,.pc-thumbs){margin:10px 10px 0 12px;animation:pc-reveal var(--pc-base) var(--pc-ease-out)}
.pc-composer-chip{display:flex;align-items:center;gap:6px;min-width:0;padding:2px 2px 2px 8px;border-radius:8px;background:var(--pc-inset);color:var(--pc-t2);font-size:12px}
.pc-composer-chip>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-composer-chip>svg{flex:none}
.pc-composer-chip[data-kind="switch"]{padding:5px 8px}
.pc-composer-chip[data-leaving="true"]{animation:pc-leave var(--pc-base) var(--pc-ease-out) forwards}
.pc-composer-field{position:relative;display:flex;flex-direction:column;min-height:0;padding:14px 44px 4px 16px;cursor:text;transition:min-height var(--pc-enter) var(--pc-ease-out)}
.pc-suggestion{position:absolute;top:14px;left:16px;right:44px;display:flex;align-items:center;gap:6px;min-width:0;height:calc(var(--pc-content-font) * 1.6);color:var(--pc-t3);font-size:var(--pc-content-font);line-height:1.6;pointer-events:none}
.pc-suggestion-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-suggestion-key{flex:none;display:inline-flex;align-items:center;justify-content:center;height:18px;min-width:30px;padding:0 5px;border:1px solid currentColor;border-radius:var(--vora-radius-xs,var(--dsw-radius-xs));background:transparent;color:inherit;font:inherit;font-size:11px;line-height:1;cursor:pointer;pointer-events:auto;transition:color var(--pc-fast) var(--pc-ease-out)}
.pc-suggestion-key:hover{color:var(--pc-t2)}
.pc-composer[data-large="true"] .pc-composer-field{min-height:min(56vh,560px)}
.pc-input{width:100%;min-height:24px;max-height:200px;padding:0;border:0;background:transparent;color:var(--pc-t1);font:inherit;font-size:var(--pc-content-font);line-height:1.6;resize:none;overflow-y:auto}
.pc-composer[data-large="true"] .pc-input{flex:1;max-height:none}
.pc-input:focus{outline:none}
/* The size toggle sits in the card's top-right corner, in the send key's column; the card's first row keeps out of it. */
.pc-composer{--pc-composer-corner:calc(var(--pc-composer-edge) + (var(--pc-composer-key) - 28px) / 2)}
.pc-icon-button.pc-composer-size{position:absolute;top:var(--pc-composer-corner);right:var(--pc-composer-corner)}
.pc-composer>:is(.pc-composer-head,.pc-composer-chip,.pc-thumbs,.pc-files):first-child{margin-right:calc(var(--pc-composer-corner) * 2 + 28px)}
.pc-composer-tools{display:flex;height:var(--pc-composer-row);align-items:center;justify-content:flex-end;gap:2px;padding:0 calc(var(--pc-composer-key) * 2 + 6px + var(--pc-composer-edge) * 2) 0 calc(var(--pc-composer-key) + var(--pc-composer-edge) * 2)}
.pc-icon-button.pc-composer-add{position:absolute;left:var(--pc-composer-edge);bottom:var(--pc-composer-edge)}
.pc-icon-button.pc-composer-add[aria-expanded="true"]{background:var(--pc-press)}
.pc-composer-actions{position:absolute;right:var(--pc-composer-edge);bottom:var(--pc-composer-edge);display:flex;gap:6px}
.pc-composer :is(.pc-composer-add,.pc-composer-actions>.pc-icon-button){width:var(--pc-composer-key);height:var(--pc-composer-key);border-radius:var(--vora-radius-full,9999px);corner-shape:round}
.pc-icon-button.pc-composer-main{position:relative}
.pc-main-glyph{position:absolute;inset:0;display:grid;place-items:center;opacity:0;transform:scale(.6) rotate(-30deg);transition:opacity var(--pc-fast) var(--pc-ease-out),transform var(--pc-base) var(--pc-ease-out)}
.pc-composer-main:is([data-mode="call"]) [data-glyph="call"],.pc-composer-main[data-mode="send"] [data-glyph="send"],.pc-composer-main[data-mode="stop"] [data-glyph="stop"]{opacity:1;transform:none}
.pc-stop-square{width:11px;height:11px;border-radius:2.5px;background:currentColor}
.pc-select-trigger[data-variant="bar"]{flex:0 1 auto;width:auto;max-width:200px;height:32px;padding:0 6px 0 10px;border-color:transparent;color:var(--pc-t2)}
.pc-select-trigger[data-variant="bar"]:hover:not([aria-disabled="true"]),.pc-select-trigger[data-variant="bar"][data-state="open"]{color:var(--pc-t1)}
.pc-suggest-positioner{z-index:var(--pc-layer-float)}
.pc-menu.pc-suggest{position:relative;width:480px;max-width:calc(100vw - 24px);max-height:min(400px,var(--available-height,400px));padding:6px;overflow-x:hidden;overflow-y:auto;border:0;border-radius:var(--pc-radius-card);background:var(--pc-glass);-webkit-backdrop-filter:var(--pc-glass-filter);backdrop-filter:var(--pc-glass-filter);box-shadow:var(--pc-glass-shadow)}
.pc-glide{position:absolute;left:0;top:0;border-radius:8px;background:var(--pc-glide);opacity:0;pointer-events:none}
.pc-suggest-search{position:relative;display:block;padding:0 4px 6px}
.pc-suggest-search>svg{position:absolute;left:14px;top:10px;color:var(--pc-meta);pointer-events:none}
.pc-suggest-field{width:100%;height:32px;padding:0 8px 0 28px;border:1px solid var(--pc-glass-line);border-radius:999px;background:transparent;color:var(--pc-t1);font:inherit;font-size:13px;outline:none;transition:border-color var(--pc-fast) var(--pc-ease-out)}
.pc-suggest-field::placeholder{color:var(--pc-placeholder)}
.pc-suggest-field:focus{border-color:var(--pc-search-focus)}
.pc-suggest-label{display:flex;align-items:center;height:24px;padding:0 10px;color:var(--pc-meta);font-size:12px;font-weight:500}
.pc-suggest .pc-menu-separator{margin:8px 0;background:var(--pc-glass-line)}
.pc-suggest-row{position:relative;display:flex;align-items:center;gap:8px;height:36px;padding:0 10px;border-radius:8px;color:var(--pc-t1);font-size:14px;line-height:1.43;outline:none;cursor:pointer;user-select:none}
.pc-suggest-row:is([data-kind="file"],[data-kind="folder"]){height:44px}
.pc-suggest-row[data-menu-active]{font-weight:500}
.pc-suggest-row>svg{flex:none;color:var(--pc-meta)}
.pc-suggest .pc-menu-text>span:first-child{flex:none;max-width:70%}
.pc-suggest .pc-menu-note{flex:0 1 auto;min-width:0;margin-left:auto;overflow:hidden;text-overflow:ellipsis;color:var(--pc-meta);font-size:12px;font-weight:400}
.pc-suggest-remove{flex:none;display:inline-grid;place-items:center;width:22px;height:22px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--pc-t1);opacity:0;cursor:pointer;transition:opacity var(--pc-fast) var(--pc-ease-out)}
.pc-suggest-row:is(:hover,[data-menu-active]) .pc-suggest-remove{opacity:.7}
.pc-suggest-remove:hover{opacity:1;background:var(--pc-glide)}
.pc-suggest-empty:not(:empty){display:flex;align-items:center;justify-content:center;height:40px;color:var(--pc-meta);font-size:13px}
/* The model panel (composer-tools.js ModelPicker): search over a text rail of views and the two-line model rows. */
/* Full access shows in the warning colour for as long as it is on. */
.pc-select-trigger[data-variant="bar"][data-tone="caution"],.pc-select-trigger[data-variant="bar"][data-tone="caution"]:hover:not([aria-disabled="true"]){color:var(--pc-warn)}
.pc-select-trigger[data-variant="bar"][data-popup-open]{color:var(--pc-t1);background:var(--pc-hover)}
.pc-select-trigger[data-pending="true"] .pc-select-value{color:var(--pc-t2)}
.pc-menu.pc-model-panel{display:flex;flex-direction:column;width:540px;max-width:calc(100vw - 24px);max-height:none;padding:6px 0 0;overflow:hidden;border:0;border-radius:var(--pc-radius-card);background:var(--pc-glass);-webkit-backdrop-filter:var(--pc-glass-filter);backdrop-filter:var(--pc-glass-filter);box-shadow:var(--pc-glass-shadow)}
.pc-model-panel>.pc-suggest-search{padding:0 10px 6px}
.pc-model-panel>.pc-suggest-search>svg{left:20px}
.pc-model-body{display:flex;height:min(340px,calc(var(--available-height,400px) - 50px));min-height:0;border-top:1px solid var(--pc-glass-line)}
.pc-model-rail{flex:none;display:flex;flex-direction:column;gap:2px;width:112px;padding:6px;overflow-y:auto;border-right:1px solid var(--pc-glass-line);scrollbar-width:none}
.pc-model-view{flex:none;height:30px;padding:0 8px;overflow:hidden;border:0;border-radius:8px;background:transparent;color:var(--pc-t2);font-size:12px;text-align:left;text-overflow:ellipsis;white-space:nowrap;transition:background-color var(--pc-fast) var(--pc-ease-out),color var(--pc-fast) var(--pc-ease-out)}
.pc-model-view:hover{background:var(--pc-hover);color:var(--pc-t1)}
.pc-model-view[aria-pressed="true"]{background:var(--pc-selected);color:var(--pc-t1);font-weight:500}
.pc-model-list{position:relative;flex:1;min-width:0;padding:6px;overflow-x:hidden;overflow-y:auto}
.pc-model-warning{margin:0 0 6px;padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--pc-t1) 6%,transparent);color:var(--pc-t1);font-size:12px;line-height:1.5}
.pc-model-row{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 14px;column-gap:8px;align-items:center;min-height:36px;padding:6px 10px;border-radius:8px;color:var(--pc-t1);font-size:14px;line-height:1.43;outline:none;cursor:pointer;user-select:none}
.pc-model-row[data-disabled]{cursor:default}
.pc-model-row[data-kind="absent"] .pc-model-title{color:var(--pc-t2)}
.pc-model-name{display:flex;align-items:center;gap:6px;min-width:0}
.pc-model-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-model-row[data-menu-active] .pc-model-title,.pc-model-row[data-selected] .pc-model-title{font-weight:500}
.pc-model-check{grid-column:2;display:inline-flex;color:var(--pc-t1)}
.pc-model-note{grid-column:1/-1;min-width:0;overflow:hidden;color:var(--pc-meta);font-size:12px;line-height:1.5;text-overflow:ellipsis;white-space:nowrap}
.pc-model-star{flex:none;display:inline-grid;place-items:center;width:20px;height:20px;padding:0;border:0;border-radius:var(--vora-radius-sm,var(--dsw-radius-sm));background:transparent;color:var(--pc-meta);opacity:0;cursor:pointer;transition:opacity var(--pc-fast) var(--pc-ease-out),color var(--pc-fast) var(--pc-ease-out)}
.pc-model-row:is(:hover,[data-menu-active]) .pc-model-star,.pc-model-star[aria-pressed="true"]{opacity:1}
.pc-model-star:hover{color:var(--pc-t1)}
.pc-model-star[aria-pressed="true"]{color:var(--pc-t1)}
.pc-model-star[aria-pressed="true"] path{fill:currentColor}
.pc-files{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.pc-file{display:inline-flex;align-items:center;gap:6px;max-width:260px;height:30px;padding:0 10px;border:1px solid var(--pc-line);border-radius:8px;background:var(--pc-inset);color:var(--pc-t3);font-size:12px}
.pc-file:has(.pc-file-remove){padding-right:3px}
.pc-file>svg{flex:none}
.pc-file-name{min-width:0;overflow:hidden;color:var(--pc-t1);text-overflow:ellipsis;white-space:nowrap}
.pc-file-size{flex:none}
.pc-icon-button.pc-file-remove{width:22px;height:22px}
.pc-composer>.pc-files{margin:10px 10px 0 12px;animation:pc-reveal var(--pc-base) var(--pc-ease-out)}
.pc-user .pc-files{justify-content:flex-end}

.pc-button{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;gap:6px;height:28px;padding:0 12px;border:1px solid transparent;border-radius:var(--pc-radius-action);background:transparent;color:var(--pc-t1);font-size:13px;font-weight:500;line-height:1;white-space:nowrap;transition:background-color var(--pc-fast) var(--pc-ease-out),color var(--pc-fast) var(--pc-ease-out)}
.pc-button[data-variant="primary"]{background:var(--pc-primary);color:var(--pc-on-primary)}
.pc-button[data-variant="primary"]:hover:not([aria-disabled="true"]){background:var(--pc-primary-hover)}
.pc-button[data-variant="primary"]:active:not([aria-disabled="true"]){background:var(--pc-primary-pressed)}
.pc-button[data-variant="secondary"]{border-color:var(--pc-line2)}
.pc-button[data-variant="quiet"]{color:var(--pc-t2)}
.pc-button:is([data-variant="secondary"],[data-variant="quiet"]):hover:not([aria-disabled="true"]){background:var(--pc-hover);color:var(--pc-t1)}
.pc-button:active:not([aria-disabled="true"]){background-clip:padding-box}
.pc-button[aria-disabled="true"]{opacity:.4;cursor:default}
.pc-icon-button{display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--pc-t2);transition:background-color var(--pc-fast) var(--pc-ease-out),color var(--pc-fast) var(--pc-ease-out)}
.pc-icon-button:hover:not([aria-disabled="true"]){background:var(--pc-hover);color:var(--pc-t1)}
.pc-icon-button:active:not([aria-disabled="true"]){background:var(--pc-press)}
.pc-icon-button[aria-disabled="true"]{opacity:.4}
.pc-icon-button[data-variant="secondary"]{border:1px solid var(--pc-line2)}
.pc-icon-button[data-variant="soft"]{background:var(--pc-hover)}
.pc-icon-button[data-variant="soft"]:hover:not([aria-disabled="true"]){background:var(--pc-press)}
.pc-icon-button[data-variant="primary"]{background:var(--pc-primary);color:var(--pc-on-primary)}
.pc-icon-button[data-variant="primary"]:hover:not([aria-disabled="true"]){background:var(--pc-primary-hover);color:var(--pc-on-primary)}
.pc-icon-button[data-variant="primary"]:active:not([aria-disabled="true"]){background:var(--pc-primary-pressed)}
.pc-tooltip{z-index:var(--pc-layer-float);max-width:320px;padding:4px 8px;border-radius:var(--vora-radius-sm,8px);background:var(--vora-primary,var(--dsw-alias-tooltip-bg,#171c26));color:var(--vora-on-primary,var(--dsw-static-neutral-bluish-00,#fff));font-size:12px;line-height:1.5;animation:pc-fade var(--pc-fast) var(--pc-ease-out)}

/* Adapted from Beautiful UI Loading State (Drive), MIT; see BeautifulUI-LICENSE.md. */
.pc-lamp{display:inline-grid;flex:none;grid-template-columns:repeat(3,3.5px);gap:1.5px;color:var(--pc-accent)}
.pc-lamp i{width:3.5px;height:3.5px;border-radius:1px;background:currentColor;opacity:.15;animation:pc-pixel 650ms ease-in-out infinite}

@keyframes pc-pixel{0%,100%{opacity:.15}18%,42%{opacity:1}62%{opacity:.15}}
@keyframes pc-reveal{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
@keyframes pc-fade{from{opacity:0}to{opacity:1}}
@keyframes pc-leave{to{opacity:0}}
${SETTINGS_CSS}
@media (max-width:640px){.dshp-partner-chat{--pc-gutter:16px}.pc-bar{padding:0 16px;padding-inline-start:max(16px,var(--dsh-frame-leading-clearance,0px))}}
@media (pointer:coarse){.pc-message-actions{opacity:1}}
@media (prefers-reduced-motion:reduce){.dshp-partner-panel *{animation:none!important;transition:none!important}.pc-lamp i{opacity:.6}}
@media (forced-colors:active){.pc-lamp{color:ButtonText}.pc-user,.pc-card,.pc-composer,.pc-queue,.pc-drawer,.pc-dialog,.pc-menu{border:1px solid CanvasText}.pc-toggle[data-state="checked"]{background:Highlight}}
`
