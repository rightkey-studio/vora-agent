import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { loadThemeAssets } from './theme-source.mjs'

loadThemeAssets()
const themeHost = await import('../packages/dsh-theme/dsh/index.js')
const { CONTRACT_CSS, SDSH_BRIDGE_TOKENS, THEME_SOURCE, VORA_TOKENS, apply: applyClient, inject: clientInject, themeTokens } = await import('../packages/dsh-theme/dsh/client.source.js')
const { SHELL_CSS, STAGE_BAND, STAGE_SELECTORS } = await import('../packages/dsh-theme/dsh/shell.js')
const { SCROLLBAR_CSS, SCROLLING_ATTRIBUTE, trackScrolling } = await import('../packages/dsh-theme/dsh/scrollbar.js')
const { FONT_CSS } = await import('../packages/dsh-theme/dsh/fonts.js')
const { ACCENT_SCALES, NEUTRAL_SCALES, VORA_COLORS, contrast, luminance } = await import('../packages/dsh-theme/dsh/palette.js')
const { APPEARANCE_GLOBAL, DEFAULT_APPEARANCE, PRESETS, resolveAppearance, wallpaperSelection } = await import('../packages/dsh-theme/dsh/appearance.js')
const { wallpaperCss } = await import('../packages/dsh-theme/dsh/wallpaper.js')
const { VoraHero } = await import('../packages/dsh-theme/dsh/brand.js')

{ // Palette: both modes name the same roles; scales are light-to-dark ramps; DESIGN.md §2's WCAG pairs hold.
  const HEX = /^#[0-9A-F]{6}$/
  assert.deepEqual(Object.keys(VORA_COLORS.dark), Object.keys(VORA_COLORS.light))
  for (const mode of ['light', 'dark']) for (const value of Object.values(VORA_COLORS[mode])) assert.match(value, HEX)
  for (const scales of [NEUTRAL_SCALES, ACCENT_SCALES]) for (const [name, steps] of Object.entries(scales)) {
    const ordered = Object.entries(steps).sort(([a], [b]) => parseFloat(a) - parseFloat(b))
    for (let index = 1; index < ordered.length; index++) {
      assert.match(ordered[index][1], HEX)
      assert.ok(luminance(ordered[index][1]) <= luminance(ordered[index - 1][1]), `${name}-${ordered[index][0]} is not lighter than the step before it`)
    }
  }
  for (const mode of ['light', 'dark']) {
    const c = VORA_COLORS[mode]
    for (const [text, ground, min] of [['ink', 'canvas', 4.5], ['muted', 'surface', 4.5], ['muted', 'elevate', 4.5], ['on-primary', 'primary', 4.5], ['on-accent', 'accent', 4.5], ['accent-text', 'canvas', 4.5], ['accent-text', 'accent-soft', 4.5], ['accent-ink', 'accent-tint', 4.5], ['error', 'error-soft', 4.5], ['line-strong', 'surface', 3]]) {
      assert.ok(contrast(c[text], c[ground]) >= min, `${mode} ${text} on ${ground}`)
    }
  }
}

