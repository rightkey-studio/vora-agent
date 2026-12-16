/** Per-window operation routing. Only native selections grant new filesystem access. */
import { basename, dirname, isAbsolute } from 'node:path'
import { createProjectFiles } from '../../packages/runtime-adapter/project-files.mjs'
import { createPreview, localAddress } from './preview.mjs'
import { ApiError } from '../../packages/client-api/index.mjs'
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
export function createBridge({ window, workspace, supervisor, choose, saveAs }) {
  const pending = new Map()
  let closed = false
  const preview = createPreview({ window })
  async function lookup(workspaceId, signal) {
    const { workspaces } = await supervisor.request('workspaces/list', {}, signal)
    const project = workspaces.find(item => item.id === workspaceId)
    if (!project) throw new ApiError('access-denied')
    return project.path
  }
  const projectFiles = createProjectFiles({ workspace, lookup, shell: async () => (await import('electron')).shell })

  function files(paths) {
    if (!Array.isArray(paths) || paths.length > 64 ||
        !paths.every(path => typeof path === 'string' && isAbsolute(path))) reject('invalid-argument')
    return paths.map(path => workspace.grantFile(path))
  }

  async function dispatch(operation, payload, signal) {
    switch (operation) {
      case 'workspace/register':
      case 'workspace/checkPreview':
        return reject('access-denied')
      case 'workspace/remove': {
        const result = await supervisor.request(operation, payload, signal)
        projectFiles.revoke(payload.workspaceId)
        preview.close()
        return result
      }
      case 'files/saveAs': {
        if (typeof payload.fileId !== 'string' || Object.keys(payload).length !== 1) reject('invalid-argument')
        const defaultPath = workspace.fileName(payload.fileId)
        const result = await saveAs(window, { defaultPath })
        if (signal.aborted) reject('cancelled')
        if (result.canceled) return null
        const projectId = workspace.grantDirectory(dirname(result.filePath))
        try {
          return await workspace.request('files/upload', {
            projectId, fileId: payload.fileId, name: basename(result.filePath),
          }, { signal })
        } finally { workspace.revokeDirectory(projectId) }
      }
      case 'desktop/addProject':
      case 'desktop/pickFiles':
      case 'desktop/pickDirectory': {
        if (Object.keys(payload).length) reject('invalid-argument')
        const directory = operation !== 'desktop/pickFiles'
        const result = await choose(window, { properties: directory ? ['openDirectory'] : ['openFile', 'multiSelections'] })
        if (signal.aborted) reject('cancelled')
        if (result.canceled) return directory ? null : []
        if (operation === 'desktop/addProject') return supervisor.request('workspace/register', { path: result.filePaths[0] }, signal)
        if (directory) return { projectId: workspace.grantDirectory(result.filePaths[0]) }
        return files(result.filePaths)
      }
      case 'desktop/cancel':
        if (!identifier(payload.id)) reject('invalid-argument')
        if (!pending.has(payload.id)) return false
        pending.get(payload.id).abort()
        return true
      default:
        if (operation.startsWith('project-files/')) return projectFiles.request(operation, payload, signal)
        if (operation.startsWith('desktop/preview')) {
          if (operation === 'desktop/previewWeb') {
            const { workspaceId, url } = payload
            const local = localAddress(url)
            if (local) {
              const port = Number(local.port || (local.protocol === 'https:' ? 443 : 80))
              await supervisor.request('workspace/checkPreview', { workspaceId, port }, signal)
            } else await lookup(workspaceId, signal)
          }
          return preview.request(operation, payload, signal)
        }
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
      preview.close()
      projectFiles.revoke()
      for (const controller of pending.values()) controller.abort()
    },
  }
}
