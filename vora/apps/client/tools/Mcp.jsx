/** Inspect the active session's MCP tools. Calls always go through the selected engine and its approval flow. */
import React, { useEffect, useState } from 'react'
import { Button, ScrollArea } from '../../../packages/ui/index.jsx'
const words = {
  zh: { refresh: '刷新', empty: '暂无 MCP 服务', failed: '工具目录读取失败', connected: '已连接', disabled: '已停用', lost: '连接不可用',
    tools: '当前对话的工具', use: '在对话中使用', wait: '打开对话后查看可用工具', prompt: name => '请使用 ' + name + ' ' },
  en: { refresh: 'Refresh', empty: 'No MCP servers', failed: 'Unable to read tools', connected: 'Connected', disabled: 'Disabled', lost: 'Disconnected',
    tools: 'Tools in this chat', use: 'Use in chat', wait: 'Open a chat to see available tools', prompt: name => 'Use ' + name + ' ' },
}

/** @param {object} props Current chat and a callback to prepare an unsent message. */
export function Mcp({ chatId, lang, prepare }) {
  const t = words[lang]
  const [view, setView] = useState(null)
  const [revision, reload] = useState(0)
  useEffect(() => {
    if (!chatId) return
    let active = true
    const read = async () => {
      try {
        const result = await window.vora.request('tools/mcp', { chatId })
        if (active) setView(result)
      } catch { if (active) setView({ error: true }) }
    }
    void read()
    const off = window.vora.subscribe(event => {
      if (event.type === 'mcp.changed' || (event.type === 'host.status' && event.state === 'ready')) void read()
    })
    return () => { active = false; off() }
  }, [chatId, revision])
  return <section className="content-page">
    <header className="content-band"><h1>MCP</h1><Button onClick={() => reload(n => n + 1)}>{t.refresh}</Button></header>
    <ScrollArea className="share-stage"><div className="mcp-body">
      {!chatId && <p>{t.wait}</p>}
      {view?.error && <p role="alert">{t.failed}</p>}
      {view?.servers?.length === 0 && <p>{t.empty}</p>}
      {view?.servers?.map(server => <div className="pref-row" key={server.name}>
        <strong>{server.name}</strong><span>{t[server.state] ?? t.lost} · {server.count}</span></div>)}
      {view?.tools?.length > 0 && <h2>{t.tools}</h2>}
      {view?.tools?.map(name => <div className="pref-row" key={name}><code>{name}</code>
        <Button onClick={() => prepare(t.prompt(name))}>{t.use}</Button></div>)}
    </div></ScrollArea>
  </section>
}
