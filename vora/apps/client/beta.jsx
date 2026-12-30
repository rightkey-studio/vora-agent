/** Which features are still in beta, and the badge that says so beside their names. A feature that leaves beta is taken out of the list. */
import React from 'react'
import { Tooltip } from '../../packages/ui/index.jsx'

const features = new Set(['companion', 'call', 'voice', 'remote', 'dsh-workbench', 'canvas'])

/** @param {{ of: string, note?: string }} props `of` names the feature: a page of the navigation or the settings, `call`, or `canvas`. `note` is what a user should know about it, shown on hover and focus. */
export function Beta({ of, note }) {
  if (!features.has(of)) return null
  return note ? <Tooltip label={note} side="bottom"><i className="vora-badge" tabIndex={0}>Beta</i></Tooltip> : <i className="vora-badge">Beta</i>
}