{ // Official shell: every override names both modes; the role aliases land on Vora's values and keep their contrast.
  const tokens = themeTokens()
  for (const [name, value] of Object.entries(tokens)) assert.ok(typeof value.light === 'string' && typeof value.dark === 'string', name)
  // The superellipse stays official; the radius scale is Vora's (DESIGN.md §4): the contract maps the official steps.
  assert.deepEqual(Object.keys(tokens).filter(name => /^--dsw-(corner-shape|radius-)/.test(name)), [], 'radii are mapped in the contract, not the token layer')
  for (const [name, step] of [['input', 'input'], ['composer', 'composer'], ['xl', 'card'], ['panel', 'card']]) {
    assert.match(CONTRACT_CSS, new RegExp(`^body\\{[^}]*--dsw-radius-${name}:var\\(--vora-radius-${step}\\)`), `official ${name} radius takes the ${step} step`)
  }
  assert.doesNotMatch(CONTRACT_CSS, /--dsw-corner-shape/, 'the superellipse stays official (DESIGN.md §4)')
  for (const mode of ['light', 'dark']) assert.equal(VORA_COLORS[mode].well, undefined, 'no sunken well: nested containers never go darker (DESIGN.md §2.2)')
  const token = (name, mode) => tokens[name][mode]
  for (const mode of ['light', 'dark']) {
    // DESIGN.md §7.1: the window is one shell surface; the rail is filled with it too.
    assert.equal(token('--dsw-alias-bg-base', mode), VORA_COLORS[mode].shell)
    assert.equal(token('--dsw-specific-sidebar-fill', mode), VORA_COLORS[mode].shell)
    assert.equal(token('--dsw-alias-label-primary', mode), VORA_COLORS[mode].ink)
    assert.equal(token('--dsw-alias-button-primary-fill', mode), VORA_COLORS[mode].primary)
    assert.ok(contrast(token('--dsw-alias-link', mode), token('--dsw-alias-bg-base', mode)) >= 4.5, `${mode} link text`)
    assert.ok(contrast(token('--dsw-alias-label-primary', mode), token('--dsw-alias-bg-layer-1', mode)) >= 4.5, `${mode} text on layer 1`)
    for (const fill of ['--dsw-alias-button-info-fill', '--dsw-alias-button-info-hover']) assert.ok(contrast('#FFFFFF', token(fill, mode)) >= 4.5, `${mode} white send glyph on ${fill}`)
    assert.ok(contrast(token('--dsw-alias-label-primary-inverted', mode), token('--dsw-alias-button-primary-fill', mode)) >= 4.5, `${mode} primary label`)
  }
  assert.ok(contrast(token('--dsw-alias-label-primary', 'light'), token('--dsw-static-deepseek-50', 'light')) >= 4.5, 'text on the user bubble')
}

