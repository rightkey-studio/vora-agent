export const CSS = `
.dshp-health{
  --health-panel:var(--sdsh-panel-surface,var(--dsw-alias-bg-layer-1,#fff));
  --health-soft:var(--sdsh-inset-surface,var(--dsw-alias-bg-layer-2,#f4f7fc));
  --health-text:var(--dsw-alias-label-primary,#172747);
  --health-secondary:var(--dsw-alias-label-secondary,#52617a);
  --health-muted:var(--dsw-alias-label-tertiary,#8490a4);
  --health-border:var(--dsw-alias-border-l1,#dbe4f2);
  --health-accent:var(--dsw-alias-state-business-primary,#3b76f6);
  --health-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));--health-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));
  --health-danger:var(--dsw-alias-state-danger-primary,#b33b3b);
  width:100%;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;
  box-sizing:border-box;padding:0 24px 20px;color:var(--health-text);
  font:14px/1.55 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif)
}
:is(.dshp-health,.dshp-health-dialog,.dshp-health-side-dialog,.dshp-health-select-content,.dshp-health-date-popover),:is(.dshp-health,.dshp-health-dialog,.dshp-health-side-dialog,.dshp-health-select-content,.dshp-health-date-popover) *{box-sizing:border-box}
.dshp-health :where(button),.dshp-health-dialog :where(button),.dshp-health-side-dialog :where(button){font:inherit;cursor:pointer;white-space:nowrap}
.dshp-health button:disabled,.dshp-health-dialog button:disabled,.dshp-health-side-dialog button:disabled{cursor:not-allowed;opacity:.48}
.dshp-health :focus-visible,.dshp-health-dialog :focus-visible,.dshp-health-side-dialog :focus-visible,.dshp-health-select-content :focus-visible{outline:2px solid var(--health-accent,#3b76f6);outline-offset:2px}
/* The day panel only receives focus and never draws a ring: Chromium marks the focused element focus-visible on any key press. */
.dshp-health-dialog:focus-visible{outline:none}
.dshp-health-toolbar{--health-toolbar-gutter:20px;display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:56px;margin:0 -24px 16px;padding:8px var(--health-toolbar-gutter);padding-inline-start:max(var(--health-toolbar-gutter),var(--dsh-frame-leading-clearance,0px));border-bottom:1px solid var(--health-border);background:var(--sdsh-bar-surface,var(--health-panel));-webkit-backdrop-filter:var(--sdsh-bar-filter,none);backdrop-filter:var(--sdsh-bar-filter,none)}
.dshp-health h1{font-size:16px;line-height:24px;font-weight:600;letter-spacing:-.01em;margin:0;white-space:nowrap}
.dshp-health-month-nav,.dshp-health-day-navigation{display:flex;align-items:center;gap:8px}
.dshp-health-month-nav button,.dshp-health-day-navigation button,.dshp-health-close{display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;padding:0;border:1px solid var(--health-border);background:var(--health-panel);color:var(--health-text);box-shadow:none;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));line-height:1;transition:background-color 150ms,box-shadow 80ms cubic-bezier(.16,1,.3,1)}
.dshp-health-month-nav button:active:not(:disabled),.dshp-health-day-navigation button:active:not(:disabled),.dshp-health-close:active:not(:disabled){box-shadow:inset 0 0 0 1px var(--health-panel)}
.dshp-health-month-nav .dshp-health-today{width:auto;padding:0 24px;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));font-size:13px;font-weight:500}
.dshp-health-month-nav button:hover,.dshp-health-day-navigation button:hover{background:var(--health-hover)}
.dshp-health-calendar-surface{flex:1;min-height:0;overflow:auto}
.dshp-health-month{height:100%;min-height:460px;display:flex;flex-direction:column;position:relative}
.dshp-health-calendar,.dshp-health-calendar .rdp-months,.dshp-health-calendar .rdp-month{height:100%;min-height:0}
.dshp-health-calendar{flex:1}
.dshp-health-calendar .rdp-month_grid{display:flex;flex-direction:column;height:100%;width:100%;border-collapse:collapse;border:0;table-layout:fixed}
.dshp-health-calendar thead{display:block;flex:none}
.dshp-health-calendar .rdp-weekdays,.dshp-health-calendar .rdp-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}
.dshp-health-calendar .rdp-weekday{padding:0 10px 10px;border:0;background:none;text-align:right;font-weight:400;font-size:13px;color:var(--health-secondary)}
.dshp-health-calendar .rdp-weekday:first-child,.dshp-health-calendar .rdp-weekday:last-child{color:var(--health-muted)}
.dshp-health-calendar .rdp-weeks{flex:1;display:grid;grid-template-rows:repeat(6,minmax(0,1fr));min-height:0}
.dshp-health-calendar .rdp-day{display:block;min-width:0;padding:0;border:0;border-top:1px solid var(--health-border);border-right:1px solid var(--health-border)}
.dshp-health-calendar .rdp-day:last-child{border-right:0}
.dshp-health-calendar .rdp-day:first-child,.dshp-health-calendar .rdp-day:last-child{background:color-mix(in srgb,var(--health-text) 2%,transparent)}
.dshp-health-day{width:100%;height:100%;min-width:0;position:relative;display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:7px 8px;border:0;border-radius:0;background:transparent;text-align:left;color:var(--health-text);overflow:hidden}
.dshp-health-day:hover{background:var(--health-hover)}
.dshp-health-day[data-selected=true]{background:var(--health-selected)}
.dshp-health-day[data-outside=true]{color:var(--health-muted)}
.dshp-health-day[data-outside=true]>span{opacity:.45}
.dshp-health .dshp-health-day:focus-visible{outline:2px solid var(--health-accent);outline-offset:-2px}
.dshp-health-date-line{display:flex;align-items:center;justify-content:space-between;gap:3px;min-height:26px;margin-bottom:3px}
.dshp-health-lunar{font-size:12px;color:var(--health-secondary)}
.dshp-health-day-number{display:inline-flex;align-items:center;justify-content:center;font-size:16px;line-height:26px;min-width:26px;height:26px;font-weight:500;font-variant-numeric:tabular-nums}
.dshp-health-day[data-today=true] .dshp-health-day-number{background:var(--health-accent);color:white;border-radius:50%}
.dshp-health-day-meter{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--health-secondary);white-space:nowrap;min-height:17px}
.dshp-health-day-meter i{display:block;flex:1;height:4px;border-radius:2px;background:var(--health-border);overflow:hidden}
.dshp-health-training-meter small{flex:none;font-size:10px;font-variant-numeric:tabular-nums;color:var(--health-secondary)}
.dshp-health-day-meter i{min-width:8px}
.dshp-health-day-meter b{display:block;height:100%;background:var(--health-accent);border-radius:inherit}
.dshp-health-day-rest,.dshp-health-day-state{font-size:11px;color:var(--health-secondary);line-height:17px}
.dshp-health-body-dot{position:absolute;right:9px;bottom:8px;width:5px;height:5px;border-radius:50%;background:var(--health-accent)}
.dshp-health-unknown{position:absolute;left:9px;bottom:4px;color:var(--health-muted);font-size:13px}
.dshp-health-month-error,.dshp-health-loading{padding:8px;margin:0;color:var(--health-secondary);font-size:12px}
.dshp-health-month-error button{margin-left:8px;border:0;color:var(--health-accent);background:none}
.dshp-health-dialog-overlay{position:fixed;inset:0;z-index:1000;background:var(--sdsh-scrim,var(--dsw-alias-bg-mask-1,rgb(0 0 0 / 40%)));-webkit-backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));animation:dshp-health-fade 250ms cubic-bezier(.16,1,.3,1)}

.dshp-health-dialog,.dshp-health-side-dialog{
  --health-panel:var(--dsw-alias-bg-layer-1,#fff);--health-soft:var(--dsw-alias-bg-layer-2,#f4f7fc);
  --health-text:var(--dsw-alias-label-primary,#172747);--health-secondary:var(--dsw-alias-label-secondary,#52617a);
  --health-muted:var(--dsw-alias-label-tertiary,#8490a4);--health-border:var(--dsw-alias-border-l1,#dbe4f2);
  --health-accent:var(--dsw-alias-state-business-primary,#3b76f6);--health-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));--health-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));
  position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1001;
  background:var(--health-panel);color:var(--health-text);border:1px solid var(--health-border);border-radius:12px;
  box-shadow:var(--sdsh-float-shadow,var(--dsw-elevation-prominent,0 12px 32px rgb(0 0 0 / 18%)));animation:dshp-health-pop 250ms cubic-bezier(.16,1,.3,1);font:14px/1.5 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif)
}
@keyframes dshp-health-fade{from{opacity:0}}@keyframes dshp-health-pop{from{opacity:0;transform:translate(-50%,-50%) translateY(8px) scale(.96)}}
.dshp-health-dialog{width:min(1180px,calc(100% - 32px));max-height:calc(100% - 32px);display:flex;flex-direction:column;overflow:hidden}
.dshp-health-side-dialog{width:min(520px,calc(100vw - 36px));max-height:calc(100dvh - 36px);overflow:auto;padding:18px 22px}
.dshp-health-dialog-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 20px 10px}
.dshp-health-dialog-header h2{font-size:18px;line-height:26px;margin:0;font-weight:600}
.dshp-health-day-navigation h2{white-space:nowrap}
.dshp-health-close:hover{background:var(--health-hover)}
.dshp-health-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}

.dshp-health-dialog-scroll{overflow:auto;min-height:0;padding:0 18px 18px;overscroll-behavior:contain}
.dshp-health-detail-columns{display:grid;grid-template-columns:minmax(0,1.06fr) minmax(0,1fr);gap:14px;align-items:stretch}
.dshp-health-detail-panel{min-width:0;padding:20px;border:1px solid var(--health-border);border-radius:12px;background:color-mix(in srgb,var(--health-soft) 35%,var(--health-panel))}
.dshp-health-detail-section{padding:16px 0;border-top:1px solid var(--health-border)}
.dshp-health-detail-section:first-child{padding-top:0;border-top:0}
.dshp-health-detail-section:last-child{padding-bottom:0}
.dshp-health-detail-section h3,.dshp-health-body-summary h3{font-size:14px;line-height:22px;margin:0 0 10px;font-weight:600}
.dshp-health-training-stats{display:grid;grid-template-columns:1fr 1fr 2fr;padding:0 0 2px}
.dshp-health-training-stats>div{min-width:0}
.dshp-health-training-stats>div+div{border-left:1px solid var(--health-border);padding-left:16px}
.dshp-health-training-stats strong{font-size:34px;font-weight:600;line-height:1.2;font-variant-numeric:tabular-nums}
.dshp-health-training-stats small{display:block;color:var(--health-secondary);font-size:12px;margin-top:3px}
.dshp-health-training-energy{container-type:inline-size}
.dshp-health-training-stats .dshp-health-energy-value strong{font-size:clamp(16px,17cqi,34px)}
.dshp-health-energy-value{white-space:nowrap;font-variant-numeric:tabular-nums}
.dshp-health-training-stats .dshp-health-energy-label{display:flex;align-items:center;gap:4px}
@media(max-width:760px){.dshp-health-training-stats strong{font-size:22px}.dshp-health-training-stats>div+div{padding-left:8px}.dshp-health-training-stats span{font-size:11px}.dshp-health-training-stats small{font-size:10px}}


.dshp-health-parts{display:flex;gap:6px;flex-wrap:wrap}
.dshp-health-parts>span{flex:1;min-width:40px;text-align:center;padding:6px 8px;border:1px solid var(--health-border);border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:var(--health-soft);color:var(--health-secondary);font-size:12px}
.dshp-health-parts>span[aria-checked=true]{background:var(--health-selected);color:var(--health-text);font-weight:500}
.dshp-health-parts>span{display:flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap}
.dshp-health-parts svg,.dshp-health-action-parts svg{flex:none}
.dshp-health-action-parts{display:inline-flex;gap:6px;margin-left:8px;vertical-align:middle}
.dshp-health-action-parts>span{display:inline-flex;align-items:center;gap:3px;color:var(--health-accent);font-size:11px;white-space:nowrap}
.dshp-health-actions{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.dshp-health-action-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;border:1px solid var(--health-border);border-radius:8px;background:var(--health-soft)}
.dshp-health-action-description{min-width:0;overflow-wrap:anywhere}
.dshp-health-action-description>strong{font-size:14px;font-weight:600}
.dshp-health-dose{font-size:12px;color:var(--health-secondary);margin-top:3px}
.dshp-health-action-description small{display:block;color:var(--health-muted);font-size:11px;margin-top:3px}
.dshp-health-completion{flex:none;text-align:right;color:var(--health-secondary);font-size:12px;font-variant-numeric:tabular-nums}
.dshp-health-set-dots{display:flex;gap:6px;flex-wrap:wrap;max-width:114px;justify-content:flex-end;margin-bottom:6px}
.dshp-health-set-dots i{width:12px;height:12px;border-radius:50%;border:1px solid var(--health-border)}
.dshp-health-set-dots i[data-complete=true]{background:var(--health-accent);border-color:var(--health-accent)}
.dshp-health-nutrient-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.dshp-health-nutrient-card{min-width:0;border:1px solid var(--health-border);border-radius:8px;padding:10px;background:var(--health-soft)}
.dshp-health-nutrient-number{display:flex;align-items:baseline;gap:5px;margin-top:5px;font-variant-numeric:tabular-nums}
.dshp-health-nutrient-actual{white-space:nowrap;display:inline-flex;align-items:baseline;gap:2px}
.dshp-health-nutrient-number strong{font-size:18px;line-height:1.2;font-weight:600}
.dshp-health-nutrient-number small{color:var(--health-secondary);font-size:11px;white-space:nowrap}
.dshp-health-progress-track{height:4px;border-radius:9999px;background:var(--health-border);margin-top:10px;overflow:hidden;width:100%}
.dshp-health-progress-track>span{display:block;height:100%;border-radius:inherit;background:var(--health-accent)}
.dshp-health-progress-track[data-incomplete=true]>span{background:var(--health-muted)}
.dshp-health-completion small{display:block;font-size:10px;max-width:140px;white-space:normal}
.dshp-health-estimate{font-weight:400;color:var(--health-muted)}
.dshp-health-meals{border:1px solid var(--health-border);border-radius:8px;background:var(--health-soft);overflow:hidden}
.dshp-health-meals:empty{display:none}
.dshp-health-meal-row{display:grid;grid-template-columns:24px 42px minmax(0,1fr);align-items:center;gap:10px;padding:12px}
.dshp-health-meal-row+.dshp-health-meal-row{border-top:1px solid var(--health-border)}
.dshp-health-meal-row svg{color:var(--health-accent)}
.dshp-health-meal-row>strong{font-size:12px;font-weight:600}.dshp-health-meal-row small{display:block;font-size:11px;color:var(--health-muted);font-weight:400}
.dshp-health-meal-row>div{font-size:12px;color:var(--health-secondary);overflow-wrap:anywhere}.dshp-health-meal-row p{margin:0;line-height:1.7}
.dshp-health-food-title{display:flex;align-items:center;gap:6px}
.dshp-health-nutrition-help{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:50%;background:none;color:var(--health-muted);cursor:help}
.dshp-health-nutrition-help:hover{color:var(--health-text);background:var(--health-hover)}
.dshp-health-nutrition-help:focus-visible{outline:2px solid var(--health-accent);outline-offset:2px}
.dshp-health-nutrition-tooltip{z-index:1100;max-width:min(320px,calc(100vw - 24px));padding:6px 10px;border-radius:8px;background:var(--dsw-alias-tooltip-bg,#2e3440);color:var(--dsw-static-neutral-bluish-00,#fff);font:12px/18px var(--dsw-font-family,sans-serif);box-shadow:0 4px 16px rgb(0 0 0 / 15%)}
.dshp-health-food-scroll{max-height:300px;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;border:1px solid var(--health-border);border-radius:8px;background:var(--health-soft)}
.dshp-health-food{padding:9px 10px;min-width:0}
.dshp-health-food+.dshp-health-food{border-top:1px solid var(--health-border)}
.dshp-health-food-heading{display:flex;align-items:baseline;gap:6px;font-size:12px;margin-bottom:7px}
.dshp-health-food-heading>strong{font-weight:600;overflow-wrap:anywhere}
.dshp-health-food-quantity{margin-left:auto;flex:none;font-weight:600;font-variant-numeric:tabular-nums}
.dshp-health-food-status,.dshp-health-food-estimate{flex:none;font-size:10px;color:var(--health-secondary)}
.dshp-health-food-table-wrap{overflow-x:auto}
.dshp-health-food-table{width:100%;min-width:340px;table-layout:auto;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;text-align:left}
.dshp-health-food-table th{font-size:10px;font-weight:400;color:var(--health-secondary);padding:0 8px 3px 0;white-space:nowrap}
.dshp-health-food-table th small{display:inline;font:inherit;color:var(--health-muted)}
.dshp-health-food-table td{padding:0 8px 0 0;white-space:nowrap}
.dshp-health-food-table th:last-child,.dshp-health-food-table td:last-child{padding-right:0}
.dshp-health-food-table td strong{font-weight:600}
.dshp-health-food-table td:first-child strong{color:var(--health-text)}
.dshp-health-food-share{margin-left:4px;font-size:9px;color:var(--health-secondary)}
.dshp-health-note{padding:10px 12px;border:1px solid var(--health-border);border-radius:8px;background:var(--health-soft);color:var(--health-secondary);font-size:12px;overflow-wrap:anywhere}
.dshp-health-note p{margin:0}.dshp-health-note p+p{margin-top:5px}
.dshp-health-muted{font-size:12px;color:var(--health-muted)}
.dshp-health-body-summary{margin-top:14px;padding:14px 20px;border:1px solid var(--health-border);border-radius:12px;font-size:12px;color:var(--health-secondary)}
.dshp-health-body-summary p{margin:4px 0}
.dshp-health-error{color:var(--health-danger);padding:12px}.dshp-health-error button{margin-left:12px}
@media(max-width:440px){.dshp-health-nutrient-grid{grid-template-columns:1fr}}
@media(max-width:760px){
 .dshp-health{padding:0 12px 12px}.dshp-health-toolbar{--health-toolbar-gutter:12px;margin:0 -12px 12px;gap:8px}.dshp-health h1{font-size:16px}.dshp-health-month-nav{gap:5px}.dshp-health-month-nav .dshp-health-today{padding:0 12px}
 .dshp-health-day{padding:5px 3px;gap:3px}.dshp-health-calendar .rdp-weekday{padding-right:6px;font-size:11px}.dshp-health-day-number{font-size:12px;min-width:22px;height:22px;line-height:22px}.dshp-health-lunar{font-size:10px}.dshp-health-date-line{flex-wrap:wrap;justify-content:flex-end;gap:1px}.dshp-health-lunar{margin-right:auto}.dshp-health-day-meter{font-size:10px;gap:3px}.dshp-health-month{min-height:420px}
 .dshp-health-dialog{width:calc(100% - 20px);max-height:calc(100% - 20px)}.dshp-health-dialog-header{padding:8px 10px}.dshp-health-dialog-scroll{padding:0 10px 10px}.dshp-health-detail-columns{grid-template-columns:1fr;gap:10px}.dshp-health-detail-panel{padding:16px}.dshp-health-parts{gap:4px}.dshp-health-parts>span{flex:1 0 60px;min-width:60px;padding:6px 4px}.dshp-health-action-row{gap:8px}.dshp-health-set-dots{max-width:80px;gap:4px}.dshp-health-set-dots i{width:10px;height:10px}
}
@media(prefers-reduced-motion:reduce){.dshp-health *,.dshp-health-dialog *{scroll-behavior:auto!important;animation:none!important;transition:none!important}}
@media(prefers-reduced-motion:reduce){.dshp-health-dialog-overlay,.dshp-health-dialog,.dshp-health-side-dialog{animation:none}}
`
