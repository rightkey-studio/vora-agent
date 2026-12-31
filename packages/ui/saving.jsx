/**
 * How everything that is changed in place is saved, and how that is told (DESIGN.md §6.7). A choice is saved as it is
 * made, a line on leaving it or Enter, a longer text by its own button, ⌘S or on leaving it. Each says 「已保存」 for a
 * moment after its name, and 「没有保存」 with a way to try again until that is settled.
 */
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Icon } from '../icons/index.jsx'
import { Button, Following, Input, Textarea, Tooltip, pageLanguage, useToast } from './index.jsx'
import './saving.css'

const WORDS = {
  zh: { saved: '已保存', failed: '没有保存', retry: '重试', save: '保存' },
  en: { saved: 'Saved', failed: 'Not saved', retry: 'Retry', save: 'Save' },
}
const SHOWN = 2000
// A press on these leaves the focus in the text: leaving it saves too, and would take the button away under the pointer.
const hold = event => event.preventDefault()
const saveKeys = [navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl', 'S']

/** Words of a failed request as the user should read them. */
export const reason = error => error?.message || String(error)

/**
 * The mark beside one name.
 * @returns {{ mark: React.ReactNode, failed: boolean, follow: (work: () => unknown) => unknown, clear: () => void }} `follow` runs a change and tells how it
 *   went, and passes on what it answered: a rejection, `false` and `null` mean it was not kept. A change that returns nothing has nothing to tell, as in a form saved as a whole.
 */
export function useSaveMark() {
  const [state, setState] = useState(null)
  const round = useRef(0), timer = useRef(null)
  const clear = useCallback(() => {
    round.current++
    clearTimeout(timer.current)
    setState(null)
  }, [])
  const follow = useCallback(work => {
    const answer = work()
    if (answer === undefined) return answer
    const own = ++round.current
    clearTimeout(timer.current)
    const tell = kept => {
      if (own !== round.current) return
      setState(kept ? { phase: 'saved' } : { phase: 'failed', retry: () => follow(work) })
      if (kept) timer.current = setTimeout(() => setState(null), SHOWN)
    }
    Promise.resolve(answer).then(value => tell(value !== false && value !== null), () => tell(false))
    return answer
  }, [])
  useEffect(() => () => { round.current++; clearTimeout(timer.current) }, [])
  const t = WORDS[pageLanguage()], failed = state?.phase === 'failed'
  const mark = state && <span className="vora-kept" data-phase={state.phase} role={failed ? 'alert' : 'status'}>
    {failed ? t.failed : <><Icon name="check" size={14} />{t.saved}</>}
    {failed && <button type="button" onPointerDown={hold} onMouseDown={hold} onClick={() => state.retry()}>{t.retry}</button>}
  </span>
  return { mark, failed, follow, clear }
}

/** For a control that is not one of the shared ones: `children` gets the `follow` of the row or group it stands in. */
export const Followed = Following.Consumer

/** A name with its mark, over controls of its own. `label` may be left out where the parts name themselves. */
export function SaveArea({ label, className, children }) {
  const { mark, follow } = useSaveMark()
  return <div className={className}><span className="vora-kept-name">{label}{mark}</span><Following.Provider value={follow}>{children}</Following.Provider></div>
}

// What was typed and not yet saved is sent before the app quits; the desktop process waits for it (apps/desktop/main.mjs).
const typed = new Set()
globalThis.voraLeave = () => Promise.allSettled([...typed].map(send => send())).then(() => {})

/**
 * Text that is saved on leaving the field, or with it when its page or the app goes away. A refused text stays with the reason.
 * @param {string} value What the Host has.
 * @param {(text: string) => Promise<unknown>} onSave Rejects with the reason to show; an empty one leaves it at the mark.
 * @param {(text: string) => string} [clean] What of the typed text is saved, and compared with what the Host has. A name left empty goes back to what it was: `text => text.trim() || value`.
 * @param {(text: string) => string} [check] Why the cleaned text cannot be saved; such text is not sent and stays with that.
 */
export function useSavedText(value, onSave, clean = text => text, check = () => '') {
  const notify = useToast()
  const { mark, failed, follow, clear } = useSaveMark()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const current = useRef({})
  const sent = useRef(null)
  current.current = { draft, value, onSave, clean, check }
  const due = () => {
    const { draft, value, clean, check } = current.current
    return draft !== null && clean(draft) !== value && draft !== sent.current && !check(clean(draft))
  }
  // Reads the draft anew, so that trying again sends what stands there by then.
  async function send() {
    const { draft, onSave, clean } = current.current
    sent.current = draft
    try {
      await onSave(clean(draft))
      setError('')
      setDraft(now => now === draft ? null : now)
      return true
    } catch (failure) { setError(failure.message); return false }
    finally { if (sent.current === draft) sent.current = null }
  }
  function settle() {
    const wrong = draft !== null && clean(draft) !== value && check(clean(draft))
    if (wrong) setError(wrong)
    else if (due()) follow(send)
    else if (draft !== null && clean(draft) === value) { setDraft(null); setError('') }
  }
  useEffect(() => {
    const leave = () => due() ? send() : undefined
    typed.add(leave)
    return () => {
      typed.delete(leave)
      if (!due()) return
      const { draft, onSave, clean } = current.current
      onSave(clean(draft)).catch(failure => notify(failure.message || WORDS[pageLanguage()].failed))
    }
  }, [])
  return { text: draft ?? value, dirty: draft !== null && clean(draft) !== value, error, mark, failed, settle,
    change: next => { setDraft(next); setError(''); clear() }, reset: () => { setDraft(null); setError(''); clear() } }
}

/** The keys of a saved text: ⌘S everywhere, Enter where there is only one line. */
export const savedKeys = (settle, single) => event => {
  if (event.nativeEvent.isComposing) return
  if (event.key.toLowerCase() === 's' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); settle() }
  else if (single && event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
}

/** What stands after the name of a longer text: its save button while it differs from what is kept, else how the last save went. */
export function SaveTail({ field: { dirty, failed, mark, settle } }) {
  const t = WORDS[pageLanguage()]
  return dirty && !failed ? <Tooltip label={t.save} keys={saveKeys}>
    <Button size="sm" variant="primary" className="vora-save" onPointerDown={hold} onMouseDown={hold} onClick={settle}>{t.save}</Button>
  </Tooltip> : mark
}

/** A labelled field saved by itself; several lines when `rows` is given. */
export function SavedText({ label, value, rows, onSave, clean, ...props }) {
  const field = useSavedText(value, onSave, clean), { text, error, change, settle } = field
  const Field = rows ? Textarea : Input
  return <div className="project-field"><span className="vora-kept-name">{label}{rows ? <SaveTail field={field} /> : field.mark}</span>
    <Field aria-label={label} {...props} rows={rows} value={text} aria-invalid={error || field.failed ? true : undefined} onChange={event => change(event.target.value)} onBlur={settle} onKeyDown={savedKeys(settle, !rows)} />
    {error && <small role="alert" className="partner-error">{error}</small>}
  </div>
}
