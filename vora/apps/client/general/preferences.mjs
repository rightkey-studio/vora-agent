/** Desktop shortcut and transcript preferences in the authenticated shell's local storage. */
export const options = {
  transcript: ['detailed', 'compact', 'verbose'],
  collapseSteps: ['completion', 'nextInput'],
  foldedReplies: ['all', 'final'],
  links: ['sidebar', 'browser'],
  busyAction: ['queue', 'steer'],
  sendKey: ['enter', 'modEnter'],
}

const platform = globalThis.navigator?.platform ?? ''
const mac = platform.startsWith('Mac')
const desktop = /Electron\//u.test(globalThis.navigator?.userAgent ?? '')
const previous = { collapse: 'KeyB', newChat: '', settings: '', focus: '' }

/** Vora shortcut defaults. The primary modifier is implicit. */
export const shortcuts = {
  shortcuts: 'Slash', newChat: desktop ? 'KeyN' : 'Alt+KeyN', collapse: desktop ? 'KeyB' : 'Alt+KeyB',
  search: desktop ? 'KeyK' : 'Alt+KeyK', addWorkspace: desktop ? 'KeyO' : 'Alt+KeyO', rename: 'Alt+KeyG',
  settings: desktop ? 'Comma' : 'Alt+Comma', openLocal: desktop ? 'Alt+KeyO' : 'Shift+KeyO',
  toggleRight: desktop ? 'Alt+KeyB' : 'Shift+KeyB', split: 'Backslash', fullscreen: 'Alt+Enter',
  closePage: desktop ? 'KeyW' : 'Alt+KeyW',
  ...(desktop ? { refreshPage: 'KeyR' } : platform.startsWith('Win') ? { refreshPage: 'Alt+KeyR' } : {}),
  browser: desktop ? 'KeyT' : 'Alt+KeyT', files: desktop ? 'KeyP' : 'Alt+KeyP', terminal: 'Backquote', focus: '',
}
const reserved = new Set([
  'KeyN', 'Comma', 'KeyQ', 'KeyW', 'KeyX', 'KeyC', 'KeyV', 'KeyZ', 'KeyA', 'KeyH', 'KeyM', 'KeyR',
  'KeyY', 'KeyF', 'KeyS', 'KeyL', 'Digit0', 'Shift+KeyZ', 'Shift+KeyV',
  ...(!desktop ? ['KeyO', 'KeyP', 'KeyT'] : []),
  'Shift+KeyW', 'Shift+KeyQ', 'Alt+KeyH', 'Alt+KeyM', 'Shift+KeyS', 'Alt+KeyS', 'Alt+Shift+KeyS',
])
const combination = /^(?:(?:Alt\+)?(?:Shift\+)?(?:Key[A-Z]|Digit[0-9]|Slash|Comma|Period|Backslash|BracketLeft|BracketRight|Quote|Semicolon)|Backquote|Alt\+Enter)$/u
const symbols = { Slash: '/', Comma: ',', Period: '.', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Quote: "'", Semicolon: ';' }

/** @returns {boolean} Whether the native application menu dispatches this command itself. */
export function nativeMenuShortcut(chord) {
  return desktop && (chord === 'KeyN' || chord === 'Comma')
}

/** @returns {boolean} Whether an application shortcut can coexist with native editing and menus. */
export function available(chord, action) {
  return typeof chord === 'string' && combination.test(chord) &&
    (!reserved.has(chord) || (desktop && shortcuts[action] === chord))
}

/** @returns {string} Keycaps in platform order. The terminal uses Control on both systems. */
export function shortcutLabel(chord, isMac = mac) {
  if (!chord) return ''
  if (chord === 'Backquote') return isMac ? '⌃ `' : 'Ctrl + `'
  const modifiers = chord.split('+')
  const code = modifiers.pop()
  const key = symbols[code] ?? code.replace(/^(Key|Digit)/u, '')
  if (isMac) return [...modifiers.map(value => value === 'Alt' ? '⌥' : '⇧'), '⌘', key].join(' ')
  return ['Ctrl', ...modifiers, key].join(' + ')
}

