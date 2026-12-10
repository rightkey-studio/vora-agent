// DESIGN.md §7.1, §11: the window is one surface. The frame, the rail and the top band share the shell colour (the
// official base background, which the rail fill is set equal to), and whatever the main area shows sits in one inset
// 16px panel of the stage colour. The panel re-declares the base background as the stage, so official code inside it
// that paints "the page" (the conversation root, list fades) paints the panel instead of the shell.
//
// Every selector is a stable anchor: slot outlets (`display: contents`, so styles land on their parents or children),
// data attributes the official packages render, never hashed class names (KB-151). The official rules these replace
// are `[data-platform=darwin] .frame{background:0 0}` (window vibrancy), the darwin rail gradient and the hairlines
// between rail and centre; each override below is written one class above them, so load order does not matter.

// The window band above the inset panel: one row on the window buttons' centre line. The sidebar toggle beside the
// traffic lights spans 11px to 39px (brand.js), so a 50px band puts a 28px control on that line with 11px clear above
// and below, and the panel starts a full gap under it rather than against the controls.
export const STAGE_BAND = '50px'
export const HERO_COMPOSER_MAX = '1112px'

const frame = '[data-slot="root"] > [class]'
const rail = `${frame} > :has(> [data-slot="sidebar"])`
const centre = `${frame} > :has(> * > [data-slot="main"])`
const main = ':has(> [data-slot="main"])'
// The panel of each main occupant: the conversation's content region below its header row, and the root of every
// other panel, unless it draws its own band and panel ([data-vora-stage-frame], the Assistant's partner and product
// pages, whose band carries the partner or product name).
const conversationStage = '[data-slot="main.conversation"] > [data-phase] > [data-conversation-content]'
const panelOccupant = '[data-global-panel] > [data-slot="main"] > *'
const panelStage = `[data-global-panel] > [data-slot="main"] > :not([data-vora-stage-frame])`
// The conversation header of a session with more than one view, its title row and its tab row (the session header
// slot renders both straight into the header's grid).
const tabbedHeader = ':root body [data-slot="conversation.header"] > header:has([data-conversation-tabs])'
const titleRow = '[data-slot="conversation.session.header"] > :has(> [data-conversation-header-corner])'
const tabRow = '[data-slot="conversation.session.header"] > :has(> [data-conversation-tabs])'
const stageLook ='background:var(--vora-stage);border-radius:var(--vora-radius-card);box-shadow:0 0 0 1px var(--vora-edge-inner);overflow:clip;--dsw-alias-bg-base:var(--vora-stage)'

