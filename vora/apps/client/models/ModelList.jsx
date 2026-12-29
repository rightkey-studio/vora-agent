/** What an opened engine or key can run: its quota as one block, then its models, each starred or made the default in place. */
import React, { createContext, useContext, useId, useState } from 'react'
import { Meter } from 'vora-account:models'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { SettingItem } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { EngineAbout } from './About.jsx'
import { modelNote } from '../../../packages/partners/ui/model-notes.js'

const labels = {
  zh: { title: '可用模型', count: n => `${n} 个`, star: '收藏', unstar: '取消收藏', starOf: name => `收藏 ${name}`, unstarOf: name => `取消收藏 ${name}`, isDefault: '默认', set: '设为默认', setOf: name => `把 ${name} 设为默认`, more: n => `其余 ${n} 个`, less: '收起', quota: '额度' },
  en: { title: 'Available models', count: String, star: 'Star', unstar: 'Remove star', starOf: name => `Star ${name}`, unstarOf: name => `Remove star from ${name}`, isDefault: 'Default', set: 'Set default', setOf: name => `Make ${name} the default`, more: n => `${n} more`, less: 'Show less', quota: 'Usage' },
}
const SHOWN = 8

/** `{ lang, sources, shown, favorites, busy, choose, star }`: the listed models, the default one, and what a row can do. */
export const ModelSources = createContext(null)
export const sameModel = (a, b) => Boolean(a && b) && a.engine === b.engine && a.provider === b.provider && a.model === b.model

/** @param {object} props `sources` are those of one engine or key; more than one names each model's own. */
export function ModelList({ sources }) {
  const { lang, shown, favorites, busy, choose, star } = useContext(ModelSources)
  const t = labels[lang], id = useId(), [all, setAll] = useState(false)
  const models = sources.flatMap((source, index) => source.models.map(({ id: model, name, description }) => ({
    route: { engine: source.engine, provider: source.id, model }, name, about: (lang === 'en' ? description : modelNote(description)) || (index ? source.name : ''),
  })))
  if (!models.length) return null
  // One row is not worth a fold of its own.
  const folds = models.length > SHOWN + 1
  return <section className="model-list" aria-labelledby={id}>
    <header><span id={id}>{t.title}</span><small>{t.count(models.length)}</small></header>
    <ul>{(folds && !all ? models.slice(0, SHOWN) : models).map(({ route, name, about }) => {
      const starred = favorites.some(row => sameModel(row, route))
      return <li key={route.provider + '/' + route.model} data-model={route.model}>
        <span className="model-name">{name}</span>
        <Tooltip label={starred ? t.unstar : t.star}><Button size="icon" variant="ghost" className="model-star" aria-label={(starred ? t.unstarOf : t.starOf)(name)} aria-pressed={starred}
          onClick={() => star(route, !starred)}><Icon name="star" size={14} /></Button></Tooltip>
        <small>{about}</small>
        <span className="model-default">{sameModel(shown, route) ? t.isDefault
          : <Button size="sm" aria-label={t.setOf(name)} disabled={busy} onClick={event => {
            // The button gives way to the word it asked for; the focus stays in the row.
            event.currentTarget.closest('li').querySelector('.model-star').focus()
            choose(route)
          }}>{t.set}</Button>}</span>
      </li>
    })}</ul>
    {folds && <button type="button" className="model-more" aria-expanded={all} onClick={() => setAll(!all)}>
      {all ? t.less : t.more(models.length - SHOWN)}<Icon name="chevronDown" size={14} />
    </button>}
  </section>
}

/** The row shell of an engine with a page component of its own: its quota meters become one block and its models follow. */
export const engineRow = engine => function EngineRow({ children, ...props }) {
  const { lang, sources } = useContext(ModelSources)
  const rows = React.Children.toArray(children), meters = rows.filter(row => row.type === Meter)
  return <SettingItem data-engine={engine} {...props} help={<EngineAbout id={engine === 'codex' ? 'chatgpt' : engine} name={props.name} lang={lang} />}>{rows.length > 0 && <>
    {meters.length > 0 && <section className="model-quota" aria-label={labels[lang].quota}>{meters}</section>}
    <ModelList sources={sources.filter(source => source.engine === engine)} />
    {rows.filter(row => row.type !== Meter)}
  </>}</SettingItem>
}
