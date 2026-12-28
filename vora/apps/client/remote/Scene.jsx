/** The scene of the page: a phone in front of this computer. What is said and pressed on the phone happens on the computer. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, Segmented, WorkingLamp } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { casesOf } from './cases.jsx'

const SIZE = [640, 620], VORA = { id: 'vora', kind: 'default', avatar: '', name: 'Vora' }, STEPS = 18
// How long each moment lasts, and what follows. `wait` gives the user a while, then the phone is pressed for them.
const NEXT = { work: [3300, 'wait'], wait: [3400, 'tap'], tap: [420, 'go'], go: [0, 'done'], done: [3000, 'leave'], kept: [2200, 'leave'] }
const CHAR = 85
function follow({ turns, ask, go }, { phase, turn }) {
  if (phase === 'type') return [(turns ? turns[turn][0] : ask).length * CHAR + 620, 'work']
  if (phase === 'leave') return [260, 'type']
  if (!turns) return [phase === 'go' ? go : NEXT[phase][0], NEXT[phase][1]]
  return phase === 'work' ? [1700, turn < turns.length - 1 ? 'reply' : 'done'] : phase === 'reply' ? [1300, 'type'] : NEXT[phase]
}

function Typed({ text }) {
  const [count, setCount] = useState(0)
  useEffect(() => { const timer = setInterval(() => setCount(value => value + 1), CHAR); return () => clearInterval(timer) }, [])
  return <>{text.slice(0, count)}<i className="mi-caret" /></>
}

/** Counts through the work, the same step on both screens. */
function useTick(on) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!on) return void setTick(0)
    const timer = setInterval(() => setTick(value => Math.min(value + 1, STEPS - 1)), 170)
    return () => clearInterval(timer)
  }, [on])
  return tick
}

const Typing = ({ label }) => <span className="mi-typing" role="img" aria-label={label}><i /><i /><i /></span>

