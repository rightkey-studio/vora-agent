/** Branch selection changes the shared working tree only after explicit confirmation. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Dialog, Select } from '../../../packages/ui/index.jsx'
import { labels, message } from '../workspace/labels.mjs'

/** @param {object} props Primary project directory and editor state for a new conversation.
 * @returns {React.ReactElement|null} Local branches available for this repository.
 */
export function Branch({ workspace, lang, disabled, dirty, notify }) {
  const t = labels[lang]
  const [state, setState] = useState(null)
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(false)
  const version = useRef(0)
  const workspaceId = workspace.id
  useEffect(() => {
    if (busy) return
    function refresh() {
      const token = ++version.current
      window.vora.request('workspace/branches', { workspaceId }).then(result => {
        if (token === version.current) setState(result)
      }, error => {
        if (token === version.current) { setState(null); notify(message(t, error)) }
      })
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => { version.current++; window.removeEventListener('focus', refresh) }
  }, [busy, workspaceId, notify, t])

  async function change() {
    if (dirty || busy || disabled) return
    setBusy(true)
    try {
      setState(await window.vora.request('workspace/switch', { workspaceId, branch: target }))
    } catch (error) {
      notify(error.code === 'conflict' ? t.branchConflict : message(t, error))
    } finally { setBusy(false); setTarget(null) }
  }

  if (!state?.repository || !state.branches.length) return null
  return <>
    <span className="branch-divider" />
    <Select className="draft-branch" side="top" align="start" aria-label={t.branches}
      value={state.current ?? ''} placeholder={state.commit ?? t.branches}
      disabled={disabled || busy} onValueChange={branch => dirty ? notify(t.saveFirst) : setTarget(branch)}
      options={state.branches.map(value => ({ value, label: value }))} />
    <Dialog open={Boolean(target)} title={t.change} description={t.changeHint} closeLabel={t.close}
      dismissible={!busy} onOpenChange={open => { if (!open && !busy) setTarget(null) }}
      footer={<>
        <Button disabled={busy} onClick={() => setTarget(null)}>{t.cancel}</Button>
        <Button id="draft-switch-confirm" variant="primary" busy={busy} disabled={disabled || dirty} onClick={change}>{t.change}</Button>
      </>}>
      <strong>{workspace.title || workspace.path}</strong> · {state.current ?? state.commit} → {target}
    </Dialog>
  </>
}