{ // Shell (DESIGN.md §7.1): one surface around one inset stage panel, reached only through stable anchors; the
  // conversation and every panel without its own band sit in the stage colour with the card radius.
  assert.doesNotMatch(SHELL_CSS, /\.[A-Za-z0-9]+_[A-Za-z0-9_-]+/, 'no hashed official class names (KB-151)')
  for (const selector of [STAGE_SELECTORS.conversationStage, STAGE_SELECTORS.panelStage]) {
    assert.ok(SHELL_CSS.includes(`${selector}{`) || SHELL_CSS.includes(`${selector}{`.replace('{', ' {')), selector)
  }
  assert.match(SHELL_CSS, /background:var\(--vora-stage\);border-radius:var\(--vora-radius-card\)/)
  // The band is one row on the window buttons' centre line: the conversation header takes its height, unpadded.
  assert.equal(STAGE_BAND, '50px')
  assert.ok(SHELL_CSS.includes(`[data-slot="conversation.header"] > header{box-sizing:border-box;height:${STAGE_BAND};min-height:0;padding-block:0;align-items:center;`))
  // The panel is a window drag row only above its occupant: every occupant, stage frames included, subtracts itself.
  assert.ok(SHELL_CSS.includes(':has(> [data-slot="main"])[data-global-panel]{-webkit-app-region:drag}'))
  assert.ok(SHELL_CSS.includes(':root body [data-global-panel] > [data-slot="main"] > *{-webkit-app-region:no-drag}'),
    'partner and product pages are not window drag areas')
  assert.match(SHELL_CSS, /\[data-composer-card\]\{[^}]*border-radius:var\(--vora-radius-composer\)/)
  // The new conversation's composer spans 86.5% of the panel (Cindy's proportion), only on the hero.
  assert.ok(SHELL_CSS.includes('[data-content-phase="hero"] [data-composer-seat] :has(> [data-slot="conversation.composer.bar"]){width:min(100%, calc(86.5% + 32px), 1112px)}'))
  assert.ok(SHELL_CSS.includes('[data-content-phase="hero"] [data-composer-card]{max-width:none}'))
  assert.doesNotMatch(SHELL_CSS, /data-content-phase="active"\][^{]*\[data-composer-card\]\{max-width/, 'in a conversation the composer keeps the transcript width')
  // No 更多会话视图 (浏览更多插件, 创建你的插件) beside the view tabs; the tabs themselves stay.
  assert.ok(SHELL_CSS.includes(':root body [data-conversation-tabs] ~ *{display:none}'))
  // The view tabs share the title row; the selected one is ink text without an accent bar.
  assert.match(SHELL_CSS, /header:has\(\[data-conversation-tabs\]\) \[data-slot="conversation\.session\.header"\] > :has\(> \[data-conversation-header-corner\]\)\{display:contents\}/)
  assert.ok(SHELL_CSS.includes('[data-conversation-tabs] > [role="tab"]::after{display:none}'))
  assert.ok(SHELL_CSS.includes('[aria-selected="true"]{color:var(--vora-ink'))
  {
    const tabs = new JSDOM(`<html><head><style>${SHELL_CSS}</style></head><body><div class="row"><div data-conversation-tabs><button role="tab"></button></div><div class="more"><button aria-haspopup="menu"></button></div></div></body></html>`)
    const style = (selector) => tabs.window.getComputedStyle(tabs.window.document.querySelector(selector)).display
    assert.equal(style('.more'), 'none')
    assert.notEqual(style('[data-conversation-tabs]'), 'none')
    tabs.window.close()
  }
  const dom = new JSDOM(`<html><head><style>${SHELL_CSS}</style></head><body><div data-slot="root"><div class="frame"><div class="rail"><div data-slot="sidebar"></div></div></div></div></body></html>`)
  assert.match(dom.window.getComputedStyle(dom.window.document.querySelector('.rail')).background, /var\(--dsw-specific-sidebar-fill\)/)
  dom.window.close()
}

{ // Fonts (DESIGN.md §3): Google Sans Flex and IBM Plex Mono ship with the theme and lead the official default stacks,
  // so a font the user picks in settings still comes first.
  assert.match(FONT_CSS, /font-family:"Google Sans Flex";src:url\(data:font\/woff2;base64,/)
  assert.match(FONT_CSS, /font-family:"IBM Plex Mono";src:url\(data:font\/ttf;base64,/)
  assert.ok(FONT_CSS.includes(`--dsh-font-family-text-default:"Google Sans Flex", "PingFang SC"`), "text stack")
  assert.ok(FONT_CSS.includes(`--dsh-font-family-code-default:"IBM Plex Mono"`), "code stack")
}

{ // Contract: light names every role and token; dark and solid only override published names; solid drops all glass;
  // the --sdsh-* bridge only points at published --vora-* tokens.
  const published = Object.keys(VORA_TOKENS.light)
  for (const role of Object.keys(VORA_COLORS.light)) assert.ok(published.includes(`--vora-${role}`), role)
  for (const set of ['dark', 'solid']) for (const name of Object.keys(VORA_TOKENS[set])) assert.ok(published.includes(name), `${set} overrides published ${name}`)
  for (const name of published) assert.match(name, /^--vora-[a-z0-9-]+$/)
  for (const [name, value] of Object.entries(VORA_TOKENS.solid)) assert.doesNotMatch(value, /blur|transparent|rgb\(/, `${name} is solid`)
  for (const name of published.filter(name => /glass|filter/.test(name) && !/shadow/.test(name))) assert.ok(name in VORA_TOKENS.solid, `${name} has a solid fallback`)
  for (const [name, value] of Object.entries(SDSH_BRIDGE_TOKENS)) {
    assert.match(name, /^--sdsh-[a-z-]+$/)
    for (const [, target] of value.matchAll(/var\((--[a-z0-9-]+)\)/g)) assert.ok(published.includes(target), `${name} reads unpublished ${target}`)
  }
  for (const guard of ['@supports not (backdrop-filter: blur(1px))', 'prefers-reduced-transparency: reduce', 'forced-colors: active', 'body[data-ds-dark-theme]{']) assert.ok(CONTRACT_CSS.includes(guard), guard)
  assert.ok(!CONTRACT_CSS.includes('data-platform="win32"'), 'Windows opaque window keeps glass tokens')
  for (const dark of [false, true]) for (const platform of ['darwin', 'win32']) {
    const dom = new JSDOM(`<html data-platform="${platform}"><head><style>${CONTRACT_CSS}</style></head><body ${dark ? 'data-ds-dark-theme' : ''}></body></html>`)
    const read = name => dom.window.getComputedStyle(dom.window.document.body).getPropertyValue(name).replace(/\s+/g, '')
    const mode = dark ? 'dark' : 'light'
    assert.equal(read('--vora-canvas'), VORA_COLORS[mode].canvas, `${platform} ${mode} canvas`)
    for (const token of ['--vora-glass-thin', '--vora-glass-bar', '--vora-glass-panel']) {
      assert.equal(read(token), VORA_TOKENS[mode][token].replace(/\s+/g, ''), `${platform} ${mode} ${token}`)
    }
    dom.window.close()
  }
}

{ // The metal alloy is published per mode (vora-frontend src/metal/alloys.js): deeper cobalt on light, lifted bands on dark.
  assert.deepEqual([VORA_TOKENS.light['--vora-metal-tint'], VORA_TOKENS.light['--vora-metal-lift'], VORA_TOKENS.light['--vora-metal-scheme']], ['#5D76AD', '0', 'light'])
  assert.deepEqual([VORA_TOKENS.dark['--vora-metal-tint'], VORA_TOKENS.dark['--vora-metal-lift'], VORA_TOKENS.dark['--vora-metal-scheme']], ['#93ABE9', '0.5', 'dark'])
}

// The Windows desktop caption has its own lifetime alongside the common theme and brand styles.
for (const platform of ['web', 'darwin', 'win32']) {
  const { window } = new JSDOM('<!doctype html><html><head></head><body></body></html>')
  if (platform !== 'web') window.document.documentElement.dataset.platform = platform
  if (platform === 'win32') window.document.documentElement.dataset.windowsTitlebar = ''
  globalThis.document = window.document
  globalThis.Image = class { set src(url) { this.url = url } }
  const realFetch = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ appearance: { wallpaper: 'custom:' + 'a'.repeat(32), wallpaperVisibility: 63, wallpaperBlur: 4 }, uploads: [{ id: 'a'.repeat(32), url: '/dsh-theme/wallpapers/' + 'a'.repeat(32) + '.png' }] }) })
  globalThis[APPEARANCE_GLOBAL] = { appearance: { wallpaper: 'custom:' + 'a'.repeat(32), wallpaperVisibility: 63, wallpaperBlur: 4 }, uploads: [{ id: 'a'.repeat(32), url: '/dsh-theme/wallpapers/' + 'a'.repeat(32) + '.png' }] }
  const layers = [], disposers = [], registrations = []
  // Slot declarations arrive in any order; each inject callback runs once its slot is declared, generators yield disposers.
  const slots = {
    inject(name, install) {
      const result = install()
      const owned = result?.[Symbol.iterator] ? [...result] : [result]
      const dispose = () => { for (const item of owned) item?.() }
      disposers.push(dispose)
      return dispose
    },
    register(options, component) { const entry = { options, component, live: true }; registrations.push(entry); return () => { entry.live = false } },
  }
  applyClient({
    theme: { overrideTokens(source, tokens) { const layer = { source, tokens, live: true }; layers.push(layer); return () => { layer.live = false } } },
    slots,
    effect(run) { disposers.push(run()) },
  })
  assert.equal(layers.length, 1); assert.equal(layers[0].source, THEME_SOURCE)
  assert.deepEqual(layers[0].tokens, themeTokens())
  const caption = platform === 'win32' ? ['windows-titlebar'] : []
  assert.deepEqual([...window.document.querySelectorAll('style[data-dsh-theme]')].map(style => style.dataset.dshTheme),
    ['vora', 'fonts', 'shell', 'scrollbar', 'brand', ...caption, 'panel', 'wallpaper'])
  const { document } = window
  document.body.insertAdjacentHTML('beforeend', '<div data-windows-menu></div><div data-slot="root"><div class="frame"></div></div>')
  const computed = selector => window.getComputedStyle(document.querySelector(selector))
  assert.equal(computed('body').getPropertyValue('--vora-band').trim(), platform === 'win32' ? '44px' : STAGE_BAND)
  assert.equal(computed('[data-windows-menu]').display, platform === 'win32' ? 'none' : 'block')
  if (platform === 'win32') {
    assert.equal(computed('.frame').paddingTop, '0px')
    assert.equal(computed('body').getPropertyValue('--vora-windows-caption-fill').trim(), 'transparent')
    assert.match(document.querySelector('[data-dsh-theme="windows-titlebar"]').textContent, /env\(titlebar-area-width/)
  }
  const layer = window.document.querySelector('body > .dsh-theme-wallpaper')
  assert.ok(layer, 'the saved wallpaper is painted without waiting for /state')
  assert.match(layer.firstElementChild.style.backgroundImage, /wallpapers\/a{32}\.png/)
  assert.match(window.document.querySelector('style[data-dsh-theme="wallpaper"]').textContent, /filter:blur\(4px\)/)
  assert.deepEqual(registrations.filter(entry => entry.options.name === 'dsh-plugins.panel.appearance').map(entry => entry.options.key), ['theme'], 'the wallpaper settings live in the theme block on the Appearance page')
  // KB-261: a single slot renders its lowest priority; the official brand package registers at 0.
  const brand = registrations.filter(entry => entry.options.name !== 'dsh-plugins.panel.appearance')
  assert.deepEqual(brand.map(entry => [entry.options.name, entry.options.priority]), [['sidebar.brand.mark', -1], ['sidebar.brand.name', -1], ['conversation.hero.brand.mark', -1]])
  assert.ok(brand.every(entry => entry.options.priority < 0), 'every brand occupant shadows the official one')
  for (const dispose of disposers) dispose()
  assert.equal(window.document.querySelector('.dsh-theme-wallpaper'), null)
  globalThis.fetch = realFetch
  delete globalThis.Image
  delete globalThis[APPEARANCE_GLOBAL]
  assert.equal(layers[0].live, false)
  assert.equal(window.document.querySelectorAll('style[data-dsh-theme]').length, 0)
  assert.ok(registrations.every(entry => !entry.live), 'disabling the theme gives the brand slots back')
  delete globalThis.document
}

{ // Dark default: written once for a user who never chose; an explicit choice (system included) is left alone.
  const settings = ({ user, writable = true, registered = true, fail = false }) => {
    const writes = []
    return {
      writes, writable,
      describe: () => registered ? [{ ns: 'other' }, { ns: themeHost.THEME_NAMESPACE, revision: 7, ...(user === undefined ? {} : { user }) }] : [{ ns: 'other' }],
      async update(ns, patch, revision) { if (fail) throw new Error('stale'); writes.push([ns, patch, revision]) },
    }
  }
  const fresh = settings({})
  assert.equal(await themeHost.applyDarkDefault(fresh), 'written')
  assert.deepEqual(fresh.writes, [['ui-theme', { preference: 'dark' }, 7]], 'the write is guarded by the read revision')
  assert.equal(await themeHost.applyDarkDefault(settings({ user: { fontSize: 15 } })), 'written', 'another field does not count as a choice')
  for (const preference of ['system', 'light', 'dark']) {
    const chosen = settings({ user: { preference } })
    assert.equal(await themeHost.applyDarkDefault(chosen), 'chosen'); assert.deepEqual(chosen.writes, [])
  }
  assert.equal(await themeHost.applyDarkDefault(settings({ registered: false })), 'unregistered')
  assert.equal(await themeHost.applyDarkDefault(settings({ writable: false })), 'unavailable')
  assert.equal(await themeHost.applyDarkDefault(undefined), 'unavailable')
  await assert.rejects(themeHost.applyDarkDefault(settings({ fail: true })), /stale/)
}

{ // Appearance: stale or hand-edited values fall back per field; a selection whose file is gone means no wallpaper.
  const uploads = [{ id: 'b'.repeat(32), url: '/x' }]
  assert.deepEqual(resolveAppearance({ wallpaper: 'custom:' + 'b'.repeat(32), wallpaperVisibility: 63, wallpaperBlur: 4 }, uploads), { wallpaper: 'custom:' + 'b'.repeat(32), wallpaperVisibility: 63, wallpaperBlur: 4 })
  assert.deepEqual(resolveAppearance({ wallpaper: 'custom:' + 'c'.repeat(32), wallpaperVisibility: 101, wallpaperBlur: -1 }, uploads), DEFAULT_APPEARANCE)
  assert.deepEqual(resolveAppearance({ wallpaper: 'preset:nerv' }, uploads), DEFAULT_APPEARANCE, 'the retired presets are not wallpapers')
  assert.equal(resolveAppearance({ wallpaper: 'preset:coffee' }, []).wallpaper, 'preset:coffee', 'a shipped preset needs no upload')
  assert.equal(wallpaperSelection('preset:coffee', []), '/dsh-theme/presets/coffee.webp')
  // Every preset ships its image and thumbnail, and its selection fits the Hub's field pattern.
  const field = JSON.parse(readFileSync(new URL('../packages/dsh-theme/package.json', import.meta.url))).dsh.meta.configSchema.fields.find(row => row.key === 'wallpaper')
  for (const preset of PRESETS) {
    for (const suffix of ['', '.thumb']) assert.ok(readFileSync(new URL(`../packages/dsh-theme/assets/wallpapers/${preset.id}${suffix}.webp`, import.meta.url)).toString('latin1', 8, 12) === 'WEBP', `${preset.id}${suffix} ships`)
    assert.match('preset:' + preset.id, new RegExp(field.pattern)); assert.ok(('preset:' + preset.id).length <= field.maxLength)
  }
  assert.deepEqual(resolveAppearance(null, uploads), DEFAULT_APPEARANCE)
  // The veil: the frame and rail clear, the stage a half-veil glass step in each mode; reduced transparency drops it all.
  const css = wallpaperCss({ wallpaperVisibility: 60, wallpaperBlur: 6 })
  assert.ok(css.includes(`--vora-stage:color-mix(in srgb, ${VORA_COLORS.dark.stage} 20%, transparent)`))
  assert.ok(css.includes(`--vora-stage:color-mix(in srgb, ${VORA_COLORS.light.stage} 20%, transparent)`))
  assert.ok(css.includes('background:color-mix(in srgb, var(--vora-shell) 40%, transparent)'))
  assert.match(css, /prefers-reduced-transparency: reduce\), \(forced-colors: active\)\{\.dsh-theme-wallpaper\{display:none\}/)
  // The band's panel toggles get a bar-glass disc and an ink icon over the wallpaper, and only while glass is allowed.
  assert.match(css, /prefers-reduced-transparency: no-preference\) and \(forced-colors: none\)\{:root:root body :is\(\[data-sidebar-toggle\],\[data-sidebar-right-expand\]\)\{[^}]*background:var\(--vora-glass-bar\);[^}]*color:var\(--vora-ink\)\}/)
  const shell = new JSDOM(`<html><head><style>.sidebar-root{background:rgb(17,17,17)}.fade{display:block}${SHELL_CSS}${css}</style></head><body><div data-slot="root"><div class="frame"><div class="rail"><div data-slot="sidebar"><div class="sidebar-root"><div data-sidebar-scrollport></div><span aria-hidden="true" class="fade"></span></div></div></div></div></div></body></html>`)
  const background = selector => shell.window.getComputedStyle(shell.window.document.querySelector(selector)).backgroundColor
  assert.equal(background('.frame'), 'rgba(0, 0, 0, 0)'); assert.equal(background('.rail'), 'rgba(0, 0, 0, 0)')
  assert.equal(background('.sidebar-root'), 'rgba(0, 0, 0, 0)', 'Windows/non-darwin SidebarRoot clears over wallpaper')
  assert.equal(shell.window.getComputedStyle(shell.window.document.querySelector('.fade')).display, 'none', 'Windows sidebar bottom fade hides over wallpaper')
  shell.window.close()
}

