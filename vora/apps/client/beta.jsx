/** Which features are still in beta, and the badge that says so beside their names. A feature that leaves beta is taken out of the list. */
import React from 'react'

const features = new Set(['companion', 'call', 'voice', 'remote', 'dsh-workbench'])

/** @param {object} props `of` names the feature: a page of the navigation or the settings, or `call`. */
export function Beta({ of }) {
  return features.has(of) ? <i className="vora-badge">Beta</i> : null
}
