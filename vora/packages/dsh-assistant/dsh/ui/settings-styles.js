// The partner settings drawer, its dialogs and controls (DESIGN.md §5, §6,
// §7.3). Reads the chat's --pc-* token layer; nothing here names a colour.
export const SETTINGS_CSS = `
.pc-scrim{position:absolute;inset:0;z-index:var(--pc-layer-modal);background:var(--pc-scrim);-webkit-backdrop-filter:var(--pc-scrim-filter);backdrop-filter:var(--pc-scrim-filter);animation:pc-fade var(--pc-fast) var(--pc-ease-out)}
.pc-scrim[data-state="closed"]{animation:pc-fade-out var(--pc-fast) var(--pc-ease-in) forwards}
.pc-scrim[data-layer="confirm"]{z-index:var(--pc-layer-confirm)}

/* The drawer slides in from the right like a detail overlay (DESIGN §7.3) and fills the chat's height. */
.pc-drawer{position:absolute;top:0;right:0;bottom:0;z-index:var(--pc-layer-modal);display:flex;flex-direction:column;width:min(448px,100%);min-width:0;border-left:1px solid var(--pc-line);background:var(--pc-card);box-shadow:var(--pc-float-shadow);color:var(--pc-t1);outline:none;animation:pc-drawer-in var(--pc-base) var(--pc-ease-out)}
.pc-drawer[data-state="closed"]{animation:pc-drawer-out var(--pc-fast) var(--pc-ease-in) forwards}
.pc-drawer-head{flex:none;display:flex;align-items:center;gap:4px;height:56px;min-width:0;padding:0 12px 0 20px;border-bottom:1px solid var(--pc-line)}
.pc-drawer-head>.pc-icon-button:first-child{margin-left:-8px}
.pc-drawer-head .pc-icon-button{width:32px;height:32px}
.pc-drawer-title{flex:1;min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px;font-weight:600;line-height:1.5}
.pc-drawer-body{flex:1;display:flex;flex-direction:column;gap:16px;min-height:0;padding:20px;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}

.pc-settings-home{display:flex;flex-direction:column;gap:20px}
.pc-settings-identity{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;text-align:center}
.pc-avatar-change{display:inline-flex;padding:0;border:0;border-radius:50%;background:transparent;transition:box-shadow var(--pc-fast) var(--pc-ease-out)}
.pc-avatar-change:hover{box-shadow:0 0 0 2px var(--pc-line2)}
.pc-settings-identity .dshp-assistant-avatar.pc-avatar-large{width:64px;height:64px}
.pc-settings-identity .pc-avatar-large svg{width:28px;height:28px}
.pc-settings-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px;font-weight:600;line-height:1.5}
.pc-settings-description{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:var(--pc-t2);font-size:12px;line-height:1.5}
.pc-group-list{display:flex;flex-direction:column;border:1px solid var(--pc-line);border-radius:var(--pc-radius-card);overflow:hidden}
.pc-group-row{display:flex;align-items:center;gap:12px;min-width:0;min-height:48px;padding:0 12px 0 16px;border:0;background:transparent;text-align:left;transition:background-color var(--pc-fast) var(--pc-ease-out)}
.pc-group-row+.pc-group-row{border-top:1px solid var(--pc-line)}
.pc-group-row:hover{background:var(--pc-hover)}
.pc-group-name{flex:none;font-size:14px;font-weight:500}
.pc-group-note{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--pc-t3);font-size:12px;text-align:right}
.pc-group-chevron{flex:none;color:var(--pc-t3)}
.pc-group-caption{padding:8px 16px 6px;border-bottom:1px solid var(--pc-line);background:var(--pc-inset);color:var(--pc-t3);font-size:12px}
.pc-group-caption+.pc-group-row{border-top:0}

/* The engines page: one card per engine; Codex's card spells out where the connection comes from, link by link. */
.pc-engine{display:flex;flex-direction:column;min-width:0;border:1px solid var(--pc-line);border-radius:var(--pc-radius-card);overflow:hidden}
.pc-engine-head{display:flex;align-items:center;gap:10px;min-width:0;padding:14px 16px}
.pc-engine-name{margin:0;font-size:14px;font-weight:600;line-height:1.5}
.pc-engine-status{display:inline-flex;align-items:center;gap:6px;margin-left:auto;color:var(--pc-t3);font-size:12px;white-space:nowrap}
.pc-engine-status::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.pc-engine-status[data-tone="ok"]{color:var(--pc-ok)}
.pc-engine-status[data-tone="warn"]{color:var(--pc-warn)}
.pc-engine-body{display:flex;flex-direction:column;gap:12px;min-width:0;padding:0 16px 16px}
.pc-engine-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:8px 16px;border-top:1px solid var(--pc-line)}
.pc-engine-meta{color:var(--pc-t3);font-size:12px}
.pc-engine-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.pc-engine-actions>a.pc-button{color:var(--pc-t1);text-decoration:none}
.pc-engine-chain{display:flex;flex-direction:column;margin:0;padding:10px 14px;border-radius:var(--pc-radius-input);background:var(--pc-inset);list-style:none}
.pc-engine-link{position:relative;display:grid;grid-template-columns:14px minmax(0,1fr) auto;column-gap:10px;align-items:start;padding:6px 0}
.pc-engine-link::before{content:"";position:absolute;left:6px;top:20px;bottom:-8px;width:2px;border-radius:1px;background:var(--pc-line2);transition:background-color var(--pc-base) var(--pc-ease-out)}
.pc-engine-link:last-child::before{display:none}
.pc-engine-link[data-state="ok"]::before{background:color-mix(in srgb,var(--pc-ok) 45%,transparent)}
.pc-engine-knot{width:14px;height:14px;margin-top:3px;border:2px solid var(--pc-line2);border-radius:50%;background:var(--pc-card);transition:border-color var(--pc-base) var(--pc-ease-out),background-color var(--pc-base) var(--pc-ease-out)}
.pc-engine-link[data-state="ok"] .pc-engine-knot{border-color:var(--pc-ok)}
.pc-engine-link[data-state="broken"] .pc-engine-knot{border-color:var(--pc-warn);background:var(--pc-warn)}
.pc-engine-link[data-state="missing"] .pc-engine-knot{border-style:dashed}
.pc-engine-link[data-state="off"] .pc-engine-knot{border-color:var(--pc-t3)}
.pc-engine-link-name{font-size:13px;font-weight:500;line-height:1.6}
.pc-engine-link-tag{color:var(--pc-t3);font-size:12px;line-height:1.6;white-space:nowrap}
.pc-engine-link[data-state="broken"] .pc-engine-link-tag{color:var(--pc-warn)}
.pc-engine-link-detail{grid-column:2/4;display:flex;flex-direction:column;min-width:0;color:var(--pc-t3);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.pc-engine-link-detail>[data-path]{font-family:var(--pc-mono);font-size:11.5px}

.pc-settings-page{display:flex;flex-direction:column;gap:20px;min-width:0;animation:pc-page-in var(--pc-base) var(--pc-ease-out)}
.pc-settings-section{display:flex;flex-direction:column;gap:8px;min-width:0}
.pc-settings-heading{display:flex;align-items:baseline;gap:6px;margin:0;font-size:13px;font-weight:600;line-height:1.5}
.pc-count{color:var(--pc-t3);font-size:12px;font-weight:400}
.pc-settings-empty{margin:0;padding:12px 0;color:var(--pc-t3);font-size:13px}
.pc-settings-foot{display:flex;justify-content:flex-end;padding-top:4px}

.pc-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.pc-field-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}
.pc-save-status{display:inline-flex;align-items:baseline;gap:6px;color:var(--pc-t3);font-size:12px}
.pc-save-status[data-status="failed"]{color:var(--pc-error)}
.pc-save-retry{padding:0;border:0;background:transparent;color:var(--pc-link);font:inherit;cursor:pointer}
.pc-settings-text{margin:0;color:var(--pc-t2);font-size:13px;line-height:1.6}
.pc-folder-path{padding:8px 12px;border-radius:8px;background:var(--pc-hover);font-size:12px;overflow-wrap:anywhere}
.pc-search-form{display:flex;gap:8px;min-width:0}
.pc-history-list{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
.pc-history-hit{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:1px solid var(--pc-line);border-radius:var(--pc-radius-input)}
.pc-history-meta{color:var(--pc-t3);font-size:12px}
.pc-history-text{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:4;font-size:13px;line-height:1.6;overflow-wrap:anywhere}
.pc-manage{padding-top:4px}

.pc-field-label{display:flex;align-items:baseline;gap:8px;color:var(--pc-t2);font-size:12px;font-weight:500}
.pc-field-optional{color:var(--pc-t3);font-weight:400}
.pc-field-error{margin:0;color:var(--pc-error);font-size:12px;overflow-wrap:anywhere}
.pc-text-input{width:100%;min-width:0;height:32px;padding:0 14px;border:1px solid var(--pc-line2);border-radius:var(--pc-radius-action);background:var(--pc-card);color:var(--pc-t1);font:inherit;font-size:13px;transition:border-color var(--pc-fast) var(--pc-ease-out),box-shadow var(--pc-fast) var(--pc-ease-out)}
.pc-text-input:focus{outline:none;border-color:var(--pc-t2)}
.pc-text-input::placeholder{color:var(--pc-t3)}
.dshp-partner-panel :is(.pc-text-input,.pc-textarea)[aria-invalid="true"]{border-color:var(--pc-error)}
.pc-field .pc-textarea{line-height:1.6;background:var(--pc-card)}

.pc-avatar-picker{display:flex;flex-direction:column;align-items:flex-start;gap:12px;min-width:0}
.pc-avatar-picker .dshp-assistant-avatar.pc-avatar-current{width:56px;height:56px}
.pc-avatar-picker .pc-avatar-current svg{width:24px;height:24px}
.pc-gallery{display:flex;flex-wrap:wrap;gap:4px}
.pc-gallery-item{position:relative;display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;padding:2px;border:0;border-radius:50%;background:transparent;transition:box-shadow var(--pc-fast) var(--pc-ease-out)}
.pc-gallery-item .dshp-assistant-avatar{width:36px;height:36px}
.pc-gallery-item:hover{box-shadow:0 0 0 2px var(--pc-line2)}
.pc-gallery-item[aria-checked="true"]{box-shadow:0 0 0 2px var(--pc-line2)}
.pc-gallery-check{position:absolute;right:-2px;bottom:-2px;padding:2px;border-radius:50%;background:var(--pc-accent);color:var(--pc-on-accent);box-shadow:0 0 0 2px var(--pc-card);opacity:0;transform:scale(.5);transition:opacity var(--pc-fast) var(--pc-ease-out),transform var(--pc-fast) var(--pc-ease-out);pointer-events:none}
.pc-gallery-item[aria-checked="true"] .pc-gallery-check{opacity:1;transform:none}

.pc-setting-rows{display:flex;flex-direction:column}
.pc-setting-row{display:flex;align-items:center;gap:16px;min-width:0;min-height:52px;padding:8px 0}
.pc-setting-rows>.pc-setting-row+.pc-setting-row,.pc-settings-page>.pc-setting-row+.pc-setting-row{border-top:1px solid var(--pc-line)}
.pc-setting-label{display:flex;flex:1;flex-direction:column;gap:2px;min-width:0;font-size:13px;font-weight:500}
.pc-setting-note{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:var(--pc-t3);font-size:12px;font-weight:400;line-height:1.5}
.pc-setting-control{display:flex;flex:none;align-items:center}
.pc-setting-value{color:var(--pc-t3);font-size:13px}

/* One width for every Select of a column, so the arrows share one right edge (U-021). */
.pc-select-trigger{display:inline-flex;align-items:center;gap:6px;width:200px;min-width:0;height:32px;padding:0 8px 0 12px;border:1px solid var(--pc-line2);border-radius:var(--pc-radius-action);background:transparent;color:var(--pc-t1);font-size:12px;font-weight:500;text-align:left;transition:background-color var(--pc-fast) var(--pc-ease-out)}
.pc-select-trigger:hover:not([aria-disabled="true"]),.pc-select-trigger[data-state="open"]{background:var(--pc-hover)}
.pc-select-trigger[aria-busy="true"]{opacity:.6}
.pc-select-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-select-trigger[data-state="open"]>.pc-chevron{transform:rotate(180deg)}
.pc-menu{z-index:var(--pc-layer-float);min-width:max(8em,var(--radix-select-trigger-width,0px));max-width:min(320px,calc(100vw - 24px));max-height:min(360px,var(--radix-select-content-available-height,360px));overflow:auto;padding:6px;border:0;border-radius:var(--pc-radius-card);background:var(--pc-float);-webkit-backdrop-filter:var(--pc-float-filter);backdrop-filter:var(--pc-float-filter);box-shadow:var(--pc-float-shadow);color:var(--pc-t1);font-size:13px;animation:pc-reveal var(--pc-fast) var(--pc-ease-out)}
.pc-menu[data-state="closed"]{animation:pc-fade-out var(--pc-instant) var(--pc-ease-in) forwards}
.pc-menu-item{position:relative;display:flex;align-items:center;gap:8px;min-height:34px;padding:0 10px;border-radius:8px;outline:none;cursor:pointer;user-select:none}
.pc-menu-item[data-highlighted]{background:var(--pc-hover)}
.pc-menu-item[data-disabled]{opacity:.45;cursor:default}
.pc-menu-item[data-kind="hint"]{opacity:1;padding-block:6px}
.pc-menu-item[data-kind="hint"] .pc-menu-text{flex-direction:column;align-items:flex-start;gap:2px;white-space:normal}
.pc-menu-item[data-kind="hint"] .pc-menu-text>span:first-child{color:var(--pc-t2)}
.pc-menu-item[data-kind="hint"] .pc-menu-note{margin-left:0;overflow-wrap:anywhere}
.pc-menu-text{display:flex;flex:1;align-items:baseline;gap:8px;min-width:0;overflow:hidden;white-space:nowrap}
.pc-menu-text>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis}
.pc-menu-note{flex:none;margin-left:auto;color:var(--pc-t3);font-size:12px}
.pc-menu-check{display:inline-flex;flex:none;width:14px;margin-left:auto;color:var(--pc-link)}
.pc-menu-label{padding:6px 10px 4px;color:var(--pc-t3);font-size:12px}
.pc-menu-separator{height:1px;margin:4px 0;background:var(--pc-line)}

.pc-toggle{position:relative;flex:none;width:36px;height:20px;padding:0;border:0;border-radius:10px;background:var(--pc-line2);transition:background-color var(--pc-fast) var(--pc-ease-out)}
.pc-toggle::before{content:"";position:absolute;inset:-4px -2px}
.pc-toggle[data-state="checked"]{background:var(--pc-accent)}
.pc-toggle[aria-busy="true"]{opacity:.6}
.pc-toggle-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-static-neutral-bluish-00,#fff);box-shadow:0 1px 2px rgb(0 0 0 / 30%);transform:translateX(2px);transition:transform var(--pc-base) var(--pc-ease-out)}
.pc-toggle-thumb[data-state="checked"]{transform:translateX(18px)}
.pc-toggle-list{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
.pc-toggle-row{display:flex;align-items:center;gap:16px;min-width:0;min-height:52px;padding:8px 0}
.pc-toggle-row+.pc-toggle-row{border-top:1px solid var(--pc-line)}
.pc-toggle-text{display:flex;flex:1;flex-direction:column;gap:2px;min-width:0}
.pc-toggle-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:500}
.pc-toggle-note{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:var(--pc-t3);font-size:12px;line-height:1.5;overflow-wrap:anywhere}

.pc-memory-list{display:flex;flex-direction:column;margin:0;padding:0;border:1px solid var(--pc-line);border-radius:var(--pc-radius-card);list-style:none;overflow:hidden}
.pc-memory-entry+.pc-memory-entry{border-top:1px solid var(--pc-line)}
.pc-memory-head{display:flex;align-items:center;gap:8px;width:100%;min-width:0;min-height:44px;padding:6px 12px;border:0;background:transparent;text-align:left;transition:background-color var(--pc-fast) var(--pc-ease-out)}
.pc-memory-head:hover{background:var(--pc-hover)}
.pc-memory-title{flex:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:500}
.pc-memory-note{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--pc-t3);font-size:12px}
.pc-memory-head .pc-chip{flex:none;align-self:center}
.pc-memory-head[data-static]:hover{background:transparent}
.pc-memory-head .pc-chevron{color:var(--pc-t3)}
.pc-tool-list{display:flex;flex-direction:column;margin:0;padding:4px 12px 8px;background:var(--pc-inset);list-style:none;animation:pc-reveal var(--pc-base) var(--pc-ease-out)}
.pc-tool-row{display:flex;flex-direction:column;gap:2px;min-width:0;padding:6px 0}
.pc-tool-row+.pc-tool-row{border-top:1px solid var(--pc-line)}
.pc-tool-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:12px/1.5 var(--pc-mono)}
.pc-tool-note{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:var(--pc-t3);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.pc-memory-body{display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--pc-inset);animation:pc-reveal var(--pc-base) var(--pc-ease-out)}
.pc-memory-actions{display:flex;justify-content:flex-end}

.pc-button[data-variant="danger"]{border-color:var(--pc-line2);color:var(--pc-error)}
.pc-button[data-variant="danger"]:hover:not([aria-disabled="true"]){background:var(--pc-hover)}
.pc-button[aria-busy="true"]{opacity:.6;cursor:progress}
.pc-button[data-done="true"]{color:var(--pc-ok)}
.pc-button>svg{flex:none}

.pc-dialog{position:absolute;top:50%;left:50%;z-index:var(--pc-layer-modal);display:flex;flex-direction:column;gap:16px;width:min(420px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;padding:20px;border:1px solid var(--pc-line);border-radius:var(--pc-radius-card);background:var(--pc-card);box-shadow:var(--pc-float-shadow);color:var(--pc-t1);transform:translate(-50%,-50%);outline:none;animation:pc-dialog-in var(--pc-enter) var(--pc-ease-out)}
.pc-dialog[data-layer="confirm"]{z-index:var(--pc-layer-confirm)}
.pc-dialog[data-state="closed"]{animation:pc-fade-out var(--pc-fast) var(--pc-ease-in) forwards}
.pc-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-4px -8px -4px 0}
.pc-dialog-title{margin:0;font-size:16px;font-weight:600;line-height:1.5;overflow-wrap:anywhere}
.pc-dialog-text{margin:0;color:var(--pc-t2);font-size:13px;line-height:1.6}
.pc-dialog-actions{display:flex;justify-content:flex-end;gap:8px}
.pc-check-field{display:flex;align-items:center;gap:8px;color:var(--pc-t2);font-size:13px}
.pc-check-field>label{cursor:pointer;user-select:none}
.pc-checkbox{position:relative;display:inline-grid;flex:none;place-items:center;width:16px;height:16px;padding:0;border:1.5px solid var(--pc-line2);border-radius:4px;background:transparent;color:var(--pc-on-accent);transition:background-color var(--pc-fast) var(--pc-ease-out),border-color var(--pc-fast) var(--pc-ease-out)}
.pc-checkbox::before{content:"";position:absolute;inset:-6px}
.pc-checkbox[data-state="checked"]{border-color:var(--pc-accent);background:var(--pc-accent)}
.pc-checkbox-mark{display:inline-flex}
.pc-checkbox-mark>svg{width:12px;height:12px}
.pc-dialog .pc-button{height:32px}

@keyframes pc-drawer-in{from{opacity:0;transform:translateX(8px)}to{opacity:1;transform:none}}
@keyframes pc-drawer-out{to{opacity:0;transform:translateX(8px)}}
@keyframes pc-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px)) scale(.96)}}
@keyframes pc-page-in{from{opacity:0;transform:translateX(8px)}to{opacity:1;transform:none}}
@keyframes pc-fade-out{to{opacity:0}}
`
