/** What the cases of the scene do on the computer; what they say is in intro-words.mjs. `stage` is idle, work, wait, go, done or kept. */
import React, { useEffect, useRef } from 'react'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { still } from '../../../packages/ui/motion.mjs'
import autumn from './media/autumn.webp'
import clip from './media/desk.mp4'
import desk from './media/desk.webp'
import museum from './media/museum.webp'
import rain from './media/rain.webp'
import street from './media/street.webp'

const past = stage => stage === 'go' || stage === 'done'

// Eleven of September, seven of October, as they came in.
const FILES = [9, 9, 10, 9, 10, 9, 9, 10, 9, 9, 10, 9, 10, 9, 9, 10, 9, 10].map((month, at, all) => {
  const nth = all.slice(0, at).filter(other => other === month).length
  return { month, nth, name: `-${String(month).padStart(2, '0')}${String(2 + nth * 2 + at % 2).padStart(2, '0')}.pdf`,
    from: [26 + at % 6 * 52, 58 + Math.floor(at / 6) * 70, (at * 53 % 9) - 4], to: [(month === 9 ? 76 : 226) + nth * 1.4, 134 - nth * 2, (nth * 37 % 9) - 4] }
})
function Files({ t, stage, tick, wave }) {
  const sorted = past(stage)
  return <>{[[9, 11, 88], [10, 7, 238]].map(([month, count, x]) => <p key={month} className="mi-pile" data-on={sorted || undefined} style={{ left: x }}><b>{t.month(month)}</b>{t.count(count)}</p>)}
    {FILES.map(({ month, name, from, to, nth }, at) => {
      const [x, y, turn] = sorted ? to : from
      // The wave spreads from the button: what lies nearer to it leaves first.
      const far = wave ? Math.hypot(wave[0] - from[0], wave[1] - 100 - from[1]) : 0
      return <span key={name} className="mi-file" data-read={stage === 'work' && at === tick || undefined} data-seen={stage === 'work' && at < tick || undefined}
        style={{ transform: `translate(${x}px,${y}px) rotate(${turn}deg)`, zIndex: nth, '--wait': Math.round(Math.max(0, far - 150) * 1.8) + 'ms', '--in': at * 18 + 'ms' }}>
        <span data-lift={sorted || undefined}><i /><i /><i /><small>{t.month(month)}</small></span></span>
    })}</>
}

/** The canvas: what there is, and the empty nodes Vora adds. The links carry light while it generates. */
function Board({ stage, source, nodes, children }) {
  const [x, y, width, height] = source.at, laid = stage !== 'idle'
  return <div className="mi-board" data-go={stage === 'go' || undefined}>
    <svg aria-hidden="true">{nodes.map(([to, top, , tall], at) => {
      const path = `M${x + width} ${y + height / 2}C${x + width + 34} ${y + height / 2} ${to - 34} ${top + tall / 2} ${to} ${top + tall / 2}`
      return <g key={at} data-on={laid || undefined} style={{ '--in': 500 + at * 420 + 'ms' }}><path d={path} pathLength="100" /><path d={path} pathLength="100" /></g>
    })}</svg>
    <figure style={{ left: x, top: y, width, height }}><img src={source.src} alt="" /></figure>
    {nodes.map(([left, top, width, height], at) => <figure key={at} data-node="" data-on={laid || undefined} style={{ left, top, width, height, '--in': 300 + at * 420 + 'ms', '--wait': 700 + at * 480 + 'ms' }}>{children(at, past(stage))}</figure>)}
  </div>
}
const Images = ({ stage }) => <Board stage={stage} source={{ src: museum, at: [20, 98, 84, 112] }} nodes={[[164, 50, 72, 96], [256, 106, 72, 96], [164, 162, 72, 96]]}>
  {(at, shown) => shown && <img src={[autumn, street, rain][at]} alt="" />}</Board>

function Clip() {
  const video = useRef(null)
  useEffect(() => { if (still()) return; const timer = setTimeout(() => video.current?.play().catch(() => { /* A page in the background may not play. */ }), 700); return () => clearTimeout(timer) }, [])
  return <><video ref={video} src={clip} muted loop playsInline /><i className="mi-bar" /></>
}
const Video = ({ stage }) => <Board stage={stage} source={{ src: desk, at: [22, 92, 96, 128] }} nodes={[[188, 60, 138, 184]]}>{(at, shown) => shown && <Clip />}</Board>

/** The partners she asks walk out of the list into the new group, and each says what they take. */
function Group({ t, stage, tick }) {
  const open = past(stage), people = Object.entries(t.people), crew = people.filter(([, [, words]]) => words)
  return <>{people.map((row, at) => {
    const [id, [name, words]] = row, nth = crew.indexOf(row), asked = words && !['idle', 'kept'].includes(stage) && (stage !== 'work' || tick > 5 + nth * 4)
    const [x, y] = open && words ? [18, 58 + nth * 78] : [44 + at % 3 * 98, 70 + Math.floor(at / 3) * 104]
    return <div key={id} className="mi-person" data-asked={asked || undefined} data-in={open && words ? '' : undefined} data-out={open && !words || undefined} style={{ transform: `translate(${x}px,${y}px)`, '--wait': 260 + nth * 120 + 'ms', '--say': 1000 + nth * 480 + 'ms' }}>
      <PartnerAvatar partner={{ id, kind: 'partner', avatar: 'gallery:' + id, name }} /><small>{name}</small>{open && words && <p><b>{name}</b><span>{words}</span></p>}</div>
  })}</>
}

/** How each case is drawn, in the order they play. `icons` are of its title, before and after; `go` is how long the work takes. */
const DRAWN = {
  files: { Screen: Files, icons: ['folder', 'folderOpen'], go: 2000 }, images: { Screen: Images, icons: ['canvas'], go: 3000 }, video: { Screen: Video, icons: ['canvas'], go: 2600 },
  group: { Screen: Group, icons: ['account', 'chat'], go: 2800 }, chat: {},
}
/** @param {object} t Words of the introduction in one language. */
export const casesOf = t => Object.entries(DRAWN).map(([id, drawn]) => ({ id, ...drawn, ...t.cases[id], ...(id === 'files' && { doing: FILES.map(file => [t.cases.files.reading, t.invoice + file.name]) }) }))
