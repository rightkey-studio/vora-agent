/** Profile-local task controls backed by the original DSH services. */
import { failure } from '../state.mjs'
import { scheduling } from './schedules.mjs'
import { openRuns } from './runs.mjs'

function history(agent) {
  const records = []
  for (const { type, data } of agent.session.snapshotEvents()) {
    if (type === 'job/settled' && data.owner === agent.id) {
      const { jobId, label, kind, status, finishedAt } = data
      records.push({ type, jobId, label, kind, status, finishedAt })
    } else if (['tool-workflow/run-start', 'tool-workflow/run-end', 'tool-workflow/agent-start', 'tool-workflow/agent-end'].includes(type)) {
      const { runId, name, seq, label, phase, outcome, stopReason } = data
      records.push({ type, runId, name, seq, label, phase, outcome, stopReason })
    }
  }
  return records
}

/**
 * @param {object} profile Services owned by createService, after authorization of the chat's workspace.
 * @returns {object} Scoped operations and an awaited shutdown hook.
 */
export function createAutomation(profile) {
  const { ctx, registry, conductor, dsh } = profile
  const schedules = scheduling(profile)
  const runs = openRuns(profile)
  async function request(operation, payload, { signal }) {
    const { chatId, enabled, jobId, childId, id, action, revision } = payload
    if (!chatId) {
      try { return await schedules.request(operation, payload, signal) }
      catch (error) {
        if (error.code === 'schedule/input-invalid') throw failure('invalid-argument')
        throw error
      }
    }
    const session = registry.session(conductor.sessionIdOf(chatId))
    if (session.engine !== 'dsh' || !session.engineSessionId) throw failure('unsupported-operation')
    const agent = dsh.agentOf((await conductor.writable(chatId)).handle)
    if (!agent || agent.id !== session.engineSessionId) throw failure('access-denied')
    signal.throwIfAborted()
    const teams = ctx.get('agentTeams')
    const goals = ctx.get('goals')
    const jobs = ctx.get('jobs')
    const children = () => ctx.get('subagents').listDescendants(agent.id, signal)
    const plan = () => ctx.get('sessionProjections').snapshot(agent.session, ['plan']).values.plan
    const owned = () => jobs.list(agent.id).filter(row => row.owner === agent.id)
    let result
    switch (operation) {
      case 'automation/progress': {
        const replies = new Map(runs.rows(agent.id, 'delegate').map(row => [row.id, row]))
        const members = (await children()).map(member => {
          const reply = replies.get(member.id)
          replies.delete(member.id)
          return { ...member, ...reply }
        })
        return {
          jobs: owned().map(({ output, ...job }) => job), history: history(agent),
          children: members.concat([...replies.values()]), workflows: runs.rows(agent.id, 'workflow'),
          tasks: teams.isEnabled(agent) ? teams.listTasks(agent) : [], team: teams.isEnabled(agent), plan: plan(), goal: goals.get(agent) ?? null,
        }
      }
      case 'automation/job/output':
      case 'automation/job/kill': {
        if (!owned().some(row => row.id === jobId)) throw failure('access-denied')
        if (operation === 'automation/job/kill') return { outcome: jobs.kill(jobId, agent.id) }
        const { chunks, lossy } = jobs.readAt(jobId, 0, agent.id)
        return { text: chunks.map(chunk => chunk.text).join(''), lossy }
      }
      case 'automation/interrupt':
        if (!(await children()).some(row => row.id === childId)) throw failure('access-denied')
        ctx.get('subagents').interrupt(childId, { kind: 'ancestor', agent })
        return { childId }
      case 'automation/delegate': return runs.delegate(agent, payload, signal)
      case 'automation/workflow':
      case 'automation/workflow/resume': return runs.workflow(agent, payload, signal)
      case 'automation/team':
        await teams.setEnabled(agent, enabled, signal)
        result = { enabled: teams.isEnabled(agent) }
        break
      case 'automation/team/create':
        result = await teams.createTask(agent, { subject: payload.subject, description: payload.description }, signal)
        break
      case 'automation/team/update':
        result = await teams.updateTask(agent, { taskId: payload.taskId, expectedRevision: revision, action }, signal)
        break
      case 'automation/plan': {
        const command = await ctx.get('commands').execute(agent, enabled ? '/plan' : '/plan off', [], signal)
        if (command?.result.kind !== 'success') throw failure('unsupported-operation')
        result = { status: plan().active === enabled ? 'committed' : 'queued' }
        break
      }
      case 'automation/goal/create': result = goals.create(agent, { objective: payload.objective }); break
      case 'automation/goal/change': result = goals[action](agent, { id, revision }); break
      default: throw failure('unsupported-operation')
    }
    await ctx.get('sessions').flush(agent.session)
    return result
  }
  return {
    async request(...args) {
      try { return await request(...args) }
      catch (error) {
        if (['GOAL_ALREADY_EXISTS', 'GOAL_STALE_REVISION', 'TEAM_TASK_STALE_REVISION'].includes(error.code)) throw failure('conflict')
        if (['GOAL_NOT_FOUND', 'TEAM_TASK_NOT_FOUND'].includes(error.code)) throw failure('not-found')
        throw error
      }
    },
    async close() {
      schedules.close()
      await runs.close()
    },
  }
}
