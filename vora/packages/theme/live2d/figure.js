/**
 * Vora in motion: the side view of the entry stage and the three desk loops of a new conversation. Each `mount` adds canvases to a box
 * that already shows her first frame as a picture, and marks the box `data-live` once they draw the same frame. The picture stays when
 * the system or Vora's own setting asks for less motion, WebGL is missing or a pack does not load.
 */
import { createPlayer } from './player.js'

const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches
const PACKS = 'live2d/'

/**
 * @param {HTMLElement} box Holds the picture; its size is the canvases' size.
 * @param {string[]} clips Clip names.
 * @param {(clip: string) => object} options Player options of a clip.
 * @param {(players: object, canvases: object) => (dt: number) => void} start Called once everything is ready; returns the work of one frame.
 * @returns {() => void} Removes the canvases and frees their memory.
 */
function mount(box, clips, options, start) {
  if (calm()) return () => {}
  const canvases = Object.fromEntries(clips.map(clip => [clip, document.createElement('canvas')])), players = {}
  let gone = false, frame = 0, last = 0, step
  const tick = now => {
    if (calm()) return stop()
    frame = requestAnimationFrame(tick)
    // Behind another window a third of the frames is enough.
    if (!document.hasFocus() && now - last < 45) return
    step(last ? Math.min(.05, (now - last) / 1000) : 0)
    last = now
  }
  const pause = () => { cancelAnimationFrame(frame); frame = last = 0 }
  // A hidden page and a window too low for her leave the box without a size; she rests until it is back.
  const sized = new ResizeObserver(() => {
    if (!box.clientHeight) return pause()
    for (const clip of clips) players[clip].fit()
    frame ||= requestAnimationFrame(tick)
  })
  const stop = () => {
    if (gone) return
    gone = true
    pause()
    sized.disconnect()
    delete box.dataset.live
    for (const clip of clips) { canvases[clip].remove(); players[clip]?.destroy() }
  }
  for (const clip of clips) {
    canvases[clip].setAttribute('aria-hidden', 'true')
    canvases[clip].addEventListener('webglcontextlost', stop)
    box.append(canvases[clip])
  }
  void Promise.all(clips.map(async clip => {
    const player = await createPlayer(canvases[clip], options(clip))
    if (gone) player.destroy()
    else players[clip] = player
  })).then(() => {
    if (gone) return
    for (const clip of clips) players[clip].fit()
    step = start(players, canvases)
    sized.observe(box)
    box.dataset.live = ''
  }).catch(error => {
    if (gone) return
    console.warn('Vora stays a still picture', error)
    stop()
  })
  return stop
}

// The box is 700 × 720. She greets once, then does something small every few seconds; every act ends on her everyday face.
const SIDE = { url: PACKS + 'side/manifest.json', view: { height: 1351, x: 756, y: 677 }, detail: 1 }
const GREETING = [[.55, 'toast'], [.8, 'grin'], [2.13, 'smile'], [2.62, 'lowerCup'], [3.43, 'normal']]
const ACTS = [
  [[0, 'smile'], [3, 'normal']],
  [[0, 'toast'], [.6, 'smile'], [3, 'lowerCup'], [3.7, 'normal']],
  [[0, 'smile'], [.7, 'grin'], [2.3, 'smile'], [3.2, 'normal']],
]
const MOVES = new Set(['toast', 'lowerCup'])
/** Eases off towards `reach`, so a far pointer does not turn her eyes all the way at once. */
const towards = (offset, reach) => Math.max(-1, Math.min(1, offset / (Math.abs(offset) + .35) * 1.35)) * reach

/**
 * The entry stage: she raises her cup, and her eyes follow the pointer.
 * @param {HTMLElement} box Box of her picture.
 * @returns {() => void} Takes her down.
 */
export function mountSide(box) {
  let goal = [0, 0]
  const follow = ({ clientX, clientY }) => {
    const { left, top, width, height } = box.getBoundingClientRect()
    goal = [towards((clientX - left - width * .38) / innerWidth * 2, 7.5), towards((clientY - top - height * .27) / innerHeight * 2, 4)]
  }
  window.addEventListener('pointermove', follow)
  const stop = mount(box, ['side'], () => SIDE, ({ side }) => {
    let act = GREETING, at = 0, cue = 0, turn = 0, rest = 0, look = [0, 0]
    return dt => {
      look = look.map((value, axis) => value + (goal[axis] - value) * (1 - Math.exp(-10 * dt)))
      if (act) {
        at += dt
        for (; cue < act.length && at >= act[cue][0]; cue++) side[MOVES.has(act[cue][1]) ? 'move' : 'face'](act[cue][1])
        if (cue === act.length) { act = null; rest = 5 + Math.random() * 4 }
      } else if ((rest -= dt) <= 0) { act = ACTS[turn++ % ACTS.length]; at = cue = 0 }
      side.draw(dt, look)
    }
  })
  return () => { window.removeEventListener('pointermove', follow); stop() }
}

const CLIPS = ['type', 'doze', 'chin']
// Seconds into the clip: her eyes begin to close, and she starts awake.
const NAPS = { doze: [1.4, 6.86], chin: [1.7, 7.06] }
const QUIET = 12

/**
 * A new conversation: she types, and after a quiet while she dozes off, in two ways by turns.
 * @param {HTMLElement} box Box of her picture.
 * @returns {{ wake: () => void, stop: () => void }} `wake` for anything the user types; `stop` takes her down.
 */
export function mountDesk(box) {
  let quiet = 0, called = false
  const stop = mount(box, CLIPS, clip => ({ url: PACKS + `desk/${clip}.json`, view: { height: 2206, x: 876, y: 1233 }, detail: .5 }), (players, canvases) => {
    let clip = 'type', naps = 0, rate = 1
    const show = next => {
      // Typing and dozing begin in the same pose; only the hand at her cheek needs a dissolve.
      const soft = next === 'chin' || clip === 'chin'
      players[next].restart()
      players[next].draw(0)
      for (const each of CLIPS) {
        canvases[each].style.transition = soft ? `opacity .32s ${each === next ? '0s' : '.12s'}` : 'none'
        canvases[each].style.opacity = each === next ? 1 : 0
      }
      clip = next
      rate = 1
    }
    show('type')
    return dt => {
      quiet += dt
      const player = players[clip], nap = NAPS[clip], time = player.time()
      if (called && nap && time > nap[0] && time < nap[1]) rate = Math.max(1, (nap[1] - time) / .28)
      called = false
      if (nap && time >= nap[1]) rate = 1
      if (time >= player.duration) show(clip === 'type' && quiet > QUIET ? ['doze', 'chin'][naps++ % 2] : 'type')
      players[clip].draw(dt * rate)
    }
  })
  return { wake: () => { quiet = 0; called = true }, stop }
}
