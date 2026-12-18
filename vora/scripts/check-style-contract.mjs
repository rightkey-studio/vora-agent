import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadThemeAssets } from './theme-source.mjs'

loadThemeAssets()
const { SDSH_BRIDGE_TOKENS, VORA_TOKENS } = await import('../packages/dsh-theme/dsh/client.source.js')

// DESIGN.md §0: the Vora look belongs to dsh-theme. Plugins only read --vora-* tokens (or the --sdsh-* names bridged to
// them until each plugin migrates) and must name the official DSH fallback, so disabling the theme restores the official
// look; theme-owned decisions never appear in plugin code.
const root = fileURLToPath(new URL('..', import.meta.url))
const published = new Set([...Object.keys(VORA_TOKENS.light), ...Object.keys(SDSH_BRIDGE_TOKENS)])
const skipped = /\/(node_modules|assets|dist|runtime|local-voice|fixtures)\//
async function* sources(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    const norm = path.replaceAll('\\', '/')
    if (skipped.test(norm + '/')) continue
    if (entry.isDirectory()) yield* sources(path)
    else if (/\.(js|mjs|css|tsx|ts)$/.test(entry.name) && !norm.endsWith('/dsh/client.js') && !norm.endsWith('/dsh/client.source.js.map')) yield path
  }
}
// DESIGN.md §4: radii come from one scale, shared with the official UI through dsh-theme. A literal radius is a scale
// step, a sub-4px mark (hairlines, carets, tiny glyphs), a full round (≥ 99px or a percentage), or nothing.
const RADIUS_STEPS = new Set([0, 1, 1.5, 2, 2.5, 3, 4, 8, 10, 12, 16, 20])
function assertRadii(text, where) {
  for (const [, value] of text.matchAll(/border(?:-(?:top|bottom)-(?:left|right))?-radius:\s*([0-9.]+)px/g)) {
    const px = Number(value)
    assert.ok(RADIUS_STEPS.has(px) || px >= 99, `${where}: border-radius ${value}px is off the radius scale (DESIGN.md §4)`)
  }
}
let references = 0, appPages = 0, hostSheets = 0
for (const name of await readdir(join(root, 'packages'))) {
  if (!name.startsWith('dsh-') || name === 'dsh-theme') continue
  const page = { registers: false, clearance: false, drag: false, panel: false }
  for await (const file of sources(join(root, 'packages', name))) {
    const text = await readFile(file, 'utf8')
    const where = relative(root, file)
    // A page registers a component; an action entry (select) opens its own dialog and has no top bar.
    page.registers ||= [...text.matchAll(/assistantApps\.register\(\{[\s\S]*?\}\)/g)].some(([call]) => /\bcomponent\b/.test(call))
    page.clearance ||= text.includes('--dsh-frame-leading-clearance')
    page.drag ||= text.includes('data-window-drag')
    page.panel ||= /--vora-surface|--sdsh-panel-surface/.test(text)
    for (const match of text.matchAll(/var\(\s*(--(?:vora|sdsh)-[a-z0-9-]+)\s*([,)])/g)) {
      references++
      assert.ok(published.has(match[1]), `${where}: ${match[1]} is not published by dsh-theme`)
      assert.equal(match[2], ',', `${where}: ${match[1]} needs an official DSH fallback`)
    }
    assert.doesNotMatch(text, /--(?:vora|sdsh)-[a-z0-9-]+\s*:/, `${where}: plugins read the contract and never declare --vora-* or --sdsh-* tokens`)
    // DESIGN.md §5.6, KB-295: a non-default scrollbar-width or scrollbar-color takes the area out of the theme's scrollbar.
    assert.doesNotMatch(text, /scrollbar-width:\s*thin|scrollbar-color\s*:/, `${where}: scrollbars belong to dsh-theme; only scrollbar-width: none may be written`)
    assert.doesNotMatch(text, /button-info-fill/, `${where}: the filled primary comes from --vora-primary`)
    assert.doesNotMatch(text, /data-ds-dark-theme/, `${where}: mode-specific materials are owned by dsh-theme`)
    assertRadii(text, where)
  }
  // DESIGN.md §7.2: product pages fill the main panel, which macOS Desktop shares with the window chrome once the
  // sidebar collapses; their top bars clear the published band and stay window drag rows. Their cards sit on the
  // wallpaper with the main conversation, so they take the theme's wallpaper material (§5).
  if (!page.registers) continue
  appPages++
  assert.ok(page.clearance, `${name}: the app page top bar must clear --dsh-frame-leading-clearance`)
  assert.ok(page.drag, `${name}: the app page top bar must be a data-window-drag row`)
  assert.ok(page.panel, `${name}: the app page cards must read the surface token (--vora-surface, or --sdsh-panel-surface until migrated)`)
}
// The official sheets the product ships follow the same scale (UPSTREAM_CHANGES.md radius-scale); experimental and
// extension packages are not part of the product.
async function* sheets(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (/\/(node_modules|lib|dist|tests)\//.test(path.replaceAll('\\', '/') + '/')) continue
    if (entry.isDirectory()) yield* sheets(path)
    else if (entry.name.endsWith('.css')) yield path
  }
}
for (const dir of ['../packages/client', '../apps/desktop/renderer']) {
  for await (const file of sheets(join(root, dir))) {
    hostSheets++
    assertRadii(await readFile(file, 'utf8'), relative(root, file))
  }
}
assert.ok(references > 40, 'plugins consume the contract')
assert.ok(hostSheets > 100, 'official sheets are covered')
assert.ok(appPages >= 4, 'assistant app pages are covered')
console.log(`style contract passed: ${references} contract references, all published with official fallbacks; no theme-owned values in plugins; radii on the scale in plugins and ${hostSheets} official sheets; ${appPages} app pages clear the window chrome`)
