/** One line that says what answers: engine, model, effort and way of working (docs/partner-model). What an engine or a model does not have is left out. */
import React, { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { DEFAULT_EFFORT, ModelPicker, absentLabel, effortBase, effortChoices, engineName } from '../../../packages/partners/ui/composer-tools.js'
import { PartnerSelect, PortalContainer, TooltipProvider } from '../../../packages/partners/ui/controls.js'
import { AntigravityMark, CodexMark, OpencodeMark, PiMark } from '../../../packages/partners/ui/avatars.js'
import { EffortPicker } from '../../../packages/partners/ui/effort.js'
import { ModelLogo } from '../../../packages/partners/ui/icons.js'
import { Icon } from '../../../packages/icons/index.jsx'
import { startOf, usable, useEfforts } from './parts.jsx'

const MARKS = { dsh: () => <ModelLogo provider="deepseek" name="DeepSeek" />, codex: CodexMark, opencode: OpencodeMark, antigravity: AntigravityMark, pi: PiMark }
const signs = {}
// One component for each engine, so a list drawn again keeps its marks.
const signOf = id => signs[id] ??= function Sign({ className = '' }) {
  const Mark = MARKS[id]
  return <span className={'engine-mark ' + className} aria-hidden="true">{Mark ? <Mark /> : <Icon name="model" size={16} />}</span>
}
export const EngineMark = ({ id }) => React.createElement(signOf(id))

const WORDS = {
  zh: { colon: '：', engine: '引擎', mode: '工作方式', choose: '选择模型', gone: name => `${name}（暂不可用）` },
  en: { colon: ': ', engine: 'Engine', mode: 'Way of working', choose: 'Select model', gone: name => `${name} (unavailable)` },
}
const keyOf = ({ engine, provider, model }) => JSON.stringify([engine, provider, model])

/**
 * @param {object} props `route` is what is chosen now; a route without a model shows that one is to be chosen.
 * `everywhere` leaves the engine out: the list then holds the models of every engine. `modes` are the ways of working of the engine, `onMode` takes the row chosen.
 * `onRoute` takes a new `{ engine, provider, model, reasoningEffort? }`; naming no effort is the model's own. `onEngines` leaves for the engines when one that cannot be used is chosen; without it such an engine cannot be chosen.
 */
export function ModelLine({ call, lang, catalog, route, picks, modes = [], everywhere = false, disabled = false, onRoute, onMode, onPicks, onEngines }) {
  const t = WORDS[lang]
  // The lists open inside the dialog, which would otherwise keep the pointer and the focus from them, and stay within it.
  const [line, setLine] = useState(null), [layer, setLayer] = useState(null), anchor = useCallback(() => line, [line])
  const detail = useEfforts(call, route)
  const ready = usable(catalog), sources = everywhere ? ready : ready.filter(source => source.engine === route?.engine)
  const engines = [...new Set([...ready.map(source => source.engine), ...catalog.failures.map(failure => failure.engine), ...(route ? [route.engine] : [])])]
  const able = new Set(ready.map(source => source.engine))
  const chosen = route?.model ? keyOf(route) : ''
  const listed = sources.find(source => source.engine === route?.engine && source.id === route?.provider)?.models.find(model => model.id === route.model)
  const efforts = listed ? effortChoices(detail, lang) : [], base = effortBase(detail)
  async function favorite(item, on) {
    const next = await call('partners/model/favorite', { engine: item.engine, provider: item.provider, model: item.model, favorite: on }).catch(() => null)
    if (next) onPicks(next)
  }
  return <PortalContainer.Provider value={layer}><TooltipProvider>
    {line && createPortal(<div ref={setLayer} className="model-layer" />, line.closest('.vora-dialog') ?? document.body)}
    <div ref={setLine} className="model-line">
      {!everywhere && <><PartnerSelect variant="bar" below align="start" colon={t.colon} label={t.engine} value={route.engine} busy={disabled}
        onValueChange={id => { if (id !== route.engine) able.has(id) ? onRoute(startOf(catalog, id)) : onEngines() }}
        groups={[{ options: engines.map(id => ({ value: id, label: engineName(id), icon: signOf(id), ...(able.has(id) ? {} : { note: absentLabel(catalog.failures.find(failure => failure.engine === id)?.code, lang), disabled: !onEngines }) })) }]} /><i aria-hidden="true" /></>}
      <ModelPicker lang={lang} line={anchor} model={route?.model ?? null} provider={route?.provider} name={listed?.name ?? (route?.model ? t.gone(route.model) : t.choose)} current={chosen}
        catalog={{ sources, failures: [] }} picks={picks} busy={disabled} tone={listed ? undefined : 'caution'} pending={null} onOpen={() => {}} onFavorite={favorite}
        onChoose={({ key, engine, provider, model }) => { if (key !== chosen) onRoute({ engine, provider, model }) }} />
      {efforts.length > 1 && <EffortPicker key={chosen} lang={lang} below choices={efforts} value={efforts.find(row => row.value === route.reasoningEffort)?.value ?? base ?? DEFAULT_EFFORT} blocked={disabled}
        onChoose={effort => onRoute({ engine: route.engine, provider: route.provider, model: route.model, ...(effort === DEFAULT_EFFORT || effort === base ? {} : { reasoningEffort: effort }) })} />}
      {modes.length > 0 && <PartnerSelect variant="bar" below align="start" colon={t.colon} label={t.mode} value={route.preset ?? ''} placeholder={t.mode} busy={disabled} onValueChange={id => { if (id !== route.preset) onMode(modes.find(row => row.id === id)) }}
        groups={[{ options: modes.map(row => ({ value: row.id, label: row.name, description: row.description })) }]} />}
    </div>
  </TooltipProvider></PortalContainer.Provider>
}
