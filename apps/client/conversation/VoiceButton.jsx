/**
 * Voice input in the composer: while it listens, the row between the add button and this one is the sound of what is said,
 * coming in at the right and moving left, and the microphone is the button that stops it. Words heard meanwhile show in the
 * field without being part of the draft. What was said is then written where the caret is, never sent. Enter stops it too,
 * Escape drops it. What it hears comes from dictation.mjs.
 */
import React, { useEffect, useRef, useState } from 'react'
import { Hint } from '../../../packages/partners/ui/controls.js'
import { MicIcon } from '../../../packages/partners/ui/icons.js'
import { useHearing } from '../../../packages/ui/index.jsx'
import { hearing } from '../voice/hearing.mjs'
import { askForKey } from '../voice/key.mjs'
import { recognizer } from '../voice/model.mjs'
import { explain, wantsKey } from '../voice/reasons.mjs'
import { listen } from './dictation.mjs'
import './voice.css'

const labels = {
  zh: { input: '语音输入', stop: '结束语音输入', writing: '正在转写' },
  en: { input: 'Voice input', stop: 'Stop voice input', writing: 'Transcribing' },
}
// Milliseconds the level takes to rise and to fall, and how often a bar is added.
const ATTACK = 40, RELEASE = 160, SAMPLE = 80
const BAR = 2, STEP = 7

/** Bars of what was heard, the newest on the right, moving left; a dot where nothing was said. */
function draw(canvas, bars, passed) {
  const scale = window.devicePixelRatio || 1, width = Math.round(canvas.clientWidth * scale), height = Math.round(canvas.clientHeight * scale)
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
  const pen = canvas.getContext('2d')
  if (!pen) return
  pen.clearRect(0, 0, width, height)
  pen.fillStyle = getComputedStyle(canvas).color
  for (let i = 0; i < bars.length; i++) {
    const x = width - (i + passed) * STEP * scale, tall = Math.max(BAR * scale, bars[bars.length - 1 - i] * height)
    if (x < 0) { bars.splice(0, bars.length - i); break }
    pen.beginPath()
    pen.roundRect(x, (height - tall) / 2, BAR * scale, tall, BAR * scale / 2)
    pen.fill()
  }
}

/** Writes at the caret as if typed, so the draft's own rules apply to it. */
function write(field, words) {
  field.setRangeText(words, field.selectionStart, field.selectionEnd, 'end')
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

/** @param {object} props Locale, notification callback, draft ref, what listens, and the button's ID where it is not the composer's. Its key is the draft's: another draft never gets what was said for this one. */
export function VoiceButton({ lang, notify, input, source = listen, id = 'voice-input' }) {
  const t = labels[lang] ?? labels.zh
  const [state, setState] = useState(null)
  const listening = state === 'listening', writing = state === 'writing'
  const ear = useRef(null), wave = useRef(null), words = useRef('')
  const show = useHearing()

  function preview() {
    const { selectionStart: start, selectionEnd: end } = input.current
    show({ text: words.current, start, end })
  }

  function settle() {
    ear.current = null
    words.current = ''
    setState(null)
    show(null)
    input.current?.focus({ preventScroll: true })
  }
  function hear({ state, text, reason }) {
    if (state === 'heard') { words.current = text; return preview() }
    if (state === 'listening' || state === 'writing') { setState(state); return preview() }
    // It broke down: what was heard until then is better than nothing.
    const said = state === 'done' ? text : words.current
    settle()
    if (said && input.current) write(input.current, said)
    if (state === 'done') return
    if (wantsKey(reason)) askForKey()
    if (reason === 'voice-model-missing') recognizer.ask()
    if (reason !== 'voice-key-missing' && reason !== 'voice-model-missing') notify(explain(lang, reason))
  }
  function press() {
    // What is said goes where the caret is.
    input.current?.focus({ preventScroll: true })
    if (listening) return ear.current.finish()
    if (writing) return
    // Pressed again before the microphone opened.
    if (ear.current) { ear.current.cancel(); return settle() }
    ear.current = source(hear)
  }

  useEffect(() => listening ? hearing.begin(() => ear.current?.level() ?? 0) : undefined, [listening])
  useEffect(() => {
    if (!listening) return
    const bars = []
    let last = performance.now(), sampled = last, level = 0, loudest = 0, frame = requestAnimationFrame(function step(now) {
      const target = Math.min(1, ear.current?.level() ?? 0)
      level += (target - level) * (1 - Math.exp(-Math.max(0, now - last) / (target > level ? ATTACK : RELEASE)))
      last = now
      loudest = Math.max(loudest, level)
      if (now - sampled >= SAMPLE) {
        sampled = now
        bars.push(loudest)
        loudest = 0
      }
      draw(wave.current, bars, Math.max(0, now - sampled) / SAMPLE)
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [listening])
  useEffect(() => {
    if (!state) return
    // Escape also stops the task under way, and Enter sends: until the voice is done they are for the voice alone.
    const key = event => {
      if (event.key !== 'Escape' && !(event.key === 'Enter' && event.target === input.current)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Enter') return ear.current?.finish()
      ear.current?.cancel()
      settle()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [state])
  useEffect(() => () => { ear.current?.cancel(); show(null) }, [])

  const label = writing ? t.writing : listening ? t.stop : t.input
  return <>
    {listening && <canvas ref={wave} className="pc-voice-wave" aria-hidden="true" />}
    {writing && <span className="pc-voice-wave" role="status">{t.writing}</span>}
    <Hint label={label}><button type="button" id={id} className="pc-icon-button pc-voice-button" data-variant="quiet"
      aria-label={label} aria-pressed={listening} aria-busy={writing || undefined} aria-disabled={writing || undefined} onClick={press}>
      <MicIcon /><i aria-hidden="true" />{writing && <span className="vora-spinner" aria-hidden="true" />}
    </button></Hint>
  </>
}
