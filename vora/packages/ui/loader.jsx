/** What stands in while a page, a panel or a list of unknown length is read (DESIGN.md §9): the Vora mark with a light going round it. Same drawing as VoraLoader of vora-frontend. */
import React, { useState } from 'react'
import './loader.css'

const LAP = 2400, TAIL = 36, HEAD = 6
const V = 'M16 28 L76 28 L128 118.07 L180 28 L240 28 L128 221.99 Z', BAR = 'M98.24 44 L157.76 44 L135.82 82 L120.18 82 Z'
// [length, how far behind the head it ends, part, opacity], in percent of the outline.
const ARC = [...Array.from({ length: 12 }, (_, index) => [TAIL * (1 - index / 12), HEAD * .75 * index / 18, 'tail', .16]),
  ...[1, .8, .6, .4, .2].map(scale => [HEAD * scale, HEAD * .75 - HEAD * scale / 2, 'head', .3])]

/** @param {{ label: string }} props `label` tells a screen reader what is being read. It fills the flex column it stands in. */
export function Loader({ label }) {
  // Two of them one after the other show one light that goes on.
  const [delay] = useState(() => `${-(performance.now() % LAP)}ms`)
  return <div className="vora-loader" role="status" aria-label={label}><svg viewBox="0 0 256 256" aria-hidden="true"><path className="vora-loader-mark" d={V + BAR} />
    {ARC.map(([length, back, part, alpha], index) => <path key={index} className="vora-loader-run" data-part={part} d={V} pathLength="100" strokeDasharray={`${length} ${100 - length}`} style={{ '--from': length + back, strokeOpacity: alpha, animationDelay: delay }} />)}</svg></div>
}
