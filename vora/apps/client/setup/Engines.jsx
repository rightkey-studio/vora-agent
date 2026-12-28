/**
 * 接引擎, the last page of a new installation: Vora looks for the engines on this computer, helps with the one that is
 * the shortest way to a first model, and the default model is settled (docs/onboarding).
 */
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { accountText } from 'vora-account:codex'
import { AntigravityMark, CodexMark, OpencodeMark, PiMark } from '../../../packages/partners/ui/avatars.js'
import { ModelLogo } from '../../../packages/partners/ui/icons.js'
import { Button, Input, useToast } from '../../../packages/ui/index.jsx'
import { SettingItem } from '../../../packages/ui/settings.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { modelSession } from '../account/index.jsx'
import { DefaultModel } from '../models/index.jsx'
import { ENGINES, isRunning, isStuck, isUsable, lineOf, nameOf, recommended, rowOf, usableOf } from './engines.mjs'
import { useExtras } from './Extras.jsx'
import { labels } from './labels.mjs'
import { createSetup } from './store.mjs'

const MARKS = { dsh: ModelLogo({ provider: 'deepseek', name: 'DeepSeek' }), chatgpt: <CodexMark />, opencode: <OpencodeMark />, antigravity: <AntigravityMark />, pi: <PiMark /> }
const LOOK = 2000, GATHER = 720, CHECK = 520
// Where the marks stand while she looks: the built-in engine in the middle, the others around it. In pixels of the list, whose rows are `--row` high.
const MIDDLE = 250, RADIUS = 120, ANGLES = [null, -90, 0, 90, 180]
const placeOf = at => {
  const angle = ANGLES[at] * Math.PI / 180, [x, y] = ANGLES[at] === null ? [0, 0] : [RADIUS * Math.cos(angle), RADIUS * Math.sin(angle)]
  return { '--x': `calc(50cqw + ${x - 28}px)`, '--y': `calc(${MIDDLE + y}px - ${at + .5} * var(--row))`, '--at': at }
}
const MOODS = { looking: ['question', 'question'], glad: ['happy', 'happy'], calm: ['acknowledge', 'question'] }

/** The row being looked for: -1 while the light goes round, past the last one when all had their turn. Only the order is staged, the Host was asked about all of them at once. */
function useReveal(active) {
  const [at, setAt] = useState(-1)
  useEffect(() => {
    if (!active || at >= ENGINES.length) return
    if (still()) return void setAt(ENGINES.length)
    const timer = setTimeout(() => setAt(at + 1), at < 0 ? LOOK : at === 0 ? GATHER : CHECK)
    return () => clearTimeout(timer)
  }, [active, at])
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

/**
 * @param {object} props
 * @param {boolean} props.active Whether the page is up: nothing is asked and nothing moves before.
 * @param {'work' | 'canvas'} props.mode What the user is going to start in.
 * @returns {{ line: string, moods: string[], pleased: number, ready: boolean, leave: () => void, list: React.ReactNode }} What Vora says and shows, how much there is to please her, and the engines themselves with what can be downloaded besides.
 */
export function useEngines({ active, lang, mode }) {
  const t = labels[lang], notify = useToast()
  const say = useRef(null)
  say.current = kind => notify(t[kind])
  const [setup] = useState(() => createSetup({ request: window.vora.request, account: modelSession, accountText, notify: kind => say.current(kind) }))
  const view = useSyncExternalStore(setup.subscribe, setup.getSnapshot)
  const { catalog } = useSyncExternalStore(modelSession.subscribe, modelSession.getSnapshot)
  const [choosing, setChoosing] = useState(false), extras = useExtras(active)
  useEffect(() => { if (active) setup.start() }, [setup, active])
  const reveal = useReveal(active), usable = usableOf(view), ready = usable.length > 0 && Boolean(view.defaults?.current)
  // One that takes long keeps only its own row waiting, once there is something to go on with.
  const staged = reveal < ENGINES.length
  const looking = staged || !ready && !view.last && ENGINES.some(([id]) => !view.engines[id])
  const best = looking ? null : recommended(view)
  const list = <><div className="setup-list" aria-busy={looking}>
    <div className="setup-around" data-gone={reveal >= 0 || undefined} style={{ left: `calc(50% - ${RADIUS}px)`, top: MIDDLE - RADIUS, width: RADIUS * 2, height: RADIUS * 2 }} aria-hidden="true" />
    {ENGINES.map(([id], at) => <Engine key={id} {...{ id, at, reveal, view, setup, lang }} best={best === id} />)}
    <div className="setup-default" data-shown={!staged || undefined}>
      <DefaultModel lang={lang} view={!usable.length ? { sources: [] } : view.defaults?.current ? view.defaults : null} failed={isStuck(view)} entries={catalog?.entries ?? []} busy={choosing} words={t.model}
        save={async (_method, route) => { setChoosing(true); try { await setup.choose(route) } finally { setChoosing(false) } }} />
    </div>
  </div>{extras.part({ shown: !staged, lang })}</>
  return { line: lineOf({ ...view, looking, mode }, lang), moods: looking ? MOODS.looking : ready ? MOODS.glad : MOODS.calm, pleased: looking ? 0 : usable.length + extras.picked, ready: ready && !staged, leave() { extras.start(); setup.leave() }, list }
}
