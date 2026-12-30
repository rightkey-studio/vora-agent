/** Whether the user is moving through the controls with the keyboard at this moment. */
const KEYS = new Set(['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'])

let moving = false

if (typeof window !== 'undefined') {
  const stop = () => { moving = false }
  window.addEventListener('keydown', event => { moving = KEYS.has(event.key) }, true)
  for (const type of ['keyup', 'pointerdown', 'blur']) window.addEventListener(type, event => { if (type !== 'blur' || event.target === window) stop() }, true)
}

/**
 * For the `onFocus` of a tooltip's trigger. Focus the interface places itself shows no label: a dialog puts it on its
 * first control and hands it back when it closes, while the pointer is elsewhere (U-029).
 * @param {{ preventDefault(): void }} event The focus event Radix asks about.
 */
export const onlyMoved = event => { if (!moving) event.preventDefault() }
