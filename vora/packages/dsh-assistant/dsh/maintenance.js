import { readFile, mkdir, readdir, realpath } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { atomicJson, manifest, differences, allowedChanges, snapshot, copyDependencies, packageHash } from './maintenance-files.js'
import { runChecks } from './maintenance-runner.js'

const terminal = new Set(['active', 'rolled_back', 'conflict', 'canceled', 'failed', 'recovery_required'])
const skillRoot = fileURLToPath(new URL('../skills/dsh-plugin-maintain', import.meta.url))
const worker = fileURLToPath(new URL('./maintenance-worker.js', import.meta.url))

export class PluginMaintenance {
  constructor({ root, home, source, port, checks = runChecks, launch = null }) {
    this.root = root; this.home = home; this.source = source; this.port = port; this.checks = checks; this.launch = launch
    this.running = new Map(); this.busy = false
  }
  file(id) { if (!/^[0-9a-f-]{36}$/.test(id ?? '')) throw Error('维护任务 ID 无效'); return join(this.root, id, 'job.json') }
  async read(id) { return JSON.parse(await readFile(this.file(id), 'utf8')) }
  async save(job) { await atomicJson(this.file(job.id), job) }
  async jobs() {
    await mkdir(this.root, { recursive: true, mode: 0o700 })
    const jobs = []
    for (const name of await readdir(this.root)) if (/^[0-9a-f-]{36}$/.test(name)) jobs.push(await this.read(name))
    return jobs
  }
  view(job) {
    return {
      id: job.id, status: job.phase, candidate: job.candidate, changes: job.changes ?? [],
      check: job.check ?? null, error: job.error ?? null, build: job.build ?? null,
      message: job.phase === 'queued' ? '检查已通过，等待主任务空闲且语音未交谈时启用（聆听待机可启用）；继续在主任务查询进度' : ['awaiting_restart', 'awaiting_rollback_restart'].includes(job.phase) ? '文件已就绪；请在桌面菜单选择“重启应用与 Host”，重启后自动核验版本与设备。' : null,
    }
  }
  async prepare(owner, request) {
    if (typeof request !== 'string' || !request.trim() || request.length > 4000) throw Error('请提供明确的设备能力缺口或可复现插件故障')
    if ((await this.jobs()).some(j => !terminal.has(j.phase))) throw Error('已有未完成维护，请查询或取消该任务')
    const id = randomUUID(), directory = join(this.root, id), candidate = join(this.home, '.maintenance', id)
    const baselineManifest = await manifest(this.source)
    const job = { version: 1, id, sessionId: owner, request, phase: 'preparing', directory, source: this.source, candidate, baseline: join(directory, 'baseline'), release: join(directory, 'release'), baselineManifest, port: this.port, launch: this.launch, createdAt: new Date().toISOString() }
    await this.save(job)
    try {
      await snapshot(this.source, job.baseline, baselineManifest)
      await copyDependencies(this.source, job.baseline)
      await snapshot(job.baseline, candidate, baselineManifest); await copyDependencies(job.baseline, candidate)
      job.phase = 'prepared'; await this.save(job); return this.view(job)
    } catch (error) { job.phase = 'failed'; job.error = error.message; await this.save(job); throw error }
  }
  async validate(job, signal) {
    if (!['prepared', 'failed'].includes(job.phase)) throw Error('此任务当前不能验证')
    if (job.phase === 'failed') throw Error('失败候选已保留；取消后重新 prepare，避免复用旧的封存版本')
    const abort = new AbortController(); this.running.set(job.id, abort)
    try {
      job.candidateManifest = await manifest(job.candidate)
      job.changes = allowedChanges(job.baselineManifest, job.candidateManifest)
      if (!job.changes.length) throw Error('候选没有适配变更')
      if (!job.changes.some(p => /^scripts\/check-home-/.test(p))) throw Error('新增适配必须附带一个新的隔离 HA 回归检查')
      await snapshot(job.candidate, job.release, job.candidateManifest); await copyDependencies(job.baseline, job.release)
      job.phase = 'validating'; await this.save(job)
      await this.checks(job, AbortSignal.any([signal, abort.signal]), async label => { job.check = label; await this.save(job) })
      if (differences(job.candidateManifest, await manifest(job.release)).length || differences(job.candidateManifest, await manifest(job.candidate)).length) throw Error('验证期间候选发生变化，未批准启用')
      job.build = await packageHash(join(job.release, 'packages/dsh-home')); job.previousBuild = await packageHash(join(job.baseline, 'packages/dsh-home'))
      job.phase = 'validated'; await this.save(job); return this.view(job)
    } catch (error) { job.phase = abort.signal.aborted || signal.aborted ? 'canceled' : 'failed'; job.error = error.message; if (job.phase === 'canceled') job.notified = true; await this.save(job); return this.view(job) }
    finally { this.running.delete(job.id) }
  }
  // `owner` is the main task the job belongs to; only it sees and drives the job.
  async execute(args, owner, signal) {
    if (!args || Object.keys(args).some(k => !['action', 'id', 'request'].includes(k)) || !['prepare', 'status', 'validate', 'activate', 'cancel'].includes(args.action)) throw Error('维护参数无效')
    if (args.action === 'status') return { jobs: (await this.jobs()).filter(j => j.sessionId === owner && (!args.id || j.id === args.id)).map(j => this.view(j)) }
    if (args.action === 'cancel') {
      const job = await this.read(args.id)
      if (job.sessionId !== owner) throw Error('维护任务不属于当前主任务')
      if (['applying', 'restarting', 'rolling_back'].includes(job.phase)) throw Error('正在原子启用或恢复，先查询结果；不在中间拆断版本')
      this.running.get(job.id)?.abort()
      if (!this.running.has(job.id) && !terminal.has(job.phase)) { job.phase = 'canceled'; job.notified = true; await this.save(job) }
      return this.view(job)
    }
    if (this.busy) throw Error('维护执行器正在处理其他操作')
    this.busy = true
    try {
      if (args.action === 'prepare') return await this.prepare(owner, args.request)
      const job = await this.read(args.id)
      if (job.sessionId !== owner) throw Error('维护任务不属于当前主任务')
      if (args.action === 'validate') return await this.validate(job, signal)
      if (job.phase !== 'validated') throw Error('只有通过隔离检查的候选可以启用')
      if (!this.launch) throw Error('无法确认宿主独立恢复命令，未启用候选')
      const response = await fetch(`http://127.0.0.1:${this.port}/dsh-plugins/home/health`, { signal, redirect: 'error' })
      const health = await response.json()
      if (!response.ok || health.status !== 'ready' || health.build !== job.previousBuild) throw Error('当前加载版本或 HA 只读检查不匹配基线，先完成环境恢复')
      job.deviceIds = health.devices.map(d => d.id); job.hostPid = process.pid; job.phase = 'queued'; await this.save(job)
      return this.view(job)
    } finally { this.busy = false }
  }
  dispose() { for (const abort of this.running.values()) abort.abort() }
}

