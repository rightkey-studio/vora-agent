import { readFile, readlink, rename, symlink, lstat, unlink } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { verifyCompanion } from '../packages/dsh-call/companion/manager.js'
const index = process.argv.indexOf('--directory')
if (index < 0 || !process.argv[index + 1]) throw Error('必须明确提供窗口安装目录 --directory')
const directory = resolve(process.argv[index + 1]), current = join(directory, 'current'), previous = join(directory, 'previous')
const info = await lstat(current).catch(error => { if (error.code !== 'ENOENT') throw error })
if (info && !info.isSymbolicLink()) throw Error('当前程序必须是版本指针')
const restored = process.argv.includes('--rollback')
if (restored) {
 if (!(await lstat(previous)).isSymbolicLink()) throw Error('恢复目标必须是已验证的版本指针')
 await verifyCompanion(previous)
 const candidate = current + '.' + randomUUID()
 try { await symlink(await readlink(previous), candidate); await rename(candidate, current) }
 finally { await unlink(candidate).catch(() => {}) }
}
await verifyCompanion(current)
console.log(JSON.stringify({ directory, current: await readlink(current), manifest: JSON.parse(await readFile(join(current, 'manifest.json'), 'utf8')), restored, verified: true }, null, 2))
