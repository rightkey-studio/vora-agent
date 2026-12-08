import React, { useEffect, useMemo, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { CallIcon } from '@hugeicons/core-free-icons'
import { DisclosureRow } from '@deepseek-ai/dsh-client-ui-primitives'
import { createCallProjection, createCallConversationProjection } from './transcript.js'

const h = React.createElement
export const CHAT_CSS = `
.dsh-call-record{color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size-secondary,13px);line-height:1.6;min-width:0}
.dsh-call-record-title,.dsh-call-record-count,.dsh-call-record-preview,.dsh-call-record-time{color:var(--dsw-alias-label-tertiary,#757b86)}.dsh-call-record-title,.dsh-call-record-count{margin-right:8px}.dsh-call-record-count{white-space:nowrap;flex:none}.dsh-call-record-preview{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.dsh-call-record-body{margin:6px 8px 6px 15px;padding-left:16px;border-left:2px solid var(--dsw-alias-border-l2,#e5e7eb)}.dsh-call-record-line{margin:12px 0;overflow-wrap:anywhere;white-space:pre-wrap}.dsh-call-record-speaker{font-weight:600;margin-right:8px}.dsh-call-record-time{font-size:11px}.dsh-call-record-text{margin:3px 0 0}.dsh-call-record-task{padding:8px 12px;border-radius:12px;background:var(--dsw-alias-bg-layer-2,#f4f5f7);white-space:pre-wrap;overflow-wrap:anywhere}.dsh-call-record-task small{display:block;color:var(--dsw-alias-label-tertiary,#757b86);margin-bottom:4px}.dsh-call-record-anchor{display:block;height:0;overflow:hidden}

`
const phoneIcon = () => h(HugeiconsIcon, { icon: CallIcon, size: 16, className: 'dsh-call-record-phone', 'aria-hidden': true, focusable: false })
const speaker = (role) => role === 'user' ? '我' : '语音助理'
const clock = (time) => Number.isFinite(time) ? new Date(time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : ''

export function CallRecord({ node, expanded }) {
  const data = node.data
  const [open, setOpen] = useState(() => data.members?.some((member) => expanded.has(member.key)) || false)
  useEffect(() => {
    if (open) for (const member of data.members || []) expanded.add(member.key)
  }, [open, data.members, expanded])
  if (data.type === 'control') return h('div', { className: 'dsh-call-record', title: data.detail }, h(DisclosureRow, { icon: phoneIcon(), title: data.text, titleClassName: 'dsh-call-record-title', open: false, expandable: false }))
  if (data.type === 'task') return h('div', { className: 'dsh-call-record dsh-call-record-task' }, h('small', null, '通过语音提交'), data.text)
  const latest = data.utterances.at(-1)
  const toggle = () => {
    for (const member of data.members) { if (open) expanded.delete(member.key); else expanded.add(member.key) }
    setOpen(!open)
  }
  return h('section', { className: 'dsh-call-record', 'aria-label': '语音对话' },
    // 被合并的旧锚点仍可定位到这张卡，分页和插件禁用前保存的位置不会失效。
    data.members.slice(1).map((member) => h('span', { key: member.key, className: 'dsh-call-record-anchor', 'data-chat-anchor-key': member.key, 'aria-hidden': true })),
    h(DisclosureRow, { icon: phoneIcon(), title: '语音对话', titleClassName: 'dsh-call-record-title',
      rowClassName: 'dsh-call-record-toggle', open, expandable: true, expandOnRowClick: true, keepContentWhenOpen: true, onToggle: toggle,
      collapsedContent: h(React.Fragment, null,
        h('span', { className: 'dsh-call-record-count' }, `${data.utterances.length} 条`),
        h('span', { className: 'dsh-call-record-preview' }, `${speaker(latest.role)}：${latest.text}`)) },
    h('div', { className: 'dsh-call-record-body' }, data.utterances.map((row) => h('div', { key: row.key, className: 'dsh-call-record-line' },
      h('span', { className: 'dsh-call-record-speaker' }, speaker(row.role)), h('span', { className: 'dsh-call-record-time' }, clock(row.time)),
      h('p', { className: 'dsh-call-record-text' }, row.text))))))
}

export function CallChatPresentation({ chatProps, renderChat }) {
  const { useChat, useConversation, renderSlot, sessionId } = chatProps
  const projection = useMemo(createCallProjection, [sessionId])
  const conversationProjection = useMemo(() => createCallConversationProjection(projection), [projection])
  const expanded = useMemo(() => new Set(), [sessionId])
  const adaptedUseChat = useMemo(() => (selector, equal) => useChat((snapshot) => selector(projection(snapshot)), equal), [useChat, projection])
  const adaptedUseChatNode = useMemo(() => (key, selector = node => node, equal) => adaptedUseChat((snapshot) => selector(snapshot.nodes.get(key)), equal), [adaptedUseChat])
  const adaptedUseConversation = useMemo(() => useConversation && ((selector, equal) => useConversation(snapshot => selector(conversationProjection(snapshot)), equal)), [useConversation, conversationProjection])
  const adaptedRenderSlot = useMemo(() => (name, owner, options) => {
    if (name === 'conversation.chat.node' && owner.node?.kind === 'dsh-call-record') return h(CallRecord, { node: owner.node, expanded })
    return renderSlot(name, owner, options)
  }, [renderSlot, expanded])
  return renderChat({ ...chatProps, useChat: adaptedUseChat, useChatNode: adaptedUseChatNode, useConversation: adaptedUseConversation, renderSlot: adaptedRenderSlot })
}

export function installCallChat(ctx) {
  ctx.slots.inject('conversation.chat.presentation', () => ctx.slots.register({
    name: 'conversation.chat.presentation', priority: -10, select: () => ({}),
  }, CallChatPresentation))
}
