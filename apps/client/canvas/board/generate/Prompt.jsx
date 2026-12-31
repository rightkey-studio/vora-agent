/** The prompt of a node. Typing @ cites a reference where the caret is. What is typed stands here; the node only hears of it. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useBoard } from '../context.jsx'
import { segmentsOut } from '../model/nodes.mjs'
import { caretAt, cite, drawPrompt, endOf, readPrompt, refreshCitations, slotOf, slotsIn, slotToDrop, tabSlots, tidyPrompt } from './prompt.mjs'

const signOf = segments => JSON.stringify(segmentsOut(segments ?? []))

/**
 * @param {object} props
 * @param {Map<string, { label: string, kind: string, thumb?: string }>} props.cited What can be cited, by node.
 * @param {Map<string, string>} props.titles The group's parameters, by key.
 * @param {(close: (refocus?: boolean) => void, pick: (id: string, item: object) => void) => React.ReactNode} props.panel What @ opens.
 */
export function Prompt({ placeholder, segments, cited, titles, atEnd, onChange, panel }) {
  const { say } = useBoard()
  const root = useRef(null)
  const known = { cited, titles, missing: say('brokenCitation') }
  const written = useRef(null)
  const composing = useRef(false)
  const caret = useRef(null)
  // Where the @ that opened the list stands.
  const mention = useRef(null)
  const [open, setOpen] = useState(null)
  const [scrolls, setScrolls] = useState(false)

  const sign = signOf(segments)
  useLayoutEffect(() => {
    if (sign === written.current) return
    written.current = sign
    drawPrompt(root.current, segments, known)
  }, [sign])
  useLayoutEffect(() => { refreshCitations(root.current, known) })
  useLayoutEffect(() => {
    if (!atEnd) return
    root.current.focus({ preventScroll: true })
    const { startContainer, startOffset } = endOf(root.current)
    caret.current = caretAt(startContainer, startOffset)
  }, [])
  // Only a prompt that is longer than its box takes the wheel; over any other the canvas moves.
  useEffect(() => {
    const element = root.current
    const measure = () => setScrolls(element.scrollHeight > element.clientHeight + 1)
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    element.addEventListener('input', measure)
    return () => { watch.disconnect(); element.removeEventListener('input', measure) }
  }, [])
  useEffect(() => {
    const element = root.current
    function before(event) {
      if (event.isComposing) return
      if (['insertParagraph', 'insertLineBreak'].includes(event.inputType) && slotOf(getSelection().anchorNode, element)) { event.preventDefault(); return }
      const gone = event.inputType === 'deleteContentBackward' ? slotToDrop(element) : null
      if (!gone) return
      event.preventDefault()
      const { previousSibling } = gone
      gone.remove()
      if (previousSibling?.nodeType === Node.TEXT_NODE) caretAt(previousSibling, previousSibling.data.length)
      tidyPrompt(element)
      tell.current()
    }
    element.addEventListener('beforeinput', before)
    return () => element.removeEventListener('beforeinput', before)
  }, [])

  const tell = useRef(null)
  tell.current = () => {
    const next = readPrompt(root.current)
    written.current = signOf(next)
    onChange(next)
  }
  function remember() {
    const selection = getSelection()
    if (selection.rangeCount && root.current?.contains(selection.anchorNode)) caret.current = selection.getRangeAt(0).cloneRange()
  }
  const place = () => caret.current && root.current.contains(caret.current.startContainer) ? caret.current : endOf(root.current)
  function insert(id, item, range = place()) { cite(root.current, range, id, item); remember(); tell.current() }
  function input() {
    tidyPrompt(root.current, composing.current)
    tell.current()
    remember()
    const range = caret.current
    if (composing.current || !range?.collapsed || range.startContainer.nodeType !== Node.TEXT_NODE || range.startContainer.data[range.startOffset - 1] !== '@') return
    mention.current = { node: range.startContainer, offset: range.startOffset }
    const at = range.getBoundingClientRect()
    const box = root.current.parentElement.getBoundingClientRect()
    setOpen({ left: Math.max(0, at.left - box.left), top: at.top - box.top, height: at.height })
  }
  function close(refocus = true) {
    setOpen(null)
    if (!refocus) return
    root.current.focus({ preventScroll: true })
    if (caret.current) caretAt(caret.current.startContainer, caret.current.startOffset)
  }
  // The citation stands in the place of the @ that asked for it.
  function pick(id, item) {
    const { node, offset } = mention.current
    setOpen(null)
    if (!node.isConnected || node.data[offset - 1] !== '@') { insert(id, item); return }
    node.deleteData(offset - 1, 1)
    const range = document.createRange()
    range.setStart(node, offset - 1)
    range.collapse(true)
    insert(id, item, range)
  }
  function paste(event) {
    event.preventDefault()
    const words = event.clipboardData.getData('text/plain')
    document.execCommand('insertText', false, slotOf(getSelection().anchorNode, root.current) ? words.replace(/\s*\n\s*/gu, ' ') : words)
  }
  return <div className="board-prompt">
    <div ref={root} className={'board-prompt-words' + (scrolls ? ' nowheel' : '')} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={say('prompt')} data-placeholder={placeholder}
      onInput={input} onPaste={paste} onKeyUp={remember} onPointerUp={remember} onBlur={remember} onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false; input() }}
      onKeyDown={event => {
        if (event.key !== 'Tab' || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey || !slotsIn(root.current).length) return
        const done = tabSlots(root.current, event.shiftKey)
        if (done) event.preventDefault()
        if (done === 'written') tell.current()
      }} />
    {open && <span className="board-mention" style={open}>{panel(close, pick)}</span>}
  </div>
}
