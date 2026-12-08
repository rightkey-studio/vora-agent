import { spawn } from 'node:child_process'
import { mkdir, writeFile, realpath, readFile } from 'node:fs/promises'
import { join, dirname, isAbsolute } from 'node:path'

export async function runChecks(job, signal, report) {
  if (process.platform !== 'darwin') throw Error('首版隔离检查只支持 macOS；未降级为无隔离执行')
  const desktop = Boolean(process.versions.electron)
  const app = desktop ? dirname(dirname(dirname(process.execPath))) : null
  const configured = desktop ? join(app, 'Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh') : process.env.DSH_RUNTIME_ROOT
  if (!configured || !isAbsolute(configured)) throw Error('维护检查要求显式 DSH_RUNTIME_ROOT')
  const runtimeRoot = await realpath(configured)
  const manifest = JSON.parse(await readFile(join(runtimeRoot, 'package.json'), 'utf8'))
  if (manifest.name !== '@deepseek-ai/dsh' || manifest.version !== (desktop ? '0.2.1-rc.3' : '0.1.5-rc.2')) throw Error('维护检查要求已适配的固定 DSH 版本')
  const scratch = join(job.directory, 'scratch')
  await mkdir(scratch, { recursive: true, mode: 0o700 })
  const quote = value => JSON.stringify(value)
  const reads = ['/System', '/usr', '/bin', '/sbin', '/Library', '/opt/homebrew', '/dev', '/private/etc', '/private/var/db', runtimeRoot, dirname(dirname(runtimeRoot)), ...(desktop ? [app] : []), job.release, await realpath(join(job.source, 'node_modules')), scratch]
  const parents = new Set(['/'])
  for (const root of reads) for (let p = dirname(root); p !== '/'; p = dirname(p)) parents.add(p)
  const profile = `(version 1)
(allow default)
(deny file-read-data file-write* network*)
(allow file-read-data (require-any ${[...parents].map(p => '(literal ' + quote(p) + ')').join(' ')}))
(allow file-read-data (literal ${quote(join(job.source, 'package.json'))}))
(allow file-read-data (require-any ${reads.map(p => '(subpath ' + quote(p) + ')').join(' ')}))
(allow file-write* (require-any (subpath ${quote(scratch)}) (literal "/dev/null")))
(allow network-inbound (local ip "localhost:*"))
(allow network-outbound (remote ip "localhost:*"))
(deny network-outbound (remote ip "localhost:${job.port}"))
`
  const sandbox = join(job.directory, 'checks.sb')
  await writeFile(sandbox, profile, { mode: 0o600 })
  const checks = Object.keys(job.candidateManifest).filter(key => /^scripts\/check-home(?:-[a-z0-9-]+)?\.mjs$/.test(key)).sort()
  const runtimeCheck = desktop ? ['Desktop runtime', process.execPath, ['--expose-internals', 'scripts/check-desktop-runtime.mjs', app]] : ['npm run check', '/opt/homebrew/bin/npm', ['run', 'check']]
  for (const [label, binary, args] of [...checks.map(key => [key, process.execPath, [key]]), runtimeCheck]) {
    signal.throwIfAborted(); await report(label)
    await new Promise((resolve, reject) => {
      let output = '', settled = false
      const child = spawn('/usr/bin/sandbox-exec', ['-f', sandbox, binary, ...args], { cwd: job.release, detached: true, env: { PATH: '/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: process.env.HOME, TMPDIR: scratch, DSH_RUNTIME_ROOT: runtimeRoot, DSH_HOME: join(scratch, 'dsh'), DSH_PLUGINS_HOME: join(scratch, 'plugins'), DSH_PROFILE: desktop ? 'desktop' : process.env.DSH_PROFILE ?? 'web', ...(desktop ? { ELECTRON_RUN_AS_NODE: '1' } : {}), npm_config_cache: join(scratch, 'npm'), CI: '1', DSH_MAINTENANCE_SANDBOX: '1' }, stdio: ['ignore', 'pipe', 'pipe'] })
      const capture = bytes => { output = (output + bytes.toString()).slice(-24000) }
      child.stdout.on('data', capture); child.stderr.on('data', capture)
      const stop = () => { try { process.kill(-child.pid, 'SIGKILL') } catch {} }
      const timer = setTimeout(stop, 180000)
      signal.addEventListener('abort', stop, { once: true })
      const finish = async error => {
        if (settled) return; settled = true; clearTimeout(timer); signal.removeEventListener('abort', stop)
        await writeFile(join(job.directory, 'check.log'), output, { mode: 0o600 })
        error ? reject(error) : resolve()
      }
      child.on('error', error => void finish(error))
      child.on('exit', (code, exitSignal) => void finish(code === 0 && !signal.aborted ? null : Error('隔离检查失败：' + label + ' (exit=' + code + ', signal=' + exitSignal + ')\n' + output)))
    })
  }
}
