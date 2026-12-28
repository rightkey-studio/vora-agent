/** What a partner says as a voice message, and the download it needs the first time (docs/voice-message). */
import React, { useEffect, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { ModelProgress, size, tellModel } from '../voice/ModelDialog.jsx'
import { speech } from '../voice/model.mjs'
import { hush, toggle, usePlaying } from '../voice/player.mjs'
import { explain } from '../voice/reasons.mjs'

const copy = {
  zh: { play: '播放语音', pause: '暂停语音', seconds: count => `，${count} 秒`, unheard: '未听', title: '下载语音模型', about: total => `约 ${total}，只需下载一次。之后在这台电脑上合成，免费，内容不上传。`, cancel: '取消下载' },
  en: { play: 'Play voice message', pause: 'Pause voice message', seconds: count => `, ${count} seconds`, unheard: 'Not played', title: 'Download the voice model', about: total => `About ${total}, downloaded once. Voice messages are then made on this computer, free of charge, and never uploaded.`, cancel: 'Cancel download' },
}
// A minute is as wide as it gets.
const WIDEST = 60
const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/**
 * How the sound of a message stands, followed as it changes.
 * @param {string | null} id The message, or null for one that was written.
 * @returns {import('../../../packages/client-api/voice.d.mts').VoiceMessage | null} Null until it is known.
 */
export function useVoice(chatId, id) {
  const [view, setView] = useState(null)
  useEffect(() => {
    if (!id) return
    // What an event tells is newer than an answer that was under way.
    let round = 0
    const read = () => {
      const own = ++round
      window.vora.request('voice/message', { chatId, id }).then(next => { if (own === round) setView(next) }, () => { if (own === round) setView(old => old ?? { phase: 'failed' }) })
    }
    const leave = window.vora.subscribe(event => {
      if (event.type === 'voice.message' && event.id === id) { round++; setView(event.view) }
      else if (event.type === 'host.status' && event.state === 'ready') read()
    })
    read()
    return () => { round = -1; leave() }
  }, [chatId, id])
  return view
}

function Install({ lang }) {
  const t = copy[lang], state = speech.use(), { model } = state, { busy, action } = tellModel(state, lang)
  useEffect(() => { speech.read().catch(() => {}) }, [])
  return <section className="pc-card pt-install" aria-label={t.title}><h3 className="pc-card-title">{t.title}</h3>
    {model && <><p className="pc-meta">{t.about(size(model.total))}</p>
      <ModelProgress title={t.title} {...{ state, lang }} />
      <div className="pc-card-actions">{busy ? <Button size="sm" onClick={speech.remove}>{t.cancel}</Button> : <Button size="sm" variant="primary" onClick={() => void speech.download({ first: true })}>{action}</Button>}</div></>}
  </section>
}

function Sound({ chatId, id, view, words, lang }) {
  const t = copy[lang], notify = useToast(), { seconds, levels } = view, { playing, at } = usePlaying(id)
  const [heard, setHeard] = useState(view.heard)
  useEffect(() => () => hush(id), [id])
  function press() {
    toggle(id, async () => {
      const sound = await window.vora.request('voice/message/audio', { chatId, id })
      if (!heard) {
        setHeard(true)
        window.vora.request('voice/message/heard', { chatId, id }).catch(() => { /* It shows as not played once more. */ })
      }
      return sound
    }).catch(({ code }) => notify(explain(lang, code)))
  }
  return <><article className="gc-bubble pt-voice" style={{ '--seconds': Math.min(WIDEST, seconds) }}>
    <div className="pt-voice-play"><Button size="icon" variant="ghost" aria-label={(playing ? t.pause : t.play) + t.seconds(Math.round(seconds))} onClick={press}><Icon name={playing ? 'pause' : 'play'} size={16} /></Button>
      <span className="pt-wave" aria-hidden="true">{levels.map((level, step) => <i key={step} data-past={step / levels.length < at || undefined} style={{ '--level': level }} />)}</span>
      <time>{clock(playing || at ? at * seconds : seconds)}</time></div>
    {words && <p className="pt-voice-words">{words}</p>}
  </article>{!heard && <Tooltip label={t.unheard}><span className="pt-unheard" role="img" aria-label={t.unheard} /></Tooltip>}</>
}

/**
 * A voice message whose sound is there, or what stands in its place until then.
 * @param {object} props
 * @param {string} [props.words] What it says, once the user asked to read it.
 * @param {object} props.making Shown while the sound is made.
 */
export function Voice({ view, making, ...rest }) {
  switch (view?.phase) {
    case 'ready': return <Sound view={view} {...rest} />
    case 'model': return <Install lang={rest.lang} />
    case 'making': return making
    // It keeps its height for the moment it takes to look.
    default: return <article className="gc-bubble pt-voice" data-unknown="" aria-hidden="true"><div className="pt-voice-play" /></article>
  }
}
