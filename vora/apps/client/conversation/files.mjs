/** Resolve a Markdown target against the task's registered workspace, never a different project. */
export function projectFile(workspace, raw) {
  if (typeof raw !== 'string' || raw.length > 4096) return null
  if (Array.isArray(workspace)) {
    const normalized = raw.replaceAll('\\', '/')
    const owners = workspace.filter(item => (item.base && normalized.startsWith(item.base)) ||
      normalized.startsWith(item.path.replaceAll('\\', '/') + '/'))
    if (owners.length === 0) {
      const primary = workspace.find(item => item.base === './')
      return primary ? projectFile(primary, raw) : null
    }
    if (owners.length !== 1) return null
    const [owner] = owners
    return projectFile(owner, owner.base && normalized.startsWith(owner.base) ? normalized.slice(owner.base.length) : normalized)
  }
  if (!workspace?.path) return null
  const root = workspace.path.replaceAll('\\', '/').replace(/\/$/, '')
  let path
  try { path = decodeURIComponent(raw.replace(/#L\d+(?:-L?\d+)?$/u, '')).replaceAll('\\', '/') }
  catch { return null }
  if (path.startsWith(root + '/')) path = path.slice(root.length + 1)
  else if (path.startsWith('./')) path = path.slice(2)
  if (/[:\x00-\x1f?*<>|"]/u.test(path) || path.split('/').some(piece => !piece || piece === '.' || piece === '..')) return null
  return { workspaceId: workspace.id, path }
}

/** A completed present call can name several files. Failed calls produce no download actions. */
export function presented(steps) {
  const paths = new Set()
  for (const { use, result } of steps) {
    if (use?.content.name !== 'present' || !result || result.content.isError) continue
    let args = use.content.arguments
    if (typeof args === 'string') {
      try { args = JSON.parse(args) } catch { continue }
    }
    if (!Array.isArray(args?.files)) continue
    for (const file of args.files) if (typeof file?.path === 'string') paths.add(file.path)
  }
  return [...paths]
}

/** Save through a native file dialog and release the temporary read grant on cancellation too. */
export async function saveDeliverable(request, file) {
  const { fileId } = await request('project-files/grant', file)
  try { return await request('files/saveAs', { fileId }) }
  finally { await request('project-files/release', { fileId }) }
}
