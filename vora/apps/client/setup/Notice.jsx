/** Above the composer while no model can answer: what is on its way, or the one step that is missing. */
import React, { useEffect, useSyncExternalStore } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { noticeOf } from './engines.mjs'
import { engineSetup } from './session.mjs'

/** @param {{ watching: boolean, lang: 'zh' | 'en', openSettings: () => void }} props `watching` is whether the user can see it. */
export function SetupNotice({ watching, lang, openSettings }) {
  const view = useSyncExternalStore(engineSetup.subscribe, engineSetup.getSnapshot), notice = noticeOf(view, lang)
  useEffect(() => watching ? engineSetup.watch() : undefined, [watching])
  if (!notice) return null
  const { text, busy, action: { label, id, task, url } } = notice
  return <div className="pc-composer-chip" role="status">{busy && <i className="vora-spinner" aria-hidden="true" />}<span>{text}</span>
    <Button size="sm" variant="ghost" className="task-choice" busy={Boolean(id) && view.stopping === id} onClick={() => task ? void engineSetup.run(id, task, url) : openSettings()}>{label}</Button></div>
}