/** @param {{ t: object }} props Words of the introduction in one language. */
export function Scene({ t }) {
  const cases = useMemo(() => casesOf(t), [t])
  const calm = still(), rest = cases.map(({ turns }) => turns ? { phase: 'done', turn: turns.length - 1 } : { phase: 'wait', turn: 0 })
  const start = (at, round = 0) => ({ at, round, ...(calm ? rest[at] : { phase: 'type', turn: 0 }) })
  const [now, setNow] = useState(() => start(0)), [zoom, setZoom] = useState(1), [wave, setWave] = useState(null)
  const room = useRef(null), scene = useRef(null), yes = useRef(null), send = useRef(null)
  const { at, round, phase, turn } = now, play = cases[at], { Screen, turns } = play
  const tick = useTick(phase === 'work' && !turns)
  const to = (phase, more) => setNow(old => ({ ...old, phase, ...more }))
  useLayoutEffect(() => {
    const fit = () => setZoom(Math.min(room.current.clientWidth / SIZE[0], room.current.clientHeight / SIZE[1], 1.15))
    const watch = new ResizeObserver(fit)
    watch.observe(room.current); fit()
    return () => watch.disconnect()
  }, [])
  // Light spreads from what was pressed.
  function shine(key) {
    const box = scene.current.getBoundingClientRect(), from = key.getBoundingClientRect(), scale = box.width / SIZE[0]
    setWave([(from.x + from.width / 2 - box.x) / scale, (from.y + from.height / 2 - box.y) / scale])
  }
  const approve = () => { shine(yes.current); to('go') }
  const open = at => { setWave(null); setNow(old => start(at, old.round + 1)) }
  useEffect(() => {
    if (calm && phase !== 'go') return
    const [ms, next] = follow(play, now)
    const timer = setTimeout(() => {
      if (next === 'go') return approve()
      if (phase === 'leave') return open((at + 1) % cases.length)
      if (turns && next === 'work') shine(send.current)
      to(next, phase === 'reply' && { turn: turn + 1 })
    }, ms)
    return () => clearTimeout(timer)
  }, [at, round, phase, turn])
  // Both devices follow the pointer a little, the nearer one more.
  const lean = event => {
    const box = room.current.getBoundingClientRect()
    scene.current.style.setProperty('--x', ((event.clientX - box.x) / box.width - .5).toFixed(3))
    scene.current.style.setProperty('--y', ((event.clientY - box.y) / box.height - .5).toFixed(3))
  }
  const level = () => { scene.current.style.setProperty('--x', 0); scene.current.style.setProperty('--y', 0) }

  // While the case leaves, it stays as it ended.
  const last = useRef('idle')
  const stage = phase === 'leave' ? last.current : { type: 'idle', tap: 'wait' }[phase] ?? phase
  useEffect(() => { last.current = stage })
  const typing = phase === 'type', asked = stage === 'wait', passed = ['go', 'done'].includes(stage), busy = ['work', 'wait', 'go'].includes(stage)
  const [verb, thing] = play.doing?.[Math.floor(tick / STEPS * play.doing.length)] ?? [], ended = passed ? 1 : 0, icon = play.icons?.[ended] ?? play.icons?.[0], title = play.title[ended] ?? play.title[0]
  const [yesWord, waiting, did] = play.yes ?? []
  const lines = turns?.slice(0, turn + 1).flatMap(([mine, hers], nth) => nth < turn ? [[true, mine], [false, hers]] : [!typing && [true, mine], stage === 'work' && [false, null], ['reply', 'done'].includes(stage) && [false, hers]]).filter(Boolean)
  const said = lines?.map(([mine, words], nth) => <p key={`${nth}${words === null}`} className={mine ? 'mi-mine' : words ? 'mi-hers' : 'mi-hers mi-wait'}>{words ?? <Typing label={t.typing} />}</p>)
  return <div className="mi-show">
    <div className="mi-room" ref={room} onPointerMove={lean} onPointerLeave={level}>
      <div className="mi-scene" ref={scene} style={{ width: SIZE[0], height: SIZE[1], zoom }} data-phase={phase} data-case={play.id} role="group" aria-label={`${t.demo}: ${play.label}`}>
        <div className="mi-laptop" aria-hidden="true">
          <div className="mi-screen">
            <header>{turns ? <PartnerAvatar partner={VORA} /> : <Icon name={icon} size={14} />}<b>{title}</b></header>
            <div className="mi-inside" key={round}>{turns ? <div className="mi-same">{said}</div> : <Screen {...{ t, stage, tick, wave }} />}</div>
            {!turns && <footer><PartnerAvatar partner={VORA} /><b>Vora</b><span>{{ idle: t.idle, work: `${verb} ${thing}`, wait: waiting, go: t.onPhone(did), done: t.done, kept: t.onPhone(t.refused) }[stage]}</span></footer>}
          </div>
          <div className="mi-base" />
        </div>
        {wave && phase === (turns ? 'work' : 'go') && !calm && <i key={turn} className="mi-wave" style={{ left: wave[0], top: wave[1] }} aria-hidden="true" />}
        <div className="mi-phone">
          <div className="mi-status" aria-hidden="true"><b>9:41</b><i /><span /></div>
          <header><Icon name="chevronLeft" size={18} /><PartnerAvatar partner={VORA} /><b>Vora</b>{busy && !turns && <WorkingLamp />}</header>
          <div className="mi-talk" key={round}>
            {turns ? said : <>
              {!typing && <p className="mi-mine">{play.ask}</p>}
              {stage === 'work' && <p className="mi-doing"><span>{verb}</span> {thing}</p>}
              {!['idle', 'work'].includes(stage) && <p className="mi-said">{play.found}</p>}
              {asked && <div className="mi-card"><svg aria-hidden="true"><rect width="100%" height="100%" rx="16" pathLength="100" /></svg>
                <b>{play.card[0]}</b><p>{play.card[1]}</p>
                <div><Button onClick={() => to('kept')}>{t.no}</Button><Button ref={yes} variant="primary" data-tap={phase === 'tap' || undefined} onClick={approve}>{yesWord}</Button></div></div>}
              {(passed || stage === 'kept') && <p className="mi-doing">{passed ? did : t.refused}</p>}
              {stage === 'kept' && <p className="mi-said">{play.kept}</p>}
              {stage === 'done' && <><p className="mi-said">{play.told}</p>{play.aside && <p className="mi-doing">{play.aside}</p>}</>}
            </>}
          </div>
          <div className="mi-composer" aria-hidden="true"><p>{typing ? <Typed key={`${round}-${turn}`} text={turns ? turns[turn][0] : play.ask} /> : <span>{t.placeholder}</span>}</p><i ref={send} data-on={typing || undefined}><Icon name="arrowUp" size={16} /></i></div>
          <div className="mi-home" aria-hidden="true" />
        </div>
      </div>
    </div>
    <Segmented label={t.demo} value={play.id} onValueChange={id => open(cases.findIndex(row => row.id === id))} options={cases.map(({ id, label }) => ({ value: id, label }))} />
  </div>
}
