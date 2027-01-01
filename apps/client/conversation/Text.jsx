/** The words of a message: the user's as they are, an agent's as safe Markdown whose files and pages open from it. */
import React, { useContext, useMemo, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button } from '../../../packages/ui/index.jsx'
import { slashed } from '../../../packages/client-api/reply-files.mjs'
import { maskText } from '../../../packages/client-api/tool-details.mjs'
import { linkedConversation } from '../../../packages/partners/core/conversations/link.js'
import { isFile, linkConversations, markAlone, replyAddress } from './files.mjs'
import { CodeBlock } from './CodeBlock.jsx'
import { ConversationLink } from './references.jsx'
import { ReplyContext, ReplyFile, WebLink } from './ReplyFile.jsx'

/** What the user sent, its credentials covered until asked for. `draw` renders the words, plain when absent. */
export function SentText({ text, lang, draw = text => text }) {
  const [revealed, reveal] = useState(null)
  const display = maskText(text)
  if (display === text) return draw(text)
  const open = revealed === text
  const label = lang === 'en' ? (open ? 'Hide credentials' : 'Show credentials') : (open ? '隐藏敏感值' : '显示敏感值')
  return <>{draw(open ? text : display)} <Button variant="ghost" size="sm" aria-pressed={open}
    onClick={() => reveal(open ? null : text)}>{label}</Button></>
}

const PLUGINS = [markAlone]
const WORDS = [remarkGfm, linkConversations]
/**
 * @param {object} props `messageId` is absent while the answer is still being written: its files are looked at once it is
 * kept. `plugins` are the HTML plugins, `markAlone` among them.
 */
export function MarkdownText({ text, messageId, plugins = PLUGINS }) {
  const { t, fileOf } = useContext(ReplyContext)
  const components = useMemo(() => ({
    pre: CodeBlock,
    a({ node, href, children }) {
      const conversation = linkedConversation(href)
      if (conversation) return <ConversationLink id={conversation}>{children}</ConversationLink>
      if (isFile(href)) {
        const file = fileOf?.(messageId, href)
        return fileOf && !file ? children : <ReplyFile messageId={messageId} href={href} file={file} label={children} alone={'dataAlone' in node.properties} />
      }
      return /^https?:\/\//iu.test(href) ? <WebLink href={href}>{children}</WebLink> : children
    },
    img({ node, src, alt }) {
      if (isFile(src)) {
        const file = fileOf?.(messageId, src)
        return fileOf && !file ? alt || t.image : <ReplyFile messageId={messageId} href={src} file={file} label={alt || t.image} alone={'dataAlone' in node.properties} picture />
      }
      return /^https?:\/\//iu.test(src) ? <WebLink href={src}>{alt || t.image}</WebLink> : alt || t.image
    },
  }), [messageId, t, fileOf])
  // Reading the words again takes long in a long conversation, and each message sent or received draws all of them.
  return useMemo(() => <Markdown skipHtml urlTransform={replyAddress} remarkPlugins={WORDS} rehypePlugins={plugins} components={components}>{slashed(text)}</Markdown>, [text, plugins, components])
}
