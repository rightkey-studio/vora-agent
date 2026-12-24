// Spawns an official program (`codex app-server`, `agy acp`) and carries its
// NDJSON stream over stdin/stdout. Modified from Cindy's stdioTransport (Apache-2.0, Copyright
// 2026 XD Inc.; see NOTICE): ported from TypeScript to JavaScript; the
// detection of Cindy's pinned-runtime SQLite start failure and its process
// observer are removed; stdout is split here instead of by readline.
//
// Lifecycle: the child is spawned when the transport is created; stdout lines
// fan out to onLine handlers (buffered until the first one subscribes),
// stderr lines to onStderr; the child closing (output drained) or close()
// fires onClose once, after which writeLine rejects.

import { spawn } from 'node:child_process'

// 3 s in all, inside the host's shutdown budget.
const GRACEFUL_CLOSE_MS = 1_500
const FORCE_KILL_GRACE_MS = 1_000
const KILL_CONFIRMATION_MS = 500
const OUTPUT_DRAIN_MS = 1_000

/**
 * @param {object} options
 * @param {string} options.binaryPath - absolute path of the program.
 * @param {string} [options.cwd]
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {string[]} options.args - e.g. `['app-server']`.
 * @param {number} [options.gracefulCloseMs]
 * @param {number} [options.forceKillGraceMs]
 * @param {number} [options.killConfirmationMs]
 * @param {number} [options.outputDrainMs]
 * @returns {import('../codex/app-server/client.js').Transport}
 */
