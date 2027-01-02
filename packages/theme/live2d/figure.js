/**
 * Vora in motion: the side view of the entry stage and the five desk loops of a new conversation. Each `mount` adds canvases to a box
 * that already shows her first frame as a picture, and marks the box `data-live` once the first of them draws the same frame. The
 * picture stays when the system or Vora's own setting asks for less motion, WebGL is missing or a pack does not load. A click on her
 * while she is live starts her next act.
 */
import { dress } from '../season/dress.mjs'
import { createPlayer } from './player.js'

const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches
const PACKS = 'live2d/', SEASONS = 'seasons/'

/**
 * @param {HTMLElement} box Holds the picture; its size is the canvases' size.
 * @param {string[]} clips Clip names. The first one goes live as soon as it is ready; the others follow one by one.
 * @param {(clip: string) => object | Promise<object>} options Player options of a clip.
 * @param {(players: object, canvases: object) => { frame: (dt: number) => void, next: () => void }} start Called with the first clip ready;
 *   returns the work of one frame and of a click. `players` gains the others as they load.
 * @returns {() => void} Removes the canvases and frees their memory.
 */
function mount(box, clips, options, start) {
  if (calm()) return () => {}
  const canvases = Object.fromEntries(clips.map(clip => [clip, document.createElement('canvas')])), players = {}
  let gone = false, frame = 0, last = 0, act
  const tick = now => {
    if (calm()) return stop()
    frame = requestAnimationFrame(tick)
    // Behind another window a third of the frames is enough.
    if (!document.hasFocus() && now - last < 45) return
    act.frame(last ? Math.min(.05, (now - last) / 1000) : 0)
    last = now
  }
  let poked = -PULL
  const poke = ({ timeStamp }) => {
    // One change at a time; the second click of a double click falls away with it.
    if (!act || timeStamp - poked < PULL) return
    poked = timeStamp
    act.next()
  }
  // The text field keeps its focus.
  const hold = event => event.preventDefault()
  const pause = () => { cancelAnimationFrame(frame); frame = last = 0 }
  // A hidden page and a window too low for her leave the box without a size; she rests until it is back.
  const sized = new ResizeObserver(() => {
    if (!box.clientHeight) return pause()
    for (const player of Object.values(players)) player.fit()
    frame ||= requestAnimationFrame(tick)
  })
  const stop = () => {
    if (gone) return
    gone = true
    pause()
    sized.disconnect()
    box.removeEventListener('mousedown', hold)
    box.removeEventListener('click', poke)
    delete box.dataset.live
    for (const clip of clips) players[clip]?.destroy()
    for (const canvas of box.querySelectorAll('canvas')) canvas.remove()
  }
  for (const clip of clips) {
    canvases[clip].setAttribute('aria-hidden', 'true')
    canvases[clip].addEventListener('webglcontextlost', stop)
    box.append(canvases[clip])
  }
  box.addEventListener('mousedown', hold)
  box.addEventListener('click', poke)
  void (async () => {
    for (const clip of clips) {
      const player = await createPlayer(canvases[clip], await options(clip))
      if (gone) return player.destroy()
      players[clip] = player
      player.fit()
      if (act) continue
      act = start(players, canvases)
      sized.observe(box)
      box.dataset.live = ''
    }
  })().catch(error => {
    if (gone) return
    console.warn('Vora stays a still picture', error)
    stop()
  })
  return stop
}

const PULL = 640
/**
 * A change of scene: her picture goes out of focus, is exchanged while no pose can be made out, and comes back sharp.
 * Nothing of the old pose is moved into the new one, so it works from any moment to any other.
 * @param {HTMLElement} box Her box.
 * @param {HTMLCanvasElement} canvas The canvas on show.
 * @param {object} player Its player.
 * @param {() => HTMLCanvasElement} swap Puts the new scene on show and returns its canvas.
 */