function restoreShortcuts(saved) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { ...shortcuts }
  const legacy = Object.keys(previous).every(key => Object.hasOwn(saved, key)) && !Object.hasOwn(saved, 'shortcuts')
  const restored = { ...shortcuts }
  const used = new Map()
  // Keep explicit bindings ahead of new defaults, including when the old action is last in the list.
  for (const key of Object.keys({ ...previous, ...shortcuts })) {
    const chord = saved[key]
    if (chord === undefined || chord === shortcuts[key] || (legacy && chord === previous[key])) continue
    restored[key] = available(chord, key) && !used.has(chord) ? chord : ''
    if (restored[key]) used.set(chord, key)
  }
  for (const [key, chord] of Object.entries(restored)) {
    if (used.has(chord) && used.get(chord) !== key) restored[key] = ''
  }
  return restored
}

/** @returns {object} The whitelisted general fields, including defaults after an upgrade. */
export function generalSettings(data) {
  const settings = { codeView: data?.codeView !== false, suggestions: data?.suggestions !== false, shortcuts: restoreShortcuts(data?.shortcuts) }
  for (const [key, values] of Object.entries(options)) settings[key] = values.includes(data?.[key]) ? data[key] : values[0]
  // An earlier version's 标准 differed from 简洁 only in opening the steps by itself.
  if (data?.transcript === 'standard') settings.transcript = 'compact'
  return settings
}

/** @returns {string} Keyboard value independent of keyboard layout. Composition and plain typing are ignored. */
export function shortcutOf(event, isMac = mac) {
  if (event.isComposing || event.keyCode === 229 || event.repeat || event.getModifierState?.('AltGraph')) return ''
  if (event.code === 'Backquote' && event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) return 'Backquote'
  if (isMac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey) return ''
  const chord = (event.altKey ? 'Alt+' : '') + (event.shiftKey ? 'Shift+' : '') + event.code
  // macOS can mark Option+Command+N as a dead key even outside composition.
  if (event.key === 'Dead' && !(isMac && chord === 'Alt+KeyN')) return ''
  return chord === 'Backquote' ? '' : chord
}

/**
 * Work stays on one line until it is opened; only the verbose mode opens it by itself, for as long as `collapseSteps` says.
 * @returns {object} Disclosure defaults for each input, preserving every intermediate message on expansion.
 */
export function disclosures(items, live, settings, overrides) {
  const expanded = new Map()
  const hidden = new Set()
  let work = [], replies = []
  function finish(last) {
    const current = last && (live || settings.collapseSteps === 'nextInput')
    const automatic = current && settings.transcript === 'verbose'
    for (const key of work) {
      const override = overrides.get(key)
      expanded.set(key, override?.current === current ? override : { current, open: automatic })
    }
    if (settings.foldedReplies === 'final' && work.length && !work.some(key => expanded.get(key).open) && !(last && live)) {
      for (const key of replies.slice(0, -1)) hidden.add(key)
    }
    work = []
    replies = []
  }
  for (const item of items) {
    if (item.kind === 'user' || item.kind === 'start') finish(false)
    if (item.kind === 'work') work.push(item.key)
    if (item.kind === 'assistant') replies.push(item.key)
  }
  finish(true)
  return { expanded, hidden }
}

/** @returns {object|null} Only the redacted replacement fragments supplied to a completed edit tool. */
export function changedText(step) {
  if (step.use?.content.name !== 'edit' || !step.result || step.result.content.isError) return null
  let args = step.use.content.arguments
  if (typeof args === 'string') {
    try { args = JSON.parse(args) } catch (error) { return null }
  }
  if (typeof args?.file_path !== 'string' || typeof args.old_string !== 'string' || typeof args.new_string !== 'string') return null
  return { path: args.file_path, old: args.old_string, next: args.new_string }
}
