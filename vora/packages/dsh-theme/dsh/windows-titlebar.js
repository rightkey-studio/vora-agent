// Only the Windows desktop preload installs this marker. Browser windows and macOS keep the standard shell.
const win = ':root[data-windows-titlebar] body'
const tasks = '[data-testid="task-manager-page"]'
const taskHeading = `${tasks} div:has(> h1)`
const dragRow = `:is([data-window-drag], ${taskHeading})`

/** Windows caption layout for the Vora shell, including the built-in management pages. */
export const WINDOWS_TITLEBAR_CSS = `
${win} {
  --vora-band: 44px;
  --vora-caption-start: 0px;
  --vora-caption-end: max(0px, 100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, calc(100vw - 138px)));
  --vora-windows-caption-fill: transparent;
}
:root[data-windows-titlebar][data-fullscreen] body { --vora-caption-end: 0px }
${win} [data-windows-menu] { display: none }
${win} [data-slot="root"] > [class]::before { display: none }
${win} [data-slot="root"] > [class] { padding-top: 0 }

/* The Windows toggle lives in the brand row. Keep the command when the rail shrinks to zero. */
${win} [data-slot="sidebar"] > * > [data-window-drag]:has(> [data-sidebar-toggle]) {
  display: flex;
  flex: none;
  height: 34px;
  padding: 0;
}
${win} [data-slot="sidebar"] [data-window-drag]:has(> [data-sidebar-toggle]) > :has([data-slot="sidebar.brand.mark"]) { display: none }
${win} [data-sidebar-toggle] { top: 8px }
${win} [data-sidebar-collapsed] { --vora-caption-start: 48px }

/* Only the header clears the caption buttons. The stage below keeps the full width. */
${win} [data-slot="main"] :is(
  [data-vora-stage-frame] [data-vora-band],
  [data-vora-stage-frame] > * > header[data-window-drag],
  [data-slot="conversation.header"] > header
) {
  margin-inline: var(--vora-caption-start) var(--vora-caption-end);
  height: var(--vora-band);
  min-width: 0;
}
${win} [data-slot="conversation.header"] > header:has([data-conversation-tabs]) {
  grid-template-columns: auto minmax(0,max-content) minmax(min(288px,48%),1fr) auto auto;
}

/* With a docked panel the last column owns the caption. A split can have a very narrow last pane. */
${win} [data-slot="root"] > :not([data-rightbar-collapsed]) [data-slot="main"] { --vora-caption-end: 0px }
${win} [data-rightbar-col] [data-dockkit-host="dock"] [data-dockkit-strip] {
  padding-right: calc(var(--vora-caption-end) + 6px);
}
${win} [data-sidebar-right-panel]:has([data-dockkit-split]) { top: var(--vora-band) }
${win} [data-dockkit-split] { --vora-caption-end: 0px }

/* Apply the same insets to measured and visible plugin bars. */
${win} [data-global-panel] > [data-slot="main"] > :is([data-plugin-panel], ${tasks}) {
  margin-top: 0;
  --plugin-page-top-inset: 6px;
}
${win} [data-plugin-panel] [data-plugin-bar] {
  padding-inline: max(var(--plugin-page-inset), var(--vora-caption-start)) calc(var(--vora-caption-end) + 20px);
}
${win} [data-plugin-panel] > header,
${win} ${taskHeading} {
  box-sizing: border-box;
  padding-block: 6px;
  padding-inline: max(0px, var(--vora-caption-start) - 20px) var(--vora-caption-end);
}
${win} [data-plugin-body] > * > [data-window-drag] > button {
  align-self: flex-start;
  min-height: 32px;
  margin-inline-start: max(0px, var(--vora-caption-start) - var(--plugin-page-inset));
}
${win} ${tasks}:has(> aside) { --vora-caption-end: 0px }
${win} ${taskHeading} {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--vora-stage);
}
${win} ${tasks} > aside { margin-top: var(--vora-band) }

/* The sidebar is resizable. When the centre cannot fit the toolbar and caption together, stack them. */
${win} [data-slot="root"] > [class] > :has(> * > [data-slot="main"]) { container: vora-center / inline-size }
@container vora-center (width < 480px) {
  ${win} [data-rightbar-collapsed] :has(> [data-slot="main"])::before {
    content: "";
    flex: 0 0 var(--vora-band);
    -webkit-app-region: drag;
  }
  ${win} [data-rightbar-collapsed] [data-slot="main"] { --vora-caption-end: 0px; --vora-caption-start: 0px }
}

${win} ${dragRow} { -webkit-app-region: drag }
${win} ${dragRow} :is(button, a, input, select, textarea, summary, [contenteditable], [tabindex], [role]),
${win} > :not(#root), ${win} [data-window-drag-exclude] { -webkit-app-region: no-drag }
${win} [inert], ${win} [inert] * { -webkit-app-region: initial }
`
