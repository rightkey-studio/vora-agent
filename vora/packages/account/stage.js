// The Vora entry stage, after Cindy's splash and login (LoginBrandStage + SplashScreen): one stage that never unmounts,
// the brand (portrait and lockup) above one panel and its foot (the other ways in, consent) whose content changes in place: "connecting" while the Host answers, then the login
// panel, or the stage fades out for a signed-in user. The first frame (gate-boot.js, plain HTML in index.html) and the
// live stage (client.source.js) share this markup and CSS, so the handover does not move a pixel.

import { STAGE_PORTRAIT_URL } from './stage-art.js'

// The Vora Agent lockup stacked for the stage's narrow column: VORA in ink above the cobalt AGENT tag, centred. The
// paths are dsh-theme's wordmark (assets/brand/vora-agent-wordmark.svg); the tag is moved under VORA unscaled.
const WORDMARK_SVG = `<svg viewBox="16 30 792 330" aria-hidden="true" focusable="false"><g fill="currentColor"><path fill="currentColor" d="M20 34 L74 34 L128 127.53 L182 34 L213 34 L143.5 154.38 L148.5 163.04 L223 34 L236 34 L128 221.06 Z M92.08 48 L163.92 48 L144.29 82 L111.71 82 Z"/><path fill="currentColor" fill-rule="evenodd" d="M224 127.53 A95.53 95.53 0 1 1 415.06 127.53 A95.53 95.53 0 1 1 224 127.53 Z M270 127.53 A49.53 49.53 0 1 0 369.06 127.53 A49.53 49.53 0 1 0 270 127.53 Z M358.28 54.66 A82.53 82.53 0 0 1 358.28 200.4 L354.21 192.75 A73.87 73.87 0 0 0 354.21 62.31 Z"/><path fill="currentColor" fill-rule="evenodd" d="M439.06 34 H505.06 A60 60 0 0 1 505.06 154 H439.06 Z M485.06 72 H505.06 A22 22 0 0 1 505.06 116 H485.06 Z"/><path fill="currentColor" d="M439.06 34 L485.06 34 L485.06 221.06 L439.06 221.06 Z M473.06 135 L525.06 135 L574.75 221.06 L522.75 221.06 Z"/><path fill="currentColor" d="M588.75 221.06 L642.75 221.06 L696.75 127.53 L750.75 221.06 L804.75 221.06 L696.75 34 Z M660.83 207.06 L732.67 207.06 L713.04 173.06 L680.46 173.06 Z"/></g><g transform="translate(-639.5 132.7)"><path fill="#1E3FC4" d="M859.76 116.31 L1243.17 116.31 Q1259.93 116.31 1251.55 130.82 L1207.83 206.55 Q1199.45 221.06 1182.69 221.06 L920.24 221.06 Q903.48 221.06 895.1 206.55 L851.38 130.82 Q843 116.31 859.76 116.31 Z"/><path fill="#fff" transform="translate(934.91 192.78) scale(0.26 -0.26) translate(-20 -34)" d="M20 34 L74 34 L128 127.53 L182 34 L213 34 L143.5 154.38 L148.5 163.04 L223 34 L236 34 L128 221.06 Z M92.08 48 L163.92 48 L144.29 82 L111.71 82 Z"/><g transform="translate(993.99 144.59) scale(0.26) translate(0 -34)"><path fill="#fff" d="M191.06 127.53 A95.53 95.53 0 1 1 159.45 56.54 L128.67 90.72 A49.53 49.53 0 1 0 145.06 127.53 Z M105.44 127.53 L191.06 127.53 A95.53 95.53 0 0 1 186.99 155.13 L105.44 155.13 Z"/><path fill="#1E3FC4" d="M160.57 178.34 A82.53 82.53 0 0 1 112.69 208.26 L110.89 199.79 A73.87 73.87 0 0 0 153.74 173.01 Z"/></g><path fill="#fff" d="M1049.48 144.59 L1079.35 144.59 L1079.35 157.6 L1062.49 157.6 L1062.49 163.22 L1076.36 163.22 L1076.36 174.15 L1062.49 174.15 L1062.49 179.77 L1079.35 179.77 L1079.35 192.78 L1049.48 192.78 Z"/><path fill="#fff" d="M1085.62 144.59 L1100.64 144.59 L1127.07 192.78 L1112.05 192.78 Z"/><path fill="#fff" d="M1085.62 144.59 L1098.63 144.59 L1098.63 192.78 L1085.62 192.78 Z"/><path fill="#fff" d="M1114.06 144.59 L1127.07 144.59 L1127.07 192.78 L1114.06 192.78 Z"/><path fill="#fff" d="M1133.33 144.59 L1168.03 144.59 L1168.03 157.6 L1157.19 157.6 L1157.19 192.78 L1144.17 192.78 L1144.17 157.6 L1133.33 157.6 Z"/></g></svg>`
const WHALE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 01-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 00-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 01-.465.137 9.597 9.597 0 00-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 001.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 011.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 01.415-.287.302.302 0 01.2.288.306.306 0 01-.31.307.303.303 0 01-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 01-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 01.016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 01-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z"/></svg>`
export const ENDORSEMENT = 'Built on DeepSeek Harness'