function pull(box, canvas, player, swap) {
  // WebGL keeps no picture after the frame, so it is drawn once more to be copied.
  player.draw(0)
  const old = document.createElement('canvas'), time = { duration: PULL, easing: 'linear' }
  old.width = canvas.width
  old.height = canvas.height
  old.className = canvas.className
  old.setAttribute('aria-hidden', 'true')
  old.getContext('2d').drawImage(canvas, 0, 0)
  const next = swap()
  box.append(old)
  for (const layer of [box.querySelector('img'), next, old]) layer?.animate({ filter: ['blur(0)', 'blur(9px)', 'blur(9px)', 'blur(0)'], offset: [0, .36, .52, 1], easing: ['ease-in', 'linear', 'ease-out'] }, time)
  next.animate({ opacity: [0, 0, 1, 1], offset: [0, .26, .5, 1] }, time)
  old.animate({ opacity: [1, 1, 0, 0], offset: [0, .34, .6, 1] }, time).onfinish = () => old.remove()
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
  const stop = mount(box, ['side'], () => SIDE, ({ side }, canvases) => {
    let act = GREETING, at = 0, cue = 0, turn = 0, rest = 0, look = [0, 0]
    const begin = () => { act = ACTS[turn++ % ACTS.length]; at = cue = 0 }
    const frame = dt => {
      look = look.map((value, axis) => value + (goal[axis] - value) * (1 - Math.exp(-10 * dt)))
      if (act) {
        at += dt
        for (; cue < act.length && at >= act[cue][0]; cue++) side[MOVES.has(act[cue][1]) ? 'move' : 'face'](act[cue][1])
        if (cue === act.length) { act = null; rest = 5 + Math.random() * 4 }
      } else if ((rest -= dt) <= 0) begin()
      side.draw(dt, look)
    }
    return { frame, next: () => pull(box, canvases.side, side, () => { side.restart(); begin(); side.draw(0, look); return canvases.side }) }
  })
  return () => { window.removeEventListener('pointermove', follow); stop() }
}

const CLIPS = ['type', 'peer', 'push', 'doze', 'chin']
// Between two spells of typing she leans in to read or pushes up her glasses; after a quiet while she also dozes off, in two ways.
const BUSY = ['peer', 'push'], IDLE = ['peer', 'doze', 'push', 'chin']
// Seconds into the clip: her eyes begin to close, and she starts awake.
const NAPS = { doze: [1.4, 6.86], chin: [1.7, 7.06] }
const QUIET = 12
// What clicks go through, the plainest first, each with the second at which the picture is sharp again and she is in the middle of it.
const CLICKS = [['push', 3.6], ['chin', 1.1], ['peer', 3.9], ['doze', 3.2]]
// The part of the drawing her box shows. In a season she sits in her whole room.
const DESK = { height: 2206, x: 876, y: 1233 }, ROOM = { height: 2336, x: 876, y: 1168 }

/**
 * A new conversation: she types, with one of her other loops after each spell of typing.
 * @param {HTMLElement} box Box of her picture.
 * @param {string} [outfit] The season her desk is decorated for and the time of day, such as `christmas/night`; everyday without it.
 * @returns {{ wake: () => void, stop: () => void }} `wake` for anything the user types; `stop` takes her down.
 */
export function mountDesk(box, outfit) {
  let quiet = 0, called = false
  const [season, look] = outfit?.split('/') ?? []
  const options = async clip => {
    const url = `${PACKS}desk/${clip}.json`
    if (!outfit) return { url, view: DESK, detail: .5 }
    const home = new URL(`${SEASONS}${season}/desk/`, location.href), response = await fetch(new URL(clip + '.json', home))
    if (!response.ok) throw new Error(`${season}/${clip}: ${response.status}`)
    const change = await response.json()
    return { url, view: ROOM, detail: .5, dress: (manifest, keyforms) => dress(manifest, keyforms, change, look, file => new URL(file, home).href) }
  }
  const stop = mount(box, CLIPS, options, (players, canvases) => {
    let clip = 'type', turn = 0, click = 0
    const show = (next, from = 0) => {
      players[next].restart()
      players[next].draw(from)
      for (const each of CLIPS) canvases[each].style.opacity = each === next ? 1 : 0
      clip = next
      return canvases[next]
    }
    const change = (next, from) => pull(box, canvases[clip], players[clip], () => show(next, from))
    show('type')
    const frame = dt => {
      quiet += dt
      const player = players[clip], nap = NAPS[clip], time = player.time()
      const woken = called && nap && time > nap[0] && time < nap[1]
      called = false
      if (woken) change('type')
      else if (time >= player.duration) {
        const acts = quiet > QUIET ? IDLE : BUSY, act = clip === 'type' ? acts[turn++ % acts.length] : 'type', next = players[act] ? act : 'type'
        // The loops begin and end in the pose of typing, so one runs into the next; only the hand at her cheek is a change of scene.
        if (next === 'chin' || clip === 'chin') change(next)
        else show(next)
      }
      players[clip].draw(dt)
    }
    const next = () => {
      const at = CLICKS.map((_, index) => (click + index) % CLICKS.length).find(index => CLICKS[index][0] !== clip && players[CLICKS[index][0]])
      if (at === undefined) return
      click = at + 1
      quiet = 0
      change(CLICKS[at][0], CLICKS[at][1] - PULL / 1000 * .8)
    }
    return { frame, next }
  })
  return { wake: () => { quiet = 0; called = true }, stop }
}
