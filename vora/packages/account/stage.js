// The Vora entry stage, after Cindy's splash and login (LoginBrandStage + SplashScreen): one stage that never unmounts,
// the brand (portrait and lockup) above one panel and its foot (the other ways in, consent) whose content changes in place: "connecting" while the Host answers, then the login
// panel, or the stage fades out for a signed-in user. The first frame (gate-boot.js, plain HTML in index.html) and the
// live stage (client.source.js) share this markup and CSS, so the handover does not move a pixel.

import { WORDMARK_STACKED } from '../theme/wordmark.js'
import { STAGE_PORTRAIT_URL } from './stage-art.js'

// The stage's memory point (DESIGN.md §11), after Cindy's login art: the mascot dissolving into the page with the
// stacked wordmark on the dissolve.
export const BRAND_INNER = `<div class="vora-stage-portrait"><img src="${STAGE_PORTRAIT_URL}" alt="" draggable="false"></div><div class="vora-stage-lockup" role="img" aria-label="Vora Agent"><span class="vora-stage-wordmark">${WORDMARK_STACKED}</span></div>`

export const BOOT_TITLE = '正在连接 Vora Agent'
// The stage holds at least this long from the page's start, so the brand does not flash past a returning user.
export const BOOT_MIN_MS = 800

// Cindy's handoff curves: the panel content rises 20px over 420ms; the brand block never moves (splash and login share
// one geometry), so the change of panel content is the whole transition.
export const STAGE_CSS = `
.vora-stage{position:fixed;inset:0;z-index:__GATE_LAYER__;display:grid;place-items:center;overflow:auto;padding:48px 24px;background:var(--vora-canvas,var(--dsw-alias-bg-base));color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:13px;line-height:1.5}
@media (max-height:740px){.vora-stage{padding-block:24px}}
.vora-stage[data-entering]{animation:vora-stage-in var(--vora-panel-in,240ms ease-out)}
.vora-stage[data-closing]{animation:vora-stage-out 240ms ease-in forwards;pointer-events:none}
.vora-stage-column{display:flex;flex-direction:column;align-items:center;gap:32px;width:min(360px,100%)}
/* The portrait takes what the window's height leaves after the lockup, panel and foot, between 180 and 400px, so a
   short window shrinks the art instead of scrolling the panel away. It dissolves downward into the page; the lockup sits
   on the dissolve, past the point where the white shirt would still fight VORA's white ink in the dark theme. */
.vora-stage-brand{--stage-portrait-h:clamp(180px,calc((100dvh - 600px) / .7),400px);display:flex;flex-direction:column;align-items:center;width:100%;margin-bottom:-8px}
.vora-stage-portrait{position:relative;flex:none;height:var(--stage-portrait-h);aspect-ratio:700/720;-webkit-mask-image:linear-gradient(#000 34%,transparent 78%);mask-image:linear-gradient(#000 34%,transparent 78%);user-select:none;pointer-events:none}
/* Her canvas (client.source.js) lies on the picture and draws the same frame, so the change is not seen. */
.vora-stage-portrait>*{position:absolute;inset:0;display:block;width:100%;height:100%}
.vora-stage-portrait:not([data-live])>canvas,.vora-stage-portrait[data-live]>img{visibility:hidden}
.vora-stage-portrait[data-live]{pointer-events:auto;cursor:pointer}
.vora-stage-lockup{position:relative;margin-top:calc(var(--stage-portrait-h) * -.3)}
.vora-stage-wordmark{display:block;color:var(--vora-ink,var(--dsw-alias-label-primary))}
.vora-stage-wordmark>svg{display:block;width:176px;height:auto}
.vora-stage-panel{display:grid;box-sizing:border-box;width:100%;height:312px;padding:28px;border:1px solid var(--vora-line,var(--dsw-alias-border-l2));border-radius:20px;background:var(--vora-surface,var(--dsw-alias-bg-layer-1))}
/* Under the panel: the other ways in and the consent row. Its height is kept on every view, the first frame's too, so
   the column never moves; only the sign-in views fill it. */
.vora-stage-foot{display:flex;flex-direction:column;align-items:center;gap:14px;box-sizing:border-box;width:100%;height:72px;margin-top:-12px}
.vora-stage-foot[data-hidden]{visibility:hidden}
.vora-stage-view{grid-area:1/1;display:flex;flex-direction:column;align-items:center;min-width:0;text-align:center}
.vora-stage-view[data-entering]{animation:vora-view-in 420ms cubic-bezier(.35,.1,.25,1) both}
.vora-stage-view[data-leaving]{animation:vora-view-out 150ms ease-in forwards;pointer-events:none}
.vora-stage-title{margin:0;font-size:16px;font-weight:600;line-height:1.4}
.vora-stage-sub{margin:4px 0 0;color:var(--vora-muted,var(--dsw-alias-label-secondary))}
.vora-stage-sub[role="alert"]{color:var(--vora-error,var(--dsw-alias-state-error-primary))}
.vora-stage-spinner{display:block;box-sizing:border-box;width:28px;height:28px;margin:auto;border:2px solid var(--vora-line,var(--dsw-alias-border-l2));border-top-color:var(--vora-muted,var(--dsw-alias-label-secondary));border-radius:50%;animation:vora-spin .9s linear infinite}
.vora-stage-stalled{position:absolute;bottom:32px;left:0;right:0;margin:0;color:var(--vora-muted,var(--dsw-alias-label-secondary));text-align:center;opacity:0;animation:vora-stage-in 0s linear 12s forwards}
@keyframes vora-stage-in{from{opacity:0}}
@keyframes vora-stage-out{to{opacity:0}}
@keyframes vora-view-in{from{opacity:0;transform:translateY(20px)}}
@keyframes vora-view-out{to{opacity:0}}
@keyframes vora-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.vora-stage-view[data-entering]{animation-name:vora-stage-in}.vora-stage-spinner{animation-duration:2.4s}}
`

export const BOOT_HTML = `<div class="vora-stage-column"><div class="vora-stage-brand">${BRAND_INNER}</div><div class="vora-stage-panel"><div class="vora-stage-view"><p class="vora-stage-title">${BOOT_TITLE}</p><span class="vora-stage-spinner"></span></div></div><div class="vora-stage-foot" data-hidden></div></div>`