// The stage's memory point (DESIGN.md §11), after Cindy's login art: the mascot dissolving into the page, the stacked
// lockup on the dissolve and the endorsement under it on a band feathered into the page at both ends.
export const BRAND_INNER = `<img class="vora-stage-portrait" src="${STAGE_PORTRAIT_URL}" alt="" draggable="false"><div class="vora-stage-lockup" role="img" aria-label="Vora Agent, ${ENDORSEMENT}"><span class="vora-stage-wordmark">${WORDMARK_SVG}</span><span class="vora-stage-endorsement">${WHALE_SVG}${ENDORSEMENT}</span></div>`

export const BOOT_TITLE = '正在连接 Vora Agent'
// The stage holds at least this long from the page's start, so the brand does not flash past a returning user.
export const BOOT_MIN_MS = 800

// Cindy's handoff curves: the panel content rises 20px over 420ms; the brand block never moves (splash and login share
// one geometry), so the change of panel content is the whole transition.
export const STAGE_CSS = `
.vora-stage{position:fixed;inset:0;z-index:__GATE_LAYER__;display:grid;place-items:center;overflow:auto;padding:48px 24px;background:var(--vora-canvas,var(--dsw-alias-bg-base));color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:13px;line-height:1.5}
.vora-stage[data-entering]{animation:vora-stage-in var(--vora-panel-in,240ms ease-out)}
.vora-stage[data-closing]{animation:vora-stage-out 240ms ease-in forwards;pointer-events:none}
.vora-stage-column{display:flex;flex-direction:column;align-items:center;gap:32px;width:min(360px,100%)}
/* The portrait takes what the window's height leaves after the lockup, panel and foot, between 180 and 400px, so a
   short window shrinks the art instead of scrolling the panel away. It dissolves downward into the page; the lockup sits
   on the dissolve, past the point where the white shirt would still fight VORA's white ink in the dark theme. */
.vora-stage-brand{--stage-portrait-h:clamp(180px,calc((100dvh - 600px) / .7),400px);display:flex;flex-direction:column;align-items:center;width:100%;margin-bottom:-8px}
.vora-stage-portrait{display:block;flex:none;width:auto;height:var(--stage-portrait-h);aspect-ratio:700/720;-webkit-mask-image:linear-gradient(#000 34%,transparent 78%);mask-image:linear-gradient(#000 34%,transparent 78%);user-select:none;pointer-events:none}
.vora-stage-lockup{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;margin-top:calc(var(--stage-portrait-h) * -.3)}
.vora-stage-wordmark{display:block;color:var(--vora-ink,var(--dsw-alias-label-primary))}
.vora-stage-wordmark>svg{display:block;width:176px;height:auto}
/* A glass band with no edge of its own: it thins out over the outer quarter at each end, so it reads as a light
   pressed into the page rather than a chip (Cindy's script line over the art). */
.vora-stage-endorsement{display:flex;align-items:center;gap:6px;padding:5px 30px;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:11px;font-weight:500;line-height:14px;letter-spacing:.02em;white-space:nowrap;background:color-mix(in srgb,var(--vora-ink,var(--dsw-alias-label-primary)) 7%,transparent);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);-webkit-mask-image:linear-gradient(90deg,transparent,#000 24%,#000 76%,transparent);mask-image:linear-gradient(90deg,transparent,#000 24%,#000 76%,transparent)}
.vora-stage-endorsement>svg{display:block;flex:none;width:14px;height:14px}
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
