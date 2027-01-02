/** What can be downloaded besides the engines: the models of voice input and voice messages, ticked here to begin with and fetched once the user is in the app. */
import React, { useEffect, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button } from '../../../packages/ui/index.jsx'
import { size } from '../voice/ModelDialog.jsx'
import { recognizer, speech } from '../voice/model.mjs'
import { labels } from './labels.mjs'

const MODELS = [{ id: 'input', icon: 'mic', store: recognizer }, { id: 'message', icon: 'message', store: speech }]
const bytesOf = models => models.reduce((sum, { model }) => sum + model.total - model.loaded, 0)
/** @returns {Promise<number>} Without an answer everything fits: the download looks for itself. */
const roomLeft = () => window.vora.request('voice/model/room', {}).then(({ bytes }) => bytes, () => Infinity)
/** @returns {string[]} The models that fit on the disk together, the first ones before the others. */
const fitting = (models, bytes) => models.reduce((fit, one) => bytesOf([...fit, one]) <= bytes ? [...fit, one] : fit, []).map(({ id }) => id)

/**
 * @param {boolean} active Whether the page is up: the Host is not asked before.
 * @returns {{ added: number, start: () => void, part: (props: { shown: boolean, lang: string }) => React.ReactNode }} How many are ticked beyond
 *   those the page ticked itself, what begins their download, and the part of the page they are ticked in.
 */
export function useExtras(active) {
  // What the page ticks itself, null until that is settled; what the user made of it, null until they touch it.
  const [suggested, setSuggested] = useState(null), [own, setOwn] = useState(null), [short, setShort] = useState({})
  const picked = own ?? suggested ?? []
  const states = { input: recognizer.use(), message: speech.use() }
  useEffect(() => { if (active) for (const { store } of MODELS) store.read().catch(() => { /* It is not offered; the settings say why. */ }) }, [active])
  // One that is there or on its way already, or does not work on this computer, is not offered.
  const offered = MODELS.map(one => ({ ...one, model: states[one.id].model })).filter(({ model }) => model?.phase === 'missing')
  const chosen = offered.filter(({ id }) => picked.includes(id))
  const answered = active && Object.values(states).every(({ model, failed }) => model || failed)
  useEffect(() => {
    if (!answered || suggested) return
    let live = true
    void roomLeft().then(bytes => { if (live) setSuggested(fitting(offered, bytes)) })
    return () => { live = false }
  }, [answered])
  async function pick(one) {
    setShort({})
    if (picked.includes(one.id)) return setOwn(picked.filter(id => id !== one.id))
    const needed = bytesOf([...chosen, one]), bytes = await roomLeft()
    if (needed > bytes) return setShort({ [one.id]: needed - bytes })
    setOwn(old => [...(old ?? picked).filter(id => id !== one.id), one.id])
  }
  return {
    added: picked.length - (suggested?.length ?? 0),
    start() { for (const { store } of chosen) void store.download() },
    part({ shown, lang }) {
      const t = labels[lang].extra
      return offered.length > 0 && <section className="setup-extra" data-shown={shown || undefined} aria-labelledby="setup-extra-title">
        <p><span id="setup-extra-title">{t.title}</span><small key={Boolean(chosen.length)} className="setup-now">{chosen.length ? t.total(size(bytesOf(chosen))) : t.later}</small></p>
        <div className="setup-options" role="group" aria-labelledby="setup-extra-title" style={{ '--columns': 2 }}>{offered.map(one => {
          const { id, icon, model } = one, on = picked.includes(id)
          return <Button key={id} variant="secondary" role="checkbox" aria-checked={on} className="setup-option" onClick={() => void pick(one)}><Icon name={icon} size={16} />
            <span>{t[id].name}{short[id] ? <small role="alert" data-tone="error">{t.short(size(short[id]))}</small> : <small>{t[id].about(size(model.total))}</small>}</span>
            <i className="setup-check" aria-hidden="true">{on && <Icon name="check" size={12} />}</i></Button>
        })}</div>
      </section>
    },
  }
}
