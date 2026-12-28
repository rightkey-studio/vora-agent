/**
 * 接引擎, the page a new installation opens on after the login stage: Vora looks for the engines on this computer, helps
 * with the one that is the shortest way to a first model, and the default model is settled (docs/onboarding).
 */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { accountText } from 'vora-account:codex'
import { AntigravityMark, CodexMark, OpencodeMark, PiMark } from '../../../packages/partners/ui/avatars.js'
import { ModelLogo } from '../../../packages/partners/ui/icons.js'
import { Button, Input, useToast } from '../../../packages/ui/index.jsx'
import { SettingItem } from '../../../packages/ui/settings.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { modelSession } from '../account/index.jsx'
import { useSeason } from '../appearance/index.jsx'
import { SETUP_ATTRIBUTE, useAdmitted } from '../gate.mjs'
import { DefaultModel } from '../models/index.jsx'
import { Bubble, useWriting } from './Bubble.jsx'
import { ENGINES, isRunning, isStuck, isUsable, lineOf, nameOf, recommended, rowOf, usableOf } from './engines.mjs'
import { labels } from './labels.mjs'
import { createSetup } from './store.mjs'
import { Vora } from './Vora.jsx'
import './setup.css'

const MARKS = { dsh: ModelLogo({ provider: 'deepseek', name: 'DeepSeek' }), chatgpt: <CodexMark />, opencode: <OpencodeMark />, antigravity: <AntigravityMark />, pi: <PiMark /> }
const LOOK = 2000, GATHER = 720, CHECK = 520, LEAVE = 240
// Where the marks stand while she looks: the built-in engine in the middle, the others around it. In pixels of the list, whose rows are `ROW` high.
const ROW = 70, MIDDLE = 210, RADIUS = 120, ANGLES = [null, -90, 0, 90, 180]
const placeOf = at => {
  const angle = ANGLES[at] * Math.PI / 180, [x, y] = ANGLES[at] === null ? [0, 0] : [RADIUS * Math.cos(angle), RADIUS * Math.sin(angle)]
  return { '--x': `calc(50cqw + ${x - 28}px)`, '--y': MIDDLE + y - at * ROW - 35 + 'px', '--at': at }
}
const MOODS = { looking: ['question', 'question'], glad: ['happy', 'happy'], calm: ['acknowledge', 'question'] }

/** The row being looked for: -1 while the light goes round, past the last one when all had their turn. Only the order is staged, the Host was asked about all of them at once. */
function useReveal() {
  const [at, setAt] = useState(-1)
  useEffect(() => {
    if (at >= ENGINES.length) return
    if (still()) return void setAt(ENGINES.length)
    const timer = setTimeout(() => setAt(at + 1), at < 0 ? LOOK : at === 0 ? GATHER : CHECK)
    return () => clearTimeout(timer)
  }, [at])
  return at
}

/** A light that runs along the edge of a mark while its engine is looked for or worked on, and closes once when it is ready. */
const Edge = ({ tone }) => <svg className="setup-edge" data-tone={tone} viewBox="0 0 38 38" aria-hidden="true"><rect x="1" y="1" width="36" height="36" rx="11" pathLength="100" /></svg>

function KeyForm({ t, save }) {
  const [key, setKey] = useState(''), [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (busy || !key.trim()) return
    setBusy(true)
    if (!await save(key.trim())) setBusy(false)
  }
  return <form className="setup-key" onSubmit={submit}>
    <Input autoFocus type="password" value={key} aria-label={t.key} placeholder={t.keyHint} autoComplete="off" maxLength={4096} onChange={event => setKey(event.target.value)} />
    <Button type="submit" busy={busy} disabled={!key.trim()}>{t.save}</Button>
  </form>
}

function Engine({ id, at, reveal, view, setup, best, lang }) {
  const t = labels[lang], engine = view.engines[id]
  const [open, setOpen] = useState(false)
  const phase = reveal < 0 ? 'around' : at > reveal ? 'waiting' : at === reveal && at > 0 || !engine ? 'looking' : 'known'
  const known = phase === 'known'
  const { sub, status, action } = known ? rowOf(id, view, lang) : { sub: t.looking, status: [t.states.looking, 'off'] }
  const usable = known && isUsable(id, view)
  return <SettingItem className="setting-item setup-engine" data-engine={id} data-phase={phase} data-best={best || undefined} style={placeOf(at)}
    mark={<>{MARKS[id]}{phase === 'looking' || known && isRunning(engine) ? <Edge tone="busy" /> : usable && <Edge tone="done" />}</>}
    name={<>{nameOf(id)}{id === 'dsh' && <i className="setting-badge">{t.builtin}</i>}{best && <i className="setting-badge">{t.best}</i>}</>}
    sub={<span key={sub} className="setup-now">{sub}</span>} status={[<span key={status[0]} className="setup-now">{status[0]}</span>, status[1]]}
    action={action && <Button variant={best ? 'primary' : 'secondary'} busy={view.stopping === id} onClick={() => { setOpen(false); void setup.run(id, action.task) }}>{action.label}</Button>}
    open={open} onOpenChange={setOpen}>
    {id === 'dsh' && known && engine.state === 'signed-out' ? <KeyForm t={t} save={key => setup.saveKey(key)} /> : null}
  </SettingItem>
}

