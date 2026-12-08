import { mkdir, readFile, writeFile, symlink, lstat, readlink, unlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export async function prepareProfile({ directory, repository, bundles }) {
  let profile
  try { profile = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8')) }
  catch (error) { if (error.code !== 'ENOENT') throw error; profile = { name: 'dsh-profile-web', private: true, dependencies: {}, dsh: { profile: {} } } }
  const selected = bundles ?? profile.dsh?.profile?.bundles
  if (!Array.isArray(selected) || selected.length === 0) throw Error('Explicit Profile bundles are required')
  const dependencies = { ...profile.dependencies }
  const links = []
  for (const name of selected) {
    if (name.startsWith('@dsh-plugins/')) {
      const path = join(repository, 'packages', name.split('/')[1])
      const manifest = JSON.parse(await readFile(join(path, 'package.json'), 'utf8'))
      if (manifest.name !== name) throw Error('Workspace identity mismatch: ' + name)
      dependencies[name] = 'link:' + path
      links.push([join(directory, 'node_modules', name), path])
    }
  }
  for (const [path, target] of links) {
    await mkdir(dirname(path), { recursive: true })
    try {
      const stat = await lstat(path)
      if (!stat.isSymbolicLink()) throw Error('Refusing to replace an installed directory: ' + path)
      if (resolve(dirname(path), await readlink(path)) === target) continue
      await unlink(path)
    } catch (error) { if (error.code !== 'ENOENT') throw error }
    await symlink(target, path)
  }
  const result = { ...profile, dependencies, dsh: { ...profile.dsh, profile: { ...profile.dsh?.profile, bundles: selected } } }
  await writeFile(join(directory, 'package.json'), JSON.stringify(result, null, 2) + '\n')
  return result
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [directory, repository] = process.argv.slice(2)
  if (!directory || !repository) throw Error('Usage: prepare-profile.mjs PROFILE_DIRECTORY REPOSITORY')
  await prepareProfile({ directory: resolve(directory), repository: resolve(repository) })
}
