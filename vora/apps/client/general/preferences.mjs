/** Desktop shortcut and transcript preferences in the authenticated shell's local storage. */
export const options = {
  transcript: ['detailed', 'compact', 'standard', 'verbose'],
  collapseSteps: ['completion', 'nextInput'],
  foldedReplies: ['all', 'final'],
  links: ['sidebar', 'browser'],
  busyAction: ['queue', 'steer'],
  sendKey: ['enter', 'modEnter'],
}
export const shortcuts = { collapse: 'KeyB', newChat: '', settings: '', focus: '' }
const reserved = new Set(['KeyN','KeyQ','KeyW','KeyX','KeyC','KeyV','KeyZ','KeyA','KeyH','KeyM','KeyR','KeyY','KeyF','KeyP','KeyS','KeyO','KeyT','KeyL'])
const combination = /^(?:Shift\+)?(?:Key[A-Z]|Digit[0-9])$/u

/** @returns {boolean} Whether an application shortcut can coexist with native editing and menus. */
export function available(chord) {
  return typeof chord === 'string' && combination.test(chord) && !reserved.has(chord)
}

/** @returns {object} The whitelisted general fields, including defaults after an upgrade. */
export function generalSettings(data) {
  const settings = { codeView: data?.codeView !== false, shortcuts: { ...shortcuts } }
  for (const [key, values] of Object.entries(options)) settings[key] = values.includes(data?.[key]) ? data[key] : values[0]
  const used = new Set()
  for (const key of Object.keys(shortcuts)) {
    const value = data?.shortcuts?.[key]
    if ((value === '' || available(value)) && !used.has(value)) settings.shortcuts[key] = value
    if (settings.shortcuts[key]) used.add(settings.shortcuts[key])
  }
  return settings
}

/** @returns {string} Keyboard value independent of keyboard layout. Composition and plain typing are ignored. */
export function shortcutOf(event) {
  if (event.isComposing || event.keyCode === 229 || event.altKey || event.repeat ||
    !(event.ctrlKey || event.metaKey) || (event.ctrlKey && event.metaKey)) return ''
  return (event.shiftKey ? 'Shift+' : '') + event.code
}

/** @returns {object} Disclosure defaults for each input, preserving every intermediate message on expansion. */
export function disclosures(items, live, settings, overrides) {
  const expanded = new Map()
  const hidden = new Set()
  let work = [], replies = []
  function finish(last) {
    const current = last && (live || settings.collapseSteps === 'nextInput')
    const automatic = current && settings.transcript !== 'compact'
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
    if (item.kind === 'user') finish(false)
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
