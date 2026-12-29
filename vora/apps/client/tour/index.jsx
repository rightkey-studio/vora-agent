/** Shows the tour of a mode when it is due, or when the user asks for it in the account menu. */
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useSeason } from '../appearance/index.jsx'
import { useGateClear } from '../gate.mjs'
import { Dark, Tour, onScreen } from './Tour.jsx'
import { tour } from './state.mjs'
import { COMMON, stepsOf } from './steps.mjs'
import './tour.css'

// The page the tour talks about has to be there first.
const SETTLE = 60, PATIENCE = 40

async function modelReady() {
  try {
    const { partners } = await window.vora.request('partners/list', {})
    const { route, catalog } = await window.vora.request('partners/model', { chatId: partners.find(row => row.kind === 'default').id })
    // Without a choice of its own a partner runs on what its engine takes by default, as the composer has it.
    return Boolean(route.model ?? catalog?.fallback?.model)
  } catch { return false }
}

/**
 * @param {object} props
 * @param {'work' | 'canvas'} props.mode The mode on screen.
 * @param {boolean} props.covered Whether a page of the shell, like the settings, lies over it.
 * @param {(mode: string) => void} props.prepare Brings forward what the tour of a mode talks about: the sidebar, and the chat with Vora or the new canvas.
 * @param {(mode: string) => void} props.done The user goes on from here.
 */
export function Tours({ mode, lang, preferences, covered, prepare, done }) {
  const { due, fresh, shown, asked } = useSyncExternalStore(tour.subscribe, tour.getSnapshot)
  const clear = useGateClear(), season = useSeason(preferences)?.id
  const [running, setRunning] = useState(null), [spot, light] = useState(null)
  const answered = useRef(asked), wanted = asked > answered.current
  const start = !running && clear && !covered && (wanted || due(mode))
  useEffect(() => {
    if (!start) return
    let live = true, timer
    // The two modes are explained once; asked for, all of it is shown.
    const from = wanted || fresh ? 0 : COMMON
    prepare(mode)
    void modelReady().then(ready => {
      const steps = stepsOf(mode, lang, ready).slice(from)
      const look = left => {
        if (!live) return
        if (left && !steps.every(onScreen)) { timer = setTimeout(look, SETTLE, left - 1); return }
        answered.current = asked
        const there = steps.filter(onScreen)
        if (!there.length) return tour.end(mode)
        tour.begin()
        setRunning({ mode, steps: there })
      }
      look(PATIENCE)
    })
    return () => { live = false; clearTimeout(timer) }
  }, [start, mode, asked])
  const on = running && shown
  return <>{(start || on) && <Dark {...on ? spot : null} />}{on && <Tour {...{ lang, season, light }} steps={running.steps} end={() => { tour.end(running.mode); setRunning(null); light(null); done(running.mode) }} />}</>
}
