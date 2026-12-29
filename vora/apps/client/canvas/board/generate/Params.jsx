/** A model's settings as controls. Choices, defaults and ranges all come from what the model declares. */
import React, { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { Input, Segmented, Select, Tooltip } from '../../../../../packages/ui/index.jsx'
import { still } from '../../../../../packages/ui/motion.mjs'
import { Slider } from '../../../../../packages/ui/settings.jsx'
import { useBoard } from '../context.jsx'
import { paramsLayout, ratioValue, valueAllowed, valueOf } from '../model/params.mjs'
import { audioOn, videoLayout } from '../model/video.mjs'
import { Popup } from './Popup.jsx'
import { nameOfParam, wordOfValue } from './words.mjs'

// The ratios people reach for first lead; the rest follow in the model's own order.
const COMMON = ['auto', '1:1', '9:16', '16:9', '3:4', '4:3', '2:3', '3:2']
const ROW = 9
// A whole-number range this short is offered as choices.
const CHOICES = 8
const FOLD = { duration: 260, easing: 'cubic-bezier(.25,1,.5,1)' }

/** A rectangle in the shape of the ratio; dashed where the model decides. */
export function RatioIcon({ value, size = 14 }) {
  const ratio = ratioValue(value)
  const [w, h] = ratio ? ratio >= 1 ? [16, 16 / ratio] : [16 * ratio, 16] : [14, 14]
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x={12 - w / 2} y={12 - h / 2} width={w} height={h} rx={Math.min(3, w / 4, h / 4)}
    stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeDasharray={ratio ? undefined : '2.5 2.5'} /></svg>
}

function Ratios({ label, value, options, onChange }) {
  const { say } = useBoard()
  return <RatioChoices {...{ label, value, options, onChange, say }} ranked />
}

/** @param {object} props Ratio choices in declaration order or ranked for the canvas. */
export function RatioChoices({ label, value, options, onChange, say, ranked }) {
  const rank = option => { const at = COMMON.indexOf(option.value); return at < 0 ? COMMON.length : at }
  const ordered = ranked ? options.toSorted((a, b) => rank(a) - rank(b)) : options
  const folds = ordered.length > ROW
  const [all, setAll] = useState(() => folds && ordered.findIndex(option => option.value === value) >= ROW - 1)
  const shown = folds && !all ? ordered.slice(0, ROW - 1) : ordered
  const grid = useRef(null)
  const was = useRef(null)
  useLayoutEffect(() => {
    const from = was.current
    was.current = null
    if (from === null || still()) return
    const move = grid.current.animate([{ height: from + 'px', overflow: 'hidden' }, { height: grid.current.offsetHeight + 'px', overflow: 'hidden' }], FOLD)
    return () => move.cancel()
  }, [all])
  return <div ref={grid} className="board-ratios" role="radiogroup" aria-label={label} style={{ '--columns': Math.min(ROW, shown.length + (folds ? 1 : 0)) }}>
    {shown.map(option => <Tooltip key={option.value} label={option.hint}><button type="button" role="radio" aria-checked={option.value === value} aria-disabled={option.hint ? true : undefined}
      onClick={() => { if (!option.hint) onChange(option.value) }}><RatioIcon value={option.shape ?? option.value} size={18} /><span>{option.label}</span></button></Tooltip>)}
    {folds && <button type="button" aria-expanded={all} onClick={() => { was.current = grid.current.offsetHeight; setAll(!all) }}><Icon name="chevronDown" size={18} /><span>{say(all ? 'ratioLess' : 'ratioMore')}</span></button>}
  </div>
}

/** Text or a number the user types. It is taken on leaving the field, a number put into its range. */
function Typed({ label, spec, value, onChange }) {
  const number = spec.type === 'integer'
  function take(event) {
    const words = event.currentTarget.value.trim()
    const next = !number || !words ? words : Number.isFinite(Number(words)) ? String(Math.round(Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, Number(words))))) : value
    event.currentTarget.value = next
    if (next !== value) onChange(next)
  }
  return <Input key={value} defaultValue={value} inputMode={number ? 'numeric' : undefined} aria-label={label} onBlur={take} onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} />
}

/** @param {{ basic?: boolean, tiles?: boolean }} props `basic`: laid out in full; the others are one row each. */
function Param({ op, parameters, spec, basic, tiles, onChange }) {
  const { say } = useBoard()
  const label = nameOfParam(say, spec.name)
  const value = valueOf(op, parameters, spec.name)
  const set = next => onChange(spec.name, next)
  const short = spec.type === 'integer' && spec.min !== undefined && spec.max !== undefined && spec.max - spec.min < CHOICES
  if (spec.type !== 'enum' && !short) return <label className="board-param-row"><span>{label}</span><Typed {...{ label, spec, value }} onChange={set} /></label>
  const listed = short ? Array.from({ length: spec.max - spec.min + 1 }, (_, index) => String(spec.min + index)) : (spec.values ?? []).map(item => String(item.value))
  // A value the model no longer takes is shown until another is chosen; one the other settings rule out says why.
  const options = (listed.includes(value) || !value ? listed : [value, ...listed]).map(item => {
    const blocked = item !== value && spec.type === 'enum' && !valueAllowed(op, parameters, spec.name, item)
    return { value: item, label: wordOfValue(say, item), ...(blocked && { hint: spec.values.find(one => String(one.value) === item)?.description || say('valueNotAllowed'), disabled: true }) }
  })
  if (!basic) return <div className="board-param-row"><span>{label}</span><Select {...{ options, value }} aria-label={label} onValueChange={set} /></div>
  const pixels = spec.values?.find(item => String(item.value) === value)?.pixels
  return <div className="board-param"><p>{label}{pixels && <span>{pixels.replace('x', '×')}</span>}</p>
    {tiles ? <Ratios {...{ label, value, options }} onChange={set} /> : <Segmented {...{ options, value, label }} onValueChange={set} />}</div>
}

