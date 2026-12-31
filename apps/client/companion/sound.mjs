/** Plays the voice messages the user pressed on the companion's bubble. The one player of the app does it, so nothing else sounds meanwhile and a call goes first. */
import { player, playMessage } from '../voice/player.mjs'

/** @returns {() => void} Stops listening. */
export function playForCompanion() {
  let asked = null
  const tell = state => window.vora.request('desktop/companion/sound', state).catch(error => console.error('companion: the sound was not told', error.code))
  const leave = window.vora.subscribe(event => {
    if (event.type !== 'desktop.companion.play') return
    const { chatId, id } = event
    asked = id
    playMessage(chatId, id).catch(({ code }) => {
      if (asked === id) asked = null
      void tell({ id, error: code === 'voice-on-call' ? code : 'voice-sound' })
    })
  })
  const stop = player.subscribe(() => {
    if (!asked) return
    const { owner, playing, at } = player.getSnapshot(), id = asked
    if (owner === id) return void tell({ id, playing, at })
    asked = null
    void tell({ id, done: true })
  })
  return () => { leave(); stop() }
}
