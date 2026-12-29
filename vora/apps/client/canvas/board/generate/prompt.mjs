/**
 * The prompt as the browser edits it: words, cited references, a group's parameters, and blocks. Read back into the segments a
 * node stores. A block `{ slot, hint }` is a span holding one text node, its words edited in place; emptied, it shows the words
 * it came with. A zero-width space leads its text and another follows the span, so that the end of a block and the place right
 * of it are two places for the caret.
 */
const ZW = '\u200b'
const bare = text => text.replaceAll(ZW, '')
const SVG = 'http://www.w3.org/2000/svg'

function lines() {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('aria-hidden', 'true')
  for (const [x2, y] of [[13, 4], [10, 8], [13, 12]]) {
    const line = document.createElementNS(SVG, 'line')
    for (const [key, value] of Object.entries({ x1: 3, y1: y, x2, y2: y })) line.setAttribute(key, value)
    svg.append(line)
  }
  return svg
}
/** What a citation is drawn from; it is drawn again when this changes. */
const signOf = item => item ? [item.kind, item.label, item.thumb].join('|') : ''

/** @param {{ label: string, kind: string, thumb?: string } | undefined} item What is cited; missing once it is no input any more. */
function citation(id, item, missing) {
  const span = document.createElement('span')
  span.className = 'board-cite'
  span.contentEditable = 'false'
  span.dataset.ref = id
  span.dataset.sign = signOf(item)
  if (!item) span.dataset.missing = ''
  else if (item.thumb) {
    const picture = document.createElement('img')
    picture.alt = ''
    picture.src = item.thumb
    span.append(picture)
  } else if (item.kind === 'text') span.append(lines())
  span.append(item?.label ?? missing)
  return span
}
function parameter(key, title) {
  const span = document.createElement('span')
  span.className = 'board-cite'
  span.contentEditable = 'false'
  span.dataset.var = key
  span.toggleAttribute('data-missing', !title)
  span.append(title || key)
  return span
}
function block({ slot = '', hint }) {
  const span = document.createElement('span')
  span.className = 'board-slot'
  span.dataset.slot = ''
  span.dataset.hint = hint ?? slot
  span.append(ZW + slot)
  return span
}
/** @param {{ cited: Map<string, object>, titles: Map<string, string>, missing: string }} known */
export function drawPrompt(root, segments, { cited, titles, missing }) {
  root.replaceChildren(...(segments ?? []).map(segment => typeof segment === 'string' ? document.createTextNode(segment) : typeof segment.slot === 'string' ? block(segment)
    : segment.var ? parameter(segment.var, titles.get(segment.var)) : citation(segment.ref, cited.get(segment.ref), missing)))
  tidyPrompt(root)
}
/** Citations follow what they name: replaced, renamed, taken away or back. The caret stays where it is. */
export function refreshCitations(root, { cited, missing }) {
  for (const span of root.querySelectorAll('[data-ref]')) {
    const item = cited.get(span.dataset.ref)
    if (span.dataset.sign !== signOf(item)) span.replaceWith(citation(span.dataset.ref, item, missing))
  }
}

export const slotsIn = root => [...root.querySelectorAll('[data-slot]')]
const within = (node, root, selector) => { const found = (node?.nodeType === Node.TEXT_NODE ? node.parentElement : node)?.closest?.(selector); return found && root.contains(found) ? found : null }
export const slotOf = (node, root) => within(node, root, '[data-slot]')

/** After every edit: which blocks are empty, and the zero-width spaces they need. While an input method composes no node may come or go. */
export function tidyPrompt(root, composing = false) {
  const slots = slotsIn(root)
  for (const span of slots) {
    span.toggleAttribute('data-empty', !bare(span.textContent))
    if (composing) continue
    if (!span.firstChild) span.append(ZW)
    if (!(span.nextSibling?.nodeType === Node.TEXT_NODE && span.nextSibling.data.startsWith(ZW))) span.after(ZW)
    if (span.previousSibling?.nodeType !== Node.TEXT_NODE) span.before(ZW)
  }
  // What a browser leaves behind when everything is deleted would hide the placeholder.
  if (!composing && root.firstChild && !root.querySelector('[data-ref], [data-var], [data-slot]') && !bare(root.textContent).trim() && !/[^\n]/u.test(bare(root.innerText ?? ''))) root.replaceChildren()
}