/** Ratio, resolution, thinking, quality and count, those the model has, summed up on one chip. */
export function BasicParams({ op, parameters, onChange }) {
  const { say } = useBoard()
  const { ratio, resolution, thinking, quality, count } = paramsLayout(op, parameters)
  if (![ratio, resolution, thinking, quality, count].some(Boolean)) return null
  const at = spec => spec ? valueOf(op, parameters, spec.name) : ''
  const shape = at(ratio)
  const summary = [ratio && (!shape || shape === 'auto' ? say('autoRatio') : shape), at(resolution) !== 'auto' && wordOfValue(say, at(resolution)), at(thinking) && say('thinkingValue', { value: wordOfValue(say, at(thinking)) }),
    at(quality) && say('qualityValue', { value: wordOfValue(say, at(quality)) }), at(count) && say('countValue', { count: at(count) })].filter(Boolean)
  const row = (spec, tiles) => spec && <Param key={spec.name} {...{ op, parameters, spec, tiles, onChange }} basic />
  return <Popup label={say('basicParams')} value={summary.join(' ')} sheet="board-params" face={<>{ratio ? <RatioIcon value={shape} /> : <Icon name="image" size={14} />}<span className="board-summary">{summary.map((word, index) => <span key={index}>{word}</span>)}</span></>}>
    {() => <>{row(ratio, true)}{row(resolution)}{row(thinking)}{row(quality)}{row(count)}</>}</Popup>
}

/** What a video is made with: its shape, sharpness, sound and count on one chip, its length on another. */
export function VideoParams({ op, parameters, onChange }) {
  const { say } = useBoard()
  const layout = videoLayout(op, parameters)
  // One value is no choice.
  const open = spec => spec?.type === 'enum' && spec.values?.length === 1 ? null : spec
  const [ratio, resolution, seconds] = [layout.ratio, layout.resolution, layout.seconds].map(open)
  const { audio, count } = layout
  const at = spec => valueOf(op, parameters, spec.name)
  const sound = audio && audioOn(op, parameters)
  const summary = [ratio && wordOfValue(say, at(ratio)), resolution && wordOfValue(say, at(resolution)), count && Number(at(count)) > 1 && say('videoCount', { count: at(count) })].filter(Boolean)
  const row = (spec, tiles) => spec && <Param key={spec.name} {...{ op, parameters, spec, tiles, onChange }} basic />
  const length = seconds && at(seconds)
  const range = seconds?.type === 'integer' && seconds.max > seconds.min
  return <>
    {(ratio || resolution || audio || count) && <Popup label={say('videoParams')} value={[...summary, audio && say(sound ? 'withSound' : 'silent')].filter(Boolean).join(' ')} sheet="board-params"
      face={<>{ratio ? <RatioIcon value={at(ratio)} /> : <Icon name="video" size={14} />}<span className="board-summary">{summary.map((word, index) => <span key={index}>{word}</span>)}</span>{audio && <Icon name={sound ? 'sound' : 'soundOff'} size={14} />}</>}>
      {() => <>{row(ratio, true)}{row(resolution)}
        {audio && <div className="board-param"><p>{say('param.audio')}</p><Segmented label={say('param.audio')} value={String(sound)} onValueChange={value => onChange(audio.name, value)} options={[{ value: 'true', label: say('withSound') }, { value: 'false', label: say('silent') }]} /></div>}
        {row(count)}</>}</Popup>}
    {seconds && <Popup label={say('param.seconds')} value={say('secondsValue', { count: length })} sheet="board-params board-params-length" face={<span className="board-summary"><span>{say('secondsValue', { count: length })}</span></span>}>
      {() => range ? <div className="board-param"><p>{say('param.seconds')}<span>{say('secondsRange', { min: seconds.min, max: seconds.max })}</span></p>
        <Slider label={say('param.seconds')} unit={say('secondsUnit')} value={Number(length) || seconds.min} min={seconds.min} max={seconds.max} onChange={value => onChange(seconds.name, String(value))} /></div> : row(seconds)}</Popup>}
  </>
}

/** Everything else the model declares. */
export function MoreParams({ op, parameters, onChange, onReset }) {
  const { say } = useBoard()
  const { more } = paramsLayout(op, parameters)
  if (!more.length) return null
  return <Popup label={say('moreParams')} hint={say('moreParams')} chip="board-chip board-chip-icon" sheet="board-params board-params-more" end face={<Icon name="sliders" size={16} />}>
    {() => <>{more.map(spec => <Param key={spec.name} {...{ op, parameters, spec, onChange }} />)}<button type="button" className="board-chip" onClick={onReset}>{say('resetParams')}</button></>}</Popup>
}
