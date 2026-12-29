/** A text node opened over the canvas, to write at length. The words are Markdown underneath and look as they read. */
import React, { useEffect, useRef } from 'react'
import { Dialog as Modal } from 'radix-ui'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { Placeholder } from '@tiptap/extensions'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Button, Tooltip, useToast } from '../../../../packages/ui/index.jsx'
import { usePart, useBoard } from './context.jsx'

const LIMIT = 20_000
const heading = level => [editor => editor.chain().focus().toggleHeading({ level }).run(), editor => editor.isActive('heading', { level })]
const tools = [
  [['h1', ...heading(1)], ['h2', ...heading(2)], ['h3', ...heading(3)],
    ['paragraph', editor => editor.chain().focus().setParagraph().run(), editor => editor.isActive('paragraph') && !editor.isActive('bulletList') && !editor.isActive('orderedList')]],
  [['bold', editor => editor.chain().focus().toggleBold().run(), editor => editor.isActive('bold')], ['italic', editor => editor.chain().focus().toggleItalic().run(), editor => editor.isActive('italic')]],
  [['bullets', editor => editor.chain().focus().toggleBulletList().run(), editor => editor.isActive('bulletList')], ['numbers', editor => editor.chain().focus().toggleOrderedList().run(), editor => editor.isActive('orderedList')]],
  [['rule', editor => editor.chain().focus().setHorizontalRule().run()]],
]

/** @param {{ id: string, onClose: () => void }} props */
export default function Writer({ id, onClose }) {
  const { document: canvas, say } = useBoard()
  const notify = useToast()
  const node = usePart(canvas, state => state.nodes.find(item => item.id === id))
  const words = node?.data.text ?? ''
  const title = node?.data.title || say('textNode')
  // The last words written here; anything else in the node came from elsewhere.
  const own = useRef(words)
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, code: false, codeBlock: false, blockquote: false, strike: false, link: false, underline: false }), Markdown, Placeholder.configure({ placeholder: say('writerPlaceholder') })],
    content: words, contentType: 'markdown', autofocus: 'end', shouldRerenderOnTransaction: false, immediatelyRender: true,
    editorProps: { attributes: { 'aria-label': title, class: 'board-prose' } },
    onUpdate({ editor: current }) {
      // The editor keeps an empty last line to click into; it is no part of the words.
      const next = current.getMarkdown().trimEnd()
      if (next.length > LIMIT || next === own.current.trimEnd()) return
      own.current = next
      canvas.editText(id, { text: next })
    },
  })
  const state = useEditorState({ editor, selector: ({ editor: current }) => ({
    on: tools.flat().filter(([, , active]) => active?.(current)).map(([kind]) => kind).join(), count: [...current.getText().replace(/\s/gu, '')].length,
  }) })
  useEffect(() => {
    if (words === own.current) return
    own.current = words
    editor.commands.setContent(words, { contentType: 'markdown', emitUpdate: false })
  }, [words, editor])
  // Removed elsewhere while it was open.
  useEffect(() => { if (!node) onClose() }, [node, onClose])
  const keep = event => event.preventDefault()
  const copy = () => navigator.clipboard.writeText(own.current).then(() => notify(say('copied')), () => notify(say('copyFailed')))
  const on = state.on.split(',')
  return <Modal.Root open onOpenChange={open => { if (!open) onClose() }}><Modal.Portal>
    <Modal.Content className="board-writer" aria-describedby={undefined} onOpenAutoFocus={event => { event.preventDefault(); editor.commands.focus('end') }}>
      <header data-vora-band=""><Modal.Title>{title}</Modal.Title>
        <Tooltip label={say('close')} side="bottom" keys={['Esc']}><Button size="icon" variant="ghost" aria-label={say('close')} onClick={onClose}><Icon name="close" size={16} /></Button></Tooltip></header>
      <div className="board-writer-page" onMouseDown={event => { if (event.target === event.currentTarget) { event.preventDefault(); editor.commands.focus('end') } }}><EditorContent editor={editor} /></div>
      <div className="board-bar" role="toolbar" aria-label={say('writerTools')}>
        <Tooltip label={say('copyAll')}><Button size="icon" variant="ghost" aria-label={say('copyAll')} disabled={!words} onMouseDown={keep} onClick={copy}><Icon name="copy" size={20} /></Button></Tooltip>
        {tools.map((group, index) => <React.Fragment key={index}><i aria-hidden="true" />{group.map(([kind, run, active]) =>
          <Tooltip key={kind} label={say(kind)}><Button size="icon" variant="ghost" aria-label={say(kind)} aria-pressed={active ? on.includes(kind) : undefined} onMouseDown={keep} onClick={() => run(editor)}><Icon name={kind} size={20} /></Button></Tooltip>)}</React.Fragment>)}
        <i aria-hidden="true" /><span className="board-length">{say('length', { count: state.count })}</span>
      </div>
    </Modal.Content>
  </Modal.Portal></Modal.Root>
}
