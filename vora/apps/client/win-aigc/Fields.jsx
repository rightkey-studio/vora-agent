/** The controls a workflow's parameters are drawn as. Which there are, and at what they stand, comes from its declaration. */
import { Button, HelpTip, Input, Segmented, Select, Tooltip } from '../../../packages/ui/index.jsx'
import { Slider, Switch } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { RatioChoices, RatioIcon } from '../canvas/board/generate/Params.jsx'
import { Popup } from '../canvas/board/generate/Popup.jsx'
import { ratioShape, briefOf, shownIn, valueOf } from './flows.mjs'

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

const plain = spec => spec.type !== 'loras'
/** What a workflow puts first, summed up on one chip. */
export function MainParams({ flow, params, onChange }) {
  const specs = shownIn(flow, params, 'main').filter(plain), ratio = specs.find(spec => spec.type === 'ratio')
  if (!specs.length) return null
  const words = specs.map(spec => briefOf(spec, valueOf(spec, params))).filter(Boolean)
  if (!words.length) words.push('参数')
  return <Popup label="参数" value={words.join(' ')} sheet="board-params" face={<>{ratio && <RatioIcon value={ratioShape(ratio, valueOf(ratio, params))} />}<span className="board-summary">{words.map((word, index) => <span key={index}>{word}</span>)}</span></>}>
    {() => specs.map(spec => <Field key={spec.key} {...{ spec, params, onChange }} open />)}</Popup>
}
export function MoreParams({ flow, params, onChange, onReset, children }) {
  const specs = shownIn(flow, params, 'more').filter(plain)
  if (!specs.length && !children) return null
  return <Popup label="更多参数" hint="更多参数" chip="board-chip board-chip-icon" sheet="board-params board-params-more wn-more" end face={<Icon name="sliders" size={16} />}>
    {() => <>{specs.map(spec => <Field key={spec.key} {...{ spec, params, onChange }} />)}{children}<button type="button" className="board-chip" onClick={onReset}>恢复默认</button></>}</Popup>
}