function Page({ lang, mode, season, leave }) {
  const t = labels[lang], notify = useToast()
  const say = useRef(null)
  say.current = kind => notify(t[kind])
  const [setup] = useState(() => createSetup({ request: window.vora.request, account: modelSession, accountText, notify: kind => say.current(kind) }))
  const view = useSyncExternalStore(setup.subscribe, setup.getSnapshot)
  const { catalog } = useSyncExternalStore(modelSession.subscribe, modelSession.getSnapshot)
  const [choosing, setChoosing] = useState(false)
  useEffect(() => { setup.start() }, [setup])
  const reveal = useReveal(), usable = usableOf(view), ready = usable.length > 0 && Boolean(view.defaults?.current)
  // One that takes long keeps only its own row waiting, once there is something to go on with.
  const staged = reveal < ENGINES.length
  const looking = staged || !ready && !view.last && ENGINES.some(([id]) => !view.engines[id])
  const best = looking ? null : recommended(view)
  const words = useWriting(lineOf({ ...view, looking, mode }, lang), lang)
  return <>
    <section className="setup-left">
      <Bubble {...words} />
      <div className="setup-act"><div className="setup-list" aria-busy={looking}>
        <div className="setup-around" data-gone={reveal >= 0 || undefined} style={{ left: `calc(50% - ${RADIUS}px)`, top: MIDDLE - RADIUS, width: RADIUS * 2, height: RADIUS * 2 }} aria-hidden="true" />
        {ENGINES.map(([id], at) => <Engine key={id} {...{ id, at, reveal, view, setup, lang }} best={best === id} />)}
        <div className="setup-default" data-shown={!staged || undefined}>
          <DefaultModel lang={lang} view={!usable.length ? { sources: [] } : view.defaults?.current ? view.defaults : null} failed={isStuck(view)} entries={catalog?.entries ?? []} busy={choosing} words={t.model}
            save={async (_method, route) => { setChoosing(true); try { await setup.choose(route) } finally { setChoosing(false) } }} />
        </div>
      </div></div>
      <footer className="setup-foot"><Button id="setup-done" variant={ready && !staged ? 'primary' : 'secondary'} onClick={() => { setup.leave(); leave() }}>{ready && !staged ? t.enter : t.later}</Button></footer>
    </section>
    <aside className="setup-right"><Vora label={t.vora} talking={words.writing} moods={looking ? MOODS.looking : ready ? MOODS.glad : MOODS.calm} nod={looking ? 0 : usable.length} season={season} /></aside>
  </>
}

const DONE_KEY = 'vora.setup.v1'

/**
 * @param {object} props
 * @param {boolean} props.first Whether the app never ran in this data folder. Left half-way, the page comes back next time.
 * @param {'work' | 'canvas'} props.mode What the user is going to start in.
 * @param {object} props.preferences The shell's own.
 */
export function Setup({ first, lang, mode, preferences }) {
  const [phase, setPhase] = useState(() => {
    const kept = localStorage.getItem(DONE_KEY) ?? (first ? 'open' : 'done')
    localStorage.setItem(DONE_KEY, kept)
    return kept === 'open' ? 'open' : 'gone'
  })
  const admitted = useAdmitted(), season = useSeason(preferences)?.id
  // It lies under the login stage from the start, so the app is not seen between the two.
  const [begun, setBegun] = useState(false)
  useEffect(() => { if (admitted) setBegun(true) }, [admitted])
  useLayoutEffect(() => {
    if (phase !== 'open') return
    const root = document.documentElement, shell = document.querySelector('.app-shell')
    root.setAttribute(SETUP_ATTRIBUTE, '')
    shell.inert = true
    return () => { root.removeAttribute(SETUP_ATTRIBUTE); shell.inert = false }
  }, [phase])
  useEffect(() => {
    if (phase !== 'closing') return
    const timer = setTimeout(() => setPhase('gone'), LEAVE)
    return () => clearTimeout(timer)
  }, [phase])
  if (phase === 'gone') return null
  const closing = phase === 'closing'
  return createPortal(<div className="setup" lang={lang} data-closing={closing || undefined} {...closing ? { inert: '' } : { role: 'dialog', 'aria-modal': 'true', 'aria-label': labels[lang].title }}>
    <div className="setup-stage">{begun && <Page {...{ lang, mode, season }} leave={() => { localStorage.setItem(DONE_KEY, 'done'); setPhase('closing') }} />}</div>
  </div>, document.body)
}
