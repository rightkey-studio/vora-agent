/** The tone while the other side has not answered yet: two beeps of 2 s with 2 s between, played round and round. */
const VOLUME = 0.6

/** @returns {() => void} Stops it. */
export function ring() {
  const tone = new Audio('ringback.mp3')
  tone.loop = true
  tone.volume = VOLUME
  // A call without its tone is still a call. Stopping it before it began ends up here too.
  tone.play().catch(error => { if (error.name !== 'AbortError') console.warn('call: no ringing tone:', error.message) })
  return () => tone.pause()
}
