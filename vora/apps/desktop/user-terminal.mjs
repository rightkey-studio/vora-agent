/** Interactive shells belong to the trusted desktop window, independently of Agent tool sessions. */
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { homedir, userInfo } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { ApiError } from '../../packages/client-api/index.mjs'

const require = createRequire(import.meta.url)
const highWater = 256 * 1024

function checkSize({ cols, rows }) {
  if (!Number.isInteger(cols) || cols < 2 || cols > 1000 || !Number.isInteger(rows) || rows < 1 || rows > 500) {
    throw new ApiError('invalid-argument')
  }
}

function launch(runtime, cwd, cols, rows) {
  const { spawn } = require(join(runtime, 'node_modules', 'node-pty'))
  const windows = process.platform === 'win32'
  const shell = windows ? join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    : process.env.SHELL || userInfo().shell || '/bin/sh'
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'Vora' }
  for (const name of ['ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS', 'NODE_PATH', 'VORA_DESKTOP_TEST', 'VORA_INDEPENDENT_HOME', 'DSH_HOME', 'DSH_PLUGINS_HOME']) delete env[name]
  return spawn(shell, windows ? ['-NoLogo'] : ['-l'], { cwd, cols, rows, env, name: env.TERM })
}

// Pull only after xterm has parsed the previous batch. Pause the PTY if the renderer falls behind.
function stream(pty) {
  let buffer = ''
  let ended = false
  let wake
  let paused = false
  pty.onData(data => {
    buffer += data
    if (!paused && buffer.length >= highWater) {
      paused = true
      pty.pause()
    }
    wake?.()
  })
  pty.onExit(() => {
    ended = true
    wake?.()
  })
  return {
    async read(signal) {
      if (wake) throw new ApiError('terminal-busy')
      signal.throwIfAborted()
      if (!buffer && !ended) {
        try {
          await new Promise(resolve => {
            wake = resolve
            signal.addEventListener('abort', resolve, { once: true })
          })
        } finally {
          signal.removeEventListener('abort', wake)
          wake = undefined
        }
        signal.throwIfAborted()
      }
      const data = buffer
      buffer = ''
      if (paused && !ended) {
        paused = false
        pty.resume()
      }
      return { data, ended }
    },
    write(data) { if (!ended) pty.write(data) },
    resize(cols, rows) { if (!ended) pty.resize(cols, rows) },
    close() {
      if (ended) return
      ended = true
      wake?.()
      pty.kill()
    },
  }
}

/**
 * @param {object} services Verified runtime, project registry and injectable PTY provider.
 * @returns {object} Per-window terminal requests and disposal.
 */
export function createUserTerminals({ runtime, supervisor, spawn = launch }) {
  const sessions = new Map()
  const opening = new Set()
  function close(projectId, keepDirectory) {
    for (const pending of opening) {
      if (projectId === undefined || pending.projectId === projectId) opening.delete(pending)
    }
    for (const [id, session] of sessions) {
      if (projectId !== undefined && session.projectId !== projectId) continue
      if (session.cwd === keepDirectory) continue
      sessions.delete(id)
      session.io.close()
    }
  }
  async function request(operation, payload, signal) {
    const { id, projectId, cols, rows, data } = payload
    if (operation === 'desktop/terminal/open') {
      checkSize(payload)
      if (Object.keys(payload).length !== 3 || (projectId !== null && (typeof projectId !== 'string' || !projectId))) {
        throw new ApiError('invalid-argument')
      }
      let cwd = homedir()
      if (projectId !== null) {
        const pending = { projectId }
        opening.add(pending)
        try {
          const { projects } = await supervisor.request('projects/list', {}, signal)
          if (!opening.has(pending)) throw new ApiError('cancelled')
          const project = projects.find(row => row.id === projectId)
          if (!project) throw new ApiError('access-denied')
          if (project.folders.length) cwd = project.folders[0].path
        } finally {
          opening.delete(pending)
        }
      }
      if (signal.aborted) throw new ApiError('cancelled')
      if (!isAbsolute(cwd)) throw new ApiError('access-denied')
      const terminalId = randomUUID()
      const io = stream(spawn(runtime, cwd, cols, rows))
      sessions.set(terminalId, { io, projectId, cwd })
      return { id: terminalId }
    }
    const session = sessions.get(id)
    if (!session) throw new ApiError('not-found')
    switch (operation) {
      case 'desktop/terminal/read': return session.io.read(signal)
      case 'desktop/terminal/write':
        if (typeof data !== 'string' || data.length > 65536) throw new ApiError('invalid-argument')
        session.io.write(data)
        break
      case 'desktop/terminal/resize':
        checkSize(payload)
        session.io.resize(cols, rows)
        break
      case 'desktop/terminal/close':
        sessions.delete(id)
        session.io.close()
        break
      default: throw new ApiError('unsupported-operation')
    }
    return {}
  }
  return { request, close }
}
