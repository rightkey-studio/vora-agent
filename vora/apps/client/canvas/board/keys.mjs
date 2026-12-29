/** Keys of an open canvas, the same as the website's own. */
const mac = (globalThis.navigator?.platform ?? '').startsWith('Mac')

const chords = {
  select: 'KeyV', hand: 'KeyH', add: 'KeyN', text: 'KeyT', image: 'KeyG', video: 'Shift+KeyG', upload: 'KeyI', rename: 'F2', remove: 'Backspace', escape: 'Escape',
  undo: 'Mod+KeyZ', redo: 'Mod+Shift+KeyZ', all: 'Mod+KeyA', copy: 'Mod+KeyC', paste: 'Mod+KeyV', duplicate: 'Mod+KeyD', group: 'Mod+KeyG', ungroup: 'Mod+Shift+KeyG',
  tidy: 'Shift+KeyA', tidyMarks: 'Shift+KeyM', snap: 'Shift+Quote', zoomIn: 'Mod+Equal', zoomOut: 'Mod+Minus', zoomReset: 'Mod+Digit0', fit: 'Shift+Digit1', fitChosen: 'Shift+Digit2', generate: 'Mod+Enter', confirm: 'Enter',
}
const also = { 'Mod+KeyY': 'redo', Delete: 'remove' }
const commands = { ...Object.fromEntries(Object.entries(chords).map(([command, chord]) => [chord, command])), ...also }
const caps = mac ? { Mod: '⌘', Shift: '⇧', Backspace: '⌫', Enter: '↵', Equal: '+', Minus: '−', Quote: "'" } : { Mod: 'Ctrl', Shift: 'Shift', Backspace: 'Delete', Enter: '↵', Equal: '+', Minus: '−', Quote: "'" }

/** @returns {string[]} Keycaps of a command, in the platform's words. */
export const keysOf = command => chords[command].split('+').map(part => caps[part] ?? part.replace(/^(Key|Digit)/u, ''))

/** @returns {string | undefined} The command a key press asks for. */
export function commandOf(event, isMac = mac) {
  if (event.altKey || (isMac ? event.ctrlKey : event.metaKey)) return undefined
  return commands[[(isMac ? event.metaKey : event.ctrlKey) && 'Mod', event.shiftKey && 'Shift', event.code].filter(Boolean).join('+')]
}