{ // Hero: the avatar, the full wordmark (recoloured by ink except the cobalt AGENT tag) and the endorsement as live text.
  const hero = VoraHero()
  const [avatar, wordmark] = hero.props.children
  assert.match(avatar.props.src, /^data:image\/webp;base64,/)
  assert.equal(avatar.props.alt, '')
  const [lockup, endorsement] = wordmark.props.children
  const svg = lockup.props.dangerouslySetInnerHTML.__html
  assert.match(svg, /^<svg [^>]*data-vora-wordmark=""/)
  assert.doesNotMatch(svg, /fill="#000"/, 'VORA follows the ink colour')
  assert.match(svg, /fill="currentColor"/)
  assert.doesNotMatch(svg, /<text/, 'the endorsement is not drawn inside the SVG, where it would be unreadable')
  assert.match(endorsement.props.children[0].props.dangerouslySetInnerHTML.__html, /data-vora-deepseek-mark=""[^>]*>\s*<path fill="currentColor"/)
  assert.equal(endorsement.props.children[1], 'Built on DeepSeek Harness')
  assert.equal(hero.props['aria-label'], 'Vora Agent, Built on DeepSeek Harness')
}

{ // Host: wallpapers are reachable only from a loopback, same-origin page; uploads are sniffed and content-addressed.
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const directory = mkdtempSync(join(tmpdir(), 'dsh-theme-check-'))
  const configFile = join(directory, 'config.json')
  const { createWallpaperStore } = await import('../packages/dsh-theme/dsh/wallpapers.js')
  const store = createWallpaperStore(join(directory, 'wallpapers'))
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.from('pixels')])
  const call = async (method, url, { body, headers = {} } = {}) => {
    const chunks = body ? [body] : []
    const req = { method, url, headers: { host: '127.0.0.1:1', ...headers }, resume() {}, async *[Symbol.asyncIterator]() { yield* chunks } }
    const res = { status: 0, headers: {}, body: undefined, writeHead(status, head) { this.status = status; Object.assign(this.headers, head); return this }, end(data) { this.body = data } }
    await themeHost.createThemeHandler({ configFile, store })(req, res)
    return { status: res.status, headers: res.headers, json: () => JSON.parse(res.body) }
  }
  assert.equal((await call('GET', '/dsh-theme/state', { headers: { host: 'evil.example' } })).status, 403)
  assert.equal((await call('GET', '/dsh-theme/state', { headers: { origin: 'http://other.local:1' } })).status, 403)
  assert.equal((await call('POST', '/dsh-theme/wallpapers', { body: Buffer.from('<svg/>') })).json().error, '只支持 PNG、JPEG 或 WebP 图片')
  const uploaded = (await call('POST', '/dsh-theme/wallpapers', { body: png })).json().upload
  assert.match(uploaded.url, /^\/dsh-theme\/wallpapers\/[0-9a-f]{32}\.png$/)
  assert.equal((await call('POST', '/dsh-theme/wallpapers', { body: png })).json().uploads.length, 1, 'the same image is one entry')
  const served = await call('GET', uploaded.url)
  assert.equal(served.status, 200); assert.equal(served.headers['Content-Type'], 'image/png')
  writeFileSync(configFile, JSON.stringify({ theme: { wallpaper: 'custom:' + uploaded.id, wallpaperVisibility: 63, wallpaperBlur: 4 } }))
  const state = themeHost.themeState({ configFile, store })
  assert.equal(state.appearance.wallpaper, 'custom:' + uploaded.id)
  assert.doesNotMatch(themeHost.appearanceInjection({ ...state, uploads: [{ id: '</script>', url: '' }] }).text, /<\/script>/)
  assert.equal((await call('DELETE', '/dsh-theme/wallpapers/' + uploaded.id)).json().uploads.length, 0)
  const preset = await call('GET', '/dsh-theme/presets/street.thumb.webp')
  assert.equal(preset.status, 200); assert.equal(preset.headers['Content-Type'], 'image/webp')
  assert.equal((await call('GET', '/dsh-theme/presets/nerv.webp')).status, 404, 'only listed presets are served')
  assert.equal((await call('GET', '/dsh-theme/presets/..%2Fpackage.webp')).status, 404)
  assert.equal(themeHost.themeState({ configFile, store }).appearance.wallpaper, 'none', 'a deleted wallpaper resolves to none')
  rmSync(directory, { recursive: true, force: true })
}

