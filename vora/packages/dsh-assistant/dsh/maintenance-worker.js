import { readFile, open, unlink } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { connect } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { applyFiles, atomicJson, manifest, differences, packageHash } from './maintenance-files.js'

export async function activateRelease(job, { save, restart, health, wait = delay, attempts = 60 } = {}) {
  const verify = async build => {
    for (let i = 0; i < attempts; i++) {
      const value = await health().catch(() => null)
      if (value?.build === build && value.status === 'ready' && value.skill === 'mihome-manage' && ['home_devices', 'home_manage_devices', 'home_control_device'].every(t => value.tools?.includes(t)) && job.deviceIds.every(id => value.devices?.some(d => d.id === id))) return true
      await wait(1000)
    }
    return false
  }
  try {
    if (job.phase === 'queued') {
      if (differences(job.baselineManifest, await manifest(job.source)).length) throw Error('源码已被其他工作修改，请重新准备候选')
      if (differences(job.candidateManifest, await manifest(job.release)).length || await packageHash(join(job.release, 'packages/dsh-home')) !== job.build) throw Error('已验证候选内容发生变化')
      job.phase = 'applying'; await save(job)
    }
    if (job.phase === 'applying') { await applyFiles(job, job.release, job.baselineManifest, job.candidateManifest); job.phase = 'restarting'; await save(job) }
    if (job.phase === 'restarting') {
      if (await restart() === 'restart-required') { job.phase = 'awaiting_restart'; await save(job); return job }
      if (!await verify(job.build)) throw Error('加载后版本、工具、技能或设备只读检查未通过')
      job.phase = 'active'; job.finishedAt = new Date().toISOString(); await save(job); return job
    }
    if (job.phase === 'awaiting_restart') {
      if (!await verify(job.build)) throw Error('桌面重启后候选版本或设备只读检查未通过')
      job.phase = 'active'; job.finishedAt = new Date().toISOString(); await save(job); return job
    }
    if (job.phase === 'awaiting_rollback_restart') {
      job.phase = await verify(job.previousBuild) ? 'rolled_back' : 'recovery_required'
      job.finishedAt = new Date().toISOString(); await save(job); return job
    }
    if (job.phase === 'rolling_back') throw Error(job.error || '恢复中断的升级')
  } catch (error) {
    if (job.phase === 'queued') { job.phase = 'conflict'; job.error = error.message; await save(job); return job }
    job.phase = 'rolling_back'; job.error = error.message; await save(job)
    try {
      await applyFiles(job, job.baseline, job.candidateManifest, job.baselineManifest)
      if (await restart() === 'restart-required') { job.phase = 'awaiting_rollback_restart'; await save(job); return job }
      job.phase = await verify(job.previousBuild) ? 'rolled_back' : 'recovery_required'
    } catch (rollback) { job.phase = 'recovery_required'; job.error += '; 恢复未完成：' + rollback.message }
    job.finishedAt = new Date().toISOString(); await save(job)
  }
  return job
}

export async function runWorker(file) {
  const lockFile = file + '.worker-lock'
  let lock
  try { lock = await open(lockFile, 'wx', 0o600); await lock.writeFile(String(process.pid)) }
  catch (error) {
    if (error.code !== 'EEXIST') throw error
    const pid = Number(await readFile(lockFile, 'utf8'))
    try { process.kill(pid, 0); return } catch (alive) { if (alive.code !== 'ESRCH') throw alive }
    await unlink(lockFile); return runWorker(file)
  }
  try {
    const job = JSON.parse(await readFile(file, 'utf8'))
    const base = `http://127.0.0.1:${job.port}`
    await activateRelease(job, {
      save: value => atomicJson(file, value),
      restart: async () => {
        if (job.launch?.kind === 'desktop') return 'restart-required'
        const response = await fetch(base + '/dsh-market/restart', { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000), redirect: 'error' }).catch(() => null)
        if (response && response.status !== 202) throw Error('宿主拒绝重启：' + response.status)
        if (!response) {
          const listening = await new Promise(resolve => {
            const socket = connect({ host: '127.0.0.1', port: job.port })
            const end = value => { socket.destroy(); resolve(value) }
            socket.once('connect', () => end(true)); socket.once('error', () => end(false)); socket.setTimeout(1000, () => end(true))
          })
          if (listening) throw Error('宿主端口仍被占用且重启接口无响应，未启动重复进程')
          if (!job.launch || job.launch.viaShell) throw Error('缺少可信的直接宿主启动命令')
          const child = spawn(job.launch.file, job.launch.args, { cwd: job.launch.cwd, detached: true, stdio: 'ignore', env: process.env })
          await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject) }); child.unref()
        }
      },
      health: async () => (await fetch(base + '/dsh-plugins/home/health', { signal: AbortSignal.timeout(5000), redirect: 'error' })).json(),
    })
  } finally { await lock.close(); await unlink(lockFile) }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) runWorker(process.argv[2]).catch(() => { process.exitCode = 1 })
