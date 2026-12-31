/** The controls a workflow's parameters are drawn as. Which there are, and at what they stand, comes from its declaration. */
import { Button, HelpTip, Input, Segmented, Select, Tooltip } from '../../../packages/ui/index.jsx'
import { Slider, Switch } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { DurationPicker } from '../canvas/board/generate/DurationPicker.jsx'
import { RatioChoices, RatioIcon } from '../canvas/board/generate/Params.jsx'
import { Popup } from '../canvas/board/generate/Popup.jsx'
import { ratioShape, briefOf, shownIn, valueOf } from './flows.mjs'
import { lasted } from './parts.jsx'

// A short range of whole numbers, or few choices, lies open.
const FEW = 5
const whole = ({ type, min, max, step }) => type === 'count' || type === 'number' && step === 1 && max - min < FEW

const ratioLabel = key => key === 'ratioLess' ? '收起' : '更多'

function Typed({ spec, value, onChange }) {
  const seed = spec.type === 'seed'
  const input = <Input value={value} aria-label={spec.label} placeholder={seed ? '随机' : spec.hint} inputMode={seed ? 'numeric' : undefined}
    maxLength={seed ? 16 : 4096} onChange={event => {
      const raw = event.target.value
      if (!seed) onChange(raw)
      else if (!raw || /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw))) onChange(raw ? Number(raw) : '')
    }}
    onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} />
  return !seed ? input : <span className="wn-seed">{input}{value !== '' && <Tooltip label="改回随机"><Button size="icon" variant="ghost" aria-label="改回随机" onClick={() => onChange('')}><Icon name="close" size={14} /></Button></Tooltip>}</span>
}

/** @param {object} props `open`: laid out in full, as on the chip's card; without it one row. */
export function Field({ spec, params, onChange, open }) {
  const value = valueOf(spec, params), set = next => onChange(spec.key, next), { label, type } = spec
  const name = <>{label}{spec.help && <HelpTip label={label}>{spec.help}</HelpTip>}</>
  const choices = type === 'choice' ? spec.options.map(([, word], index) => ({ value: String(index), label: word })) : whole(spec) ? Array.from({ length: spec.max - spec.min + 1 }, (_, index) => ({ value: String(spec.min + index), label: String(spec.min + index) })) : null
  const choice = type === 'choice' ? String(spec.options.findIndex(([one]) => one === value)) : String(value)
  const pick = next => set(type === 'choice' ? spec.options[Number(next)][0] : Number(next))
  if (type === 'ratio') return <div className="board-param"><p><span className="wn-name">{name}</span><span>{ratioShape(spec, value)?.replace(':', '×')}</span></p>
    <RatioChoices {...{ label, value }} options={spec.options.map(([one, w, h]) => ({ value: one, label: one, shape: w + ':' + h }))} say={ratioLabel} onChange={set} /></div>
  if (open && choices && choices.length <= (type === 'count' ? 8 : FEW) && choices.every(item => item.label.length * choices.length <= 20)) return <div className="board-param"><p><span className="wn-name">{name}</span></p><Segmented label={label} value={choice} options={choices} onValueChange={pick} /></div>
  if (open && type === 'number') return <div className="board-param"><p><span className="wn-name">{name}</span></p><Slider {...{ label, value }} unit={spec.unit} min={spec.min} max={spec.max} step={spec.step} onChange={set} /></div>
  return <div className="board-param-row"><span className="wn-name">{name}</span>{choices ? <Select aria-label={label} options={choices} value={choice} onValueChange={pick} />
    : type === 'number' ? <Slider {...{ label, value }} unit={spec.unit} min={spec.min} max={spec.max} step={spec.step} onChange={set} />
      : type === 'switch' ? <Switch label={label} checked={value} onChange={set} /> : <Typed {...{ spec, value }} onChange={set} />}</div>
}

function VideoDuration({ spec, audio, params, onChange, timings }) {
  const value = valueOf(spec, params)
  const time = timings?.seconds[value]
  const elapsed = time?.[audio && valueOf(audio, params) ? 'sound' : 'silent']
  return <DurationPicker label={spec.label} summary={briefOf(spec, value)} unit="秒"
    min={spec.min} max={spec.max} range={spec.min + '–' + spec.max + ' 秒'}
    value={value} onChange={next => onChange(spec.key, next)}
    estimate={elapsed ? '预计生成约 ' + lasted(elapsed) + (timings.local ? '（本机记录）' : '（参考值）') : '暂时无法预估生成时间'}
    detail={(time ? '成片约 ' + time.duration + ' 秒。' : '') + '长视频需要更多显存。'} />
}

const plain = spec => spec.type !== 'loras'
/** A separate duration chip leaves the rest of the workflow settings together. */
export function MainParams({ flow, params, onChange, timings }) {
  const main = shownIn(flow, params, 'main').filter(plain)
  const duration = flow.engine === 'tela' && main.find(spec => spec.key === 'seconds' && spec.type === 'number')
  const specs = main.filter(spec => spec !== duration), ratio = specs.find(spec => spec.type === 'ratio')
  const words = specs.map(spec => briefOf(spec, valueOf(spec, params))).filter(Boolean)
  if (!words.length) words.push('参数')
  return <>
    {specs.length > 0 && <Popup label="参数" value={words.join(' ')} sheet="board-params" face={<>{ratio && <RatioIcon value={ratioShape(ratio, valueOf(ratio, params))} />}<span className="board-summary">{words.map((word, index) => <span key={index}>{word}</span>)}</span></>}>
      {() => specs.map(spec => <Field key={spec.key} {...{ spec, params, onChange }} open />)}</Popup>}
    {duration && <VideoDuration spec={duration} audio={main.find(spec => spec.key === 'audio')} {...{ params, onChange, timings }} />}
  </>
}
export function MoreParams({ flow, params, onChange, onReset, children }) {
  const specs = shownIn(flow, params, 'more').filter(plain)
  if (!specs.length && !children) return null
  return <Popup label="更多参数" hint="更多参数" chip="board-chip board-chip-icon" sheet="board-params board-params-more wn-more" end face={<Icon name="sliders" size={16} />}>
    {() => <>{specs.map(spec => <Field key={spec.key} {...{ spec, params, onChange }} />)}{children}<button type="button" className="board-chip" onClick={onReset}>恢复默认</button></>}</Popup>
}
