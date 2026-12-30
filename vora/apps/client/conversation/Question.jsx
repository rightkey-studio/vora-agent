/** What a partner asks, one question at a time (`Question`), and what was answered (`Replied`), wherever the partner asks it. */
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Button, HearingProvider, MenuHighlight, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { QuestionIcon } from '../../../packages/partners/ui/icons.js'
import { useGeneral } from '../general/index.jsx'
import { keepDraft, draftOf, endDraft, useDraft } from './question-draft.mjs'
import { listen } from './dictation.mjs'
import { VoiceButton } from './VoiceButton.jsx'
import './question.css'

const labels = {
  zh: {
    asks: '需要回答', best: '推荐', other: '其他回答', write: '写下你的回答', ownOf: question => question + ' 的其他回答', exampleOf: label => label + '的示例',
    pages: '题目', page: (at, count) => `第 ${at} 项，共 ${count} 项`, previous: '上一题', next: '下一题', chosen: count => `已选择 ${count} 项`,
    skip: '跳过', skipped: '已跳过', goOn: '下一步', send: '发送', sendAll: '全部发送',
    answered: '已回答', replied: (given, left) => !given ? `跳过了 ${left} 个问题` : left ? `已回答 ${given} 个，跳过 ${left} 个` : `已回答 ${given} 个问题`,
    from: (words, phone) => `${words}（${phone}）`, cancelled: name => name ? name + '的提问已取消' : '提问已取消', fold: '收起回答', and: '、', then: '；',
  },
  en: {
    asks: 'Needs an answer', best: 'Recommended', other: 'Other answer', write: 'Write your answer', ownOf: question => 'Another answer to: ' + question, exampleOf: label => 'Example of ' + label,
    pages: 'Questions', page: (at, count) => `${at} of ${count}`, previous: 'Previous question', next: 'Next question', chosen: count => `${count} selected`,
    skip: 'Skip', skipped: 'Skipped', goOn: 'Next', send: 'Send', sendAll: 'Send all',
    answered: 'Answered', replied: (given, left) => !given ? `Skipped ${left} questions` : left ? `Answered ${given}, skipped ${left}` : `Answered ${given} questions`,
    from: (words, phone) => `${words} (${phone})`, cancelled: name => name ? `${name}'s question was cancelled` : 'The question was cancelled', fold: 'Collapse answers', and: ', ', then: '; ',
  },
}
const useLabels = () => {
  const { preferences: { lang } } = useGeneral()
  return [labels[lang] ?? labels.zh, lang]
}

// Milliseconds a choice is seen before the next question takes its place.
const ADVANCE = 220
const BEST = /\s*[(（](?:recommended|推荐)[)）]\s*$/iu
/** The words of an option without the mark an engine writes behind the one it would take. An answer always repeats the label as the engine wrote it. */
export const plain = label => label.replace(BEST, '')
const letter = index => String.fromCharCode(65 + index)
const saidOf = (draft, { id }) => [...draft.picked[id] ?? [], ...draft.own[id]?.trim() ? [draft.own[id].trim()] : []]
const isSettled = (draft, question) => Boolean(draft.skipped[question.id] || saidOf(draft, question).length)

/** A sketch in letters. A wide character takes two places, so the lines of a frame meet whatever is written in it. */
const Sketch = ({ text }) => <pre className="pc-ask-sketch">{text.split(/([\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef])/u).map((part, index) => index % 2 ? <i key={index}>{part}</i> : part)}</pre>

/** What scrolls the card, so that turning a page moves its upper edge and never the buttons under the pointer. */
const scroller = node => { for (let at = node.parentElement; at; at = at.parentElement) if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at }

/**
 * @param {object} props
 * @param {{ id: string, questions: object[] }} props.interaction As the engine contract gives it (InteractionQuestion).
 * @param {(answer: { answers: object[] }) => Promise<unknown>} props.onAnswer A rejection makes the card answerable again; telling the user why is the caller's.
 * @param {typeof listen} [props.source] What the microphone hears with.
 */
