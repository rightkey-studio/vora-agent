/** Job controls always operate on the selected Vora task. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Dialog, Input, Select, Textarea } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'

function Progress({ t, data, launch, send }) {
  const { goal, team, plan, tasks, children, workflows, history } = data
  const mode = plan.pending ? !plan.active : plan.active
  const toggle = (key, enabled) => <Button size="sm" aria-pressed={enabled} onClick={() => send(key, { enabled: !enabled })}>{enabled ? t.disabled : t.enabled}</Button>
  return <>
    <div className="va-entry"><h2>{t.plan} {plan.pending && t.pending}</h2>{toggle('plan', mode)}</div>
    <div className="va-entry"><h2>{t.goal}</h2>{!goal && <Button size="sm" onClick={() => launch('createGoal')}>{t.createGoal}</Button>}</div>
    {goal && <div className="va-entry">
      <p>{goal.objective}<small>{t[goal.phase]} · {goal.roundsStarted} / {goal.maxGoalRounds}</small></p>
      <div className="va-actions">{(goal.phase === 'complete' ? ['clear'] : [goal.phase === 'active' ? 'pause' : 'resume', 'complete', 'clear']).map(action =>
        <Button size="sm" key={action} onClick={() => send('goal/change', { action, id: goal.id, revision: goal.revision })}>{t[action]}</Button>)}</div></div>}
    <div className="va-entry"><h2>{t.team}</h2><div className="va-actions">
      {team && <Button size="sm" onClick={() => launch('task')}>{t.task}</Button>}{toggle('team', team)}</div></div>
    {tasks.filter(task => task.status !== 'deleted').map(task => <div className="va-entry" key={task.id}>
      <p>{task.subject}<small>{task.description} · {t[task.status]} {task.ownerName}</small></p><div className="va-actions">
        {(task.status === 'completed' ? ['reopen'] : task.status === 'pending' ? ['claim', 'delete'] : ['release', 'complete']).map(action =>
          <Button key={action} size="sm" onClick={() => send('team/update', { action, taskId: task.id, revision: task.revision })}>{t[action]}</Button>)}</div>
    </div>)}
    <div className="va-entry"><h2>{t.children}</h2><Button size="sm" id="automation-delegate" onClick={() => launch('delegate')}>{t.delegate}</Button></div>
    {children.map(child => <div className="va-entry" key={child.id}>
      <div><span>{child.label ?? child.name} · {t[child.status ?? child.activity] ?? child.activity}</span>
        {child.path && <small>{child.path}</small>}{child.text && <p>{child.text}</p>}</div>
      {child.activity === 'running' && <Button size="sm" onClick={() => send('interrupt', { childId: child.id })}>{t.stop}</Button>}
    </div>)}
    <div className="va-entry"><h2>{t.workflow}</h2><Button size="sm" id="automation-workflow" onClick={() => launch('start')}>{t.start}</Button></div>
    {workflows.map(row => <div key={row.id} className="va-entry">
      <details open={row.status === 'running' || row.status === 'failed'}>
        <summary>{row.title} · {row.completed}/{row.steps.length} · {row.nextRun ? t.resumed : t[row.status]}</summary>
        <ol>{row.steps.map((step, i) => <li key={i} data-current={i === row.completed}>{step} {i < row.completed && <Icon name="check" size={14} />}</li>)}</ol>
        {row.text && <p>{row.text}</p>}
      </details>
      {row.status === 'running' ? <Button size="sm" onClick={() => send('job/kill', { jobId: row.jobId })}>{t.stop}</Button> :
        !row.nextRun && row.completed < row.steps.length && <Button size="sm" onClick={() => send('workflow/resume', { runId: row.id })}>{t.resume}</Button>}
    </div>)}
    {history.filter(entry => entry.runId).map((entry, i) => <div key={i} className="va-entry">
      {entry.name ?? entry.phase ?? entry.label ?? entry.runId} {entry.seq} {t[entry.stopReason ?? entry.outcome] ?? entry.type}
    </div>)}
  </>
}

function Jobs({ t, lang, data, send, show }) {
  const old = data.history.filter(event => event.jobId && !data.jobs.some(row => row.id === event.jobId))
  return <>
    {!old.length && !data.jobs.length && <div className="va-empty">{t.empty}</div>}
    {data.jobs.map(job => <div className="va-entry" key={job.id}>
      <p>{job.label}<small>{t[job.status]} · {job.progress ?? job.detail ?? new Date(job.startedAt).toLocaleString(lang)}</small></p>
      <div className="va-actions">
        <Button size="sm" onClick={() => send('job/output', { jobId: job.id }, show)}>{t.output}</Button>
        {job.status === 'running' && <Button size="sm" onClick={() => send('job/kill', { jobId: job.id })}>{t.stop}</Button>}
      </div>
    </div>)}
    {old.length > 0 && <h2>{t.history}</h2>}
    {old.reverse().map(job => <div className="va-entry" key={job.jobId}>
      <p>{job.label}<small>{t[job.status]} · {new Date(job.finishedAt).toLocaleString(lang)}</small></p>
    </div>)}
  </>
}

/** Poll only while this task's controls are mounted. Older responses cannot replace a newer selection. */
export function Execution({ t, lang, request, catalog, act, busy, section, chatId, onOpenChat }) {
  const [chosen, choose] = useState(chatId ?? localStorage.activeChat)
  const [dialog, setDialog] = useState(null)
  const [output, setOutput] = useState(null)
  const [progress, setProgress] = useState(null)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)
  const selected = catalog.chats.find(row => row.id === chosen)?.id ?? catalog.chats[0]?.id
  const refresh = useCallback(async () => {
    if (!selected) return
    const key = ++generation.current
    try {
      const result = await request('automation/progress', { chatId: selected })
      if (key !== generation.current) return
      setProgress({ id: selected, data: result })
      setFailed(false)
    } catch { if (key === generation.current) setFailed(true) }
  }, [request, selected])
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 2500)
    return () => { clearInterval(timer); generation.current++ }
  }, [refresh])
  const send = (operation, payload, then) => act(async () => {
    if (progress?.id !== selected) return
    const result = await request('automation/' + operation, { chatId: selected, ...payload })
    then?.(result)
    await refresh()
  })
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = form.get('title')?.trim()
    const prompt = form.get('prompt').trim()
    const done = () => setDialog(null)
    if (dialog === 'createGoal') send('goal/create', { objective: prompt }, done)
    if (dialog === 'delegate') send('delegate', { label: title, prompt }, done)
    if (dialog === 'task') send('team/create', { subject: title, description: prompt }, done)
    if (dialog === 'start') send('workflow', { title, steps: prompt.split('\n').map(step => step.trim()).filter(Boolean) }, done)
  }
  const props = { t, lang, send, data: progress?.data }
  return <div className="va-scroll"><div className="va-content">
    <header className="va-heading"><h1>{t[section]}</h1><Button variant="ghost" aria-label={t.refresh} onClick={refresh}><Icon name="refresh" /></Button></header>
    {selected ? <div className="va-actions">
      <Select aria-label={t.chat} value={selected} onValueChange={choose} options={catalog.chats.map(row => ({ value: row.id, label: row.title }))} />
      {onOpenChat && <Button variant="ghost" onClick={() => onOpenChat(selected)}>{t.open}</Button>}
    </div> : <div className="va-empty">{t.pick}</div>}
    {failed && <p role="alert">{t.error}</p>}
    {selected && progress?.id === selected && <fieldset disabled={busy || failed} className="va-execution">
      {section === 'jobs' ? <Jobs {...props} show={setOutput} /> : <Progress {...props} launch={setDialog} />}
    </fieldset>}
    <Dialog title={t[dialog] ?? t.output} closeLabel={t.close} open={Boolean(dialog || output)}
      onOpenChange={open => { if (!open) { setDialog(null); setOutput(null) } }}>
      {output ? <div className="va-output">{output.lossy && <p>{t.truncated}</p>}{output.text || t.empty}</div> :
        <form className="va-form" onSubmit={submit}>
          {dialog !== 'createGoal' && <label>{t.name}<Input name="title" maxLength={512} required /></label>}
          <label>{dialog === 'start' ? t.steps : dialog === 'createGoal' ? t.goal : t.prompt}<Textarea name="prompt" rows={5} maxLength={65536} required /></label>
          <Button type="submit" variant="primary" busy={busy}>{t[dialog]}</Button>
        </form>}
    </Dialog>
  </div></div>
}
