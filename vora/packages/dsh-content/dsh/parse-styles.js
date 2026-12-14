// 内容解析 (the parse view and the parse act on 素材 cards). Colours come from the page's --org-* tokens (styles.js),
// which follow the Vora theme in both modes.
export const PARSE_CSS = `
.dshp-content,.org-social-menu,.org-social-tooltip{--org-warning:var(--vora-warning,light-dark(#ab6400,#ffca16));--org-warning-soft:var(--vora-warning-soft,light-dark(#fff7c2,#302008));--org-danger-soft:var(--vora-error-soft,light-dark(#feebec,#3b1219));--org-glow:var(--vora-glow,light-dark(#5d76ad,#c9d5f4));--org-pop-in:var(--vora-pop-in,200ms cubic-bezier(0.25,1,0.5,1));--org-pop-out:var(--vora-pop-out,130ms cubic-bezier(0.4,0,1,1))}
.org-social-panel{position:relative}
.org-parse-mark{flex:none;display:block;border-radius:4px;object-fit:cover}
.org-parse-tip{display:flex;align-items:center;gap:6px}
.org-parse-tip kbd{display:inline-grid;place-items:center;min-width:16px;height:16px;padding:0 4px;border-radius:4px;background:rgb(128 128 128 / 30%);font:500 10px/1 inherit}
.org-parse-badge{position:absolute;top:1px;right:1px;min-width:14px;height:14px;padding:0 3px;border-radius:999px;background:var(--org-text);color:var(--vora-canvas,var(--org-panel));font-size:10px;font-weight:600;line-height:14px;text-align:center}
.org-social-icon[aria-pressed=true]{background:var(--org-selected);color:var(--org-text)}
.org-parse-menu-head{padding:6px 10px 2px;color:var(--org-text-tertiary);font-size:12px}
.org-parse-check{display:inline-grid;width:14px;color:var(--org-text)}
.org-parse-menu .org-social-menu-item>svg{flex:none;color:var(--org-text-secondary)}

/* 粘贴框: one bordered field with the found platforms and the parse button inside it. */
.org-parse{position:relative}
.org-parse-col{width:min(880px,100%);margin:0 auto;padding:8px 0 96px}
.org-parse-paste{position:relative;display:flex;align-items:center;gap:8px;min-height:48px;padding:6px 6px 6px 14px;border:1px solid var(--org-border-control);border-radius:var(--vora-radius-composer,16px);background:var(--org-panel);transition:border-color var(--org-fast)}
.org-parse-paste:focus-within{border-color:var(--org-text-secondary)}
.org-parse-paste[data-invalid]{border-color:var(--org-danger)}
.org-parse-paste[data-big]{min-height:56px}
.org-parse-paste textarea{flex:1;min-width:0;height:22px;max-height:120px;padding:0;border:0;outline:0;resize:none;background:transparent;color:inherit;font:inherit;font-size:14px;line-height:22px}
.org-parse-paste textarea::placeholder{color:var(--org-text-tertiary)}
.org-parse-chips{flex:none;display:flex;gap:4px}
.org-parse-chip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px 0 5px;border-radius:999px;background:var(--org-panel-soft);font-size:12px;font-weight:500;white-space:nowrap;animation:org-parse-chip var(--org-pop-in) both}
@keyframes org-parse-chip{from{opacity:0;transform:scale(.9)}}
.org-parse-go{flex:none;height:36px;padding:0 14px 0 16px}
.org-parse-go kbd,.org-parse-modebar kbd{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:4px;background:rgb(128 128 128 / 22%);font:500 11px/1 inherit}
/* A field-level problem is a bubble off the field's top-right edge (U-108): the field keeps its size. */
.org-parse-field-error{position:absolute;right:12px;bottom:calc(100% + 8px);z-index:3;max-width:min(420px,90%);padding:6px 10px;border-radius:var(--org-radius-sm);background:var(--org-tooltip);color:var(--org-on-tooltip);font-size:12px;font-weight:500;transform-origin:bottom right;animation:org-parse-chip var(--org-pop-in) both}
.org-parse-field-error::after{content:'';position:absolute;right:24px;bottom:-4px;width:8px;height:8px;background:inherit;transform:rotate(45deg)}
.org-parse-hero{min-height:100%;display:grid;place-items:center;padding:24px}
.org-parse-hero-inner{width:min(640px,100%);display:grid;gap:14px;transform:translateY(-24px)}
.org-parse-hero h2{margin:0 0 4px;font-size:20px;font-weight:600}
.org-parse-platforms{display:flex;flex-wrap:wrap;gap:6px 14px;color:var(--org-text-secondary);font-size:12px}
.org-parse-platforms span{display:inline-flex;align-items:center;gap:6px}

/* 记录列表 */
.org-parse-day{margin:0;padding:24px 12px 6px;color:var(--org-text-secondary);font-size:12px;font-weight:500}
.org-parse-list{position:relative;display:flex;flex-direction:column;gap:4px}
.org-parse-hl{position:absolute;left:0;right:0;top:0;border-radius:12px;background:var(--org-hover);opacity:0;pointer-events:none;transition:transform var(--vora-motion-highlight,180ms cubic-bezier(0.16,1,0.3,1)),height var(--vora-motion-highlight,180ms cubic-bezier(0.16,1,0.3,1)),opacity 120ms}
.org-parse-row{position:relative;z-index:1;display:grid;grid-template-columns:56px minmax(0,1fr) auto;align-items:center;gap:4px 14px;min-height:72px;padding:8px 12px;border-radius:12px;outline:none;cursor:default}
.org-parse-row[aria-expanded]{cursor:pointer}
.org-parse-row[aria-expanded=true]{background:var(--org-selected)}
.org-parse-row[data-state=parsing],.org-parse-row[data-state=saving]{box-shadow:inset 0 0 0 1px var(--vora-edge-float,var(--org-border-control))}
.org-parse-thumb{position:relative;display:block;width:56px;height:56px;overflow:hidden;border-radius:8px;background:var(--org-panel-soft)}
.org-parse-thumb img{display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity var(--org-fast)}
.org-parse-thumb img[data-shown]{opacity:1}
.org-parse-thumb[data-loading]{animation:org-parse-breathe 1.4s ease-in-out infinite}
@keyframes org-parse-breathe{50%{opacity:.55}}
.org-parse-kind{position:absolute;right:3px;bottom:3px;width:18px;height:18px;display:grid;place-items:center;border-radius:50%;background:var(--org-media-overlay);color:var(--org-media-text)}
.org-parse-text{min-width:0}
.org-parse-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:500}
.org-parse-meta{display:flex;align-items:center;gap:6px;min-width:0;margin-top:3px;color:var(--org-text-secondary);font-size:12px;white-space:nowrap}
.org-parse-author{min-width:0;overflow:hidden;text-overflow:ellipsis}
.org-parse-end{display:flex;align-items:center;gap:12px;color:var(--org-text-secondary);font-size:12px;white-space:nowrap}
.org-parse-end time{min-width:36px;text-align:right;font-variant-numeric:tabular-nums}
.org-parse-count,.org-parse-flag{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums}
.org-parse-flag[data-tone=error]{color:var(--org-danger)}
.org-parse-flag[data-tone=warning]{color:var(--org-warning)}
.org-parse-end .org-social-quiet{display:inline-flex;align-items:center;gap:4px;height:28px}
.org-parse-more{width:28px;height:28px;min-height:0;opacity:0;transition:opacity var(--org-fast)}
.org-parse-row:hover .org-parse-more,.org-parse-row[aria-expanded=true] .org-parse-more,.org-parse-more[data-state=open]{opacity:1}
.org-parse-problem{grid-column:2 / -1;display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;padding:6px 6px 6px 12px;border-radius:10px;background:var(--org-danger-soft);cursor:default}
.org-parse-problem[data-tone=warning]{background:var(--org-warning-soft)}
.org-parse-problem p{flex:1;min-width:200px;margin:0;font-size:12.5px;line-height:1.5}
.org-parse-stages{display:flex;gap:6px;max-width:360px;margin-top:7px}
.org-parse-stages div{flex:1}
.org-parse-stages i{position:relative;display:block;height:3px;overflow:hidden;border-radius:2px;background:var(--org-border-control)}
.org-parse-stages i::after{content:'';position:absolute;inset:0;background:var(--org-glow);transform:scaleX(0);transform-origin:left;transition:transform 600ms var(--org-ease-out)}
.org-parse-stages [data-step=done] i::after{transform:scaleX(1)}
.org-parse-stages [data-step=current] i::after{transform:scaleX(.9);transition-duration:2400ms;transition-timing-function:cubic-bezier(.1,.6,.3,1)}
.org-parse-stages span{display:block;margin-top:3px;color:var(--org-text-tertiary);font-size:11px}
.org-parse-stages [data-step=current] span{color:var(--org-text);font-weight:500}
.org-parse-stages [data-step=done] span{color:var(--org-text-secondary)}
/* The working row's light runs at an even pace along its edge; reduced motion leaves a still, faint edge. */
.org-parse-orbit{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.org-parse-orbit rect{fill:none;stroke:var(--org-glow);stroke-width:1.5;stroke-linecap:butt;animation:org-parse-orbit 2.6s linear infinite}
/* Offsets are lengths: a unitless calc() of custom properties does not interpolate, and the light would stand still. */
@keyframes org-parse-orbit{from{stroke-dashoffset:calc(var(--lead) * 1px)}to{stroke-dashoffset:calc((var(--lead) - var(--perimeter)) * 1px)}}
.org-parse-list[data-selecting] .org-parse-row{cursor:pointer;padding-left:40px;grid-template-columns:56px minmax(0,1fr) auto}
.org-parse-rowcheck{position:absolute;left:12px;top:50%;width:18px;height:18px;margin-top:-9px;display:grid;place-items:center;border:1.5px solid var(--org-border-control);border-radius:4px;color:transparent}
.org-parse-row[aria-checked=true] .org-parse-rowcheck{border-color:var(--org-text);background:var(--org-text);color:var(--vora-canvas,var(--org-panel))}

/* 原位展开 */
.org-parse-detail{position:relative;margin:2px 0 8px 82px;padding:16px 18px;border:1px solid var(--org-border-control);border-radius:16px;animation:org-parse-open 260ms var(--org-ease-out) both}
@keyframes org-parse-open{from{opacity:0;transform:translateY(-6px)}}
.org-parse-body{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.6}
.org-parse-body[data-clamp]{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
/* The copy button sits beside the text, centred on its first line (22.4px line, 28px button), never on a row of its own. */
.org-parse-prose{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:8px;align-items:start}
.org-parse-prose .org-parse-square{margin-top:-3px}
.org-parse-expand{grid-column:1;justify-self:start;margin-top:4px}
.org-parse-square{width:28px;height:28px;min-height:0;border-radius:var(--org-radius-sm)}
.org-parse-detail>:first-child{margin-top:0}
.org-parse-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.org-parse-tag{display:inline-flex;align-items:center;height:22px;padding:0 9px;border:1px solid var(--org-border-control);border-radius:999px;color:var(--org-text-secondary);font-size:12px;font-weight:500}
.org-parse-facts{display:flex;flex-wrap:wrap;gap:4px 20px;margin:12px 0 0;color:var(--org-text-tertiary);font-size:12px}
.org-parse-facts div{display:flex;gap:6px}
.org-parse-facts dd{margin:0;color:var(--org-text-secondary);font-weight:500;font-variant-numeric:tabular-nums}
.org-parse-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(calc(160px * min(var(--org-cell-ratio,0.75),1.2)),1fr));gap:8px;margin-top:14px}
.org-parse-cell{position:relative;display:block;padding:0;border:0;border-radius:10px;background:transparent;cursor:zoom-in!important}
.org-parse-grid[data-picking] .org-parse-cell{cursor:pointer!important}
.org-parse-cell .org-parse-thumb{width:100%;height:auto;aspect-ratio:var(--org-cell-ratio,0.75);border-radius:10px}
.org-parse-cell .org-parse-thumb img{transition:opacity var(--org-fast),transform 400ms var(--org-ease-out)}
.org-parse-cell:hover .org-parse-thumb img{transform:scale(1.03)}
.org-parse-corner{position:absolute;top:6px;left:6px;right:6px;display:flex;gap:4px;justify-content:flex-end}
.org-parse-pill{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text);font-size:11px;font-weight:500}
.org-parse-unsaved{position:absolute;inset:0;display:grid;place-items:center;background:rgb(0 0 0 / 35%);color:transparent}
.org-parse-unsaved::after{content:'!';width:22px;height:22px;display:grid;place-items:center;border-radius:50%;background:var(--org-warning);color:#111;font-size:12px;font-weight:700}
.org-parse-cellcheck{position:absolute;top:6px;left:6px;width:20px;height:20px;display:grid;place-items:center;border:1.5px solid rgb(255 255 255 / 85%);border-radius:50%;background:rgb(0 0 0 / 25%);color:transparent}
.org-parse-cell[aria-checked=true] .org-parse-cellcheck{border-color:#fff;background:#fff;color:#111}
.org-parse-cell[aria-checked=true] .org-parse-thumb{box-shadow:inset 0 0 0 2px var(--org-text)}
.org-parse-actions{display:flex;align-items:center;gap:8px;margin-top:14px}

/* 页面级模式条 (U-053): top centre, solid inverted fill. */
.org-parse-modeslot{display:flex;align-items:center;justify-content:center;min-height:50px}
.org-parse-modebar{display:flex;align-items:center;gap:8px;height:40px;padding:0 6px 0 16px;border-radius:999px;background:var(--org-primary-fill);color:var(--org-on-primary);box-shadow:var(--org-shadow-menu);white-space:nowrap;transform-origin:center;animation:org-parse-modebar var(--org-pop-in) both}
@keyframes org-parse-modebar{from{opacity:0;transform:scale(.9)}}
.org-parse-modebar b{font-size:13px;font-weight:600}
.org-parse-modebar>span{font-size:12px;opacity:.7;font-variant-numeric:tabular-nums}
.org-parse-modebar button{display:inline-flex;align-items:center;gap:6px;height:28px;min-height:0;padding:0 10px;border:0;border-radius:999px;background:transparent;color:inherit!important;font-size:12px;font-weight:500}
.org-parse-modebar button:hover{background:rgb(128 128 128 / 18%)}
.org-parse-modebar button[aria-disabled=true]{opacity:.45;cursor:default}
.org-parse-modebar .org-parse-modedanger{color:var(--vora-error,#e5484d)!important}
.org-parse-modebar .org-parse-modego{background:var(--org-on-primary);color:var(--org-primary-fill)!important}
.org-parse-modebar .org-parse-modego:hover{background:var(--org-on-primary);opacity:.9}
.org-parse-toast{position:absolute;left:50%;bottom:18px;z-index:5;display:flex;align-items:center;gap:12px;max-width:calc(100% - 32px);height:40px;padding:0 6px 0 16px;border-radius:16px;background:var(--org-float-surface);-webkit-backdrop-filter:var(--org-float-filter);backdrop-filter:var(--org-float-filter);box-shadow:var(--org-shadow-menu);font-size:13px;white-space:nowrap;transform:translateX(-50%);transform-origin:bottom center;animation:org-parse-toast var(--org-pop-in) both}
.org-parse-toast span{overflow:hidden;text-overflow:ellipsis}
@keyframes org-parse-toast{from{opacity:0;transform:translateX(-50%) scale(.9)}}

/* 查看器 (the material reader's frame) */
.org-parse-stage{background:var(--org-media-bg)}
.org-parse-stage-image{display:block;max-width:100%;max-height:100%;object-fit:contain}
.org-parse-stage .org-social-gallery-arrow{opacity:0;transition:opacity var(--org-fast)}
.org-parse-stage:hover .org-social-gallery-arrow{opacity:1}
.org-parse-position{position:absolute;left:50%;top:12px;padding:2px 8px;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text);font-size:12px;font-variant-numeric:tabular-nums;transform:translateX(-50%)}
.org-parse-live{position:absolute;left:12px;top:12px;height:28px;min-height:0;padding:0 12px;border:0;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text)!important;font-size:12px;font-weight:500;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.org-parse-live:hover{background:rgb(0 0 0 / 65%)}
.org-parse-variant{display:inline-flex;align-items:center;gap:4px;height:28px;margin-right:-8px;padding:0 8px;border:0;border-radius:var(--org-radius-sm);background:transparent;font:inherit;font-size:13px}
.org-parse-variant:hover,.org-parse-variant[data-state=open]{background:var(--org-hover)}
.org-parse-readerfoot{flex:none;display:flex;gap:8px;padding:12px 20px 16px;border-top:1px solid var(--org-border)}

/* 素材卡片联动: the act sits on the cover's bottom-right corner, outside the card's own button. Overlays repeated on every
   card or row stay unblurred: each backdrop-filter is a compositor layer reading back the wallpaper, and dozens of them
   make the whole window drop tiles and flicker. */
.org-social-card{position:relative;anchor-scope:--org-cover}
.org-social-cover{anchor-name:--org-cover}
.org-social-parse-act{position:absolute;position-anchor:--org-cover;right:calc(anchor(right) + 8px);bottom:calc(anchor(bottom) + 8px);height:26px;min-height:0;padding:0 10px;border:0;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text)!important;font-size:12px;font-weight:500;opacity:0;transform:scale(.9);transform-origin:bottom right;transition:opacity var(--org-fast),transform var(--org-base) var(--org-ease-out)}
.org-social-parse-act:hover{background:rgb(0 0 0 / 65%)}
.org-social-card:hover .org-social-parse-act,.org-social-parse-act:focus-visible{opacity:1;transform:none}
.org-social-parsed{position:absolute;left:8px;top:8px;display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text);font-size:11px;font-weight:500}
/* While the card is being parsed its progress owns the cover's foot, where the hover author would sit. */
.org-social-cover[data-parsing] .org-social-hover-author{visibility:hidden}
.org-social-parsing{position:absolute;left:0;right:0;bottom:0;padding:18px 10px 8px;background:linear-gradient(transparent,rgb(0 0 0 / 55%));color:var(--org-media-text);font-size:11px;font-weight:500;text-align:left}
.org-social-parsing i{position:relative;display:block;height:3px;margin-top:4px;overflow:hidden;border-radius:2px;background:rgb(255 255 255 / 25%)}
.org-social-parsing i::after{content:'';position:absolute;inset:0;background:var(--org-media-text);transform:scaleX(.35);transform-origin:left;transition:transform 2400ms cubic-bezier(.1,.6,.3,1)}
.org-social-parsing i[data-state=saving]::after{transform:scaleX(.9)}

@container page (max-width:640px){.org-parse-col{padding-top:4px}.org-parse-count{display:none}.org-parse-detail{margin-left:0}.org-parse-chips{display:none}}
@media(prefers-reduced-motion:reduce){.org-parse-orbit rect{animation:none;stroke-dasharray:none!important;opacity:.4!important}.org-parse-thumb[data-loading]{animation:none}}
`
