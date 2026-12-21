/** Background jobs running in the active DSH chat. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Dialog, ScrollArea, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { message } from './labels.mjs'

const request = window.vora.request

/**
 * @param {object} props Active chat ID, visibility, initial snapshot, locale and toast helper.
 * @returns {React.ReactElement} Live background jobs and settled job history for the current chat.
 */
export function Jobs({ chatId, visible, data, onRefresh, t, lang, notify }) {
  const [busy, setBusy] = useState(false)
  const [output, setOutput] = useState(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!visible || !chatId) return
    void onRefresh()
    const timer = setInterval(() => void onRefresh(), 3000)
    return () => clearInterval(timer)
  }, [visible, chatId, onRefresh])

  const act = useCallback(async work => {
    if (busy) return
    setBusy(true)
    try { await work() }
    catch (error) { notify(message(t, error)) }
    finally {
      if (mounted.current) setBusy(false)
    }
  }, [busy, notify, t])

  const jobs = data?.jobs ?? []
  const old = (data?.history ?? []).filter(event => event.jobId && !jobs.some(row => row.id === event.jobId)).reverse()
  const running = jobs.filter(row => row.status === 'running').length

  return <div className="workspace-jobs">
    <div className="project-line project-picker">
      <span className="project-name">{running > 0 ? t.jobsRunning(running) : t.jobs}</span>
      <Tooltip label={t.refresh}>
        <Button size="icon" variant="ghost" aria-label={t.refresh} disabled={busy} onClick={() => void onRefresh()}>
          <Icon name="refresh" size={16} />
        </Button>
      </Tooltip>
    </div>
    {!jobs.length && !old.length ? <div className="workspace-empty">{t.jobsEmpty}</div> : <ScrollArea className="jobs-scroll">
      <div className="jobs-list">
        {jobs.map(job => <div className="job-row" key={job.id}>
          <div className="job-meta">
            <strong>{job.label}</strong>
            <small>{t.jobStatus[job.status] ?? job.status} · {job.progress ?? job.detail ?? new Date(job.startedAt).toLocaleString(lang)}</small>
          </div>
          <div className="job-actions">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(async () => {
              const result = await request('automation/job/output', { chatId, jobId: job.id })
              if (mounted.current) setOutput({ label: job.label, ...result })
            })}>{t.jobOutput}</Button>
            {job.status === 'running' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(async () => {
              await request('automation/job/kill', { chatId, jobId: job.id })
              await onRefresh()
            })}>{t.jobStop}</Button>}
          </div>
        </div>)}
        {old.length > 0 && <h2 className="jobs-heading">{t.jobsHistory}</h2>}
        {old.map(job => <div className="job-row" key={job.jobId}>
          <div className="job-meta">
            <strong>{job.label}</strong>
            <small>{t.jobStatus[job.status] ?? job.status} · {new Date(job.finishedAt).toLocaleString(lang)}</small>
          </div>
        </div>)}
      </div>
    </ScrollArea>}
    <Dialog open={Boolean(output)} onOpenChange={open => { if (!open) setOutput(null) }}
      title={output?.label ?? t.jobOutput} closeLabel={t.close}>
      {output?.lossy && <p className="workspace-note">{t.jobTruncated}</p>}
      <pre className="job-output">{output?.text || t.jobsEmpty}</pre>
    </Dialog>
  </div>
}
