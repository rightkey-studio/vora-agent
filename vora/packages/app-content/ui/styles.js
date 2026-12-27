export const CSS = `
.dshp-content,.org-social-dialog,.org-social-menu,.org-social-overlay,.org-social-tooltip{
 /* Vora contract from dsh-theme (--vora-*) with the official DSH look as fallback (DESIGN.md §0, §2). */
 --org-text:var(--vora-ink,var(--dsw-alias-label-primary,light-dark(#13100f,#fdf9f6)));
 --org-text-secondary:var(--vora-muted,var(--dsw-alias-label-secondary,light-dark(#686563,#d5d2cf)));
 --org-text-tertiary:var(--vora-faint,var(--dsw-alias-label-tertiary,light-dark(#888481,#b4b1ae)));
 --org-border:var(--vora-line,var(--dsw-alias-border-l1,light-dark(rgb(0 0 0 / 4%),rgb(255 255 255 / 6%))));
 --org-border-control:var(--vora-line-strong,var(--dsw-alias-border-l2,light-dark(rgb(0 0 0 / 10%),rgb(255 255 255 / 12%))));
 --org-panel:var(--vora-elevate,var(--dsw-alias-bg-layer-1,light-dark(#fff,#252321)));
 --org-panel-soft:var(--vora-control,var(--dsw-alias-bg-layer-2,light-dark(#fff,#2e2c2a)));
 --org-skeleton:var(--dsw-alias-bg-skeleton,light-dark(rgb(0 0 0 / 4%),rgb(255 255 255 / 8%)));
 --org-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,light-dark(rgb(43 33 24 / 6%),rgb(255 255 255 / 8%))));
 --org-active:var(--dsw-alias-interactive-bg-active,light-dark(rgb(43 33 24 / 10%),rgb(255 255 255 / 14%)));
 --org-accent:var(--vora-primary,var(--dsw-alias-state-business-primary,light-dark(#e76312,#fd8449)));
 --org-on-accent:var(--vora-on-primary,#fff);
 --org-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));
 --org-link:var(--vora-accent-text,var(--dsw-alias-link,light-dark(#b74d0d,#fd8449)));
 --org-danger:var(--vora-error,var(--dsw-alias-state-error-primary,light-dark(#ec1313,#f25a5a)));
 --org-tooltip:var(--vora-ink,var(--dsw-alias-tooltip-bg,light-dark(#2e2c2a,#474442)));--org-on-tooltip:var(--vora-canvas,#fff);
 --org-media-bg:var(--vora-frame,#0b0a09);--org-media-text:var(--vora-on-media,#f5f3f1);--org-media-overlay:rgb(0 0 0 / 45%);
 --org-radius-pill:var(--vora-radius-button,var(--dsw-radius-sm,8px));--org-radius-control:var(--vora-radius-input,8px);--org-radius-sm:var(--vora-radius-sm,8px);--org-radius-surface:var(--vora-radius-card,12px);--org-button-height:32px;
 --org-primary-fill:var(--vora-primary,var(--dsw-alias-button-primary-fill,light-dark(#13100f,#fdf9f6)));--org-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,light-dark(#fff,#383533)));--org-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,light-dark(#474442,#f1edea)));--org-primary-pressed:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,light-dark(#474442,#f1edea)));
 --org-segment-track:color-mix(in srgb,var(--org-text) 6%,transparent);
 --org-float-surface:var(--vora-glass-panel,var(--dsw-specific-menu,var(--org-panel)));--org-float-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));--org-shadow-menu:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 12px 32px rgb(0 0 0 / 18%)));
 --org-scrim:var(--vora-scrim,var(--dsw-alias-bg-mask-1,rgb(0 0 0 / 40%)));--org-scrim-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,none));
 --org-instant:80ms;--org-fast:150ms;--org-base:200ms;--org-enter:250ms;
 --org-ease-out:cubic-bezier(0.16,1,0.3,1);--org-ease-in:cubic-bezier(0.4,0,1,1);--org-ease-move:cubic-bezier(0.4,0,0.2,1);
 /* Portals go to body (a glass ancestor would contain fixed layers), so the layers sit above the host page. */
 --org-layer-scrim:var(--vora-z-scrim);--org-layer-modal:var(--vora-z-modal);--org-layer-float:var(--vora-z-float);
 color:var(--org-text);font-family:var(--dsw-font-family,-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif);font-size:13px;line-height:1.5
}
/* On the page, panels are surface; portaled dialogs and menus keep the elevated layer above. */
.dshp-content{--org-panel:var(--vora-surface,var(--dsw-alias-bg-layer-1,light-dark(#fff,#252321)));width:100%;height:100%;min-height:0;min-width:0;container-type:inline-size;box-sizing:border-box}
.dshp-content *{box-sizing:border-box}
.dshp-content button{font:inherit;color:inherit}
@media(forced-colors:active){.dshp-content,.org-social-dialog,.org-social-menu{--org-text:CanvasText;--org-text-secondary:CanvasText;--org-text-tertiary:CanvasText;--org-panel:Canvas;--org-panel-soft:Canvas;--org-border:CanvasText;--org-border-control:CanvasText;--org-accent:Highlight;--org-media-bg:Canvas;--org-media-text:CanvasText}}
`