export function Question({ interaction, onAnswer, source = listen }) {
  const { questions } = interaction, many = questions.length > 1
  const [t, lang] = useLabels(), notify = useToast(), name = useId()
  const draft = useDraft(interaction.id), at = Math.min(draft.at, questions.length - 1), question = questions[at], { id, options, multiSelect } = question
  const card = useRef(null), field = useRef(null), foot = useRef(null), turned = useRef(null), timer = useRef(0)
  const [over, look] = useState(null), [heard, hear] = useState(null)
  const said = saidOf(draft, question), chosen = draft.picked[id] ?? [], own = draft.own[id] ?? '', settled = isSettled(draft, question)
  const all = questions.every(row => isSettled(draft, row)), sketched = options.some(option => option.preview)
  const shown = options.find(option => option.label === over) ?? options.find(option => chosen.includes(option.label)) ?? options[0]
  // On its way it stays as it is, and so does what is being dictated.
  const held = draft.sent || Boolean(heard)

  const change = patch => { clearTimeout(timer.current); const now = { ...draftOf(interaction.id), ...patch }; keepDraft(interaction.id, now); return now }
  function turn(to) {
    look(null)
    turned.current = { top: foot.current.getBoundingClientRect().top, focused: card.current.contains(document.activeElement) }
    change({ at: to })
  }
  function next(now = draft) {
    const left = questions.map((_, step) => (at + 1 + step) % questions.length).find(index => index !== at && !isSettled(now, questions[index]))
    if (left !== undefined) turn(left)
  }
  async function send() {
    const now = draftOf(interaction.id)
    if (now.sent) return
    change({ sent: true })
    try {
      await onAnswer({ answers: questions.map(row => ({ id: row.id, selected: now.picked[row.id] ?? [], ...now.own[row.id]?.trim() && { custom: now.own[row.id].trim() } })) })
    } catch { keepDraft(interaction.id, { ...now, sent: false }) /* The caller says why. */ }
  }
  useLayoutEffect(() => {
    if (!turned.current) return
    const { top, focused } = turned.current, view = scroller(card.current)
    turned.current = null
    if (view) view.scrollTop += foot.current.getBoundingClientRect().top - top
    if (focused) (card.current.querySelector('[data-answer][aria-pressed=true]') ?? card.current.querySelector('[data-answer]')).focus({ preventScroll: true })
  }, [at])
  useEffect(() => () => clearTimeout(timer.current), [])

  function pick(label) {
    if (held) return
    const { picked, own, skipped } = draftOf(interaction.id), had = picked[id] ?? []
    const now = change({ picked: { ...picked, [id]: !multiSelect ? [label] : had.includes(label) ? had.filter(row => row !== label) : [...had, label] }, skipped: { ...skipped, [id]: false }, ...!multiSelect && { own: { ...own, [id]: '' } } })
    if (!multiSelect) timer.current = setTimeout(() => many ? next(now) : send(), ADVANCE)
  }
  function write(text) {
    const { picked, own, skipped } = draftOf(interaction.id)
    change({ own: { ...own, [id]: text }, skipped: { ...skipped, [id]: false }, ...!multiSelect && text.trim() && { picked: { ...picked, [id]: [] } } })
  }
  function skip() {
    const now = change({ skipped: { ...draft.skipped, [id]: true } })
    if (many) next(now); else void send()
  }
  const go = () => all ? void send() : next()
  function keys(event) {
    const { key } = event
    if (held || event.nativeEvent.isComposing || event.keyCode === 229) return
    const writing = event.target === field.current, forced = event.metaKey || event.ctrlKey, rows = [...card.current.querySelectorAll('[data-answer]')], here = rows.indexOf(event.target)
    const index = /^[a-z]$/iu.test(key) ? key.toUpperCase().charCodeAt(0) - 65 : -1
    // Return on a single choice takes it, as on any button.
    if (key === 'Enter' && (forced || writing && !event.shiftKey || multiSelect && here >= 0 && !writing)) { if (settled) go() }
    else if ((key === 'ArrowDown' || key === 'ArrowUp') && !forced && !event.altKey && !event.shiftKey) {
      if (writing && own.includes('\n')) return
      rows[(here < 0 ? key === 'ArrowDown' ? 0 : rows.length - 1 : here + (key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length].focus()
    } else if (writing || forced || event.altKey) return
    else if (key === 'ArrowLeft' && at) turn(at - 1)
    else if (key === 'ArrowRight' && at < questions.length - 1) turn(at + 1)
    else if (!multiSelect && options[index]) pick(options[index].label)
    else if (!multiSelect && options.length && index === options.length) field.current.focus()
    else return
    event.preventDefault()
  }

  const mark = (index, on) => multiSelect ? <i className="pc-ask-box" data-on={on || undefined}>{on && <Icon name="check" size={12} emphasis />}</i> : <i className="pc-ask-letter">{letter(index)}</i>
  const page = (to, icon, label) => <Button size="icon" variant="ghost" aria-label={label} disabled={held || to < 0 || to >= questions.length} onClick={() => turn(to)}><Icon name={icon} size={16} /></Button>
  return <section ref={card} className="pc-card pc-ask" data-ask={interaction.id} data-sketched={sketched || undefined} aria-label={t.asks} onKeyDown={keys}>
    <h3 id={name} className="pc-card-title">{question.question}</h3>
    {question.detail && <p className="pc-card-text">{question.detail}</p>}
    <div key={id} className="pc-ask-body" data-sketched={sketched || undefined}>
      <div className="pc-ask-list" role="group" aria-labelledby={name}><MenuHighlight />
        {options.map((option, index) => {
          const on = chosen.includes(option.label)
          return <button key={index} type="button" className="pc-ask-row" data-menu-row="" data-answer="" data-shown={sketched && option === shown || undefined} aria-pressed={on} aria-disabled={held || undefined}
            onPointerEnter={() => look(option.label)} onFocus={() => look(option.label)} onClick={() => pick(option.label)}>
            {mark(index, on)}<span><b>{plain(option.label)}{BEST.test(option.label) && <> <em>{t.best}</em></>}</b>{option.description && <small>{option.description}</small>}</span>{on && !multiSelect && <Icon name="check" size={16} className="pc-ask-on" />}</button>
        })}
        <div className="pc-ask-row pc-ask-own" data-menu-row="" onClick={() => field.current.focus()}>{options.length > 0 && mark(options.length, Boolean(own.trim()))}
          <span className="pc-ask-field" data-heard={heard?.text ? '' : undefined}>
            <textarea ref={field} data-answer="" rows={1} value={own} readOnly={held} placeholder={options.length ? t.other : t.write} aria-label={options.length ? t.ownOf(question.question) : question.question} onChange={event => write(event.target.value)} />
            {heard?.text && <span aria-hidden="true">{own.slice(0, heard.start)}<b>{heard.text}</b>{own.slice(heard.end)}</span>}
          </span>
          <span className="pc-ask-voice" onClick={event => event.stopPropagation()}><HearingProvider value={hear}><VoiceButton key={id} id={name + 'voice'} {...{ lang, notify, source }} input={field} /></HearingProvider></span></div>
      </div>
      {sketched && <div className="pc-ask-preview" role="img" aria-label={t.exampleOf(plain(shown.label))}><Sketch text={shown.preview ?? ''} /></div>}
    </div>
    <footer ref={foot}>
      {many && <nav aria-label={t.pages}>{page(at - 1, 'chevronLeft', t.previous)}<span>{t.page(at + 1, questions.length)}</span>{page(at + 1, 'chevronRight', t.next)}</nav>}
      {draft.skipped[id] ? <small>{t.skipped}</small> : multiSelect && <small>{t.chosen(said.length)}</small>}
      <div>{!settled && <Button size="sm" variant="ghost" disabled={held} onClick={skip}>{t.skip}</Button>}
        {all ? <Button size="sm" variant="primary" busy={draft.sent} disabled={Boolean(heard)} onClick={() => void send()}>{many ? t.sendAll : t.send}</Button>
          : (multiSelect || settled) && <Button size="sm" variant={settled ? 'primary' : undefined} disabled={held || !settled} onClick={() => next()}>{many ? t.goOn : t.send}</Button>}</div>
    </footer>
  </section>
}

/**
 * What was asked and answered. It folds to one line, which still says the answers. One that was cancelled is a line saying so.
 * @param {object} props `questions`, `answer`, `outcome` and `by` (the phone it was answered on) as the `ask_user` row keeps them.
 * @param {string} [props.name] Who asked.
 * @param {string} [props.id] The interaction, whose draft is over.
 */
export function Replied({ questions, answer, outcome = 'answered', by, name, id, seq }) {
  const [t] = useLabels(), [open, setOpen] = useState(true), body = useId()
  useEffect(() => { if (id) endDraft(id) }, [id])
  const rows = questions.map(question => {
    const { selected = [], custom } = answer?.answers.find(row => row.id === question.id) ?? {}
    return { ...question, said: [...selected.map(plain), ...custom?.trim() ? [custom.trim()] : []].join(t.and) }
  })
  if (outcome === 'cancelled') return <div className="pc-decision" data-outcome="cancelled" data-seq={seq}><QuestionIcon /><span>{t.cancelled(name)}</span></div>
  const given = rows.filter(row => row.said), left = rows.length - given.length
  const words = rows.length === 1 ? given.length ? t.answered : t.skipped : t.replied(given.length, left)
  const title = by ? t.from(words, by) : words
  return <section className="pc-replied" data-seq={seq} data-open={open || undefined} aria-label={title}>
    <Tooltip label={open ? t.fold : null}><button type="button" aria-expanded={open} aria-controls={body} aria-label={open ? t.fold : undefined} onClick={() => setOpen(!open)}>
      {!open && <><b>{title}</b><span>{given.map(row => row.said).join(t.then)}</span></>}<Icon name="chevronDown" size={14} /></button></Tooltip>
    {open && <dl id={body}>{rows.map(row => <div key={row.id}><dt>{row.question}</dt><dd data-left={!row.said || undefined}>{row.said || t.skipped}</dd></div>)}
      {by && <div className="pc-replied-by">{title}</div>}</dl>}
  </section>
}
