import { createHash, randomUUID } from 'node:crypto'
import { lstat, readdir, readFile, mkdir, writeFile, rename, unlink, cp, realpath } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const excluded = new Set(['.git', 'node_modules', 'build', 'dist', 'output', '.aen', '.playwright-cli', '.cache', 'coverage', '.DS_Store'])
export const digest = data => createHash('sha256').update(data).digest('hex')
export async function manifest(root) {
  const result = {}
  async function walk(path, prefix = '') {
    for (const entry of (await readdir(path, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (excluded.has(entry.name) || /^\.env(?:\.|$)/.test(entry.name) || /\.(?:log|tmp|local)$/.test(entry.name)) continue
      const key = prefix + entry.name, file = join(path, entry.name)
      if (entry.isSymbolicLink()) throw Error('源码中包含符号链接，需先整理候选范围：' + key)
      if (entry.isDirectory()) await walk(file, key + '/')
      else if (entry.isFile()) result[key] = digest(await readFile(file))
      else throw Error('源码包含非常规文件：' + key)
    }
  }
  await walk(root); return result
}
export async function safeFile(root, key) {
  if (!key || key.startsWith('/') || key.split('/').some(p => !p || p === '.' || p === '..')) throw Error('无效源码路径')
  if (await realpath(root) !== root) throw Error('源码根目录不能是符号链接')
  let current = root
  for (const part of key.split('/')) {
    current = join(current, part)
    try { if ((await lstat(current)).isSymbolicLink()) throw Error('拒绝写入符号链接') }
    catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  return current
}
export async function atomicJson(file, value) { await atomicFile(file, Buffer.from(JSON.stringify(value, null, 2) + '\n')) }
export async function atomicFile(file, content) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 })
  const temporary = file + '.' + randomUUID()
  try { await writeFile(temporary, content, { mode: 0o600, flag: 'wx' }); await rename(temporary, file) }
  finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error }) }
}
export async function snapshot(source, target, files) {
  await mkdir(target, { recursive: true, mode: 0o700 })
  for (const [key, hash] of Object.entries(files)) {
    const bytes = await readFile(await safeFile(source, key))
    if (digest(bytes) !== hash) throw Error('复制时源码发生变化，请重新准备候选')
    await atomicFile(join(target, key), bytes)
  }
}
export async function copyDependencies(source, target) { await cp(join(source, 'node_modules'), join(target, 'node_modules'), { recursive: true, verbatimSymlinks: true, errorOnExist: true, force: false }) }
export function differences(before, after) { return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => before[key] !== after[key]).sort() }
export function allowedChanges(before, after) {
  const changes = differences(before, after)
  for (const key of changes) {
    if (key.startsWith('packages/dsh-home/') && key !== 'packages/dsh-home/dsh/index.js') continue
    // Loading proof and tool/skill registration are part of the trusted upgrade contract.
    if (/^scripts\/check-home-[a-z0-9-]+\.mjs$/.test(key) && !before[key] && after[key]) continue
    throw Error('自动修改超出 Home 适配范围或改动了既有检查：' + key)
  }
  return changes
}
export async function packageHash(root) {
  const hash = createHash('sha256')
  const files = await manifest(root)
  for (const key of Object.keys(files)) hash.update(key).update(await readFile(join(root, key)))
  return hash.digest('hex')
}
export async function applyFiles(job, from, expected, desired) {
  const current = await manifest(job.source)
  for (const key of job.changes) if (current[key] !== expected[key] && current[key] !== desired[key]) throw Error('源码冲突，保留用户修改：' + key)
  for (const key of job.changes) {
    const file = await safeFile(job.source, key)
    const bytes = await readFile(file).catch(error => { if (error.code !== 'ENOENT') throw error; return null })
    const hash = bytes === null ? undefined : digest(bytes)
    if (hash === desired[key]) continue
    if (hash !== expected[key]) throw Error('写入前源码发生变化：' + key)
    if (desired[key]) {
      const content = await readFile(await safeFile(from, key))
      if (digest(content) !== desired[key]) throw Error('已封存版本哈希不匹配')
      await atomicFile(file, content)
    } else await unlink(file)
  }
}
