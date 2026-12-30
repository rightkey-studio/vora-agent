// Downloads: on a card, in the list, in the open work and in the corner. Colours come from the page's --org-* tokens (styles.js),
// which follow the Vora theme in both modes.
export const DOWNLOAD_CSS = `
.dshp-content,.org-social-menu,.org-social-tooltip{--org-pop-in:var(--vora-pop-in,200ms cubic-bezier(0.25,1,0.5,1));--org-pop-out:var(--vora-pop-out,130ms cubic-bezier(0.4,0,1,1))}
.org-social-panel{position:relative}
.org-parse-mark{flex:none;display:block;border-radius:4px;object-fit:cover}
.org-parse-badge{position:absolute;top:1px;right:1px;min-width:14px;height:14px;padding:0 3px;border-radius:999px;background:var(--org-text);color:var(--vora-canvas,var(--org-panel));font-size:10px;font-weight:600;line-height:14px;text-align:center}
.org-social-icon[aria-pressed=true]{background:var(--org-selected);color:var(--org-text)}
.org-parse-menu-head{padding:6px 10px 2px;color:var(--org-text-tertiary);font-size:12px}
.org-parse-check{display:inline-grid;width:14px;color:var(--org-text)}
.org-parse-menu .org-social-menu-item>svg{flex:none;color:var(--org-text-secondary)}

/* One line of progress, the same on a card, in the list, in the open work and in the corner. */
.org-dl-line{display:block;height:3px;overflow:hidden;border-radius:2px;background:color-mix(in srgb,currentColor 14%,transparent)}
.org-dl-line b{display:block;height:100%;border-radius:2px;background:currentColor;transform-origin:left;transition:transform 900ms linear}
.org-dl-says{min-width:74px;text-align:right;font-variant-numeric:tabular-nums}
/* A row is pressed through this; its own buttons lie above it. */
.org-dl-hit{position:absolute;inset:0;padding:0;border:0;border-radius:inherit;background:none;cursor:pointer}
.org-dl-slider{position:absolute;left:0;right:0;top:0;border-radius:12px;background:var(--org-hover);opacity:0;pointer-events:none;transition:transform var(--vora-motion-highlight,180ms cubic-bezier(0.16,1,0.3,1)),height var(--vora-motion-highlight,180ms cubic-bezier(0.16,1,0.3,1)),opacity 120ms}

/* 下载 */
.org-parse{position:relative}
.org-dl-top{flex:none;overflow:clip visible;scrollbar-gutter:stable;padding:16px 24px 8px}
.org-dl-col{width:min(880px,100%);margin:0 auto}
.org-dl-top .org-terms{margin-top:8px}
.org-social-main.org-dl-scroll{padding-top:0;padding-bottom:64px}
.org-dl-capsule{position:relative;display:flex;align-items:center;gap:10px;height:48px;padding:0 6px 0 18px;border-radius:var(--vora-radius-full,999px);corner-shape:round;background:var(--vora-shell,var(--org-panel));box-shadow:inset 0 0 0 1px var(--vora-edge-float,var(--org-border-control));color:var(--org-text-secondary)}
.org-dl-capsule[data-big]{height:56px;padding-right:10px}
.org-dl-capsule[data-invalid]{box-shadow:inset 0 0 0 1px var(--org-danger)}
.org-dl-capsule>svg{flex:none}
.org-dl-capsule input{flex:1;min-width:0;height:100%;padding:0;border:0;outline:0;background:none;color:var(--org-text);font:inherit;font-size:14px;text-overflow:ellipsis}
.org-dl-capsule input::placeholder{color:var(--org-text-tertiary)}
.org-dl-send{flex:none;display:grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;corner-shape:round;background:var(--org-primary-fill);color:var(--org-on-primary)!important;transition:opacity var(--org-fast)}
.org-dl-send:hover:not([aria-disabled]){background:var(--org-primary-hover)}
.org-dl-send[aria-disabled]{opacity:.35;cursor:default}
.org-dl-found,.org-dl-found span{display:flex;align-items:center;gap:4px}
.org-dl-found{flex:none;gap:8px;font-size:12px;font-variant-numeric:tabular-nums}
@keyframes org-parse-chip{from{opacity:0;transform:scale(.9)}}
.org-parse-modebar kbd{color:inherit;opacity:.75;display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:4px;background:rgb(128 128 128 / 22%);font:500 11px/1 inherit}
/* A field-level problem is a bubble off the field's top-right edge (U-108): the field keeps its size. */
.org-parse-field-error{position:absolute;right:12px;bottom:calc(100% + 8px);z-index:3;max-width:min(420px,90%);padding:6px 10px;border-radius:var(--org-radius-sm);background:var(--org-tooltip);color:var(--org-on-tooltip);font-size:12px;font-weight:500;line-height:1.5;pointer-events:none;transform-origin:bottom right;animation:org-parse-chip var(--org-pop-in) both}
.org-parse-field-error::after{content:'';position:absolute;right:24px;bottom:-4px;width:8px;height:8px;background:inherit;transform:rotate(45deg)}
.org-parse-hero{min-height:100%;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;padding:24px 24px 72px}
.org-parse-hero-inner{width:min(640px,100%);min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.org-parse-hero h2{margin:0 0 4px;font-size:20px;font-weight:600;text-align:center}
.org-parse-platforms{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;color:var(--org-text-secondary);font-size:12px}
.org-parse-platforms span{display:inline-flex;align-items:center;gap:6px}

/* 记录列表 */
.org-parse-list .org-parse-day{display:flex;align-items:center;justify-content:space-between;min-height:44px;margin:0;padding:16px 12px 4px;color:var(--org-text-secondary);font-size:12px;font-weight:500;font-variant-numeric:tabular-nums}
.org-parse-list .org-parse-day:has(.org-social-quiet){padding-right:4px}
.org-parse-list{position:relative;display:flex;flex-direction:column;gap:4px}
.org-parse-row{position:relative;z-index:1;display:grid;grid-template-columns:56px minmax(0,1fr) auto;align-items:center;gap:4px 14px;min-height:72px;padding:8px 12px;border-radius:12px;outline:none;cursor:default}
.org-parse-thumb{position:relative;display:block;width:56px;height:56px;overflow:hidden;border-radius:8px;background:var(--org-panel-soft)}
.org-parse-thumb img{display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity var(--org-fast)}
.org-parse-thumb img[data-shown]{opacity:1}
.org-parse-thumb[data-loading]{animation:org-parse-breathe 1.4s ease-in-out infinite}
@keyframes org-parse-breathe{50%{opacity:.55}}
.org-parse-text{min-width:0}
/* Everything but the row's own buttons lets a press through to it. */
.org-parse-row>:not(.org-dl-hit),.org-dock-row>:not(.org-dl-hit){position:relative;pointer-events:none}
.org-parse-end>button,.org-dock-end>button{pointer-events:auto}
.org-parse-row[data-soft] :is(.org-parse-title,.org-parse-meta){color:var(--org-text-secondary)}
.org-parse-row[data-soft] .org-parse-thumb img{opacity:.45}
.org-parse-text .org-dl-line{margin-top:8px}
.org-parse-author[data-tone=error],.org-dock-sub [data-tone=error]{color:var(--org-danger)}
.org-parse-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:500}
.org-parse-meta{display:flex;align-items:center;gap:6px;min-width:0;margin-top:3px;color:var(--org-text-secondary);font-size:12px;white-space:nowrap}
.org-parse-author{min-width:0;overflow:hidden;text-overflow:ellipsis}
.org-parse-end{display:flex;align-items:center;gap:4px;color:var(--org-text-secondary);font-size:12px;white-space:nowrap}
.org-parse-end>:is(span,time){margin-right:8px}
.org-parse-end time{min-width:36px;text-align:right;font-variant-numeric:tabular-nums}
.org-parse-count{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums}
.org-parse-list[data-selecting] .org-parse-row{padding-left:40px}
.org-parse-row>.org-parse-rowcheck{position:absolute;left:12px;top:50%;width:18px;height:18px;margin-top:-9px;display:grid;place-items:center;border:1.5px solid var(--org-border-control);border-radius:4px;color:transparent}
.org-parse-row>.org-parse-rowcheck[data-on]{border-color:var(--org-text);background:var(--org-text);color:var(--vora-canvas,var(--org-panel))}

/* 页面级模式条 (U-053): top centre, solid inverted fill. */
.org-parse-modebar{display:flex;align-items:center;gap:8px;width:fit-content;height:48px;margin:0 auto;padding:0 10px 0 18px;border-radius:999px;corner-shape:round;background:var(--org-primary-fill);color:var(--org-on-primary);white-space:nowrap;transform-origin:center;animation:org-parse-modebar var(--org-pop-in) both}
@keyframes org-parse-modebar{from{opacity:0;transform:scale(.9)}}
.org-parse-modebar b{font-size:13px;font-weight:600}
.org-parse-modebar>span{font-size:12px;opacity:.7;font-variant-numeric:tabular-nums}
.org-parse-modebar button{display:inline-flex;align-items:center;gap:6px;height:28px;min-height:0;padding:0 10px;border:0;border-radius:999px;background:transparent;color:inherit!important;font-size:12px;font-weight:500}
.org-parse-modebar button:hover{background:rgb(128 128 128 / 18%)}
.org-parse-modebar button[aria-disabled=true]{opacity:.45;cursor:default}
.org-parse-modebar .org-parse-modego{background:var(--org-on-primary);color:var(--org-primary-fill)!important}
.org-parse-modebar .org-parse-modego:hover{background:var(--org-on-primary);opacity:.9}
.org-parse-toast{position:absolute;left:50%;bottom:18px;z-index:5;display:flex;align-items:center;gap:12px;max-width:calc(100% - 32px);height:40px;padding:0 6px 0 16px;border-radius:16px;background:var(--org-float-surface);-webkit-backdrop-filter:var(--org-float-filter);backdrop-filter:var(--org-float-filter);box-shadow:var(--org-shadow-menu);font-size:13px;white-space:nowrap;transform:translateX(-50%);transform-origin:bottom center;animation:org-parse-toast var(--org-pop-in) both}
.org-parse-toast span{overflow:hidden;text-overflow:ellipsis}
@keyframes org-parse-toast{from{opacity:0;transform:translateX(-50%) scale(.9)}}

/* 作品详情: what can be done with the open work */
.org-dl-reader{flex:none;display:flex;align-items:center;gap:8px;padding:12px 20px 16px;border-top:1px solid var(--org-border)}
.org-dl-reader:has(p){flex-wrap:wrap}
.org-dl-reader p{flex-basis:100%;margin:0;color:var(--org-danger)}
.org-dl-reader .org-social-button{padding:0 16px}
.org-dl-reader>div{flex:1;display:grid;gap:6px;font-variant-numeric:tabular-nums}
.org-dl-reader[data-busy]{gap:16px;min-height:61px}
.org-parse-live{position:absolute;left:12px;top:12px;height:28px;min-height:0;padding:0 12px;border:0;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text)!important;font-size:12px;font-weight:500;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.org-parse-live:hover{background:rgb(0 0 0 / 65%)}

/* 素材卡片联动: the act sits on the cover's bottom-right corner, outside the card's own button. Overlays repeated on every
   card or row stay unblurred: each backdrop-filter is a compositor layer reading back the wallpaper, and dozens of them
   make the whole window drop tiles and flicker. */
.org-social-card{position:relative;anchor-scope:--org-cover}
.org-social-cover{anchor-name:--org-cover}
.org-social-parse-act{position:absolute;position-anchor:--org-cover;right:calc(anchor(right) + 8px);bottom:calc(anchor(bottom) + 8px);height:26px;min-height:0;padding:0 10px;border:0;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text)!important;font-size:12px;font-weight:500;opacity:0;transform:scale(.9);transform-origin:bottom right;transition:opacity var(--org-fast),transform var(--org-base) var(--org-ease-out)}
.org-social-parse-act:hover{background:rgb(0 0 0 / 65%)}
.org-social-card:hover .org-social-parse-act,.org-social-parse-act:focus-visible{opacity:1;transform:none}
/* A download on the card takes the cover's foot. Its line reaches the foot's edges, so the foot cuts it to its corners. */
.org-dl-foot{position:absolute;position-anchor:--org-cover;left:calc(anchor(left) + 8px);right:calc(anchor(right) + 8px);bottom:calc(anchor(bottom) + 8px);display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;height:36px;padding:0 4px 3px 10px;overflow:hidden;border-radius:var(--org-radius-sm);background:rgb(0 0 0 / 62%);color:var(--org-media-text);font-size:12px;font-weight:500;font-variant-numeric:tabular-nums;animation:org-parse-chip var(--org-pop-in) both}
.org-dl-foot>span{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.org-dl-foot button{display:grid;place-items:center;min-width:28px;height:28px;padding:0;border:0;border-radius:6px;background:none;color:inherit}
.org-dl-foot button:hover{background:rgb(255 255 255 / 16%)}
.org-social .org-dl-foot-go{padding:0 8px;font-size:12px;font-weight:500}
.org-dl-foot[data-bad]{padding-bottom:0}
.org-dl-foot .org-dl-line{position:absolute;inset:auto 0 0;border-radius:0;background:rgb(255 255 255 / 20%)}
.org-dl-foot .org-dl-line b{border-radius:0}
.org-social-card[data-busy] .org-social-card-open:hover .org-social-cover{transform:none}
.org-social-cover .org-social-hover-author{max-width:calc(100% - 72px)}
.org-social-parse-act.org-dl-act-icon{display:grid;place-items:center;width:26px;padding:0;border-radius:50%}
.org-social-parsed{position:absolute;left:8px;top:8px;display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text);font-size:11px;font-weight:500}

/* The corner beside 对话 (floatSlot): the launcher's height, bottom edge and material, read from --dshp-float-*. */
.dshp-content.org-dock{position:relative;display:flex;align-items:center;gap:8px;width:auto;height:auto;min-width:0;container-type:normal;--org-dock-h:var(--dshp-float-height,36px);--org-dock-surface:var(--dshp-float-surface,var(--org-panel));--org-dock-filter:var(--dshp-float-filter,none);--org-dock-line:var(--dshp-float-line,var(--org-border));--org-dock-shadow:var(--dshp-float-shadow,var(--org-shadow-menu))}
.org-dock-float{height:var(--org-dock-h);min-height:0;border:1px solid var(--org-dock-line);border-radius:999px;background:var(--org-dock-surface);-webkit-backdrop-filter:var(--org-dock-filter);backdrop-filter:var(--org-dock-filter);box-shadow:var(--org-dock-shadow);color:var(--org-text)}
.org-dock-fly{position:fixed;left:0;top:0;z-index:var(--org-layer-float);width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--org-text);pointer-events:none;offset-rotate:0deg;animation:org-dock-fly 560ms cubic-bezier(.5,0,.3,1) forwards}
@keyframes org-dock-fly{to{offset-distance:100%;transform:scale(.6)}}
.org-dock-go{flex:none;height:calc(var(--org-dock-h) - 10px);min-height:0;padding:0 12px;border:0;border-radius:999px;background:var(--org-primary-fill);color:var(--org-on-primary)!important;font-size:12px;font-weight:500;cursor:pointer}
.org-dock-go:hover{background:var(--org-primary-hover)}
.org-dock-pill{display:flex;align-items:center;gap:8px;padding:0 14px 0 10px;corner-shape:round;font-size:13px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap;transform-origin:right center;animation:org-dock-pop var(--org-pop-in)}
.org-dock-pill:is(button){cursor:pointer}
.org-dock-pill:is(button):is(:hover,[aria-expanded=true]){background:color-mix(in srgb,var(--org-text) 6%,var(--org-dock-surface))}
.org-dock-pill[data-idle]{justify-content:center;width:var(--org-dock-h);padding:0}
.org-dock-pill[data-news]{max-width:400px;padding:0 4px;color:var(--org-text-secondary);font-weight:400}
.org-dock-pill[data-news]>.org-parse-thumb{flex:none;width:28px;height:28px;border-radius:50%}
.org-dock-pill[data-news]>span:not(.org-parse-thumb){overflow:hidden;text-overflow:ellipsis}
.org-dock-pill[data-news] b{color:var(--org-text);font-weight:500}
.org-dock-ring{rotate:-90deg}
.org-dock-ring circle{fill:none;stroke:color-mix(in srgb,currentColor 16%,transparent);stroke-width:2.5}
.org-dock-ring circle+circle{stroke:currentColor;stroke-linecap:round;transition:stroke-dashoffset 900ms linear}
.org-dock-bad{width:8px;height:8px;margin-left:4px;border-radius:50%;background:var(--org-danger)}
@keyframes org-dock-pop{from{opacity:0;transform:scale(.9)}}
.org-dock-window{position:absolute;right:0;bottom:calc(100% + 8px);width:380px;max-width:calc(100vw - 32px);padding:6px;border:1px solid var(--org-dock-line);border-radius:var(--org-radius-surface);background:var(--org-dock-surface);-webkit-backdrop-filter:var(--org-dock-filter);backdrop-filter:var(--org-dock-filter);box-shadow:var(--org-dock-shadow);color:var(--org-text);transform-origin:right bottom;opacity:0;transform:scale(.95);pointer-events:none;transition:opacity 130ms var(--org-ease-in),transform 130ms var(--org-ease-in)}
.org-dock-window[data-open]{opacity:1;transform:none;pointer-events:auto;transition:opacity 200ms var(--org-ease-out),transform var(--org-pop-in)}
.org-dock-window::after{content:'';position:absolute;left:0;right:0;top:100%;height:8px}
.org-dock-head{display:flex;align-items:center;justify-content:space-between;height:36px;padding:0 4px 0 10px}
.org-dock-head b{font-size:13px;font-weight:600}
.org-dock-all{height:28px;min-height:0;padding:0 8px;border:0;border-radius:var(--org-radius-sm);background:transparent;color:var(--org-text-secondary)!important;font-size:12px;font-weight:500;cursor:pointer}
.org-dock-all:hover{background:var(--org-hover);color:var(--org-text)!important}
.org-dock-rows{position:relative;display:flex;flex-direction:column;gap:4px;max-height:min(360px,60vh);overflow:auto;scrollbar-width:none}
.org-dock-row{position:relative;z-index:1;display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:10px;min-height:52px;padding:0 8px;border-radius:10px}
.org-dock-row .org-parse-thumb.org-dock-thumb{width:36px;height:36px;border-radius:8px}
.org-dock-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.org-dock-title{overflow:hidden;font-size:13px;font-weight:500;white-space:nowrap;text-overflow:ellipsis}
.org-dock-sub{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden;color:var(--org-text-secondary);font-size:12px;white-space:nowrap}
.org-dock-sub span{overflow:hidden;text-overflow:ellipsis}
.org-dock-text .org-dl-line{margin-top:6px}
.org-dock-end .org-social-icon{width:28px;height:28px}
.org-dock-end{display:flex;align-items:center;gap:4px;color:var(--org-text-secondary);font-size:12px;font-variant-numeric:tabular-nums}
.org-dock-act{height:28px;min-height:0;padding:0 10px;border:0;border-radius:var(--org-radius-sm);background:color-mix(in srgb,var(--org-text) 8%,transparent);color:var(--org-text)!important;font-size:12px;font-weight:500;cursor:pointer}
.org-dock-act:hover{background:color-mix(in srgb,var(--org-text) 14%,transparent)}
.org-dock-act[aria-disabled]{opacity:.45;cursor:default}

@container page (max-width:640px){.org-dl-top{padding:12px 12px 8px}.org-parse-hero{padding:20px 12px 72px}.org-parse-end time{display:none}}
@media(prefers-reduced-motion:reduce){.org-dl-line b,.org-dock-ring circle{transition:none}.org-dock-pill,.org-dl-foot,.org-parse-thumb[data-loading]{animation:none}.org-dock-window,.org-dock-window[data-open]{transform:none;transition:opacity 120ms}}
`
