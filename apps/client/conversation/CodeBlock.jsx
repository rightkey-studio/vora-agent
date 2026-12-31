/** A block of code in what an agent or a partner wrote, or in a Markdown file: on a ground of its own, with a button that copies it. */
import React, { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Button, Tooltip, pageLanguage, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { ReplyContext } from './ReplyFile.jsx'

const WORDS = {
  zh: { copy: '复制', copied: '已复制', failed: '没有复制成功', more: '展开全部', less: '收起' },
  en: { copy: 'Copy', copied: 'Copied', failed: 'Could not copy', more: 'Show all', less: 'Show less' },
}
const COPIED_MS = 1500
// In a talk a block of more lines than this is folded. How much of it stays is said in conversation.css, a few lines less, so unfolding always shows more.
const MOST_LINES = 20

// Words rather than code: their lines break. Trees and frames drawn with lines fall apart when they do.
const PROSE = /^(?:|te?xt|plain(?:text)?|markdown|md|prompt)$/iu
const DRAWN = /[\u2500-\u259f]/u

const textOf = node => node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join('')
const languageOf = node => node.children[0]?.properties?.className?.find(name => name.startsWith('language-'))?.slice(9) ?? ''

/** `pre` of react-markdown. In a talk, whose `ReplyContext` has `onUnfold`, a long block is folded. */
export function CodeBlock({ node, children }) {
  const onUnfold = useContext(ReplyContext)?.onUnfold
  const notify = useToast(), words = WORDS[pageLanguage()], id = useId()
  const text = textOf(node).replace(/\n$/u, '')
  const block = useRef(null), pre = useRef(null)
  const [copied, setCopied] = useState(false)
  const [long, setLong] = useState(() => text.split('\n').length > MOST_LINES), [open, setOpen] = useState(false)
  const folds = Boolean(onUnfold) && long

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])
  // Broken lines count as they stand, which changes with the width.
  useLayoutEffect(() => {
    if (!onUnfold) return
    const code = pre.current.firstElementChild
    const measure = () => { if (code.offsetHeight) setLong(code.offsetHeight > (MOST_LINES + .5) * parseFloat(getComputedStyle(code).lineHeight)) }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(code)
    return () => watch.disconnect()
  }, [Boolean(onUnfold)])
  // Folded again, the block may have gone above what is in view.
  const touched = useRef(false)
  useLayoutEffect(() => { if (touched.current && !open) block.current.scrollIntoView({ block: 'nearest' }) }, [open])
  function toggle() {
    touched.current = true
    if (!open) onUnfold()
    setOpen(!open)
  }

  const label = copied ? words.copied : words.copy
  return <div ref={block} className="pc-fence">
    <pre ref={pre} id={id} className="pc-fence-text" data-wrap={PROSE.test(languageOf(node)) && !DRAWN.test(text) || undefined} data-folded={folds && !open || undefined}>{children}</pre>
    <Tooltip label={label}><Button size="icon" variant="ghost" className="pc-fence-copy" aria-label={label}
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => notify(words.failed))}><Icon name={copied ? 'check' : 'copy'} size={14} absoluteStrokeWidth={false} /></Button></Tooltip>
    {folds && <Button size="sm" variant="ghost" className="pc-fence-more" aria-expanded={open} aria-controls={id} onClick={toggle}>{open ? words.less : words.more}</Button>}
  </div>
}