export const SHELL_CSS = [
  `:root body ${frame}{background:var(--dsw-alias-bg-base)}`,
  // The drawer (narrow windows) keeps the rail's own fill: there it floats over the panel.
  `:root body ${rail}{background:var(--dsw-specific-sidebar-fill);border-right:none}`,
  `:root body ${centre}{background:transparent;border-left:none;border-radius:0}`,
  `:root body ${main}{box-sizing:border-box;padding:0 8px 8px 0}`,
  `:root body [data-sidebar-collapsed] ${main},:root body [data-sidebar-drawer] ${main}{padding-left:8px}`,
  // Panels without a header row of their own get the band as space above them; the band stays a window drag row.
  // Whatever occupies the panel subtracts itself from that drag, or every click in it would move the window; a stage
  // frame (§7.1) that draws its own band marks that band `data-window-drag`, which adds the drag back for its row only.
  `:root body ${main}[data-global-panel]{-webkit-app-region:drag}`,
  `:root body ${panelOccupant}{-webkit-app-region:no-drag}`,
  `:root body ${panelStage}{flex:1;min-height:0;margin-top:${STAGE_BAND};${stageLook}}`,
  // The conversation: its header row is the band, transparent and without the hairline under it.
  `:root body [data-slot="main.conversation"] > [data-phase]{background:transparent}`,
  `:root body [data-slot="conversation.header"] > header{box-sizing:border-box;height:${STAGE_BAND};min-height:0;padding-block:0;align-items:center;border-bottom:none;background:transparent}`,
  // No 更多会话视图 beside the view tabs (§7.2): it only offers 浏览更多插件 and 创建你的插件 and reads as a second
  // 更多操作 next to the header's own. Its content comes from entry-customization's list entry, which a plugin cannot
  // withdraw, so the trigger after the tab list is hidden; the few views there are all stay as tabs.
  `:root body [data-conversation-tabs] ~ *{display:none}`,
  // The view tabs (对话, 轨迹) sit in the title row, after the title and its mode badge, instead of a row of their own
  // (U-014). The official title row is a flex box that the tab row follows; it is dissolved into the header's grid so
  // its parts and the tab row share one row: title, tabs filling the middle, then the utilities and the corner at the
  // right. The tab track never falls under 288px: the official header shows floor((width - 48) / 120) views while it
  // has view actions, so two views need that width; a long title fades instead.
  `${tabbedHeader}{grid-template-columns:auto minmax(0,max-content) minmax(288px,1fr) auto auto}`,
  `${tabbedHeader} ${titleRow}{display:contents}`,
  // The title row kept the title clear of the window buttons when the sidebar is collapsed; the title carries it now.
  `${tabbedHeader} ${titleRow} > :has(> nav){grid-area:1/2;margin-inline-start:calc(max(0px,var(--dsh-frame-leading-clearance,0px) - 20px) - 4px)}`,
  `${tabbedHeader} ${titleRow} > :has(> [data-slot="conversation.session.header.utilities"]){grid-area:1/4}`,
  `${tabbedHeader} ${titleRow} > [data-conversation-header-corner]{grid-area:1/5}`,
  `${tabbedHeader} ${tabRow}{grid-area:1/3;align-items:center;margin:0 0 0 24px}`,
  // A selected view is told by its text alone, brightened to ink; no accent bar under it (§2.3 keeps accent for
  // switches, checks, progress, links and unread dots).
  `:root body [data-conversation-tabs] > [role="tab"]{min-height:0;margin-block:0;padding-block:6px;color:var(--vora-faint,var(--dsw-alias-label-tertiary));transition:color var(--vora-duration-feedback,150ms)}`,
  `:root body [data-conversation-tabs] > [role="tab"]:hover{color:var(--vora-muted,var(--dsw-alias-label-secondary))}`,
  `:root body [data-conversation-tabs] > [role="tab"][aria-selected="true"]{color:var(--vora-ink,var(--dsw-alias-label-primary))}`,
  `:root body [data-conversation-tabs] > [role="tab"]::after{display:none}`,
  `:root body ${conversationStage}{${stageLook}}`,
  // U-121: no fade over the transcript behind the composer; the seat is the panel colour, so the transcript ends at
  // its top edge. Written above the official `.root[data-phase=active] .composerSeat` gradient.
  `:root body ${conversationStage}[data-content-phase="active"] [data-composer-seat]{background:var(--vora-stage)}`,
  // The new conversation's composer spans the panel the way Cindy's does: the card takes 86.5% of the panel, about 6.7%
  // clear on each side (measured on Cindy's first screen: a 1458px box in a 1686px area). The stack is the card plus
  // the official 16px inset on each side, capped so a very wide window does not stretch one line of text past reading
  // width. Only the hero: in a conversation the composer keeps the transcript's width (U-121).
  `:root body [data-content-phase="hero"] [data-composer-seat] :has(> [data-slot="conversation.composer.bar"]){width:min(100%, calc(86.5% + 32px), ${HERO_COMPOSER_MAX})}`,
  `:root body [data-content-phase="hero"] [data-composer-card]{max-width:none}`,
  // The hero headline sits in its own column capped at the official card width; it follows the card, and the panel's
  // reserved scrollbar gutter (nothing scrolls on this screen) is released so the two side margins are equal.
  `:root body [data-content-phase="hero"] :has(> * > * > [data-slot="conversation.hero.brand.mark"]){max-width:none}`,
  `:root body [data-content-phase="hero"] [data-conversation-scroll]{scrollbar-gutter:auto}`,
  // §5: the composer is a thin-glass control standing on the panel, one even edge-float hairline, 20px corners. Menus
  // open from inside it, so the card itself carries no backdrop filter (it would end their blur at the card); the
  // glass and the hairline are its ::before, under the content.
  `:root body [data-composer-card]{isolation:isolate;border-radius:var(--vora-radius-composer);background:transparent;box-shadow:none}`,
  `:root body [data-composer-card]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;background:var(--vora-glass-thin);-webkit-backdrop-filter:var(--vora-glass-thin-filter);backdrop-filter:var(--vora-glass-thin-filter);box-shadow:inset 0 0 0 1px var(--vora-edge-float);pointer-events:none}`,
].join('\n')

export const STAGE_SELECTORS = { frame, rail, centre, main, conversationStage, panelStage }