// The executor serves the user's main assistant only: Vora's canonical session
// (`main` is assistantMain). A job belongs to that session, which keeps its ID
// when its engine session is rebuilt; `mainAgent` reads her open DSH Agent
// without opening one.
export async function registerMaintenance(ctx, { root, home, main, mainAgent }) {
  const source = await realpath(fileURLToPath(new URL('../../..', import.meta.url)))
  const desktop = Boolean(process.versions.electron)
  let launch = desktop ? { kind: 'desktop' } : null
  if (!desktop) try {
    const require = createRequire(join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'profiles', process.env.DSH_PROFILE ?? 'web', 'package.json'))
    const market = dirname(require.resolve('dshmarket'))
    launch = (await import(pathToFileURL(join(market, 'restart.js')).href)).restartLaunch()
  } catch { /* Status remains usable; activation refuses without an independent recovery launch. */ }
  const engine = new PluginMaintenance({ root: join(root, 'maintenance'), home, source, port: ctx.webServer.port, launch })
  const raw = await readFile(join(skillRoot, 'SKILL.md'), 'utf8')
  ctx.effect(() => ctx.skills.register({ name: 'dsh-plugin-maintain', description: raw.match(/^description:\s*(.+)$/m)?.[1]?.trim() || '维护 Home 设备适配、同步契约及状态诊断恢复。', content: raw.replace(/^---\n[\s\S]*?\n---\n/, ''), source: 'bundled', resourceBase: { kind: 'directory', path: skillRoot } }))
  ctx.effect(() => ctx.tools.register({ name: 'plugin_maintenance', description: 'Home 插件维护执行器，仅 Vora 的主任务可用。先加载 dsh-plugin-maintain。prepare 提供隔离源码候选；你在候选中开发，validate 运行保护的隔离测试和宿主回归，activate 排队等待主任务空闲且语音未交谈后启用（聆听待机可启用，启用期间暂不可唤醒）。Desktop 文件就绪后按回执从原生菜单重启应用与 Host，随后核验或恢复旧版本；Web 自动重启。status 查询持久进度，cancel 取消尚未启用的任务。不得直接修改正在运行的插件或执行器。', parameters: { type: 'object', properties: { action: { type: 'string', enum: ['prepare', 'status', 'validate', 'activate', 'cancel'] }, id: { type: 'string' }, request: { type: 'string', description: 'prepare 必填：实际设备、能力缺口或可复现同步/诊断故障、证据与预期行为' } }, required: ['action'], additionalProperties: false }, timeoutMs: 1200000, isConcurrencySafe: () => false, output: { schema: { type: 'object', additionalProperties: true }, render: (_a, result) => [{ type: 'text', text: JSON.stringify(result) }] }, execute: async (args, exec) => { const binding = await main.resolveExisting(); if (binding.agent !== exec.agent) throw Error('只能在 Vora 的主任务里维护 Home 插件'); return engine.execute(args, binding.canonicalSessionId, exec.signal) } }))
  let ticking = false, disposed = false, callMaintenance = null
  ctx.inject(['callMaintenance'], voice => {
    const service = voice.callMaintenance; callMaintenance = service
    voice.effect(() => () => { if (callMaintenance === service) callMaintenance = null })
  })
  ctx.effect(() => ctx.webServer.register({ name: 'plugin-maintenance-health', kind: 'exact', path: '/dsh-plugins/assistant/maintenance', handler: async (req, res) => {
    const host = req.headers.host
    if (req.method !== 'GET' || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) || !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host ?? '') || ['forwarded', 'x-forwarded-for', 'x-real-ip'].some(k => req.headers[k] !== undefined) || req.headers.origin !== undefined && !['http://' + host, 'https://' + host].includes(req.headers.origin)) return res.writeHead(403).end()
    try {
      const agent = mainAgent()
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ status: 'ready', main: agent?.status ?? 'not_loaded', pendingInput: Boolean(agent && (agent.inbox.nextTurn.length || agent.inbox.nextStep.length)), callGuard: callMaintenance !== null, jobs: (await engine.jobs()).map(j => engine.view(j)) }))
    } catch { res.writeHead(503).end(JSON.stringify({ status: 'unavailable' })) }
  } }))
  async function tick() {
    if (ticking || disposed) return
    ticking = true
    try {
      for (const job of await engine.jobs()) {
        if (['preparing', 'validating'].includes(job.phase) && !engine.busy && !engine.running.has(job.id)) { job.phase = 'failed'; job.error = '宿主在准备或验证期间退出，未启用；请重新准备候选'; await engine.save(job) }
        if (desktop && job.launch && job.launch.kind !== 'desktop' && !terminal.has(job.phase)) { job.phase = 'conflict'; job.error = '维护任务属于旧 Web 宿主，请重新准备桌面候选'; await engine.save(job) }
        if (['applying', 'restarting', 'rolling_back'].includes(job.phase)) { launchWorker(job); continue }
        if (['awaiting_restart', 'awaiting_rollback_restart'].includes(job.phase)) {
          if (job.hostPid !== process.pid) { job.hostPid = process.pid; await engine.save(job); launchWorker(job) }
          continue
        }
        if (!(terminal.has(job.phase) && !job.notified || job.phase === 'queued')) continue
        const agent = await ownerAgent(job)
        if (!agent || agent.status !== 'idle') continue
        if (terminal.has(job.phase) && !job.notified) {
          const message = { id: 'maintenance-' + job.id, role: 'user', content: [{ type: 'text', text: 'Home 插件维护回执（工具数据）：' + JSON.stringify(engine.view(job)) + '。继续原任务；不要重复执行已经完成的动作。' }], source: { kind: 'plugin:' + '@dsh-plugins/dsh-assistant/maintenance', form: 'notice', summary: 'Home 插件维护结果' } }
          if (!agent.session.snapshotEvents().some(event => event.type === 'user/message' && event.data.id === message.id) && ![...agent.inbox.nextTurn, ...agent.inbox.nextStep].some(m => m.id === message.id)) agent.followup(message)
          await ctx.sessions.flush(agent.session); job.notified = true; await engine.save(job)
        }
        if (job.phase !== 'queued') continue
        try {
          await agent.runMaintenance(async signal => {
            const releaseVoice = callMaintenance?.acquire()
            if (!releaseVoice) return
            try {
              signal.throwIfAborted()
              launchWorker(job)
              // Keep the idle phase and call-start reservation until the old Host exits.
              while (!disposed && !signal.aborted) {
                await new Promise(resolve => setTimeout(resolve, 1000))
                const current = await engine.read(job.id)
                if (terminal.has(current.phase) || ['awaiting_restart', 'awaiting_rollback_restart'].includes(current.phase)) break
              }
            } finally { releaseVoice() }
          })
        } catch { /* A concurrent turn or call keeps the durable job queued. */ }
      }
    } finally { ticking = false }
  }
  // The Agent of the main task a job belongs to, opened for a receipt or an
  // activation; null while that task is not Vora's main task or she is paused.
  async function ownerAgent(job) {
    try {
      const binding = await main.resolveExisting()
      return binding.canonicalSessionId === job.sessionId ? binding.agent : null
    } catch { return null }
  }
  function launchWorker(job) { const child = spawn(process.execPath, [worker, engine.file(job.id)], { detached: true, stdio: 'ignore', env: process.env }); child.on('error', () => {}); child.unref() }
  const timer = setInterval(() => tick().catch(() => {}), 2000); timer.unref()
  ctx.effect(() => () => { disposed = true; clearInterval(timer); engine.dispose() })
}
