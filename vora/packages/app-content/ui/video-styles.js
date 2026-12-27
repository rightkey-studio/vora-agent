export const VIDEO_CSS = `
.org-video{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--org-media-bg);color:var(--org-media-text)}
.org-video video{display:block;width:100%;height:100%;object-fit:contain;cursor:pointer}
.org-video-big{position:absolute;left:50%;top:50%;width:56px;height:56px;min-height:0;margin:-28px 0 0 -28px;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:var(--org-media-overlay);color:var(--org-media-text)!important;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:background-color var(--org-fast)}
.org-video-big:hover{background:rgb(0 0 0 / 65%)}
.org-video-bar{position:absolute;left:12px;right:12px;bottom:12px;display:flex;align-items:center;gap:8px;height:36px;padding:0 6px;border-radius:999px;background:var(--org-media-overlay);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:opacity var(--org-base) var(--org-ease-out)}
.org-video[data-still] .org-video-bar{opacity:0}
.org-video[data-still]{cursor:none}
.org-video-button{flex:none;width:28px;height:28px;min-height:0;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:transparent;color:var(--org-media-text)!important}
.org-video-button:hover{background:rgb(255 255 255 / 16%)}
.org-video-time{flex:none;font-size:12px;font-variant-numeric:tabular-nums;opacity:.85}
.org-video-track{position:relative;flex:1;height:20px;cursor:pointer;touch-action:none}
.org-video-track::before,.org-video-track i{content:'';position:absolute;left:0;right:0;top:50%;height:3px;margin-top:-1.5px;border-radius:2px}
.org-video-track::before{background:rgb(255 255 255 / 25%)}
.org-video-track i{display:block;background:var(--org-media-text);transform-origin:left}
@media(prefers-reduced-motion:reduce){.org-video-bar{transition:none}}
`
