/** What an image tool is given, and the press that runs it. It hangs under the one selected tool node. */
import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { Button, Segmented, Select, Tooltip } from '../../../../../packages/ui/index.jsx'
import { Slider } from '../../../../../packages/ui/settings.jsx'
import { useBoard, usePart, useSame } from '../context.jsx'
import { keysOf } from '../keys.mjs'
import { activeStatuses, toolResult } from '../model/tasks.mjs'
import { applies, compares, isMain, settledParameters, toolOriginal, toolSource, toolSubmission } from '../model/tools.mjs'
import { Notice, noticeOf, shake } from './Notice.jsx'
import { Price, useQuote } from './Price.jsx'
import { Still } from './References.jsx'

const none = {}
const FEW = 3
const AUTO = ''
// What only says that something is still to come, not that something went wrong.
const quiet = new Set(['toolNeedsSource', 'toolWaits', 'toolBusy'])

/** One setting as its kind asks for: a few values side by side, more in a list, a number on a slider. */
function Setting({ parameter, value = AUTO, onChange }) {
  const { say } = useBoard()
  const { name, kind, values, min, max, step } = parameter
  const label = say('tool.' + name) ?? name
  const auto = parameter.default ? [] : [{ value: AUTO, label: say('autoValue') }]
  const options = [...auto, ...(kind === 'bool' ? [{ value: 'true', label: say('valueOn') }, { value: 'false', label: say('valueOff') }] : values.map(item => ({ value: item, label: say(`tool.${name}.${item}`) ?? item })))]
  const hint = say(`tool.${name}.${value}.hint`) ?? say(`tool.${name}.hint`)
  return <div className="board-tool-row"><span>{label}{hint && <small>{hint}</small>}</span>
    {kind === 'number' ? <span className="board-tool-number" data-auto={value === AUTO || undefined} data-free={parameter.default ? undefined : ''}>
      <Slider label={label} unit={name === 'max_mb' ? ' MB' : ''} {...{ min, max, step }} value={value === AUTO ? min : Number(value)} onChange={next => onChange(String(next))} />
      {!parameter.default && (value === AUTO ? <output>{say('autoValue')}</output> : <Tooltip label={say('resetAuto', { name: label })}><button type="button" aria-label={say('resetAuto', { name: label })} onClick={() => onChange(AUTO)}>{value}<Icon name="close" size={10} /></button></Tooltip>)}</span>
      : options.length > FEW ? <Select {...{ options, value }} aria-label={label} onValueChange={onChange} />
      : <Segmented {...{ options, value, label }} onValueChange={onChange} />}
  </div>
}

