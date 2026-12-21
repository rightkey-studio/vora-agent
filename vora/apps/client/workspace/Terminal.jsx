/** A DSH screen and command prompt. Hiding the workspace leaves the output subscription running. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Input, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { message } from './labels.mjs'

const request = window.vora.request
const ignoreClose = () => {} // Window shutdown or a removed project already owns terminal teardown.

/** @param {object} props Current project, panel visibility and localized controls. */
export function Terminal({ project, visible, t, notify }) {
  const [terminal, setTerminal] = useState(null)
  const [screen, setScreen] = useState(null)
  const [command, setCommand] = useState('')
  const [opening, setOpening] = useState(false)
  const [failure, setFailure] = useState(false)
  const [sending, setSending] = useState(false)
  const output = useRef(null)
  const input = useRef(null)
  const live = useRef(true)
  const active = useRef(null)
  const tail = useRef(true)
  const busy = useRef(false)

  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
      if (active.current) request('terminal/close', active.current).catch(ignoreClose)
    }
  }, [])

  async function open() {
    const projectId = project?.projectIds?.[0]
    if (!projectId) return
    setOpening(true)
    try {
      const { id: chatId } = await request('tasks/draft', { projectId, engine: 'dsh' })
      if (!live.current) return
      const owner = { chatId, workspaceId: project.id }
      const { terminalId } = await request('terminal/open', owner)
      const target = { ...owner, terminalId }
      if (!live.current) return request('terminal/close', target).catch(ignoreClose)
      active.current = target
      setFailure(false)
      setTerminal(target)
      requestAnimationFrame(() => input.current?.focus())
    } catch (error) { notify(message(t, error)) }
    finally { setOpening(false) }
  }

  useEffect(() => {
    if (!terminal || failure) return
    let stopped = false
    const id = crypto.randomUUID()
    async function follow() {
      let after
      while (!stopped) {
        try {
          const view = await request('terminal/read', after === undefined ? terminal : { ...terminal, after }, id)
          if (stopped) break
          setScreen(view)
          if (view.state !== 'running') break
          after = view.revision
        } catch (error) {
          if (error.code === 'timeout') continue
          if (!stopped) setFailure(true)
          break
        }
      }
    }
    void follow()
    return () => {
      stopped = true
      request('desktop/cancel', { id }).catch(ignoreClose)
    }
  }, [terminal, failure])

  useEffect(() => {
    const node = output.current
    if (node && visible && tail.current) node.scrollTop = node.scrollHeight
  }, [screen, visible])

  useEffect(() => {
    if (!terminal || !visible || !output.current || failure) return
    const node = output.current
    let timer
    let stopped = false
    const style = getComputedStyle(node)
    const context = document.createElement('canvas').getContext('2d')
    context.font = style.font
    const cell = context.measureText('0').width
    const line = Number.parseFloat(style.lineHeight)
    const observer = new ResizeObserver(([entry]) => {
      clearTimeout(timer)
      const { width, height } = entry.contentRect
      if (!width || !height || !cell || !line) return
      const cols = Math.max(2, Math.min(400, Math.floor(width / cell)))
      const rows = Math.max(1, Math.min(120, Math.floor(height / line)))
      timer = setTimeout(() => {
        request('terminal/resize', { ...terminal, cols, rows }).catch(error => {
          if (!stopped) notify(message(t, error))
        })
      }, 150)
    })
    observer.observe(node)
    return () => { stopped = true; clearTimeout(timer); observer.disconnect() }
  }, [terminal, visible, failure, t, notify])

  async function close() {
    try { await request('terminal/close', terminal) }
    catch (error) {
      if (!['access-denied', 'host-closed', 'not-found'].includes(error.code)) return notify(message(t, error))
    }
    active.current = null
    setTerminal(null)
    setScreen(null)
    setCommand('')
    setFailure(false)
    tail.current = true
  }

  async function send(interrupt) {
    if (!terminal || busy.current || (!interrupt && !command.trim())) return
    busy.current = true
    setSending(true)
    try {
      await request('terminal/send', { ...terminal, text: interrupt ? '\x03' : command, submit: !interrupt })
      if (!live.current) return
      if (!interrupt) setCommand('')
      tail.current = true
      requestAnimationFrame(() => input.current?.focus())
    } catch (error) { if (live.current) notify(message(t, error)) }
    finally {
      busy.current = false
      if (live.current) setSending(false)
    }
  }

  const ended = screen && screen.state !== 'running'
  return <section hidden={!visible} className="project-terminal" aria-label={t.terminal}>
    {!terminal ? <div className="workspace-empty"><Button id="terminal-open" variant="primary" busy={opening} onClick={open}>{t.launch}</Button></div> :
      <>
        <div className="project-line">
          <span className="project-name">{project.path}</span>
          {screen?.truncated && <span>{t.truncated}</span>}
          {ended && <span>{t.ended}</span>}
          <Tooltip label={t.interrupt}><Button id="terminal-interrupt" variant="ghost" size="icon" disabled={ended || failure || sending}
            onClick={() => send(true)} aria-label={t.interrupt}><Icon name="stop" size={16} /></Button></Tooltip>
          <Tooltip label={t.end}><Button id="terminal-close" variant="ghost" size="icon" onClick={close} aria-label={t.end}>
            <Icon name="close" size={16} /></Button></Tooltip>
        </div>
        <pre id="terminal-screen" ref={output} tabIndex={0} onScroll={e => {
          const box = e.currentTarget
          tail.current = box.scrollTop + box.clientHeight >= box.scrollHeight - 4
        }}>{screen?.text}</pre>
        {failure ? <div className="project-line" role="alert">{t.error}<Button onClick={() => setFailure(false)}>{t.retry}</Button></div> :
          <form className="project-line" onSubmit={event => { event.preventDefault(); void send(false) }}>
            <Input ref={input} id="terminal-command" aria-label={t.command} placeholder={t.command} value={command} autoComplete="off" spellCheck={false}
              disabled={ended || sending} onKeyDown={event => {
                if (event.ctrlKey && event.key === 'c' && !window.getSelection().toString()) {
                  event.preventDefault()
                  void send(true)
                }
              }} onChange={event => setCommand(event.target.value)} />
            <Button type="submit" id="terminal-run" variant="primary" disabled={!command.trim() || ended || sending} busy={sending}>{t.run}</Button>
          </form>}
      </>}
  </section>
}
