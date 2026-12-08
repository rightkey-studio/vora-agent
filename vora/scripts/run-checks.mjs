import { spawn, execFileSync } from 'node:child_process'
import { findPackageJSON } from 'node:module'
import { readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repository = resolve(import.meta.dirname, '..')
const metadata = JSON.parse(readFileSync(join(repository, 'package.json'), 'utf8'))
const runtimeMetadata = JSON.parse(readFileSync(join(repository, 'runtime/package.json'), 'utf8'))
const suites = JSON.parse(readFileSync(join(repository, 'scripts/check-suites.json'), 'utf8'))

export function resolveCheckEnvironment({ env = process.env, executable = process.execPath, home = homedir(), nodeVersion = metadata.engines.node, dshVersion = runtimeMetadata.dependencies['@deepseek-ai/dsh'] } = {}) {
  const configured = env.DSH_RUNTIME_ROOT ?? join(env.DSH_HOME || join(home, '.dsh'), 'profiles/web/node_modules/@deepseek-ai/dsh')
  if (!isAbsolute(configured)) throw Error('检查环境：DSH_RUNTIME_ROOT 必须是官方 Web Runtime 的绝对路径')
  let root
  try { root = realpathSync(configured) }
  catch { throw Error(`检查环境：找不到官方 Web Runtime：${configured}。请设置 DSH_RUNTIME_ROOT 指向已安装的 @deepseek-ai/dsh。`) }
  const host = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  if (host.name !== '@deepseek-ai/dsh' || host.version !== dshVersion) throw Error(`检查环境：要求 Web DSH ${dshVersion}，实际为 ${host.name}@${host.version}。Desktop 检查请使用独立 Electron 入口。`)
  let llm
  try { llm = JSON.parse(readFileSync(findPackageJSON('@deepseek-ai/dsh-llm', pathToFileURL(join(root, 'package.json'))), 'utf8')) }
  catch (error) { throw Error(`检查环境：指定 Runtime 无法解析官方模型服务：${root}（${error.code || error.message}）`, { cause: error }) }
  if (llm.version !== dshVersion) throw Error(`检查环境：官方模型服务版本 ${llm.version} 与 DSH ${dshVersion} 不一致`)

  // Managed Web releases keep their pinned Node beside the official runtime.
  const managedNode = join(resolve(root, '../../../..'), 'node-runtime', `node-v${nodeVersion}-${process.platform}-${process.arch}`, 'bin/node')
  const candidates = env.DSH_CHECK_NODE ? [env.DSH_CHECK_NODE] : [executable, managedNode]
  let node
  for (const candidate of candidates) {
    if (!isAbsolute(candidate)) throw Error('检查环境：DSH_CHECK_NODE 必须是 Node 可执行文件的绝对路径')
    try {
      if (execFileSync(candidate, ['--version'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'], env }).trim() === `v${nodeVersion}`) { node = realpathSync(candidate); break }
    } catch { /* Report all rejected candidates through the actionable error below. */ }
  }
  if (!node) throw Error(`检查环境：要求 Node ${nodeVersion}。请将 DSH_CHECK_NODE 指向该版本的可执行文件；已检查：${candidates.join('、')}`)
  const directory = dirname(node)
  return { node, root, env: { ...env, DSH_RUNTIME_ROOT: root, PATH: [directory, ...(env.PATH || '').split(delimiter).filter(value => value && value !== directory)].join(delimiter) } }
}

export async function runChecks(name) {
  if (!Object.hasOwn(suites, name)) throw Error(`未知检查组：${name}`)
  const runtime = resolveCheckEnvironment()
  console.log(`[check] Node ${metadata.engines.node} · DSH ${runtimeMetadata.dependencies['@deepseek-ai/dsh']} · ${runtime.root}`)
  // These are the repository's existing npm commands; only their environment changes.
  const child = spawn(suites[name], { cwd: repository, env: runtime.env, shell: true, stdio: 'inherit' })
  return await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)))
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await runChecks(process.argv[2] || 'check') }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
