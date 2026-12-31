/** Words edited where they are read. The text is kept as it was typed: the layout is drawn over the marks, never written back. */
import React, { useEffect, useRef } from 'react'
import { EditorState, Plugin, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet, EditorView } from '@tiptap/pm/view'
import { Schema, Slice } from '@tiptap/pm/model'
import { baseKeymap } from '@tiptap/pm/commands'
import { history, redo, undo } from '@tiptap/pm/history'
import { keymap } from '@tiptap/pm/keymap'

const schema = new Schema({ nodes: { doc: { content: 'line+' }, line: { content: 'text*', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] }, text: {} } })
const lines = text => text.split('\n').map(row => schema.node('line', null, row ? [schema.text(row)] : []))
const words = doc => { const rows = []; doc.forEach(row => rows.push(row.textContent)); return rows.join('\n') }
const INLINE = [[/\*\*(.+?)\*\*/g, 'strong', 2, 2], [/`([^`]+)`/g, 'code', 1, 1], [/(?<!!)\[([^\]]+)\]\(([^)]*)\)/g, 'link', 1]]

function table(rows) {
  const box = document.createElement('table')
  rows.filter((_, index) => index !== 1).forEach((row, index) => { const tr = box.insertRow(); row.trim().replace(/^\||\|$/g, '').split('|').forEach(cell => { const td = document.createElement(index ? 'td' : 'th'); td.textContent = cell.trim().replaceAll('`', ''); tr.append(td) }) })
  return box
}
/** Marks are hidden on every line but the ones being edited. */
function layout(state, focused) {
  const found = [], rows = [], { from, to } = state.selection
  state.doc.forEach((row, at) => rows.push({ text: row.textContent, at, end: at + row.nodeSize }))
  const near = (first, last) => focused && from <= last && to >= first
  let fence = false
  for (let index = 0; index < rows.length; index++) {
    const { text, at, end } = rows[index], here = near(at, end), hide = here ? 'pe-mark' : 'pe-mark pe-off'
    const line = name => found.push(Decoration.node(at, end, { class: name })), mark = (start, stop, name = hide) => stop > start && found.push(Decoration.inline(at + 1 + start, at + 1 + stop, { class: name }))
    if (/^\s*```/.test(text)) { fence = !fence; line('pe-code'); mark(0, text.length, 'pe-mark'); continue }
    if (fence) { line('pe-code'); continue }
    if (/^\s*\|/.test(text) && /^\s*\|[\s:|-]+$/.test(rows[index + 1]?.text ?? '')) {
      let last = index + 1
      while (/^\s*\|/.test(rows[last + 1]?.text ?? '')) last++
      const open = near(at, rows[last].end), held = rows.slice(index, last + 1).map(row => row.text)
      if (!open) found.push(Decoration.widget(at, view => { const box = table(held); box.onmousedown = event => { event.preventDefault(); view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at + 1))); view.focus() }; return box }, { side: -1, key: 'table' + held.join() }))
      for (; index <= last; index++) found.push(Decoration.node(rows[index].at, rows[index].end, { class: open ? 'pe-code' : 'pe-gone' }))
      index--; continue
    }
    const head = /^(#{1,6})\s+/.exec(text), dot = /^(\s*)([-*])\s+/.exec(text), number = /^(\s*)\d+\.\s+/.exec(text)
    if (!text) line('pe-blank')
    else if (head) { line('pe-h' + Math.min(head[1].length, 3)); mark(0, head[0].length) }
    else if (dot) { line('pe-item'); mark(dot[1].length, dot[0].length, here ? 'pe-dash' : 'pe-dot') }
    else if (number) line('pe-item')
    for (const [match, name, before, after] of INLINE) for (const hit of text.matchAll(match)) {
      const start = hit.index, stop = start + hit[0].length, close = after ? stop - after : start + before + hit[1].length
      mark(start, start + before); mark(start + before, close, 'pe-' + name); mark(close, stop)
    }
  }
  return DecorationSet.create(state.doc, found)
}

/** @param {object} props `text` seeds the field; `raw` shows it without the layout; `onSave` is ⌘S and ⌘↵. */
export function PromptField({ text, raw, label, onChange, onSave }) {
  const box = useRef(null), live = useRef({}), view = useRef(null)
  live.current = { raw, onChange, onSave }
  useEffect(() => {
    let focused = false
    const drawn = new Plugin({ props: { decorations: state => live.current.raw ? null : layout(state, focused) } })
    const done = () => { live.current.onSave(); return true }
    const editor = view.current = new EditorView(box.current, {
      state: EditorState.create({ doc: schema.node('doc', null, lines(text)), plugins: [history(), keymap({ 'Mod-z': undo, 'Mod-Shift-z': redo, 'Mod-s': done, 'Mod-Enter': done }), keymap(baseKeymap), drawn] }),
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, spellcheck: 'false' },
      clipboardTextSerializer: slice => { const rows = []; slice.content.forEach(row => rows.push(row.textContent)); return rows.join('\n') },
      handlePaste(field, event) { const pasted = event.clipboardData?.getData('text/plain').replace(/\r\n?/g, '\n'); if (!pasted) return true; field.dispatch(field.state.tr.replaceSelection(new Slice(schema.node('doc', null, lines(pasted)).content, 1, 1)).scrollIntoView()); return true },
      handleDOMEvents: { focus: field => { focused = true; field.updateState(field.state) }, blur: field => { focused = false; field.updateState(field.state) } },
      dispatchTransaction(change) { this.updateState(this.state.apply(change)); if (change.docChanged) live.current.onChange(words(this.state.doc)) },
    })
    return () => editor.destroy()
  }, [])
  useEffect(() => { view.current?.updateState(view.current.state) }, [raw])
  return <div ref={box} className="ci-field" data-raw={raw || undefined} onMouseDown={event => { if (event.target === event.currentTarget) { event.preventDefault(); view.current.focus() } }} />
}