const manifest = JSON.parse(readFileSync(new URL('../packages/dsh-theme/package.json', import.meta.url)))
assert.equal(manifest.dsh.meta.layer, 'platform'); assert.deepEqual(manifest.dsh.client.inject, clientInject)
assert.deepEqual(manifest.dsh.meta.configSchema.fields.map(field => [field.key, field.default]), Object.entries(DEFAULT_APPEARANCE), 'the Hub saves exactly the appearance the theme resolves')
assert.ok(manifest.dsh.meta.configSchema.fields.every(field => field.control === 'panel'), 'the theme panel draws every field')
console.log('dsh-theme checks passed')

{ // Scrollbars (DESIGN.md §5.6): one look set on every element above per-component values, the thumb transparent until
  // its area scrolls or the pointer is on it, the track clear of rounded corners at both ends of either axis.
  assert.match(SCROLLBAR_CSS, /:root body \*\{--dsh-scrollbar-width:10px;--dsh-scrollbar-thumb-border:3px;--dsh-scrollbar-track-margin:var\(--vora-radius-card,16px\);--dsh-scrollbar-thumb:transparent;/)
  assert.ok(SCROLLBAR_CSS.includes(`:root body [${SCROLLING_ATTRIBUTE}]{--dsh-scrollbar-thumb:`))
  assert.match(SCROLLBAR_CSS, /::-webkit-scrollbar-track:horizontal\{margin-block:0;margin-inline:var\(--dsh-scrollbar-track-margin\)\}/)
  const { window } = new JSDOM('<div id="area"></div>')
  const area = window.document.getElementById('area')
  const Element = globalThis.Element
  globalThis.Element = window.Element
  try {
    const stop = trackScrolling(window.document)
    area.dispatchEvent(new window.Event('scroll'))
    assert.ok(area.hasAttribute(SCROLLING_ATTRIBUTE), 'a scrolling area shows its bar')
    stop()
    assert.ok(!area.hasAttribute(SCROLLING_ATTRIBUTE), 'stopping clears the mark')
    area.dispatchEvent(new window.Event('scroll'))
    assert.ok(!area.hasAttribute(SCROLLING_ATTRIBUTE), 'a stopped tracker no longer listens')
  } finally {
    globalThis.Element = Element
  }
}
