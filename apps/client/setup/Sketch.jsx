/** Small looping drawings of the two modes. A state only moves or fades parts, as in the settings' own sketches. */
import React, { useEffect, useState } from 'react'
import portrait from '../../../packages/theme/assets/brand/vora-agent-avatar.webp'
import { still } from '../../../packages/ui/motion.mjs'
import '../../../packages/ui/guide.css'
import '../guides/guides.css'
import autumn from '../remote/media/autumn.webp'
import museum from '../remote/media/museum.webp'
import rain from '../remote/media/rain.webp'
import street from '../remote/media/street.webp'

const STEP = 1800, STATES = 3
const Bar = ({ x, y, w, tone = 'line', h = 6 }) => <rect x={x} y={y} width={w} height={h} rx={h / 2} className={'guide-' + tone} />
/** A part and where it stands: `at` is [x, y], `on` whether it is there. */
const Part = ({ at = [0, 0], on = true, wait = 0, children }) => <g style={{ transform: `translate(${at[0]}px, ${at[1]}px)`, opacity: on ? 1 : 0, transitionDelay: wait + 'ms' }}>{children}</g>
const Picture = ({ id, src, x, y, w, h = w, r = 8 }) => <><clipPath id={'setup-' + id}><rect x={x} y={y} width={w} height={h} rx={r} /></clipPath>
  <image href={src} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#setup-${id})`} /></>
const Done = ({ x, y }) => <><circle cx={x} cy={y} r="6" className="guide-done" /><path d={`M${x - 3} ${y}l2 2 4-4`} className="guide-tick" /></>
const Text = ({ x, y, tone, anchor, children }) => <text x={x} y={y} textAnchor={anchor} style={{ fill: `var(--vora-${tone})`, font: '500 11px var(--vora-font)' }}>{children}</text>

const DRAW = {
  canvas: s => <>
    <g className="guide-line">{Array.from({ length: 77 }, (_, i) => <circle key={i} cx={14 + i % 11 * 29} cy={14 + Math.floor(i / 11) * 29} r="1" />)}</g>
    <Part at={s ? [0, 0] : [30, 14]} on={s > 0}><path d="M108 74C132 74 128 56 152 56M108 74C132 74 128 134 152 134M224 56C238 56 236 92 248 92" className="setup-wire" /></Part>
    <Part at={s ? [0, 0] : [106, 30]}><rect x="24" y="52" width="84" height="44" rx="10" className="guide-card" /><Bar x={36} y={66} w={58} tone="strong" /><Bar x={36} y={79} w={38} /></Part>
    <Part at={s ? [0, 0] : [-20, 0]} on={s > 0}><Picture id="one" src={autumn} x={152} y={20} w={72} /></Part>
    <Part at={s ? [0, 0] : [-20, 0]} on={s > 0} wait={s ? 120 : 0}><Picture id="two" src={street} x={152} y={104} w={72} /></Part>
    <Part at={s > 1 ? [0, 0] : [-20, 0]} on={s > 1}><Picture id="three" src={museum} x={248} y={46} w={56} h={94} /></Part>
  </>,
  work: (s, t) => <>
    <rect x="148" y="18" width="148" height="24" rx="12" className="guide-user" /><Text x={222} y={34} anchor="middle" tone="on-primary">{t.task}</Text>
    <Picture id="face" src={portrait} x={24} y={58} w={28} />
    {[110, 86, 128].map((width, i) => <Part key={i} at={[0, s ? 0 : 6]} on={s > 0} wait={s === 1 ? i * 160 : 0}>
      {s > 1 || i < 1 ? <Done x={68} y={68 + i * 22} /> : <circle cx="68" cy={68 + i * 22} r="4" className="guide-dot" />}<Bar x={84} y={65 + i * 22} w={width} /></Part>)}
    <Part at={[0, s > 1 ? 0 : 10]} on={s > 1}><rect x="58" y="136" width="196" height="46" rx="12" className="guide-card" /><Picture id="file" src={rain} x={64} y={142} w={34} r={7} />
      <Text x={108} y={157} tone="ink">{t.file}</Text><Bar x={108} y={166} w={64} h={4} /></Part>
  </>,
}

/** @param {{ mode: 'canvas' | 'work', words: { task: string, file: string } }} props */
export function Sketch({ mode, words }) {
  const [state, setState] = useState(() => still() ? STATES - 1 : 1)
  useEffect(() => {
    if (still()) return
    const timer = setInterval(() => setState(now => (now + 1) % STATES), STEP)
    return () => clearInterval(timer)
  }, [])
  return <div className="vora-guide-sketch" aria-hidden="true"><svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="guide">{DRAW[mode](state, words)}</svg></div>
}
