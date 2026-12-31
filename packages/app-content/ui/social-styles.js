export const SOCIAL_CSS = `
.org-social{position:relative;height:100%;min-height:0;min-width:0;display:flex;flex-direction:column;outline:none;container-type:inline-size;container-name:page}
.org-social button,.org-social-dialog button,.org-social-menu button{font:inherit;color:inherit;cursor:pointer}
.org-social:focus,.org-social :focus,.org-social:focus-visible,.org-social :focus-visible,.org-social-dialog:focus,.org-social-dialog :focus,.org-social-dialog:focus-visible,.org-social-dialog :focus-visible,.org-social-menu :focus,.org-social-menu :focus-visible{outline:none}

.org-social-top{--org-top-gutter:20px;gap:12px;padding-inline:max(var(--org-top-gutter),var(--dsh-frame-leading-clearance,0px)) var(--org-top-gutter);container-type:inline-size;container-name:bar;position:relative;z-index:2}
.org-social-top :is(.org-social-crumb,.org-social-search,.org-social-segment){height:var(--vora-band-control,28px)}
.org-social-top .org-social-icon{width:var(--vora-band-control,28px);height:var(--vora-band-control,28px)}
.org-social-top .org-social-search>.org-social-icon{width:calc(var(--vora-band-control,28px) - 2px);height:calc(var(--vora-band-control,28px) - 2px)}
.org-social-views{margin-inline-start:8px;overflow:clip}
.org-social-top .org-social-views>[data-pending]:not([data-state=checked]){color:var(--org-text-tertiary)}
.org-social-panel{flex:1;display:flex;flex-direction:column;min-height:0;min-width:0}
.org-social-crumbs{display:flex;align-items:center;gap:4px;min-width:0;overflow-x:auto;scrollbar-width:none;padding:4px;margin:-4px}
.org-social-crumbs::-webkit-scrollbar{display:none}
/* When the bar is too narrow, only the crumbs give way: they scroll sideways, never wrap or run under the tools, and
   the side that is cut off fades. */
.org-social-crumbs[data-clip=end]{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(to right,#000 calc(100% - 32px),transparent)}
.org-social-crumbs[data-clip=start]{-webkit-mask-image:linear-gradient(to right,transparent,#000 32px);mask-image:linear-gradient(to right,transparent,#000 32px)}
.org-social-crumbs[data-clip=both]{-webkit-mask-image:linear-gradient(to right,transparent,#000 32px,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(to right,transparent,#000 32px,#000 calc(100% - 32px),transparent)}
.org-social-slash{font-size:18px;color:var(--org-border-control);padding:0 2px;flex:none}
.org-social-crumb{position:relative;display:inline-flex;align-items:center;gap:6px;min-width:0;height:32px;padding:0 8px 0 12px;border:1px solid transparent;border-radius:var(--org-radius-pill);background:transparent;white-space:nowrap;transition:background-color var(--org-instant),border-color var(--org-instant)}
.org-social-crumb:hover,.org-social-crumb[data-state=open]{background:var(--org-hover);border-color:var(--org-border-control)}
.org-social-crumb[aria-disabled=true]{cursor:default;background:transparent;border-color:transparent}
.org-social-crumb svg{flex:none;color:var(--org-text-secondary);transition:transform var(--org-base) var(--org-ease-move)}
.org-social-crumb[data-state=open] svg{transform:rotate(180deg)}
.org-social-platform-crumb{flex:none}
.org-social-crumb-name{min-width:0;max-width:240px;overflow:hidden;text-overflow:ellipsis;font-size:14px;font-weight:600}
.org-social-grow{flex:1;min-width:0}
.org-social-icon{position:relative;flex:none;display:inline-grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--org-text-secondary);transition:background-color var(--org-instant),color var(--org-instant)}
.org-social-icon:hover,.org-social-icon[data-state=open]{background:var(--org-hover);color:var(--org-text)}
.org-social-icon[aria-disabled=true]{opacity:.4;cursor:default}
.org-social-dot{position:absolute;right:5px;top:5px;width:8px;height:8px;border-radius:50%;background:var(--org-danger);box-shadow:0 0 0 2px var(--vora-canvas,var(--org-panel))}
.org-social-tooltip{z-index:var(--org-layer-float);display:flex;align-items:center;gap:6px;max-width:320px;padding:6px 10px;border-radius:var(--org-radius-sm);background:var(--org-tooltip);color:var(--org-on-tooltip);font-size:12px;font-weight:500;line-height:18px;box-shadow:0 6px 16px -4px rgb(0 0 0 / 35%),0 1px 3px rgb(0 0 0 / 20%);transform-origin:var(--radix-tooltip-content-transform-origin);animation:org-tip-in 150ms var(--org-ease-out)}
.org-social-tooltip kbd{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:4px;background:rgb(128 128 128 / 30%);font:500 11px/1 inherit}
.org-social-tooltip-arrow{fill:var(--org-tooltip)}
@keyframes org-tip-in{from{opacity:0;transform:scale(.9);filter:blur(4px)}}

.org-social-search{flex:none;display:inline-flex;align-items:center;height:32px;min-width:0;border:1px solid transparent;border-radius:var(--org-radius-pill);transition:border-color var(--org-fast),background-color var(--org-fast)}
.org-social-search[data-open=true]{border-color:var(--org-border-control);background:var(--org-panel)}
.org-social-search>.org-social-icon{width:30px;height:30px}
.org-social-search input{width:0;min-width:0;padding:0;border:0;outline:0;background:transparent;color:inherit;font:inherit;opacity:0;transition:width var(--org-base) var(--org-ease-move),opacity var(--org-fast)}
.org-social-search[data-open=true] input{width:200px;opacity:1}
.org-social-search[data-open=false] .org-social-search-trigger{display:inline-flex;align-items:center;width:auto;gap:6px;padding:0 4px 0 6px;border-radius:var(--org-radius-pill)}
.org-social-search-trigger .org-social-search-key{margin:0}
.org-social-search input::placeholder{color:var(--org-text-tertiary)}
.org-social-search input::-webkit-search-cancel-button{display:none}
.org-social-search .org-social-search-clear{width:24px;height:24px;margin-right:3px}
.org-social-search-key{flex:none;display:inline-grid;place-items:center;height:20px;min-width:20px;margin-right:6px;padding:0 6px;border:1px solid var(--org-border-control);border-radius:var(--org-radius-pill);color:var(--org-text-tertiary);font:500 11px/1 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif);white-space:nowrap}

/* Segmented control (DESIGN.md §6.4): ink 6% track, the selected block another ink 10% with no edge or shadow. */
.org-social-segment{position:relative;display:flex;height:32px;padding:2px;border-radius:var(--org-radius-control);background:var(--org-segment-track)}
.org-social-segment[data-size=sm]{height:28px}
.org-social-segment-thumb{position:absolute;top:2px;bottom:2px;left:2px;width:calc((100% - 4px) / var(--segment-count));border-radius:var(--org-radius-sm);background:color-mix(in srgb,var(--org-text) 10%,transparent);transform:translateX(calc(var(--segment-index) * 100%));transition:transform var(--org-base) var(--org-ease-move)}
.org-social-segment-item{position:relative;z-index:1;flex:1;min-width:0;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;border:0;border-radius:var(--org-radius-sm);background:transparent;color:var(--org-text-secondary)!important;font-size:13px;font-weight:500;white-space:nowrap}
.org-social-segment[data-size=sm] .org-social-segment-item{font-size:12px;padding:0 8px}
.org-social-segment-item[data-state=checked]{color:var(--org-text)!important}
.org-social-segment-item[data-disabled]{cursor:default;opacity:.4}
.org-social-segment-item[data-pending]:not([data-state=checked]){color:var(--org-text-tertiary)}
.org-social-crumbs .org-social-segment{margin-left:8px;flex:none}

.org-social-strip{flex:none;display:flex;align-items:center;gap:8px;height:52px;padding:0 20px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--org-border);-webkit-mask-image:linear-gradient(to right,transparent,#000 20px,#000 calc(100% - 48px),transparent);mask-image:linear-gradient(to right,transparent,#000 20px,#000 calc(100% - 48px),transparent)}
.org-social-strip::-webkit-scrollbar{display:none}
.org-social-chip{position:relative;flex:none;display:inline-flex;align-items:center;gap:6px;max-width:220px;height:32px;padding:0 12px;border:1px solid var(--org-border-control);border-radius:var(--org-radius-pill);background:transparent;white-space:nowrap;font-size:13px;font-weight:500;transition:background-color var(--org-instant),border-color var(--org-instant)}
.org-social-chip:hover:not([data-disabled],[data-state=active]){background:var(--org-hover)}
.org-social-chip[data-disabled]{cursor:default;opacity:.4}
.org-social-chip[data-state=active]{background:var(--org-selected);color:var(--org-text);font-weight:500}
.org-social-chip-name{min-width:0;overflow:hidden;text-overflow:ellipsis}
.org-social-chip-count{font-size:11px;font-weight:400;color:var(--org-text-tertiary);font-variant-numeric:tabular-nums}
.org-social-chip-error{color:var(--org-danger)}

.org-social-main{flex:1;min-height:0;min-width:0;overflow:auto;overflow-anchor:auto;scrollbar-gutter:stable;padding:20px 24px 40px}
.org-social-grid{display:grid;grid-template-columns:repeat(var(--org-columns,2),minmax(0,1fr));gap:20px 16px;align-items:start}
.org-social-card{min-width:0}
.org-social-card-open{display:block;width:100%;padding:0;border:0;border-radius:var(--org-radius-surface);background:transparent;text-align:left}
.org-social-cover{position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:3 / 4;overflow:hidden;border-radius:var(--org-radius-surface);background:var(--org-panel-soft);transition:transform var(--org-base) var(--org-ease-move),box-shadow var(--org-base) var(--org-ease-move)}
.org-social-cover img{display:block;width:100%;height:100%;object-fit:cover}
.org-social-cover-missing{font-size:12px;color:var(--org-text-tertiary)}
.org-social-kind{position:absolute;top:8px;right:8px;display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:var(--org-radius-pill);background:var(--org-media-overlay);color:var(--org-media-text);font-size:11px;font-weight:500;font-variant-numeric:tabular-nums}
.org-social-hover-author{position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);display:flex;align-items:center;gap:6px;height:24px;padding:0 10px 0 2px;border-radius:var(--org-radius-pill);background:var(--org-media-overlay);color:var(--org-media-text);font-size:12px;opacity:0;transform:translateY(4px);transition:opacity var(--org-fast),transform var(--org-base) var(--org-ease-out)}
.org-social-hover-author>span:last-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.org-social-hover-author img,.org-social-avatar{width:20px;height:20px;flex:none;border-radius:50%;object-fit:cover}
.org-social-avatar{display:grid;place-items:center;background:rgb(255 255 255 / 22%);font-size:11px;font-weight:600}
.org-social-card-open:hover .org-social-cover{transform:translateY(-2px);box-shadow:0 6px 18px rgb(0 0 0 / 18%)}
.org-social-card-open:hover .org-social-hover-author{opacity:1;transform:none}
.org-social-card-open[aria-current=true]{background:var(--org-panel-soft)}
.org-social-card-title{display:block;margin:8px 2px 0;font-size:14px;font-weight:500;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.org-social-skeleton{display:flex;flex-direction:column;gap:8px}
.org-social-skeleton::before{content:'';aspect-ratio:3 / 4;border-radius:var(--org-radius-surface);background:var(--org-skeleton)}
/* The title line keeps the card's own height (8px gap + 21px line), so the loaded grid lands where the skeleton was. */
.org-social-skeleton::after{content:'';width:70%;height:14px;margin:4px 2px 3px;border-radius:4px;background:var(--org-skeleton)}

.org-social-whole{min-height:100%;display:grid;place-items:center;padding:24px}
.org-social-whole-inner{max-width:480px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}
.org-social-whole h2{margin:0;font-size:16px;font-weight:600;line-height:1.35}
.org-social-whole p{margin:0;color:var(--org-text-secondary);overflow-wrap:anywhere}
.org-social-whole .org-social-button{margin-top:4px}
/* 免责说明: one quiet line with its question mark at the end of the words. */
.org-terms{margin:0;color:var(--org-text-secondary);font-size:12px;line-height:20px;text-align:center;text-wrap:pretty}
.org-terms .vora-help{margin:-2px 0 -2px 2px;vertical-align:middle}
.org-social-button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:var(--org-button-height);padding:0 24px;border:1px solid var(--org-border-control);border-radius:var(--org-radius-pill);background:transparent;font-size:13px;font-weight:500;white-space:nowrap;transition:background-color var(--org-instant)}
.org-social-button:hover:not([aria-disabled=true]){background:var(--org-hover)}
.org-social-button[aria-disabled=true]{opacity:.4;cursor:default}
.org-social-primary{border-color:transparent;background:var(--org-primary-fill);color:var(--org-on-primary)!important}
.org-social-primary:hover:not([aria-disabled=true]){background:var(--org-primary-hover)}
.org-social-danger{color:var(--org-danger)!important}
.org-social-quiet{height:28px;padding:0 10px;border:0;border-radius:var(--org-radius-pill);background:transparent;color:var(--org-text-secondary)!important;font-size:13px;font-weight:500;white-space:nowrap}
.org-social-quiet:hover:not([aria-disabled=true]){background:var(--org-hover);color:var(--org-text)!important}
.org-social-quiet[aria-disabled=true]{opacity:.4;cursor:default}
.org-social-feedback{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 16px;padding:8px 8px 8px 16px;border:1px solid var(--org-border);border-radius:var(--org-radius-surface);background:var(--org-panel)}
.org-social-feedback p{flex:1;min-width:0;margin:0;color:var(--org-danger);font-size:13px;overflow-wrap:anywhere}
.org-social-banner{display:flex;align-items:center;gap:8px;margin:0 0 16px;padding:8px 8px 8px 16px;border:1px solid var(--org-border);border-radius:var(--org-radius-surface);background:var(--org-panel)}
.org-social-banner p{flex:1;margin:0;color:var(--org-text)}
.org-social-notice{margin:0 0 16px;color:var(--org-text-tertiary);font-size:13px}
.org-social-results{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:-4px 0 16px;color:var(--org-text-secondary)}
.org-social-results-more{color:var(--org-text-tertiary)}
.org-social-list-empty{margin:0;padding:16px 0;color:var(--org-text-tertiary)}
.org-social-more{padding:16px 0;text-align:center;color:var(--org-text-tertiary);font-size:13px}
.org-social-more .org-social-feedback{margin:0;text-align:left}

.org-social-menu{z-index:var(--org-layer-float);min-width:max(8em,var(--radix-dropdown-menu-trigger-width,0px));max-width:min(320px,calc(100vw - 24px));max-height:var(--radix-dropdown-menu-content-available-height,420px);overflow:auto;padding:6px;border:0;border-radius:var(--org-radius-surface);background:var(--org-float-surface);-webkit-backdrop-filter:var(--org-float-filter);backdrop-filter:var(--org-float-filter);box-shadow:var(--org-shadow-menu);color:var(--org-text);font-size:13px;animation:org-menu-in var(--org-fast) var(--org-ease-out)}
.org-social-menu[data-state=closed]{animation:org-fade-out var(--org-instant) var(--org-ease-in) forwards}
.org-social-menu-item{position:relative;display:flex;align-items:center;gap:10px;min-height:34px;padding:0 10px;border-radius:var(--org-radius-control);outline:none;cursor:pointer;user-select:none}
.org-social-menu-item[data-highlighted]{background:var(--org-hover)}
.org-social-menu-item[data-disabled]{opacity:.45;cursor:default}
.org-social-menu-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.org-social-menu-note{font-size:12px;color:var(--org-text-tertiary);font-variant-numeric:tabular-nums}
.org-social-menu-check{display:inline-grid;color:var(--org-text)}
.org-social-menu-separator{height:1px;margin:4px 0;background:var(--org-border)}
.org-social-menu-danger{color:var(--org-danger)}

.org-social-overlay{position:fixed;inset:0;z-index:var(--org-layer-scrim);background:var(--org-scrim);-webkit-backdrop-filter:var(--org-scrim-filter);backdrop-filter:var(--org-scrim-filter);animation:org-fade-in var(--org-enter) var(--org-ease-out)}
.org-social-overlay[data-state=closed]{animation:org-fade-out var(--org-fast) var(--org-ease-in) forwards}
.org-social-reader-overlay[data-leaving]{opacity:0;transition:opacity var(--org-base) var(--org-ease-in)}
.org-social-dialog{box-sizing:border-box;position:fixed;z-index:var(--org-layer-modal);left:50%;top:50%;transform:translate(-50%,-50%);max-height:calc(100dvh - 32px);overflow:auto;border:1px solid var(--vora-edge-float,var(--org-border));border-radius:var(--org-radius-surface);background:var(--org-panel);color:var(--org-text);box-shadow:var(--org-shadow-menu);font-size:13px;animation:org-dialog-in var(--org-enter) var(--org-ease-out)}
.org-social-dialog[data-state=closed]{animation:org-fade-out var(--org-fast) var(--org-ease-in) forwards}
.org-social-dialog *{box-sizing:border-box}
.org-social-auth{width:min(400px,calc(100vw - 32px));padding:20px}
.org-social-auth h2{margin:0 0 8px;font-size:16px;font-weight:600}
.org-social-auth p{margin:10px 0;line-height:1.6;color:var(--org-text-secondary)}
.org-social-auth-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:20px}
.org-social-auth .org-social-feedback{margin:12px 0 0}

.org-social-reader{--reader-copy-width:380px;--reader-height:min(680px,calc(100dvh - 48px));width:min(1040px,calc(100vw - 48px),calc(max(320px,var(--reader-height) * var(--reader-media-ratio,.8)) + var(--reader-copy-width)));height:var(--reader-height);max-height:none;overflow:hidden;padding:0;animation:none;transition:translate var(--org-enter) var(--org-ease-out),scale var(--org-enter) var(--org-ease-out),opacity var(--org-fast)}
.org-social-reader[data-leaving]{opacity:0;transition:translate var(--org-base) var(--org-ease-in),scale var(--org-base) var(--org-ease-in),opacity var(--org-base) var(--org-ease-in)}
.org-social-detail{height:100%;min-height:0;display:flex}
.org-social-detail-stage{position:relative;flex:1 1 0;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;background:var(--org-media-bg)}
.org-social-detail-stage>.org-social-media{width:100%;height:100%;border-radius:0}
.org-social-steps{position:absolute;top:16px;right:16px;display:flex;flex-direction:column;gap:8px}
.org-social-step{width:36px;height:36px;background:var(--org-media-overlay);color:var(--org-media-text)}
.org-social-step:hover{background:rgb(0 0 0 / 65%);color:var(--org-media-text)}
.org-social-step[aria-disabled=true]{opacity:.35}
.org-social-detail-side{width:var(--reader-copy-width);flex:none;display:flex;flex-direction:column;min-height:0;border-left:1px solid var(--org-border)}
.org-social-detail-head{flex:none;display:flex;align-items:center;gap:10px;height:56px;padding:0 12px 0 20px;border-bottom:1px solid var(--org-border)}
.org-social-detail-avatar{width:32px;height:32px;flex:none;display:grid;place-items:center;border-radius:50%;object-fit:cover;background:var(--org-panel-soft);font-size:13px;font-weight:600}
.org-social-detail-author{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:500}
.org-social-detail-scroll{flex:1;min-height:0;overflow:auto;padding:20px;display:flex;flex-direction:column;align-items:flex-start;gap:12px;overflow-wrap:anywhere}
.org-social-detail-scroll .org-social-feedback{align-self:stretch;margin:0}
.org-social-detail-title{margin:0;font-size:16px;font-weight:600;line-height:1.35}
.org-social-text{align-self:stretch;display:flex;flex-direction:column}
.org-social-disclosure{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:44px;padding:0;border:0;border-bottom:1px solid var(--org-border);background:transparent;color:var(--org-text)!important;font-size:14px;font-weight:500;text-align:left}
.org-social-disclosure svg{flex:none;color:var(--org-text-secondary);transition:transform var(--org-base) var(--org-ease-move)}
.org-social-disclosure[aria-expanded=true] svg{transform:rotate(180deg)}
.org-social-disclosure:hover svg{color:var(--org-text)}
.org-social-text-body{display:flex;flex-direction:column;gap:12px;padding-top:16px;transform-origin:top;clip-path:inset(0 0 0 0);transition:opacity var(--org-base) var(--org-ease-out),transform var(--org-base) var(--org-ease-out),clip-path var(--org-base) var(--org-ease-out)}
.org-social-text-body[data-state=closed]{opacity:0;transform:translateY(-8px);clip-path:inset(0 0 100% 0);transition-timing-function:var(--org-ease-in)}
.org-social-description{margin:0;white-space:pre-wrap;font-size:14px;line-height:1.7;color:var(--org-text)}
.org-social-meta{align-self:stretch;display:flex;flex-direction:column;gap:14px;margin:0 0 8px}
.org-social-meta-row{display:flex;align-items:baseline;gap:12px;min-width:0}
.org-social-meta dt{flex:none;color:var(--org-text-tertiary);font-size:13px;font-weight:600;letter-spacing:.12em}
.org-social-meta-leader{flex:1;min-width:24px;border-bottom:2px dotted color-mix(in srgb,var(--org-text-tertiary) 45%,transparent);transform:translateY(-4px)}
.org-social-meta dd{flex:none;margin:0;color:var(--org-text);font-family:var(--dsw-font-mono,ui-monospace,'SF Mono',Menlo,monospace);font-size:13px;font-variant-numeric:tabular-nums;letter-spacing:.02em}
.org-social-media{position:relative;min-height:120px;display:flex;align-items:center;justify-content:center;background:var(--org-media-bg);color:var(--org-media-text);overflow:hidden}
.org-social-preview-poster{display:block;width:100%;height:100%;object-fit:contain}
.org-social-media video{display:block;width:100%;height:100%;object-fit:contain}
.org-social-image-open,.org-social-gallery-viewport{position:absolute;inset:0;display:block;width:100%;height:100%;padding:0;border:0;background:transparent;overflow:hidden}
.org-social-image-open{cursor:zoom-in!important}
.org-social-gallery-track{position:absolute;inset:0}
.org-social-gallery-track[data-animate]{transition:transform 250ms var(--org-ease-out)}
.org-social-gallery-slide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.org-social-gallery{touch-action:pan-y;user-select:none}
.org-social-gallery img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain}
.org-social-gallery[data-dragging] .org-social-image-open{cursor:grabbing!important}
.org-social-media-error{padding:24px;display:flex;flex-direction:column;gap:12px;align-items:center}
.org-social-media-error p{margin:0}
.org-social-gallery>.org-social-media-error{position:absolute;inset:0;justify-content:center}
.org-social-media-error .org-social-button{color:var(--org-media-text)!important;border-color:rgb(255 255 255 / 24%)}
.org-social-gallery-controls{position:absolute;inset:0;pointer-events:none;opacity:0;visibility:hidden;transition:opacity var(--org-fast) var(--org-ease-out),visibility var(--org-fast)}
.org-social-gallery:hover .org-social-gallery-controls{opacity:1;visibility:visible}
.org-social-gallery-arrow{position:absolute;top:50%;margin-top:-16px;display:flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:var(--org-media-overlay);color:var(--org-media-text)!important;pointer-events:auto}
.org-social-gallery-arrow[data-side=previous]{left:12px}
.org-social-gallery-arrow[data-side=next]{right:12px}
.org-social-gallery-arrow:disabled{opacity:.35;cursor:default}
.org-social-gallery-dots{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);max-width:calc(100% - 96px);display:flex;flex-wrap:nowrap;justify-content:center;gap:0;overflow:hidden;pointer-events:auto}
.org-social-gallery-dot{position:relative;width:12px;height:12px;padding:0;border:0;border-radius:50%;background:transparent}
.org-social-gallery-dot{flex:none}
.org-social-gallery-dot::before{content:'';position:absolute;inset:3px;border-radius:50%;background:var(--org-media-text);box-shadow:0 0 2px rgb(0 0 0 / 60%);opacity:.45;transition:opacity var(--org-fast),transform var(--org-fast) var(--org-ease-out)}
.org-social-gallery-dot[aria-current=true]::before{opacity:1;transform:scale(1.2)}
.org-social-image-overlay{z-index:calc(var(--org-layer-scrim) + 2)}
.org-social-dialog.org-social-image-viewer{inset:12px;left:12px;top:12px;width:calc(100vw - 24px);height:calc(100dvh - 24px);max-height:none;transform:none;z-index:calc(var(--org-layer-modal) + 2);padding:48px 12px 12px;background:var(--org-media-bg);color:var(--org-media-text);border:0;overflow:hidden}
.org-social-image-viewer .org-social-gallery{width:100%;height:100%}
.org-social-image-close{position:absolute;right:12px;top:8px;bottom:auto;margin-top:0;width:36px;height:36px;z-index:1}
.org-social-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}

/* 登录: the window draws the platform's page over .org-social-site. */
.org-social-host{flex:none;display:flex;align-items:center;gap:4px;color:var(--org-text-secondary);font-size:12px}
.org-social-top .org-social-button{height:var(--vora-band-control,28px);padding:0 14px}
.org-social-pair{display:flex;gap:8px}
.org-social-opening{flex:1;display:flex;align-items:center;justify-content:center;gap:10px;color:var(--org-text-secondary)}
.org-social-site{flex:1;min-height:0}
.org-social-gallery-over{position:absolute;inset:0;background:var(--org-media-bg)}

@container page (min-width:600px){.org-social-grid{--org-columns:3}}
@container page (min-width:840px){.org-social-grid{--org-columns:4}}
@container page (min-width:1100px){.org-social-grid{--org-columns:5}}
@container page (min-width:1500px){.org-social-grid{--org-columns:6}}
@container page (max-width:640px){.org-social-top{--org-top-gutter:16px;gap:6px}.org-social-main{padding:12px 12px 32px}.org-social-grid{column-gap:10px}.org-social-strip{padding:0 16px}.org-social-crumb-name{max-width:120px}.org-social-search[data-open=true]{flex:1}.org-social-search[data-open=true] input{flex:1;width:auto}.org-social[data-searching] .org-social-crumbs{display:none}}
/* Leave room for the Windows caption alongside the library filters and search controls. */
@container bar (max-width: 520px) {
  :root[data-windows-titlebar] body .org-social-search-key { display: none }
  :root[data-windows-titlebar] body .org-social-crumbs button { padding-inline: 6px }
}
@container bar (max-width: 360px) {
  :root[data-windows-titlebar] body .org-social-crumbs button { padding-inline: 4px }
  :root[data-windows-titlebar] body .org-social-segment-item svg { display: none }
}
@container page (width < 660px) {
  :root[data-windows-titlebar] body .org-social-top { padding-inline: 10px; gap: 4px }
}
@container page (width < 360px) {
  :root[data-windows-titlebar] body [data-vora-stage-frame] .org-social-top:has(.org-social-search[data-open=false]) {
    flex-wrap: wrap;
    height: auto;
    padding-block: 6px;
  }
  :root[data-windows-titlebar] body .org-social-top:has(.org-social-search[data-open=false]) .org-social-crumbs { flex-basis: 100% }
}
:root:is([data-mac-desktop], [data-windows-titlebar]) body .org-social-crumbs[data-clip] { -webkit-app-region: no-drag }
/* The shortcut gives way before the platform's name does. */
@container bar (max-width:700px){.org-social-search-key{display:none}}
@container bar (max-width:520px){.org-social-crumbs h1,.org-social-crumbs .org-social-slash,.org-social-platform-crumb{display:none}.org-social-crumbs .org-social-segment{margin-left:0}}
@media(max-width:767px){.org-social-reader{inset:0;transform:none;translate:none;width:100%;height:100dvh;border-radius:0;border:0}.org-social-reader .org-social-detail{flex-direction:column}.org-social-reader .org-social-detail-stage{flex:0 0 min(46dvh,calc(100vw / var(--reader-media-ratio,.8)))}.org-social-reader .org-social-detail-side{width:auto;flex:1;border-left:0;border-top:1px solid var(--org-border)}}
@media(hover:none),(pointer:coarse){.org-social-gallery-controls{opacity:1;visibility:visible}.org-social-icon::after,.org-social-crumb::after,.org-social-chip::after{content:'';position:absolute;inset:-6px}}
@keyframes org-menu-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
@keyframes org-dialog-in{from{opacity:0;transform:translate(-50%,-50%) translateY(8px) scale(.96)}}
@keyframes org-fade-in{from{opacity:0}to{opacity:1}}
@keyframes org-fade-out{from{opacity:1}to{opacity:0}}
@media(prefers-reduced-motion:reduce){.org-social *,.org-social-dialog,.org-social-dialog *,.org-social-overlay,.org-social-menu,.org-social-tooltip{animation:none!important;transition:none!important}}
`