export function readPrompt(root) {
  const segments = []
  const push = text => { if (!text) return; if (typeof segments.at(-1) === 'string') segments[segments.length - 1] += text; else segments.push(text) }
  root.childNodes.forEach(function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) push(bare(node.data))
    else if (node.dataset?.ref) segments.push({ ref: node.dataset.ref })
    else if (node.dataset?.var) segments.push({ var: node.dataset.var })
    else if (node.dataset?.slot !== undefined) segments.push({ slot: bare(node.textContent), hint: node.dataset.hint })
    else if (node.nodeName === 'BR') push('\n')
    else { if (node.nodeName === 'DIV' && segments.length) push('\n'); node.childNodes.forEach(walk) }
  })
  return segments
}

export function caretAt(node, offset) {
  const range = document.createRange()
  range.setStart(node, offset)
  range.collapse(true)
  getSelection().removeAllRanges()
  getSelection().addRange(range)
  return range
}
export function endOf(root) {
  const range = document.createRange()
  range.selectNodeContents(root)
  range.collapse(false)
  return range
}
/** Puts a citation and a space at a place and the caret after them. Inside a block or another citation it goes right after that one. */
export function cite(root, range, id, item) {
  const inside = within(range.startContainer, root, '[data-slot], [data-ref], [data-var]')
  if (inside) { range = document.createRange(); range.setStartAfter(inside); range.collapse(true) }
  const space = document.createTextNode(' ')
  range.insertNode(space)
  range.insertNode(citation(id, item, ''))
  root.focus({ preventScroll: true })
  caretAt(space, 1)
  tidyPrompt(root)
}

export function selectSlot(span) {
  const text = span.firstChild
  const range = document.createRange()
  range.setStart(text, text.data.startsWith(ZW) ? 1 : 0)
  range.setEnd(text, text.data.length)
  getSelection().removeAllRanges()
  getSelection().addRange(range)
  span.scrollIntoView({ block: 'nearest' })
}
/**
 * Tab from block to block; in an empty one it first writes the block's own words back.
 * @returns {'moved' | 'written' | null} Null when there is no block that way, so that Tab leaves the prompt.
 */
export function tabSlots(root, backward) {
  const slots = slotsIn(root)
  const selection = getSelection()
  const here = slotOf(selection.anchorNode, root)
  if (here?.hasAttribute('data-empty') && !backward && here.dataset.hint) {
    here.replaceChildren(ZW + here.dataset.hint)
    tidyPrompt(root)
    caretAt(here.firstChild, here.firstChild.data.length)
    return 'written'
  }
  const range = selection.rangeCount && root.contains(selection.anchorNode) ? selection.getRangeAt(0) : null
  const to = here ? slots[slots.indexOf(here) + (backward ? -1 : 1)] : !range ? slots[0] : backward ? slots.findLast(span => range.comparePoint(span, 0) < 0) : slots.find(span => range.comparePoint(span, 0) > 0)
  if (!to) return null
  selectSlot(to)
  return 'moved'
}
/** What Backspace takes away as a whole: the empty block the caret is in, or the block right before it. */
export function slotToDrop(root) {
  const { anchorNode: node, anchorOffset: offset, isCollapsed } = getSelection()
  if (!isCollapsed) return null
  const here = slotOf(node, root)
  if (here) return here.hasAttribute('data-empty') ? here : null
  const before = node?.nodeType === Node.TEXT_NODE ? node.previousSibling : null
  return before?.dataset?.slot !== undefined && offset > 0 && !bare(node.data.slice(0, offset)) ? before : null
}
