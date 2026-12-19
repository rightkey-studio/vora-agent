// DESIGN.md §0: the plugin reads --vora-* with the official fallback; dsh-theme owns every value. The login page is
// a "doing" screen (U-104): solid canvas and surface, thin lines, no glow behind it. The entry stage's own layout
// lives in stage.js, shared with the first frame.
export const STYLES = `
.vora-stage-actions{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;margin-top:auto}
.vora-stage-or{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;width:100%;color:var(--vora-faint,var(--dsw-alias-label-tertiary));font-size:12px;line-height:1}
.vora-stage-or i{height:1px;background:var(--vora-line,var(--dsw-alias-border-l2))}
/* The consent page's line (vora-frontend .agent-link): this computer — the browser, a light running along it while waiting. */
.vora-stage-wire{display:grid;grid-template-columns:auto 1fr auto;align-items:center;column-gap:6px;width:100%;box-sizing:border-box;margin:auto 0;padding:0 24px}
.vora-stage-wire-end{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;corner-shape:round;background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));box-shadow:0 0 0 1px var(--vora-line,var(--dsw-alias-border-l2));color:var(--vora-ink,var(--dsw-alias-label-primary))}
/* The light is a brighter stretch of the line itself (U-088): as thick as the line, no glow, clipped to the line between
   the two ends, so no frame reaches or covers either icon. It crosses at an even pace, then rests before the next pass. */
.vora-stage-wire-line{position:relative;height:1px;overflow:hidden;background:var(--vora-line,var(--dsw-alias-border-l2))}
.vora-stage-wire-line i{position:absolute;inset:0;background:linear-gradient(90deg,transparent,var(--vora-metal-tint,currentColor),transparent) no-repeat;background-size:40% 100%;background-position:-66.667% 0;animation:vora-wire-flow 2.4s linear infinite}
/* With a 40% wide image, -66.667% puts it just left of the line and 166.667% just right of it. */
@keyframes vora-wire-flow{0%{background-position:-66.667% 0}70%,100%{background-position:166.667% 0}}
@media (prefers-reduced-motion:reduce){.vora-stage-wire-line i{background-position:50% 0;animation:none}}
/* The one text field of a sign-in view (DESIGN.md §6.8): surface, 10px, a 1px line-strong edge that only turns muted
   on focus and error on a refusal; the error is a bubble out of the top-right corner, never a line under the field. */
.vora-field{position:relative;width:100%}
.vora-field-input{box-sizing:border-box;width:100%;height:40px;padding:0 14px;border:1px solid var(--vora-line-strong,var(--dsw-alias-border-l3));border-radius:var(--vora-radius-input,10px);background:var(--vora-surface,var(--dsw-alias-bg-layer-1));color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;font-size:14px;outline:none;transition:border-color var(--vora-duration-feedback,150ms)}
.vora-field-input::placeholder{color:var(--vora-faint,var(--dsw-alias-label-tertiary))}
.vora-field-input:focus{border-color:var(--vora-muted,var(--dsw-alias-label-secondary))}
.vora-field-input[aria-invalid="true"]{border-color:var(--vora-error,var(--dsw-alias-state-error-primary))}
.vora-field-input[data-code]{font-variant-numeric:tabular-nums;letter-spacing:.3em;text-align:center}
.vora-field-input[data-code]::placeholder{letter-spacing:normal}
.vora-field-bubble{position:absolute;right:0;bottom:calc(100% + 8px);z-index:1;max-width:100%;padding:6px 10px;border-radius:8px;background:var(--vora-error-soft,var(--dsw-alias-bg-layer-2));color:var(--vora-error,var(--dsw-alias-state-error-primary));font-size:12px;font-weight:500;line-height:1.4;text-align:left;transform-origin:calc(100% - 16px) 100%;animation:vora-pop-in var(--vora-pop-in,200ms ease-out)}
.vora-field-bubble::after{content:"";position:absolute;top:100%;right:12px;border:4px solid transparent;border-top-color:var(--vora-error-soft,var(--dsw-alias-bg-layer-2))}
/* Under the code step's button: change the address, send again. */
.vora-stage-links{display:flex;justify-content:space-between;align-items:center;width:100%;height:20px;font-size:12px}
.vora-stage-link{padding:0;border:0;background:transparent;color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;cursor:pointer;text-decoration:underline;text-decoration-color:transparent;text-underline-offset:2px;transition:text-decoration-color var(--vora-duration-feedback,150ms)}
.vora-stage-link:hover{text-decoration-color:currentColor}
.vora-stage-link[aria-busy]{color:var(--vora-muted,var(--dsw-alias-label-secondary));cursor:default}
.vora-stage-links[data-single]{justify-content:center}
.vora-stage-link[data-quiet]{color:var(--vora-muted,var(--dsw-alias-label-secondary))}
.vora-stage-link[data-quiet]:hover{color:var(--vora-ink,var(--dsw-alias-label-primary))}
/* A guest asked to sign in can close the stage: the top-right corner, as a full-window sheet's close. */
.vora-stage-dismiss{position:fixed;top:16px;right:16px;display:grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary));cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms),color var(--vora-duration-feedback,150ms)}
.vora-stage-dismiss:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));color:var(--vora-ink,var(--dsw-alias-label-primary))}
.vora-stage-hint{color:var(--vora-muted,var(--dsw-alias-label-secondary));font-variant-numeric:tabular-nums}
/* The other ways in: round buttons of one size in one row (U-027, U-052), each named by its tooltip (U-029). */
.vora-gate-secondary{position:relative;display:grid;place-items:center;width:100%;height:40px;padding:0 24px;border:1px solid var(--vora-line-strong,var(--dsw-alias-border-l3));border-radius:999px;background:transparent;color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;font-size:14px;font-weight:500;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms),transform var(--vora-motion-press,160ms ease-out)}
.vora-gate-secondary:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}
.vora-gate-secondary:active:not([aria-disabled]){transform:scale(.97)}
.vora-gate-secondary[aria-busy] .vora-gate-primary-label{color:transparent}
.vora-gate-secondary[aria-busy]::after{content:"";position:absolute;width:14px;height:14px;border:1.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:vora-spin .8s linear infinite}
.vora-gate-primary{position:relative;display:grid;place-items:center;width:100%;height:40px;padding:0 24px;border:0;border-radius:999px;background:var(--vora-primary,var(--dsw-alias-button-primary-fill));color:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted));font:inherit;font-size:14px;font-weight:500;cursor:pointer;transition:transform var(--vora-motion-press,160ms ease-out)}
.vora-gate-primary:active:not([aria-disabled]){transform:scale(.97)}
.vora-gate-primary[aria-disabled]{cursor:default}
.vora-gate-primary[aria-busy] .vora-gate-primary-label{color:transparent}
.vora-gate-primary[aria-busy]::after{content:"";position:absolute;width:14px;height:14px;border:1.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:vora-spin .8s linear infinite}
/* The consent row under the button, as on Cindy's and Vora's own sign-in. Signing in without it raises a field-level
   bubble under the checkbox (U-108), not a line of red text; above it would cover the button of the same ink. */
.vora-stage-consent{position:relative;display:flex;align-items:center;gap:6px;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:12px;white-space:nowrap}
.vora-stage-consent label{cursor:pointer}
.vora-stage-consent a{color:var(--vora-ink,var(--dsw-alias-label-primary));text-decoration:underline;text-underline-offset:2px}
.vora-stage-check{display:grid;flex:none;place-items:center;width:14px;height:14px;padding:0;border:1px solid var(--vora-line-strong,var(--dsw-alias-border-l3));border-radius:50%;background:transparent;color:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted));cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms),border-color var(--vora-duration-feedback,150ms)}
.vora-stage-check[data-state="checked"]{border-color:var(--vora-primary,var(--dsw-alias-button-primary-fill));background:var(--vora-primary,var(--dsw-alias-button-primary-fill))}
.vora-stage-check-mark{display:grid;place-items:center}
.vora-stage-bubble{position:absolute;top:calc(100% + 10px);left:-10px;padding:6px 10px;border-radius:8px;background:var(--vora-ink,var(--dsw-alias-label-primary));color:var(--vora-canvas,var(--dsw-alias-bg-base));font-size:12px;font-weight:500;line-height:1.4;transform-origin:17px 0;animation:vora-pop-in var(--vora-pop-in,200ms ease-out)}
.vora-stage-bubble::after{content:"";position:absolute;bottom:100%;left:13px;border:4px solid transparent;border-bottom-color:var(--vora-ink,var(--dsw-alias-label-primary))}
.vora-stage :focus,.vora-stage :focus-visible,.vora-account-trigger:focus,.vora-account-credits:focus,.vora-credits-panel:focus,.vora-account-menu :focus{outline:none}
/* The account seat at the foot of the sidebar (DESIGN.md §7.1): a 54px glass pill (U-061) on the sidebar. The avatar
   spans both rows; the name above the full email; the credit iris at the far end, a 32px circle spanning both rows.
   The menu trigger lies under the whole pill, so hovering anywhere but the iris deepens the pill one step without
   losing the glass. The rail keeps the avatar alone, a 36px circle like its other buttons. */
.vora-account{--account-fill:var(--vora-glass-thin,var(--dsw-alias-bg-layer-1));position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:auto auto;align-content:center;align-items:center;column-gap:10px;row-gap:1px;box-sizing:border-box;width:100%;min-width:0;height:40px;padding:0 6px;border-radius:999px;background:var(--account-fill);box-shadow:inset 0 0 0 1px var(--vora-edge-float,var(--dsw-alias-border-l1));-webkit-backdrop-filter:var(--vora-glass-thin-filter,none);backdrop-filter:var(--vora-glass-thin-filter,none);color:var(--vora-ink,var(--dsw-alias-label-primary));transition:background-color var(--vora-duration-feedback,150ms)}
.vora-account:has(> .vora-account-trigger:hover),.vora-account[data-open]{background:linear-gradient(color-mix(in srgb,currentColor 7%,transparent),color-mix(in srgb,currentColor 7%,transparent)),var(--account-fill)}
.vora-account>:not(.vora-account-trigger){position:relative;pointer-events:none}
.vora-account-seat{position:relative;width:100%;min-width:0}
.vora-account-above{position:absolute;left:0;right:0;bottom:calc(100% + 8px);z-index:2}
.vora-account-above:empty{display:none}
.vora-account>.vora-account-trigger{position:absolute;inset:0;width:auto;height:auto;padding:0;border:0;border-radius:inherit;background:transparent;cursor:pointer}
.vora-account-trigger{box-sizing:border-box;display:grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}
.vora-account-trigger:not([data-wide]):is(:hover,[data-state="open"]){background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}
.vora-settings-account{display:flex;align-items:center;gap:12px;padding:16px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.vora-settings-account>.vora-account-avatar{width:40px;height:40px;font-size:16px}
.vora-settings-account-text{flex:1;min-width:0}
.vora-settings-account-name{overflow:hidden;font-size:14px;line-height:20px;text-overflow:ellipsis;white-space:nowrap}
.vora-settings-account-detail{margin-top:4px;overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.vora-account-avatar{position:relative;display:grid;flex:none;place-items:center;box-sizing:border-box;width:32px;height:32px;overflow:hidden;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1));border-radius:50%;corner-shape:round;background:var(--vora-glass-thin,var(--dsw-alias-bg-layer-1));color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:14px;font-weight:500}
.vora-account-avatar[data-picture]{border:0}
.vora-account-avatar[data-waiting]{border:0;background:color-mix(in srgb,currentColor 12%,transparent);animation:vora-avatar-wait 1.1s ease-in-out infinite alternate}
.vora-account-picture{width:100%;height:100%;object-fit:cover;user-select:none;-webkit-user-drag:none;animation:vora-fade-in 200ms ease-out}
.vora-account>.vora-account-avatar{grid-row:1/3;width:28px;height:28px;font-size:13px}
@keyframes vora-avatar-wait{from{opacity:.55}to{opacity:1}}
.vora-account-name{grid-column:2;grid-row:1;overflow:hidden;font-size:14px;font-weight:600;line-height:18px;text-overflow:ellipsis;white-space:nowrap}
.vora-account-sub{grid-column:2;grid-row:2;overflow:hidden;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:10px;line-height:13px;text-overflow:ellipsis;white-space:nowrap}
.vora-account>.vora-account-credits{pointer-events:auto}
.vora-account-credits{grid-column:3;grid-row:1/3;display:grid;place-items:center;box-sizing:border-box;width:28px;height:28px;min-height:28px;padding:0;border:0;border-radius:50%;corner-shape:round;background:transparent;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}
.vora-account-credits:is(:hover,[data-state="open"]){background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}
/* The balance opens as the menus' glass panel; rows are label left, amount right, one size (U-106). */
.vora-credits-panel{position:relative;z-index:70;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;min-width:200px;padding:6px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-card,16px);background:var(--vora-glass-panel,var(--dsw-alias-bg-layer-3));-webkit-backdrop-filter:var(--vora-glass-panel-filter,none);backdrop-filter:var(--vora-glass-panel-filter,none);box-shadow:var(--vora-glass-shadow,none);color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:13px;transform-origin:var(--radix-popover-content-transform-origin);animation:vora-pop-in var(--vora-pop-in,200ms ease-out)}
.vora-credits-panel[data-state="closed"]{animation:vora-pop-out var(--vora-pop-out,130ms ease-in) forwards;pointer-events:none}
.vora-credits-row{display:flex;align-items:center;justify-content:space-between;gap:16px;height:34px;padding:0 10px}
.vora-credits-label{color:var(--vora-muted,var(--dsw-alias-label-secondary))}
.vora-credits-value{display:inline-flex;align-items:center;gap:6px;font-weight:500;font-variant-numeric:tabular-nums}
.vora-credits-value[data-unknown]{color:var(--vora-muted,var(--dsw-alias-label-secondary));font-weight:400}
.vora-credit-iris{flex:none}
.vora-credit-iris-rim{stroke:rgb(0 0 0 / 35%)}
/* Its menu is every menu's glass panel with the one gliding hover (U-044, U-103), the same as the sidebar's 更多. */
.vora-account-menu{--pc-instant:180ms;--pc-ease-out:cubic-bezier(.16,1,.3,1);--pc-ease-in:cubic-bezier(.4,0,1,1);position:relative;z-index:70;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;min-width:200px;padding:6px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-card,16px);background:var(--vora-glass-panel,var(--dsw-alias-bg-layer-3));-webkit-backdrop-filter:var(--vora-glass-panel-filter,none);backdrop-filter:var(--vora-glass-panel-filter,none);box-shadow:var(--vora-glass-shadow,none);color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:13px;transform-origin:var(--radix-dropdown-menu-content-transform-origin);animation:vora-pop-in var(--vora-pop-in,200ms ease-out)}
.vora-account-menu[data-state="closed"]{animation:vora-pop-out var(--vora-pop-out,130ms ease-in) forwards;pointer-events:none}
.vora-account-glide{position:absolute;left:0;top:0;z-index:0;border-radius:var(--vora-radius-input,10px);background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));opacity:0;pointer-events:none}
.vora-account-item{position:relative;z-index:1;box-sizing:border-box;display:flex;align-items:center;gap:8px;height:34px;padding:0 10px;border-radius:var(--vora-radius-input,10px);white-space:nowrap;cursor:pointer;outline:none}
.vora-account-item svg{flex:none;color:var(--vora-muted,var(--dsw-alias-label-secondary))}
.vora-account-item-label{flex:1;min-width:0}
.vora-account-item[data-disabled]{color:var(--vora-muted,var(--dsw-alias-label-secondary));cursor:default}
/* Under the new-conversation composer (hero-start.js): the block hangs below the input bar out of flow, so the card
   keeps the hero's centre (KB-263). Its left edge is the card's: the bar pads its sides by the composer clearance. */
[data-composer-seat] :has(>.vora-hero-start){position:relative}
.vora-hero-start{position:absolute;top:calc(100% + 10px);left:var(--dsh-composer-side-clearance,0px);right:var(--dsh-composer-side-clearance,0px);display:flex;flex-direction:column;gap:10px;animation:vora-fade-in var(--vora-panel-in,240ms ease-out)}
.vora-hero-ways{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-left:4px}
.vora-hero-ways-lead{color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:12px}
.vora-hero-way{display:inline-flex;align-items:center;gap:6px;height:32px;min-height:32px;padding:0 12px 0 10px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-full,9999px);background:var(--vora-glass-thin,var(--dsw-alias-bg-layer-1));backdrop-filter:var(--vora-glass-thin-filter,none);color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;font-size:13px;white-space:nowrap;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}
.vora-hero-way:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}
.vora-hero-way svg{flex:none;color:var(--vora-muted,var(--dsw-alias-label-secondary))}
.vora-hero-way[aria-busy]{color:var(--vora-muted,var(--dsw-alias-label-secondary));cursor:progress}
.vora-hero-suggestions{display:flex;flex-direction:column;align-items:flex-start}
.vora-hero-tasks{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:2px}
.vora-hero-glide{position:absolute;left:0;top:0;z-index:0;border-radius:var(--vora-radius-full,9999px);background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));opacity:0;pointer-events:none}
.vora-hero-task{position:relative;z-index:1;display:inline-flex;align-items:center;gap:10px;max-width:100%;height:36px;min-height:36px;padding:0 12px;border:0;border-radius:var(--vora-radius-full,9999px);background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary));font:inherit;font-size:14px;cursor:pointer;transition:color var(--vora-duration-feedback,150ms)}
.vora-hero-task[data-menu-active]{color:var(--vora-ink,var(--dsw-alias-label-primary))}
.vora-hero-task svg{flex:none}
.vora-hero-task-label{overflow:hidden;min-width:0;text-overflow:ellipsis;white-space:nowrap}
.vora-hero-foot{display:flex;gap:4px;padding-left:4px;opacity:0;transition:opacity var(--vora-duration-feedback,150ms)}
.vora-hero-suggestions:hover .vora-hero-foot{opacity:1}
.vora-hero-foot-action{display:inline-flex;align-items:center;gap:4px;height:24px;min-height:24px;padding:0 8px;border:0;border-radius:var(--vora-radius-full,9999px);background:transparent;color:var(--vora-faint,var(--dsw-alias-label-tertiary));font:inherit;font-size:12px;cursor:pointer}
.vora-hero-foot-action:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));color:var(--vora-muted,var(--dsw-alias-label-secondary))}
.vora-hero-start :focus,.vora-hero-start :focus-visible{outline:none}
/* Settings → Models, after the providers list (model-sources.js): one list of the sources that need no API key. */
.vora-sources{display:flex;flex-direction:column;gap:8px;margin-top:24px}
.vora-sources-title{margin:0;color:var(--vora-faint,var(--dsw-alias-label-tertiary));font-size:12px;font-weight:500}
.vora-sources-list{display:flex;flex-direction:column;border:1px solid var(--vora-line,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-card,16px);overflow:hidden}
.vora-source+.vora-source{border-top:1px solid var(--vora-line,var(--dsw-alias-border-l1))}
.vora-source-row{display:flex;align-items:center;gap:12px;padding:10px 14px 10px 10px}
.vora-source-toggle{display:flex;flex:1;align-items:center;gap:12px;min-width:0;padding:4px;border:0;border-radius:var(--vora-radius-input,10px);background:transparent;color:inherit;font:inherit;text-align:left}
button.vora-source-toggle{cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}
button.vora-source-toggle:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}
.vora-source-mark{display:grid;flex:none;place-items:center;width:32px;height:32px;border-radius:var(--vora-radius-sm,8px);background:var(--vora-control,var(--dsw-alias-bg-layer-2));color:var(--vora-ink,var(--dsw-alias-label-primary))}
.vora-source-glyph{font-size:14px;font-weight:700}
/* An account picture is the whole mark: a round photo (U-139), not a picture inside the square tile. */
.vora-source-mark:has(>.vora-account-avatar){background:none}
.vora-source-mark>.vora-account-avatar{width:100%;height:100%}
.vora-source-name{display:flex;flex:1;flex-direction:column;min-width:0}
.vora-source-title{font-size:14px;font-weight:500}
.vora-source-sub{overflow:hidden;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:12px;text-overflow:ellipsis;white-space:nowrap}
.vora-source-status{display:inline-flex;flex:none;align-items:center;gap:6px;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:12px;white-space:nowrap}
.vora-source-status i{width:7px;height:7px;border-radius:50%;background:var(--vora-faint,var(--dsw-alias-label-tertiary))}
.vora-source-status[data-tone="ok"] i{background:var(--vora-success,var(--dsw-alias-state-success-primary))}
.vora-source-status[data-tone="warn"] i{background:var(--vora-warning,var(--dsw-alias-state-warning-primary))}
.vora-source-chevron{display:grid;flex:none;color:var(--vora-faint,var(--dsw-alias-label-tertiary));transition:transform var(--vora-duration-feedback,150ms)}
.vora-source[data-open] .vora-source-chevron{transform:rotate(180deg)}
.vora-source-action{flex:none;height:30px;min-height:30px;padding:0 12px;border:1px solid var(--vora-line,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-button,12px);background:var(--vora-control,var(--dsw-alias-bg-layer-2));color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;font-size:13px;white-space:nowrap;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}
.vora-source-action:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}
.vora-source-action[data-variant="primary"]{border-color:transparent;background:var(--vora-primary,var(--dsw-alias-button-primary-fill));color:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted))}
.vora-source-action[data-variant="primary"]:hover{background:var(--vora-primary-hover,var(--dsw-alias-button-primary-fill-hover))}
.vora-source-action[aria-disabled]{opacity:.45;cursor:default}
.vora-source-action[aria-busy]{cursor:progress}
.vora-source-details{display:flex;flex-direction:column;gap:8px;padding:0 18px 14px 62px;font-size:12px}
.vora-source-fact{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px}
.vora-source-fact-label{color:var(--vora-muted,var(--dsw-alias-label-secondary))}
.vora-source-fact-dots{height:0;border-bottom:1px dotted var(--vora-line,var(--dsw-alias-border-l1))}
.vora-source-fact-value{font-variant-numeric:tabular-nums}
.vora-source-links{display:flex;gap:4px;margin-left:-8px}
.vora-source-link{height:26px;min-height:26px;padding:0 8px;border:0;border-radius:var(--vora-radius-input,10px);background:transparent;color:var(--vora-accent-text,var(--dsw-alias-link));font:inherit;font-size:12px;cursor:pointer}
.vora-source-link:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}
.vora-source-meter{display:flex;flex-direction:column;gap:5px}
.vora-source-meter-head{display:flex;justify-content:space-between;gap:12px;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-variant-numeric:tabular-nums}
.vora-source-meter-track{height:6px;border-radius:var(--vora-radius-full,9999px);background:var(--vora-accent-soft,var(--dsw-alias-bg-layer-2));overflow:hidden}
.vora-source-meter-fill{display:block;height:100%;border-radius:inherit;background:var(--vora-accent,var(--dsw-alias-state-business-primary))}
.vora-source-switch{display:flex;align-items:center;gap:12px;margin-top:2px}
.vora-source-switch-text{display:flex;flex:1;flex-direction:column;min-width:0;font-size:13px}
.vora-source-switch-note{color:var(--vora-faint,var(--dsw-alias-label-tertiary));font-size:12px}
.vora-switch{position:relative;flex:none;width:32px;height:18px;min-height:18px;padding:0;border:1px solid var(--vora-line-strong,var(--dsw-alias-border-l2));border-radius:var(--vora-radius-full,9999px);background:var(--vora-control,var(--dsw-alias-bg-layer-2));cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}
.vora-switch[data-state="checked"]{border-color:transparent;background:var(--vora-accent,var(--dsw-alias-state-business-primary))}
.vora-switch[aria-busy]{cursor:progress;opacity:.6}
.vora-switch-thumb{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--vora-faint,var(--dsw-alias-label-tertiary));transition:transform var(--vora-duration-feedback,150ms)}
.vora-switch[data-state="checked"] .vora-switch-thumb{transform:translateX(14px);background:var(--vora-on-accent,var(--dsw-alias-label-primary-inverted))}
.vora-sources :focus,.vora-sources :focus-visible{outline:none}
@keyframes vora-pop-in{from{opacity:0;transform:scale(.9)}}
@keyframes vora-pop-out{to{opacity:0;transform:scale(.95)}}
@media (prefers-reduced-motion:reduce){.vora-field-bubble,.vora-stage-bubble,.vora-account-menu,.vora-credits-panel{animation-name:vora-fade-in}:is(.vora-account-menu,.vora-credits-panel)[data-state="closed"]{animation-name:vora-fade-out}.vora-gate-primary{transition:none}.vora-account-avatar[data-waiting]{animation:none}}
@keyframes vora-fade-in{from{opacity:0}}
@keyframes vora-fade-out{to{opacity:0}}
`
