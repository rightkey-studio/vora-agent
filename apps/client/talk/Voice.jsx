/** What a partner says as a voice message, and the download it needs the first time (docs/voice-message). */
import React, { useEffect, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { ModelProgress, size, tellModel } from '../voice/ModelDialog.jsx'
import { speech } from '../voice/model.mjs'
import { hush, playMessage, seekMessage, usePlaying } from '../voice/player.mjs'
import { explain } from '../voice/reasons.mjs'

const copy = {
  zh: { play: '播放语音', pause: '暂停语音', seek: '播放进度', seconds: count => `，${count} 秒`, unheard: '未听', title: '下载语音模型', about: total => `约 ${total}，只需下载一次。之后在这台电脑上合成，免费，内容不上传。`, cancel: '取消下载' },
  en: { play: 'Play voice message', pause: 'Pause voice message', seek: 'Playback position', seconds: count => `, ${count} seconds`, unheard: 'Not played', title: 'Download the voice model', about: total => `About ${total}, downloaded once. Voice messages are then made on this computer, free of charge, and never uploaded.`, cancel: 'Cancel download' },
}
// A minute is as wide as it gets.
const WIDEST = 60
const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

function Install({ lang }) {
  const t = copy[lang], state = speech.use(), { model } = state, { busy, action } = tellModel(state, lang)
  useEffect(() => { speech.read().catch(() => {}) }, [])
  return <section className="pc-card pt-install" aria-label={t.title}><h3 className="pc-card-title">{t.title}</h3>
    {model && <><p className="pc-meta">{t.about(size(model.total))}</p>
      <ModelProgress title={t.title} {...{ state, lang }} />
      <div className="pc-card-actions">{busy ? <Button size="sm" onClick={speech.remove}>{t.cancel}</Button> : <Button size="sm" variant="primary" onClick={() => void speech.download({ first: true })}>{action}</Button>}</div></>}
  </section>
}

/**
 * The bars of a voice message, which are also where it is moved: each one begins the sound at itself.
 * @param {object} props
 * @param {number} props.at How far it is, from 0 to 1.
 * @param {(at: number | null) => void} props.onHold Where the pointer holds it, before it is let go; null once it is.
 * @param {(at: number) => void} props.onSeek
 */
function Wave({ levels, at, seconds, label, onHold, onSeek }) {
  const count = levels.length, bar = index => Math.min(count - 1, Math.max(0, index)) / count
  const under = ({ currentTarget, clientX }) => { const { left, width } = currentTarget.getBoundingClientRect(); return bar(Math.floor((clientX - left) / width * count)) }
  // The press itself is prevented so that the composer keeps the focus and no text is selected along the way.
  return <span className="pt-wave" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(seconds)} aria-valuenow={Math.round(at * seconds)} aria-valuetext={clock(at * seconds)}
    onMouseDown={event => event.preventDefault()}
    onPointerDown={event => { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); onHold(under(event)) }}
    onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) onHold(under(event)) }}
    onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) onSeek(under(event)) }}
    onLostPointerCapture={() => onHold(null)}
    onKeyDown={event => {
      const now = Math.round(at * count), next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: count - 1 }[event.key]
      if (next === undefined) return
      event.preventDefault()
      onSeek(bar(next))
    }}>{levels.map((level, step) => <i key={step} data-past={step / count < at || undefined} style={{ '--level': level }} />)}</span>
}

function Sound({ chatId, id, view, words, lang }) {
  const t = copy[lang], notify = useToast(), { seconds, levels, heard } = view, { playing, at } = usePlaying(id), [held, setHeld] = useState(null), shown = held ?? at
  useEffect(() => () => hush(id), [id])
  const tell = ({ code }) => notify(explain(lang, code))
  const press = () => void playMessage(chatId, id).catch(tell)
  return <><article className="gc-bubble pt-voice" style={{ '--seconds': Math.min(WIDEST, seconds) }}>
    <div className="pt-voice-play"><Button size="icon" variant="ghost" aria-label={(playing ? t.pause : t.play) + t.seconds(Math.round(seconds))} onClick={press}><Icon name={playing ? 'pause' : 'play'} size={16} /></Button>
      <Wave {...{ levels, seconds }} at={shown} label={t.seek} onHold={setHeld} onSeek={place => void seekMessage(chatId, id, { at: place, seconds }).catch(tell)} />
      <time>{clock(playing || held !== null || at ? shown * seconds : seconds)}</time></div>
    {words && <p className="pt-voice-words">{words}</p>}
  </article>{!heard && <Tooltip label={t.unheard}><span className="pt-unheard" role="img" aria-label={t.unheard} /></Tooltip>}</>
}

/**
 * A voice message whose sound is there, or what stands in its place until then.
 * @param {object} props
 * @param {import('../../../packages/client-api/voice.d.mts').VoiceMessage} props.view How its sound stands; one that failed is read instead.
 * @param {string} [props.words] What it says, once the user asked to read it.
 * @param {object} props.making Shown while the sound is made after the download was offered here.
 */
export function Voice({ view, making, ...rest }) {
  switch (view.phase) {
    case 'ready': return <Sound view={view} {...rest} />
    case 'model': return <Install lang={rest.lang} />
    case 'making': return making
  }
}
