/**
 * What a new installation opens on, and every other one when a release asks for it (docs/onboarding): Vora asks four questions, suggests a mode, and connects an engine.
 * Who starts on the canvas signs in in between, on the login stage.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Menu, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { session } from '../account/index.jsx'
import { useSeason } from '../appearance/index.jsx'
import { SETUP_ATTRIBUTE, useAdmitted } from '../gate.mjs'
import { Bubble, Leaf } from './Bubble.jsx'
import { useEngines } from './Engines.jsx'
import { LANGUAGES } from '../languages.mjs'
import { keepWant } from '../talk/first.jsx'
import { tour } from '../tour/state.mjs'
import { labels } from './labels.mjs'
import { beginSetup, keepStep } from './progress.mjs'
import { Modes, Question } from './Questions.jsx'
import { engineSetup } from './session.mjs'
import { MODES, QUESTIONS, START, VERSION, lineOf, moodsOf, recommend } from './survey.mjs'
import { Vora } from './Vora.jsx'
import { Prepare, whenDrawn } from './Warm.jsx'
import './setup.css'

const LEAVE = 240
/** The pages stay this long at most while the app is drawn under them. */
const BEHIND = 1200
const PAGES = ['welcome', ...QUESTIONS.keys(), 'choose', 'engines']

/** `begin` tells which mode was chosen, `leave` that the user goes on into the app. */
function Pages({ lang, mode, season, engines: connecting, begin, leave }) {
  const t = labels[lang], [asked, setPage] = useState('welcome'), page = connecting ? 'engines' : asked
  const [answers, setAnswers] = useState({}), [picked, setPicked] = useState(null), [nods, setNods] = useState(0)
  const question = QUESTIONS[page], place = PAGES.indexOf(page), chosen = picked ?? recommend(answers).mode
  const engines = useEngines({ active: connecting, lang, mode })
  const [talking, setTalking] = useState(false)
  // Pages turn forwards or back, by their order.
  const turned = useRef({ place, way: 1 })
  if (turned.current.place !== place) turned.current = { place, way: place > turned.current.place ? 1 : -1 }
  function answer(list) {
    setAnswers(old => ({ ...old, [question.id]: list }))
    setPicked(null)
    if (list.length) setNods(old => old + 1)
  }
  const wait = question ? !answers[question.id]?.length && t.pickOne : page === 'choose' && !chosen && t.pickMode
  const next = connecting ? engines.button && <Button id="setup-done" variant={engines.button.primary ? 'primary' : 'secondary'} onClick={() => { engines.leave(); leave() }}>{t[engines.button.words]}</Button>
    : <Tooltip label={wait || ''}><Button variant={wait ? 'secondary' : 'primary'} aria-disabled={Boolean(wait)} onClick={() => { if (!wait) question ? setPage(PAGES[place + 1]) : begin(chosen, answers) }}>
      {question ? <>{t.next}<Icon name="chevronRight" size={16} /></> : chosen ? t.enterMode(MODES.find(({ id }) => id === chosen).label[lang]) : t.enterAny}</Button></Tooltip>
  return <div className="setup-stage" data-page={page} style={{ '--way': turned.current.way }}>
    <section className="setup-left">
      <Bubble line={connecting ? engines.line : lineOf(page, answers, lang)} lang={lang} page={page} onWriting={setTalking}>{page === 'welcome' && <Button variant="primary" onClick={() => setPage(0)}>{START[lang]}</Button>}</Bubble>
      {page !== 'welcome' && <>
        <div className="setup-act"><Leaf key={page} className="setup-page">
          {question ? <Question question={question} chosen={answers[question.id] ?? []} onChange={answer} lang={lang} /> : page === 'choose' ? <Modes mode={chosen} onChange={setPicked} lang={lang} t={t} /> : engines.list}
        </Leaf></div>
        <footer className="setup-foot">
          {!connecting && <Button onClick={() => setPage(PAGES[place - 1])}><Icon name="chevronLeft" size={16} />{t.back}</Button>}
          {question && <span className="setup-steps" role="img" aria-label={t.place(page + 1, QUESTIONS.length)}>{QUESTIONS.map((_, at) => <i key={at} data-on={at <= page || undefined} />)}</span>}
          {next}
        </footer>
      </>}
    </section>
    <aside className="setup-right"><Vora label={t.vora} talking={talking} moods={connecting ? engines.moods : moodsOf(page)} nod={nods + engines.pleased} page={page} season={season} /></aside>
  </div>
}

/** Each language by its own name, for whoever cannot read this one. */
function LanguageMenu({ lang, onLang }) {
  const name = LANGUAGES.find(({ value }) => value === lang).label
  // Windows keeps its own buttons on the right, so there it stands on the left.
  return <Menu align={document.documentElement.hasAttribute('data-windows-titlebar') ? 'start' : 'end'} trigger={<Button className="setup-language" variant="ghost" size="sm" aria-label={labels[lang].language(name)}>
    <Icon name="globe" size={16} />{name}<Icon name="chevronDown" size={14} className="vora-chevron" /></Button>}
    items={LANGUAGES.map(({ value, label }) => ({ id: 'setup-language-' + value, label, checked: value === lang, onSelect: () => onLang(value) }))} />
}

