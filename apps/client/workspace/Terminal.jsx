/** Each tab owns an xterm emulator and a window-local PTY until the tab closes. */
import React, { useLayoutEffect, useRef, useState } from 'react'
import { Terminal as Emulator } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { Button } from '../../../packages/ui/index.jsx'

const request = (action, payload) => window.vora.request('desktop/terminal/' + action, payload)

function appearance(node) {
  const style = getComputedStyle(node)
  return {
    fontFamily: '"MesloLGS NF", "MesloLGS Nerd Font", ' + style.getPropertyValue('--vora-font-mono').trim(),
    fontSize: parseFloat(style.fontSize),
    theme: { foreground: style.color, background: '#00000000', cursor: style.color,
      selectionBackground: style.colorScheme === 'dark' ? '#839edb70' : '#4781db50' },
  }
}

/** @param {object} props Conversation project, visibility and interface labels.
 * @returns {React.ReactElement} The live terminal screen and exit recovery control.
 */
export function Terminal({ projectId, visible, t }) {
  const area = useRef(null)
  const emulator = useRef(null)
  const [status, setStatus] = useState('opening')
  const [attempt, restart] = useState(0)

  useLayoutEffect(() => {
    const node = area.current
    const term = new Emulator({
      ...appearance(node), allowTransparency: true, cursorBlink: true, lineHeight: 1.18, scrollback: 10000,
      macOptionIsMeta: true, allowProposedApi: false,
    })
    emulator.current = term
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(node)
    let live = true
    let id
    let stopped = false
    const size = () => ({ cols: term.cols, rows: term.rows })
    const resize = () => {
      if (!live || !node.clientWidth || !node.clientHeight) return
      fit.fit()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    const theme = new MutationObserver(() => {
      term.options = appearance(node)
      resize()
    })
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] })
    resize()
    void document.fonts.ready.then(resize)

    function stop(state) {
      if (stopped) return
      stopped = true
      if (live) {
        term.options.disableStdin = true
        term.options.cursorBlink = false
        setStatus(state)
      }
      if (id) void request('close', { id }).catch(() => { /* Window teardown also closes all PTYs. */ })
    }

    async function connect() {
      const initial = size()
      const opened = await request('open', { projectId: projectId ?? null, ...initial })
      id = opened.id
      if (!live) return request('close', { id })
      const send = (action, fields) => {
        if (live && !stopped) void request(action, { id, ...fields }).catch(() => stop('failed'))
      }
      term.onResize(dimensions => send('resize', dimensions))
      if (initial.cols !== term.cols || initial.rows !== term.rows) send('resize', size())
      term.onData(text => {
        // Preserve UTF-16 pairs across IPC payloads, including large bracketed pastes.
        for (let offset = 0; offset < text.length;) {
          let end = Math.min(offset + 65536, text.length)
          if (end < text.length && /[\uD800-\uDBFF]/u.test(text[end - 1])) end--
          send('write', { data: text.slice(offset, end) })
          offset = end
        }
      })
      setStatus('running')
      while (live && !stopped) {
        const { data, ended } = await request('read', { id })
        if (!live || stopped) return
        if (data) await new Promise(resolve => term.write(data, resolve))
        if (ended) stop('ended')
      }
    }
    void connect().catch(() => stop('failed'))
    return () => {
      live = false
      observer.disconnect()
      theme.disconnect()
      stop()
      emulator.current = null
      term.dispose()
    }
  }, [projectId, attempt])

  useLayoutEffect(() => {
    if (visible && status === 'running' && !document.querySelector('[role=dialog]')) emulator.current.focus()
  }, [visible, status])

  return <section className="project-terminal" aria-label={t.terminal} data-state={status}>
    <div ref={area} className="terminal-screen" id={visible ? 'terminal-screen' : undefined} />
    {status === 'opening' && <div className="terminal-loading" role="status">{t.loading}</div>}
    {(status === 'failed' || status === 'ended') && <div className="project-line" role="status">
      <span>{status === 'ended' ? t.ended : t.terminalFailed}</span>
      <Button size="sm" onClick={() => { setStatus('opening'); restart(value => value + 1) }}>{t.launch}</Button>
    </div>}
  </section>
}
