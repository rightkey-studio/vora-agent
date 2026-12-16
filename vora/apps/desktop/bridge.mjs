/** Per-window operation routing. Only native selections grant new filesystem access. */
import { isAbsolute } from 'node:path'
import { failure, ownsFrame } from './security.mjs'

function reject(code) {
  throw Object.assign(new Error(code), { code })
}

function identifier(id) {
  return typeof id === 'string' && /^[\w.-]{1,128}$/u.test(id)
}

/**
 * @param {object} services Primary window, local grants, supervisor and native dialog.
 * @returns {object} IPC handlers and synchronous cancellation for window teardown.
 */
export function createBridge({ window, workspace, supervisor, choose }) {
  const pending = new Map()
  let closed = false

  function files(paths) {
    if (!Array.isArray(paths) || paths.length > 64 ||
        !paths.every(path => typeof path === 'string' && isAbsolute(path))) reject('invalid-argument')
    return paths.map(path => workspace.grantFile(path))
  }

  async function dispatch(operation, payload, signal) {
    switch (operation) {
      case 'desktop/pickFiles':
      case 'desktop/pickDirectory': {
        if (Object.keys(payload).length) reject('invalid-argument')
        const directory = operation === 'desktop/pickDirectory'
        const result = await choose(window, { properties: directory ? ['openDirectory'] : ['openFile', 'multiSelections'] })
        if (signal.aborted) reject('cancelled')
        if (result.canceled) return directory ? null : []
        if (directory) return { projectId: workspace.grantDirectory(result.filePaths[0]) }
        return files(result.filePaths)
      }
      case 'desktop/cancel':
        if (!identifier(payload.id)) reject('invalid-argument')
        if (!pending.has(payload.id)) return false
        pending.get(payload.id).abort()
        return true
      default:
        if (operation.startsWith('files/')) return workspace.request(operation, payload, { signal })
        if (operation.startsWith('desktop/')) reject('unknown-operation')
        return supervisor.request(operation, payload, signal)
    }
  }

  return {
    async request(event, operation, payload, id) {
      if (closed || !ownsFrame(window.webContents, event)) return { ok: false, code: 'access-denied' }
      if (typeof operation !== 'string' || !/^[A-Za-z][\w/-]{0,127}$/u.test(operation) ||
          !payload || Object.getPrototypeOf(payload) !== Object.prototype ||
          (id !== undefined && !identifier(id))) return { ok: false, code: 'invalid-argument' }
      const key = id ?? Symbol()
      if (pending.has(key)) return { ok: false, code: 'duplicate-request' }
      const controller = new AbortController()
      pending.set(key, controller)
      try {
        return { ok: true, value: await dispatch(operation, payload, controller.signal) }
      } catch (error) {
        return failure(error)
      } finally {
        pending.delete(key)
      }
    },
    drop(event, paths) {
      if (closed || !ownsFrame(window.webContents, event)) return { ok: false, code: 'access-denied' }
      try {
        return { ok: true, value: files(paths) }
      } catch (error) {
        return failure(error)
      }
    },
    close() {
      closed = true
      for (const controller of pending.values()) controller.abort()
    },
  }
}
