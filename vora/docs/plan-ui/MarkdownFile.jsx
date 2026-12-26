import React from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Message, ScrollArea } from '../../packages/ui/index.jsx'

/** A Markdown file as it reads, in the type the conversation uses. */
export const MarkdownFile = ({ children }) => <ScrollArea className="pl-markdown"><div className="pl-markdown-in"><Message role="assistant"><Markdown skipHtml remarkPlugins={[remarkGfm]}>{children}</Markdown></Message></div></ScrollArea>
