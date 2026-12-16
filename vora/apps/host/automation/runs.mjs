/** Store user-launched workflows and direct replies in the current profile's client database. */
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { failure } from '../state.mjs'

// The renderer supplies data only. Each completed call advances a durable checkpoint.
const script = `
  const results = []
  for (const step of args.steps) {
    const value = await agent(step)
    if (value === null) throw new Error('step failed')
    results.push(value)
  }
  return results
`

/**
 * @param {object} profile Host services and already opened client home.
 * @returns {object} Creation, recovery and teardown for user-owned runs.
 */
export function openRuns({ ctx, home, runtime }) {
  const db = new DatabaseSync(join(home, 'vora-client-v1.sqlite'))
  db.exec(`
    CREATE TABLE IF NOT EXISTS automation_runs (
      owner TEXT NOT NULL, id TEXT NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY(owner, id)
    ) STRICT
  `)
  const write = db.prepare('INSERT INTO automation_runs VALUES (?, ?, ?, ?) ON CONFLICT(owner,id) DO UPDATE SET data=excluded.data')
  const read = db.prepare('SELECT data FROM automation_runs WHERE owner=? AND id=? AND type=?')
  const list = db.prepare('SELECT data FROM automation_runs WHERE owner=? AND type=? ORDER BY rowid DESC')
  const live = new Map()
  function save(owner, row) {
    write.run(owner, row.id, row.type, JSON.stringify(row))
  }
  function recover(data) {
    const row = JSON.parse(data)
    if (row.status === 'running' && !live.has(row.id)) row.status = 'interrupted'
    return row
  }
  function rows(owner, type) {
    return list.all(owner, type).map(row => recover(row.data))
  }

  async function delegate(parent, { prompt, label }, signal) {
    const activation = await ctx.get('subagents').startActivation({
      provider: 'spawn', parent, label, prompt: [{ type: 'text', text: prompt }], delivery: 'caller', signal,
    })
    const childId = activation.childId
    const row = { id: childId, label, type: 'delegate', status: 'running' }
    const done = activation.result.then(result => {
      row.status = result.stopReason
      row.text = result.output.filter(block => block.type === 'text').map(block => block.text).join('\n')
    }, () => { row.status = 'failed' }).finally(async () => {
      try {
        await activation.dispose()
        save(parent.id, row)
      } finally { live.delete(childId) }
    })
    live.set(childId, { cancel: () => activation.dispose(), done })
    done.catch(() => ctx.logger.warn('Vora delegate cleanup failed'))
    save(parent.id, row)
    return { childId }
  }

  // The standard preset isolates its model-facing workflow engine. Attach the
  // same shipped implementation to the Host for these explicit user runs.
  let engine
  async function mount() {
    if (ctx.get('workflowEngine')) return ctx.get('workflowEngine')
    const url = pathToFileURL(join(runtime, 'node_modules/@deepseek-ai/dsh-workflow-ptc/lib/index.js'))
    const plugin = await import(url)
    await ctx.plugin(plugin.default, { provider: 'spawn' })
    const service = ctx.get('workflowEngine')
    if (!service) throw failure('unsupported-operation')
    return service
  }
  async function workflow(parent, { title, steps, runId }, signal) {
    const workflowEngine = await (engine ??= mount())
    signal.throwIfAborted()
    let previous
    if (runId) {
      const item = read.get(parent.id, runId, 'workflow')
      if (!item) throw failure('not-found')
      previous = recover(item.data)
      if (previous.status === 'running' || previous.nextRun || previous.completed >= previous.steps.length) throw failure('conflict')
      title = previous.title
      steps = previous.steps
    }
    const start = previous?.completed ?? 0
    let row
    const jobId = ctx.get('jobs').start({
      kind: 'workflow', label: title, owner: parent.id,
      run(job) {
        const run = workflowEngine.start({
          script, meta: { name: 'vora-steps', description: 'Run a sequence of user-defined steps' },
          args: { steps: steps.slice(start) }, parent, signal,
        })
        row = { id: run.id, jobId: job.id, title, steps, completed: start, type: 'workflow', status: 'running' }
        const off = ctx.on('workflow/agent-end', (info, member) => {
          if (info.id !== run.id || member.outcome !== 'completed') return
          row.completed = start + member.seq
          const progress = row.completed + '/' + steps.length
          job.updateProgress(progress)
          job.append(progress + '\n')
          save(parent.id, row)
        })
        const done = run.result.then(async result => {
          await run.dispose()
          row.status = result.stopReason === 'completed' ? 'completed' : result.stopReason === 'cancelled' ? 'killed' : 'failed'
          if (row.status === 'completed') {
            row.completed = steps.length
            row.text = result.value.join('\n')
            job.append(row.text)
          }
          return { status: row.status }
        }).catch(() => {
          row.status = 'failed'
          return { status: row.status }
        }).finally(() => {
          live.delete(run.id)
          off()
          save(parent.id, row)
        })
        const hooks = { cancel: reason => run.cancel(reason), done }
        live.set(run.id, hooks)
        try {
          db.exec('BEGIN IMMEDIATE')
          save(parent.id, row)
          if (previous) save(parent.id, { ...previous, nextRun: run.id })
          db.exec('COMMIT')
        } catch (error) {
          run.cancel()
          if (db.isTransaction) db.exec('ROLLBACK')
          throw error
        }
        return hooks
      },
    })
    return { jobId, runId: row.id }
  }

  return {
    rows, delegate, workflow,
    async close() {
      const active = [...live.values()]
      try {
        await Promise.allSettled(active.map(async hook => hook.cancel()))
        await Promise.all(active.map(hook => hook.done))
      } finally { db.close() }
    },
  }
}
