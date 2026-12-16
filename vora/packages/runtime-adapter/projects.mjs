/** Registry and branch operations share DSH's persisted project identities. */
import { isAbsolute, join } from 'node:path'
import { lstat, realpath } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { ApiError, validate } from '../client-api/index.mjs'

/**
 * @param {object} services Running Host, packaged runtime directory and terminal service.
 * @returns {object} Handlers for authorized workspace operations.
 */
export function createProjects({ ctx, runtime, terminal }) {
  const registry = ctx.get('workspaceRegistry')
  return {
    async request(operation, payload, signal) {
      validate(operation, payload)
      signal?.throwIfAborted()
      if (operation === 'workspace/register') {
        if (!isAbsolute(payload.path)) throw new ApiError('invalid-argument')
        const { id, path, title } = await registry.create(payload.path)
        return { id, path, title }
      }
      const project = registry.list().find(item => item.id === payload.workspaceId)
      if (!project) throw new ApiError('access-denied')
      if (operation === 'workspace/checkPreview') {
        const origin = new URL(ctx.webServer.getOrigin())
        if (payload.port === Number(origin.port || (origin.protocol === 'https:' ? 443 : 80))) throw new ApiError('access-denied')
        return {}
      }
      if (operation === 'workspace/remove') {
        return { removed: await terminal.closeWorkspace(project.id, () => registry.delete(project.id)) }
      }
      // Avoid switching an enclosing repository when the authorized project is a subdirectory.
      if (await realpath(project.path) !== project.path) throw new ApiError('access-denied')
      const git = await lstat(join(project.path, '.git')).catch(error => {
        if (error.code !== 'ENOENT') throw error
      })
      if (!git || git.isSymbolicLink()) {
        if (operation === 'workspace/branches') return { repository: false }
        throw new ApiError('access-denied')
      }
      const { readBranches, switchBranch } = await import(pathToFileURL(join(runtime, 'profile/node_modules/@dsh-plugins/dsh-assistant/dsh/git-branch.js')))
      signal?.throwIfAborted()
      if (!registry.list().some(item => item.id === project.id && item.path === project.path)) throw new ApiError('access-denied')
      if (operation === 'workspace/branches') return readBranches(project.path)
      if (operation === 'workspace/switch') {
        const result = await switchBranch(project.path, payload.branch)
        if (!result.ok) throw new ApiError('conflict')
        return result.state
      }
      throw new ApiError('unsupported-operation')
    },
  }
}