/**
 * Mounted anew each time the user asks for it: they may leave when they like, nothing is kept or sent, and the next start is as before.
 * @param {object} props
 * @param {ReturnType<typeof beginSetup>} props.start How far this installation has come.
 * @param {boolean} [props.again] Whether the user asked to see it once more.
 * @param {{ mode: 'work' | 'canvas', enter: (mode: string) => void, change: (mode: string) => void }} props.desk The shell's modes.
 * @param {object} props.preferences The shell's own.
 * @param {boolean} props.collapsed Whether the sidebar is folded, for the loading window.
 * @param {(lang: 'zh' | 'en') => void} props.onLang Changes the language of the whole app.
 */
export function Setup({ start, again = false, lang, desk, preferences, collapsed, onLang }) {
  const [step, setStep] = useState(start), [closing, setClosing] = useState(false), [behind, setBehind] = useState(false), left = useRef(false)
  const admitted = useAdmitted(), season = useSeason(preferences)?.id, open = step !== 'done'
  const go = next => { if (!again) keepStep(next); setStep(next) }
  // The pages stay under the login stage while it comes up; what follows it begins only once it has gone.
  const [shown, setShown] = useState(false)
  useEffect(() => { setShown(old => admitted || old && step === 'login') }, [admitted, step])
  // Everything is drawn once before the first page is shown. Without motion nothing can stutter, and a repeat finds it drawn.
  const [cover, setCover] = useState(() => !again && start === 'open' && !still() ? 'up' : null)
  useEffect(() => {
    if (cover !== 'leaving') return
    const timer = setTimeout(() => setCover(null), LEAVE)
    return () => clearTimeout(timer)
  }, [cover])
  // Here because this stands as long as the app: the steps go on in the chats.
  const notify = useToast()
  useEffect(() => engineSetup.tell(kind => notify(labels[lang][kind])), [lang, notify])
  useLayoutEffect(() => {
    if (!open) return
    const root = document.documentElement, shell = document.querySelector('.app-shell')
    root.setAttribute(SETUP_ATTRIBUTE, '')
    shell.inert = true
    return () => { root.removeAttribute(SETUP_ATTRIBUTE); shell.inert = false }
  }, [open])
  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(() => setClosing(false), LEAVE)
    return () => clearTimeout(timer)
  }, [closing])
  // Signed in, or on with 全能模式 after all: either way the stage no longer asks.
  const { change, enter } = desk
  useEffect(() => {
    if (step !== 'login') return
    let settled = false
    function settle() {
      const { wanted, session: now } = session.getSnapshot()
      if (wanted || settled) return
      settled = true
      // An app opened again at this step already shows the canvas behind it.
      if (now?.status !== 'signed-in') change('work')
      go('engines')
    }
    settle()
    return session.subscribe(settle)
  }, [step])
  /** Out of a repeat before its end; the mode chosen in it stands. */
  function quit() {
    if (left.current) return
    left.current = true
    if (step !== 'open') change(desk.mode)
    setClosing(true)
    go('done')
  }
  const escape = useRef(null)
  escape.current = event => { if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) quit() }
  const leaves = again && open && shown && step !== 'login'
  useEffect(() => {
    if (!leaves) return
    const key = event => escape.current(event)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [leaves])
  if (!open && !closing) return null
  function begin(mode, answers) {
    if (!again) window.vora.request('desktop/survey/submit', { version: VERSION, answers, lang }).catch(error => console.error('[setup] answers:', error))
    const want = QUESTIONS.find(({ id }) => id === 'want')
    const wanted = want.options.filter(({ id }) => answers.want?.includes(id))
    keepWant({ zh: wanted.map(({ label }) => label.zh).join('，'), en: wanted.map(({ label }) => label.en).join(', ') })
    enter(mode)
    if (mode === 'canvas' && session.getSnapshot().session?.status !== 'signed-in') { session.requestFor('canvas'); go('login') }
    else { void session.skip(); go('engines') }
  }
  async function leave() {
    if (left.current) return
    left.current = true
    // The canvas was not there to be opened when the mode was chosen, and whoever used the app before may have left it in the other mode.
    change(desk.mode)
    // The app is drawn under the pages before they fade: the fade itself is not to stop.
    setBehind(true)
    if (!still()) await new Promise(resolve => whenDrawn(resolve, BEHIND))
    setClosing(true)
    setBehind(false)
    tour.arm()
    go('done')
  }
  return createPortal(<div className="setup" lang={lang} data-closing={closing || undefined} data-behind={behind || undefined} {...closing ? { inert: '' } : { role: 'dialog', 'aria-modal': 'true', 'aria-label': labels[lang].title }}>
    {shown && cover !== 'up' && <Pages {...{ lang, season, begin, leave }} mode={desk.mode} engines={step === 'engines' || step === 'done'} />}
    {shown && cover && <Prepare {...{ lang, season, collapsed }} mode={desk.mode} leaving={cover === 'leaving'} onDone={() => setCover('leaving')} />}
    <div className="setup-corner" hidden={cover === 'up'}>
      <LanguageMenu {...{ lang, onLang }} />
      {again && <Tooltip label={labels[lang].quit} side="bottom" keys={['Esc']}><Button id="setup-quit" size="icon" variant="ghost" aria-label={labels[lang].quit} onClick={quit}><Icon name="close" /></Button></Tooltip>}
    </div>
  </div>, document.body)
}

export { beginSetup }
