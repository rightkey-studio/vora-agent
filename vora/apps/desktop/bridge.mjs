/** Per-window operation routing. Only native selections grant new filesystem access. */
import { authorizationReturn } from './authorization.mjs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute } from 'node:path'
import { createProjectFiles } from '../../packages/runtime-adapter/project-files.mjs'
import { createUserTerminals } from './user-terminal.mjs'
import { createReplyFiles } from '../../packages/runtime-adapter/reply-files.mjs'
import { localAddress, publicAddress, webLink } from '../../packages/client-api/addresses.mjs'
import { createPreview } from './preview.mjs'
import { accountAddress, canvasAddress } from './canvas/vora.mjs'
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
export function createBridge({ window, workspace, supervisor, canvas, sites, runtime, choose, saveAs, show, openSettings, updates, relaunch, remote, companion, keychain, resize, survey, region }) {
  const authorized = authorizationReturn(show)
  const pending = new Map()
  let closed = false
  const preview = createPreview({ window })
  const terminals = createUserTerminals({ runtime, supervisor })
  async function lookup(workspaceId, signal) {
    const { workspaces } = await supervisor.request('workspaces/list', {}, signal)
    const project = workspaces.find(item => item.id === workspaceId)
    if (!project) throw new ApiError('access-denied')
    return project.path
  }
  const shell = async () => (await import('electron')).shell
  const projectFiles = createProjectFiles({ workspace, lookup, shell })
  const replyFiles = createReplyFiles({ workspace, shell, save, locate: (payload, signal) => supervisor.request('reply-files/locate', payload, signal) })

  // Asks where a copy of a granted file goes. Null when the user changed their mind.
  async function save(fileId, defaultPath, signal) {
    const result = await saveAs(window, { defaultPath })
    if (signal.aborted) reject('cancelled')
    if (result.canceled) return null
    const projectId = workspace.grantDirectory(dirname(result.filePath))
    try { return await workspace.request('files/upload', { projectId, fileId, name: basename(result.filePath) }, { signal }) }
    finally { workspace.revokeDirectory(projectId) }
  }

  function files(paths) {
    if (!Array.isArray(paths) || paths.length > 64 ||
        !paths.every(path => typeof path === 'string' && isAbsolute(path))) reject('invalid-argument')
    return paths.map(path => workspace.grantFile(path))
  }

  async function dispatch(operation, payload, signal) {
    switch (operation) {
      case 'projects/delete':
      case 'projects/update': {
        const result = await supervisor.request(operation, payload, signal)
        if (operation === 'projects/delete' || payload.archived) terminals.close(payload.projectId)
        else if (payload.folders) terminals.close(payload.projectId, result.folders[0]?.path ?? homedir())
        return result
      }
      case 'desktop/openSettingsDocument':
        if (Object.keys(payload).length) reject('invalid-argument')
        return openSettings(signal)
      case 'desktop/openExternal': {
        const url = Object.keys(payload).length === 1 && webLink(payload.url)
        if (!url) reject('access-denied')
        await (await shell()).openExternal(url.href)
        return true
      }
      case 'desktop/canvas/open': {
        const { projectId, canvasId } = payload
        if (Object.keys(payload).length !== 2 || !identifier(projectId) || !identifier(canvasId)) reject('invalid-argument')
        await (await import('electron')).shell.openExternal(canvasAddress(projectId, canvasId))
        return true
      }
      case 'desktop/canvas/account': {
        const { place } = payload
        if (Object.keys(payload).length !== 1 || !['credits', 'plans'].includes(place)) reject('invalid-argument')
        await (await import('electron')).shell.openExternal(accountAddress(place))
        return true
      }
      case 'desktop/window/size':
        if (Object.keys(payload).length !== 1 || !resize(payload.size)) reject('invalid-argument')
        return true
      case 'desktop/survey/submit':
        if (!survey.submit(payload)) reject('invalid-argument')
        return true
      case 'desktop/region':
        if (Object.keys(payload).length) reject('invalid-argument')
        return region()
      case 'desktop/relaunch':
        if (Object.keys(payload).length) reject('invalid-argument')
        if (!await relaunch()) reject('busy')
        return true
      case 'desktop/update/status':
      case 'desktop/update/check':
      case 'desktop/update/install':
      case 'desktop/update/installer': {
        if (Object.keys(payload).length) reject('invalid-argument')
        if (!updates) return null
        const action = operation.slice('desktop/update/'.length)
        return action === 'status' ? updates.view() : action === 'installer' ? updates.openInstaller() : updates[action]()
      }
      case 'desktop/choosePlugin': {
        if (Object.keys(payload).length) reject('invalid-argument')
        const { choosePlugin } = await import('./plugin-install.mjs')
        return choosePlugin({ window, choose, supervisor, signal })
      }
      case 'desktop/codex/download':
      case 'desktop/deepseek/usage':
      case 'desktop/deepseek/top-up': {
        if (Object.keys(payload).length) reject('invalid-argument')
        const url = operation === 'desktop/codex/download' ? 'https://chatgpt.com/download'
          : operation === 'desktop/deepseek/usage' ? 'https://platform.deepseek.com/usage' : 'https://platform.deepseek.com/top_up'
        await (await import('electron')).shell.openExternal(url)
        return true
      }
      case 'desktop/deepseek/authorize': {
        if (Object.keys(payload).length) reject('invalid-argument')
        const raw = await supervisor.request('preferences/deepseek/authorize', {}, signal)
        if (!raw) return false
        const url = new URL(raw)
        if (url.origin !== 'https://platform.deepseek.com' || url.username || url.password || url.pathname !== '/dsh/authorize') reject('access-denied')
        await (await import('electron')).shell.openExternal(url.href)
        return true
      }
      case 'preferences/deepseek/authorize':
      case 'plugins/inspect':
      case 'plugins/install':
      case 'workspace/register':
      case 'workspace/checkPreview':
        return reject('access-denied')
      case 'files/saveAs': {
        if (typeof payload.fileId !== 'string' || Object.keys(payload).length !== 1) reject('invalid-argument')
        return save(payload.fileId, workspace.fileName(payload.fileId), signal)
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
        if (operation.startsWith('canvas/')) return canvas(operation, payload, signal)
        if (operation.startsWith('reply-files/')) return replyFiles.request(operation, payload, signal)
        if (operation.startsWith('project-files/')) return projectFiles.request(operation, payload, signal)
        if (operation.startsWith('desktop/remote/')) return remote ? remote.request(operation.slice('desktop/remote/'.length), payload, signal) : reject('unsupported-operation')
        if (operation.startsWith('desktop/keychain/')) return keychain.request(operation.slice('desktop/keychain/'.length), payload)
        if (operation.startsWith('desktop/companion/')) return companion ? companion.request(operation.slice('desktop/companion/'.length), payload) : reject('unsupported-operation')
        if (operation.startsWith('desktop/terminal/')) return terminals.request(operation, payload, signal)
        if (operation.startsWith('desktop/site/')) return sites ? sites.request(operation, payload) : reject('unsupported-operation')
        if (operation.startsWith('desktop/preview')) {
          if (operation === 'desktop/previewWeb') {
            const { id, url, file, bounds } = payload
            if (file) return preview.request(operation, { id, bounds, page: await replyFiles.page(file, signal) }, signal)
            const local = localAddress(url)
            if (local) await supervisor.request('workspace/checkPreview', { port: Number(local.port || (local.protocol === 'https:' ? 443 : 80)) }, signal)
            else if (!publicAddress(url)) reject('access-denied')
            return preview.request(operation, { id, url, bounds }, signal)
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
        const value = await dispatch(operation, payload, controller.signal)
        if (!closed && !controller.signal.aborted) authorized(operation, payload, value)
        return { ok: true, value }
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
    resetTerminals: () => terminals.close(),
    close() {
      closed = true
      terminals.close()
      preview.close()
      projectFiles.revoke()
      replyFiles.revoke()
      for (const controller of pending.values()) controller.abort()
    },
  }
}
