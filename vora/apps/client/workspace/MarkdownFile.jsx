/** A Markdown file as it reads, set in the type of the conversation. */
import React, { useMemo } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button, Message, ScrollArea } from '../../../packages/ui/index.jsx'
import { CodeBlock } from '../conversation/CodeBlock.jsx'
import { useGeneral } from '../general/index.jsx'

const web = /^https?:\/\//iu
// Front matter is data about the file; as Markdown it would read as a rule and a heading.
const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---(?=\r?\n|$)/u
// GitHub's marked quotes, which Markdown itself reads as the words "[!NOTE]".
const alert = /^( {0,3}> ?)\[!(note|tip|important|warning|caution)\][ \t]*$/gimu
const shown = (text, alerts) => text.replace(frontMatter, '```yaml\n$1\n```').replace(alert, (_, quote, kind) => `${quote}**${alerts[kind.toLowerCase()]}**\\`)

/** @param {{ children: string, alerts: Record<string, string> }} props The file's text, and what its marked quotes are called. Its web links open like the conversation's; nothing else in it is fetched. */
export function MarkdownFile({ children, alerts }) {
  const { openLink } = useGeneral()
  const components = useMemo(() => ({
    a: ({ href, children }) => web.test(href) ? <Button variant="ghost" size="sm" className="pc-link" onClick={() => openLink(href)}>{children}</Button> : <>{children}</>,
    img: ({ alt }) => alt || null,
    pre: CodeBlock,
  }), [openLink])
  return <ScrollArea className="workspace-markdown"><div><Message role="assistant">
    <Markdown skipHtml remarkPlugins={[remarkGfm]} components={components}>{shown(children, alerts)}</Markdown>
  </Message></div></ScrollArea>
}