export function createStdioTransport(options) {
  if (!options?.binaryPath) throw new Error('createStdioTransport: binaryPath is required')

  const lineHandlers = new Set()
  const stderrHandlers = new Set()
  const closeHandlers = new Set()
  // Lines that arrive before the client subscribes keep their order.
  const lineBuffer = []
  let lineHandlerArmed = false
  let closed = false
  let closePromise = null
  let exited = false
  let exitCode = null
  let exitSignal = null
  let outputFinalized = false
  let drainTimer
  let resolveExit
  const exitPromise = new Promise(resolve => { resolveExit = resolve })

  const child = spawn(options.binaryPath, options.args, {
    cwd: options.cwd,
    env: options.env,
    stdio: ['pipe', 'pipe', 'pipe'],
    // No shell: arguments and environment reach the program unchanged.
    shell: false,
    windowsHide: true,
    detached: false,
  })

  child.stdout.setEncoding('utf8')
  const emitLine = text => {
    // Keep draining stdout after close so the exiting child never blocks on a full pipe.
    if (closed) return
    const line = text.endsWith('\r') ? text.slice(0, -1) : text
    if (!lineHandlerArmed) {
      lineBuffer.push(line)
      return
    }
    for (const handler of lineHandlers) handler(line)
  }
  // Split at line feeds only: readline also splits at U+2028 and U+2029, which JSON allows inside a string.
  let unfinished = []
  child.stdout.on('data', chunk => {
    const lines = chunk.split('\n')
    if (lines.length > 1) {
      emitLine(unfinished.join('') + lines[0])
      for (const line of lines.slice(1, -1)) emitLine(line)
      unfinished = []
    }
    unfinished.push(lines.at(-1))
  })

  child.stderr.setEncoding('utf8')
  let stderrBuffer = ''
  const emitStderrLine = line => {
    const trimmed = line.replace(/\r$/, '')
    if (!trimmed) return
    for (const handler of stderrHandlers) handler(trimmed)
  }
  child.stderr.on('data', chunk => {
    if (outputFinalized) return
    stderrBuffer += chunk
    const index = stderrBuffer.lastIndexOf('\n')
    if (index === -1) return
    const lines = stderrBuffer.slice(0, index).split('\n')
    stderrBuffer = stderrBuffer.slice(index + 1)
    for (const line of lines) emitStderrLine(line)
  })

  const fireClose = reason => {
    if (closed) return
    closed = true
    lineBuffer.length = 0
    for (const handler of closeHandlers) {
      try { handler({ reason }) } catch { /* a close handler must not break the others */ }
    }
  }

  const finishOutput = (reason, drained) => {
    if (outputFinalized) return
    outputFinalized = true
    if (drainTimer) clearTimeout(drainTimer)
    if (drained) {
      const line = unfinished.join('')
      if (line) emitLine(line)
      emitStderrLine(stderrBuffer)
    }
    unfinished = []
    stderrBuffer = ''
    fireClose(reason)
  }

  const confirmExit = () => {
    if (exited) return
    exited = true
    resolveExit()
  }
  const exitReason = () => `child exited (${exitSignal ? `signal=${exitSignal}` : `exit code=${exitCode ?? 'null'}`})`

  child.on('error', error => {
    const reason = `child error: ${error.message}`
    // A spawn failure has no process; an error of a running process is no proof of exit.
    if (child.pid == null) {
      confirmExit()
      finishOutput(reason, false)
    } else fireClose(reason)
  })
  child.stdin.on('error', error => {
    if (!exited) fireClose(`child stdin error: ${error.message}`)
  })
  child.on('exit', (code, signal) => {
    if (exited) return
    exitCode = code
    exitSignal = signal
    confirmExit()
    if (closed) finishOutput(exitReason(), false)
    else {
      // A pipe inherited by a grandchild must not keep a pending request waiting forever.
      drainTimer = setTimeout(() => finishOutput(`${exitReason()}; output drain timed out`, false), options.outputDrainMs ?? OUTPUT_DRAIN_MS)
      drainTimer.unref?.()
    }
  })
  child.on('close', () => finishOutput(exitReason(), true))

  const waitForExit = async timeoutMs => {
    if (exited) return true
    let timer
    try {
      await Promise.race([exitPromise, new Promise(resolve => { timer = setTimeout(resolve, timeoutMs) })])
      return exited
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    writeLine(line) {
      if (closed || exited || !child.stdin.writable) return Promise.reject(new Error('StdioTransport.writeLine after close'))
      return new Promise((resolve, reject) => {
        child.stdin.write(`${line}\n`, 'utf8', error => error ? reject(error) : resolve())
      })
    },

    onLine(handler) {
      lineHandlers.add(handler)
      if (!lineHandlerArmed) {
        lineHandlerArmed = true
        for (const line of lineBuffer.splice(0)) for (const subscriber of lineHandlers) subscriber(line)
      }
      return () => { lineHandlers.delete(handler) }
    },

    onStderr(handler) {
      stderrHandlers.add(handler)
      return () => { stderrHandlers.delete(handler) }
    },

    onClose(handler) {
      closeHandlers.add(handler)
      return () => { closeHandlers.delete(handler) }
    },

    close(reason = 'StdioTransport.close()') {
      if (exited) {
        if (!closed) {
          if (!outputFinalized) finishOutput(reason, false)
          else fireClose(reason)
        }
        return exitPromise
      }
      if (!closePromise) {
        // Published before the listeners run, so a re-entrant close() gets the same promise.
        closePromise = Promise.resolve().then(async () => {
          if (exited) return
          // EOF lets the program stop the running turn and save its history; a signal right away would not.
          try { child.stdin.end() } catch { /* the signals below still apply */ }
          if (await waitForExit(options.gracefulCloseMs ?? GRACEFUL_CLOSE_MS)) return
          try { child.kill('SIGTERM') } catch { /* still confirm the exit */ }
          if (await waitForExit(options.forceKillGraceMs ?? FORCE_KILL_GRACE_MS)) return
          try { child.kill('SIGKILL') } catch { /* still confirm the exit */ }
          if (await waitForExit(options.killConfirmationMs ?? KILL_CONFIRMATION_MS)) return
          throw new Error(`${options.binaryPath} did not exit after SIGKILL`)
        })
        fireClose(reason)
      }
      return closePromise
    },
  }
}