export const ToolPanel = memo(function ToolPanel({ id, type }) {
  const board = useBoard()
  const { document, generator, view, say } = board
  const data = usePart(document, state => state.nodes.find(node => node.id === id)?.data) ?? none
  const source = useSame(document, ({ nodes, edges }) => toolSource(id, nodes, edges))
  const { tools, toolsFailed, notices, sending, sent, balance } = usePart(generator, state => state)
  const [more, setMore] = useState(false)
  const capsule = useRef(null)
  useEffect(() => { void generator.readTools(); void generator.credits() }, [generator])
  const seen = useRef(null)
  useEffect(() => {
    if (seen.current && (seen.current.parameters !== data.parameters || seen.current.source !== source)) generator.dismiss(id)
    seen.current = { parameters: data.parameters, source }
  }, [generator, id, data.parameters, source])

  const tool = tools?.find(item => item.tool === type)
  const settled = settledParameters(tool, data.parameters)
  const { nodes, edges } = document
  const { refusal } = toolSubmission({ node: { id, type, data }, nodes, edges, tools })
  const quote = useQuote(tool?.available && source?.ref ? { tool: type, source: source.ref, parameters: settled } : null)
  const running = data.tasks?.some(task => activeStatuses.has(task.status))
  const result = toolResult(data.tasks)
  const compared = compares(type) && result && !running && toolOriginal(result.task, source)
  const shown = (tool?.parameters ?? []).filter(parameter => applies(parameter, settled))
  const others = shown.filter(parameter => !isMain(type, parameter.name))

  const press = async () => { if (!await generator.generate(id, quote?.refusal ? null : quote) && generator.get().notices[id]) shake(capsule.current) }
  const latest = useRef(press)
  latest.current = press
  useLayoutEffect(() => {
    view.set({ press: () => latest.current() })
    return () => view.set({ press: null })
  }, [view])

  function set(name, value) {
    const { [name]: _old, ...rest } = document.node(id)?.data.parameters ?? {}
    document.updateData(id, { parameters: value === AUTO ? rest : { ...rest, [name]: value } })
  }
  const setting = parameter => <Setting key={parameter.name} {...{ parameter }} value={settled[parameter.name]} onChange={value => set(parameter.name, value)} />
  const told = notices[id]
  const held = told && !(told.reason === 'credits' && told.need && balance >= told.need && balance > (told.has ?? -1)) && !quiet.has(told.reason) ? told : null
  const notice = held ? { ...noticeOf(held, { ...board, id }), onClose: () => generator.dismiss(id) }
    : !tools && toolsFailed ? noticeOf({ reason: 'toolsUnread' }, { ...board, id })
    : quote?.refusal ? noticeOf(quote.refusal, { ...board, id })
    : tools && refusal && !quiet.has(refusal.reason) ? { ...noticeOf(refusal, { ...board, id }), quiet: refusal.reason === 'toolOff' } : null
  const size = source?.width > 0 && source.height > 0 ? source.width + '×' + source.height : ''
  const run = say(`tool.${type}.${result ? 'again' : 'run'}`)
  return <section className="board-editor vora-composer-surface board-tool nodrag nopan" aria-label={say(type)} onDoubleClick={event => event.stopPropagation()}>
    {notice && <Notice closeLabel={say('close')} {...notice} />}
    {shown.filter(parameter => isMain(type, parameter.name)).map(setting)}
    <div className="board-tool-row"><span>{say('resultSize')}</span><output>{size && quote?.width > 0 ? <>{size}<Icon name="arrowRight" size={12} />{quote.width}×{quote.height}</> : size || '--'}</output></div>
    {others.length > 0 && <button type="button" className="board-tool-more" aria-expanded={more} onClick={() => setMore(!more)}>{say('moreParams')}<Icon name="chevronDown" size={14} /></button>}
    {more && <div className="board-tool-others nowheel">{others.map(setting)}</div>}
    <footer>
      {source?.ref && <span className="board-reference board-tool-source" role="img" aria-label={say('toolSource') + (source.name ? ': ' + source.name : '')}><Still item={{ kind: 'image', asset: source.asset, width: source.width }} /></span>}
      {tools && quiet.has(refusal?.reason) && refusal.reason !== 'toolBusy' && <p className="board-tool-note" role="status">{say('hold.' + refusal.reason)}</p>}
      <span className="board-editor-end">
        {compared && <Tooltip label={say('compare')}><button type="button" className="board-chip board-chip-icon" aria-label={say('compare')} onClick={() => view.set({ compare: id })}><Icon name="compare" size={16} /></button></Tooltip>}
        <span ref={capsule} className="board-send">
          {tool?.charged && source?.ref && <Price quote={quote} name={say(type)} />}
          {sent[id] && <span className="board-send-word">{say('sent')}</span>}
          <Tooltip label={run} keys={keysOf('generate')}><Button size="icon" variant="primary" aria-label={run} busy={Boolean(sending[id])}
            disabled={Boolean(sending[id] || sent[id] || refusal || quote?.refusal)} onClick={press}><Icon name="arrowUp" size={16} emphasis /></Button></Tooltip>
        </span>
      </span>
    </footer>
  </section>
})
