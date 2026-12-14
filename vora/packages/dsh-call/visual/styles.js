export const CSS = `
.eva-icon{display:block;width:20px;height:20px;flex:none}
.eva-character-slot{position:relative;width:100%;height:100%;pointer-events:none}
.eva-character-slot .eva-canvas{pointer-events:auto;clip-path:var(--eva-hit-region,inset(50%));cursor:grab}
.eva-character-slot .eva-canvas:active{cursor:grabbing}
.eva-floating-status{position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:center;pointer-events:none;font:12px/1.5 system-ui,sans-serif;color:var(--call-fg)}
.eva-floating-status button{pointer-events:auto;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px))!important;padding:8px 12px;background:var(--call-bg)}
.eva-dialog-backdrop{position:fixed;inset:0;background:var(--dsw-alias-bg-layer-1,#f6f5f2);z-index:2147483040}
.eva-dialog{position:fixed;inset:0;z-index:2147483050;outline:none;overflow:hidden;animation:eva-enter .24s ease both}
.eva-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}

.eva-experience,.eva-float{
  --eva-fg:#34465c;--eva-muted:#5f7189;--eva-paper:#f8fafc;
  --eva-surface:#ffffff;--eva-line:color-mix(in srgb,var(--eva-fg) 10%,transparent);--eva-wash:color-mix(in srgb,var(--eva-fg) 7%,transparent);--eva-wash-strong:color-mix(in srgb,var(--eva-fg) 12%,transparent);
  --eva-glass:color-mix(in srgb,var(--eva-surface) 55%,transparent);--eva-glass-filter:blur(30px) saturate(1.6);--eva-danger:var(--dsw-alias-state-error,#b94050);
  --eva-ease:cubic-bezier(.2,.8,.2,1);
  color:var(--eva-fg);font:14px/1.5 'Avenir Next','PingFang SC','Microsoft YaHei',sans-serif;color-scheme:light;
}
:is(.eva-experience,.eva-float)[data-theme=dark]{
  --eva-fg:#eeeae3;--eva-muted:#b6b1a8;--eva-paper:color-mix(in srgb,var(--eva-environment) 6%,#191b20);
  --eva-surface:#26292f;--eva-line:color-mix(in srgb,var(--eva-fg) 9%,transparent);--eva-glass:color-mix(in srgb,var(--eva-surface) 45%,transparent);--eva-danger:#ff9a8f;color-scheme:dark;
}
/* What the scene floats into the page (menus, tips) and the dock inside it take the scene's colours. */
.eva-float:is(.dsh-call-menu,.dsh-call-tip),.eva-dock.dsh-call-surface{--call-bg:var(--eva-surface);--call-fg:var(--eva-fg);--call-dim:var(--eva-muted);--call-line:var(--eva-line);--call-accent:var(--eva-accent);--call-danger:var(--eva-danger);--call-wash:var(--eva-wash);z-index:2147483100}
.eva-experience{position:absolute;inset:0;--eva-chat-width:clamp(380px,32vw,460px);--eva-stage-reserve:0px;--eva-center:calc((100% - var(--eva-stage-reserve))/2);background:var(--eva-paper);isolation:isolate;overflow:hidden;transition:background .4s ease}
.eva-experience[data-chat=true]{--eva-stage-reserve:calc(var(--eva-chat-width) + 40px)}
.eva-experience *{box-sizing:border-box}
.eva-experience button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0}
.eva-experience button:disabled{opacity:.4;cursor:not-allowed}
.eva-experience :focus-visible{outline:none}

/* The room: one light behind the character, in the colour its skin brings. */
.eva-scene{position:absolute;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(60% 55% at var(--eva-center) 46%,color-mix(in srgb,var(--eva-environment) 34%,transparent),transparent 70%);opacity:.9}
.eva-experience[data-theme=dark] .eva-scene{opacity:.4}
/* The room under the character holds the pedestal, two lines of caption and the dock; it grows with the window as the pedestal does. */
.eva-stage-host{position:absolute;inset:0;padding:84px var(--eva-stage-reserve) calc(150px + 7.5dvh) 0;transition:padding .5s var(--eva-ease)}
.eva-canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none}

/* The pedestal: the light the character stands on shows who is speaking. It lies under her feet, behind the canvas. */
.eva-pedestal{position:absolute;z-index:-1;left:var(--eva-foot-x,50%);top:var(--eva-foot-y,70%);width:calc(var(--eva-figure-width,280px)*1.15);aspect-ratio:5/1;transform:translate(-50%,-56%);pointer-events:none;opacity:0;transition:opacity .4s ease}
.eva-experience[data-stage=ready] .eva-pedestal{opacity:1}
.eva-pedestal i{position:absolute;inset:0;border-radius:50%}
.eva-pedestal-disc{background:radial-gradient(closest-side,color-mix(in srgb,var(--eva-accent) 38%,transparent),color-mix(in srgb,var(--eva-accent) 12%,transparent) 58%,transparent);opacity:.45;transition:opacity .4s ease}
.eva-pedestal-rim{background:radial-gradient(closest-side,transparent 90%,color-mix(in srgb,var(--eva-accent) 46%,transparent) 95%,transparent);opacity:.7}
.eva-pedestal-shadow{inset:38% 34% 30%!important;background:radial-gradient(closest-side,#000,transparent);opacity:.22}
/* A ripple is a soft band, not a drawn line. */
.eva-pedestal-ring{background:radial-gradient(closest-side,transparent 82%,color-mix(in srgb,var(--eva-accent) 60%,transparent) 92%,transparent);opacity:0}
.eva-experience[data-phase=off] .eva-pedestal-disc{opacity:.18}
.eva-experience[data-phase=off] .eva-pedestal-rim{opacity:.3}
.eva-experience[data-phase=listening] .eva-pedestal-disc{opacity:.7}
.eva-experience[data-phase=listening] .eva-pedestal-ring-a{opacity:calc(.2 + var(--eva-level,0)*.7);transform:scale(calc(.58 + var(--eva-level,0)*.26));transition:transform .14s linear,opacity .14s linear}
.eva-experience[data-phase=thinking] .eva-pedestal-disc{animation:eva-think 1.8s ease-in-out infinite}
.eva-experience[data-phase=speaking] .eva-pedestal-disc{opacity:.85}
.eva-experience[data-phase=speaking] .eva-pedestal-ring{animation:eva-ripple 2.4s cubic-bezier(.2,.6,.3,1) infinite}
.eva-experience[data-phase=speaking] .eva-pedestal-ring-b{animation-delay:.8s}
.eva-experience[data-phase=speaking] .eva-pedestal-ring-c{animation-delay:1.6s}
@keyframes eva-think{50%{opacity:.2}}
@keyframes eva-ripple{0%{opacity:.75;transform:scale(.4)}100%{opacity:0;transform:scale(1)}}

.eva-corner{position:absolute;z-index:3;top:20px;display:flex;padding:4px;border:1px solid var(--eva-line);border-radius:999px;background:var(--eva-glass);-webkit-backdrop-filter:var(--eva-glass-filter);backdrop-filter:var(--eva-glass-filter)}
.eva-corner-start{left:20px}.eva-corner-end{right:calc(20px + var(--eva-stage-reserve));transition:right .5s var(--eva-ease)}
.eva-back{display:flex;align-items:center;gap:6px;height:40px;padding:0 16px 0 10px!important;border-radius:999px;font-size:13px!important;transition:background .16s}
.eva-back:hover{background:var(--eva-wash)}.eva-back .eva-icon{width:18px;height:18px}
.eva-button{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:50%;transition:background .16s,transform .12s}
.eva-button:hover:not(:disabled){background:var(--eva-wash)}.eva-button:active:not(:disabled){transform:scale(.94)}

.eva-caption{position:absolute;z-index:2;left:var(--eva-center);top:min(calc(var(--eva-foot-y,70%) + var(--eva-figure-width,280px)*.115 + 10px),calc(100% - 92px - 3.2em));transform:translateX(-50%);width:min(560px,calc(100% - var(--eva-stage-reserve) - 48px));max-height:3.2em;display:flex;flex-direction:column-reverse;overflow:hidden;text-align:center;font-size:17px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:none;-webkit-mask-image:linear-gradient(transparent,#000 1.1em);mask-image:linear-gradient(transparent,#000 1.1em);transition:left .5s var(--eva-ease),opacity .3s ease}
.eva-caption[data-on=false]{opacity:0}
.eva-caption-who{color:var(--eva-muted)}
.eva-dock{position:absolute;z-index:4;left:var(--eva-center);bottom:max(28px,env(safe-area-inset-bottom));transform:translateX(-50%);transition:left .5s var(--eva-ease)}
.eva-attribution{position:absolute;bottom:12px;left:20px;font-size:10px;color:var(--eva-muted);pointer-events:none}

/* The chat: Vora's own conversation, drawn by Assistant, in a panel the scene makes room for. */
.eva-chat-panel{position:absolute;z-index:3;top:20px;right:20px;bottom:20px;width:var(--eva-chat-width);display:flex;border:1px solid var(--eva-line);border-radius:20px;background:var(--eva-surface);overflow:hidden;transform-origin:100% 100%;animation:eva-chat-in .42s var(--eva-ease)}
.eva-chat-panel[data-state=closed]{pointer-events:none;animation:eva-chat-out .18s cubic-bezier(.4,0,1,1) forwards}
@keyframes eva-chat-in{from{opacity:0;transform:translateX(32px) scale(.96)}}
@keyframes eva-chat-out{to{opacity:0;transform:translateX(32px) scale(.96)}}
.eva-chat-missing{margin:auto;padding:24px;color:var(--eva-muted);font-size:13px;text-align:center}
.eva-model-status{position:absolute;top:40%;left:var(--eva-center);transform:translate(-50%,-50%);padding:16px 22px;border:1px solid var(--eva-line);border-radius:var(--vora-radius-card,var(--dsw-radius-lg));background:var(--eva-surface);color:var(--eva-muted);max-width:300px;z-index:2;text-align:center}
.eva-model-status button{display:block;margin:12px auto 0;border-radius:999px;background:var(--eva-wash);padding:7px 14px}
.eva-toast{position:absolute;left:var(--eva-center);top:76px;transform:translateX(-50%);max-width:min(80%,520px);border:1px solid var(--eva-line);background:var(--eva-surface);color:var(--eva-danger);padding:10px 18px;border-radius:var(--vora-radius-card,var(--dsw-radius-lg));z-index:7;font-size:13px}
.eva-toast button{color:inherit;text-decoration:underline;margin-left:12px}

@keyframes eva-enter{from{opacity:0}to{opacity:1}}
@media(max-width:820px){
  .eva-experience[data-chat=true]{--eva-stage-reserve:0px}
  .eva-chat-panel{left:12px;right:12px;top:auto;bottom:96px;width:auto;height:min(62dvh,560px)}
  .eva-experience[data-chat=true] .eva-caption{opacity:0}
}
@media(max-width:600px){.eva-corner{top:12px}.eva-corner-start{left:12px}.eva-corner-end{right:12px}.eva-attribution{display:none}.eva-caption{font-size:15px}.eva-stage-host{padding-top:72px}}
@media(max-height:500px){.eva-stage-host{padding-top:64px}.eva-attribution{display:none}}
@media(prefers-reduced-motion:reduce){.eva-experience,.eva-experience *{animation-duration:.01s!important;animation-iteration-count:1!important;transition-duration:.01s!important}}
@supports not (backdrop-filter:blur(1px)){.eva-experience,.eva-float{--eva-glass:var(--eva-surface)}}
@media(prefers-reduced-transparency:reduce){.eva-experience,.eva-float{--eva-glass:var(--eva-surface);--eva-glass-filter:none}}
@media(forced-colors:active){.eva-experience,.eva-float{--eva-paper:Canvas;--eva-fg:CanvasText;--eva-muted:CanvasText;--eva-accent:LinkText;--eva-line:ButtonText;--eva-surface:Canvas;--eva-glass:Canvas;--eva-glass-filter:none}.eva-scene,.eva-pedestal{display:none}}
`
