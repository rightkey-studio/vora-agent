/**
 * The season on a page. Snow falls behind its content and comes to rest: every flake lands on the composer, a card or the foot
 * of the page, throws up a grain or two and adds to the drift there, and the pointer brushes the drift off again. Whether it
 * snows comes from the calendar entry named by `data-season` on the root element, which the appearance settings keep up to date.
 */
import { SEASONS } from './calendar.mjs'

const root = document.documentElement
const still = matchMedia('(prefers-reduced-motion: reduce)')
const FADE = 1200
// One flake for this many square pixels, and never more than MOST.
const ROOM = 15000, MOST = 110
// A drift is a row of heights this far apart. It grows to DEEP at most and thaws by THAW of itself a second, so it settles at a few pixels.
const STEP = 3, DEEP = 9, THAW = .011
const GRAVITY = 320, GRAINS = 160, REACH = 13
const random = (from, to) => from + Math.random() * (to - from)
const clamp = value => Math.min(1, Math.max(0, value))

/**
 * @param {HTMLElement} host The page. It must be a stacking context and the containing block of its absolute children: the
 *   flakes fall under its content, the drifts lie above it, and neither takes the pointer.
 * @param {string} ledges Selector of what snow lies on inside the host. A ledge has rounded corners; one without is passed by.
 * @returns {() => void} Takes everything down.
 */
export function mountSeason(host, ledges) {
  let layers = null, colors, flakes = [], grains = [], drifts = new Map(), width = 0, height = 0, clock = 0, frame = 0, last = 0

  // Near flakes are larger, faster and clearer.
  const flake = y => {
    const near = Math.random() ** 1.8
    return { x: random(-20, width + 20), y, near, size: .8 + near * 1.5, speed: 24 + near * 36, sway: random(4, 12), pace: random(.4, 1), phase: random(0, 6.3) }
  }
  const fit = () => {
    const ratio = Math.min(2, devicePixelRatio)
    width = host.clientWidth
    height = host.clientHeight
    for (const { canvas, pen } of layers) {
      canvas.width = width * ratio
      canvas.height = height * ratio
      pen.scale(ratio, ratio)
    }
    const count = Math.min(MOST, Math.round(width * height / ROOM))
    flakes = flakes.filter(each => each.x <= width + 20).slice(0, count)
    while (flakes.length < count) flakes.push(flake(random(-10, height)))
  }

  /** Follows the ledges, which move and grow while the user types. The foot of the page is one too. */
  const survey = () => {
    const box = host.getBoundingClientRect(), seen = new Set([host])
    const place = (key, left, top, wide, round) => {
      const count = Math.floor(wide / STEP) + 1, old = drifts.get(key)
      if (old?.heights.length === count) return Object.assign(old, { left, top })
      const heights = new Float32Array(count)
      if (old) for (let index = 0; index < count; index++) heights[index] = old.heights[Math.min(index, old.heights.length - 1)]
      // How far the rounded corner drops below the top edge, and how much snow holds on that slope.
      const fall = Float32Array.from(heights, (_, index) => { const x = Math.max(0, round - Math.min(index * STEP, wide - index * STEP)); return round - Math.sqrt(Math.max(0, round * round - x * x)) })
      drifts.set(key, { left, top, heights, fall, holds: Float32Array.from(fall, value => round ? clamp(1 - value / (round * .45)) : 1) })
    }
    for (const ledge of host.querySelectorAll(ledges)) {
      const round = parseFloat(getComputedStyle(ledge).borderTopLeftRadius) || 0, { left, top, width: wide, height: tall } = ledge.getBoundingClientRect()
      if (!round || !tall) continue
      seen.add(ledge)
      place(ledge, left - box.left, top - box.top, wide, round)
    }
    place(host, 0, height, width, 0)
    for (const key of drifts.keys()) if (!seen.has(key)) drifts.delete(key)
  }
  /** The drift under a point that moved down from `before` to `y`, if it came to rest there. */
  const under = (x, before, y) => {
    for (const drift of drifts.values()) {
      const index = Math.round((x - drift.left) / STEP)
      if (index < 0 || index >= drift.heights.length || !drift.holds[index]) continue
      const top = drift.top + drift.fall[index] - drift.heights[index]
      if (before <= top + 2 && y >= top) return { drift, index, top }
    }
  }
  const heap = ({ heights, holds }, index, amount, spread) => {
    const reach = Math.ceil(spread * 2 / STEP)
    for (let at = Math.max(0, index - reach); at <= Math.min(heights.length - 1, index + reach); at++) {
      const off = (at - index) * STEP / spread
      heights[at] = Math.min(DEEP * holds[at], heights[at] + amount * Math.exp(-off * off))
    }
  }
  const throwUp = (x, y, vx, vy, size) => { if (grains.length < GRAINS) grains.push({ x, y, vx, vy, size }) }

  const step = dt => {
    const [{ pen: back }, { pen: front }] = layers
    clock += dt
    survey()
    back.clearRect(0, 0, width, height)
    front.clearRect(0, 0, width, height)
    back.fillStyle = front.fillStyle = colors.snow
    // One wind for all, so they lean the same way at the same time.
    const wind = 9 * Math.sin(clock * .23) + 6 * Math.sin(clock * .61 + 1)
    for (const each of flakes) {
      const before = each.y
      each.y += each.speed * dt
      each.phase += each.pace * dt
      each.x += wind * (.4 + each.near) * dt
      const x = each.x + Math.sin(each.phase) * each.sway, rest = under(x, before, each.y)
      if (rest) {
        // The first snow of a visit builds up faster, so that the page shows soon that it lies.
        const { drift, index, top } = rest, deep = drift.heights[index]
        heap(drift, index, (.5 + each.near * .6) * (deep < 2.5 ? 2 : 1), 13 + each.near * 9)
        for (let count = Math.round(1 + each.near * 2); count > 0; count--) throwUp(x, top - 1, random(-26, 26), random(-46, -22) * (.7 + each.near * .5), random(.5, .9))
      }
      if (rest || each.y > height + 10) Object.assign(each, flake(-10))
      back.globalAlpha = .45 + each.near * .5
      back.beginPath()
      back.arc(x, each.y, each.size, 0, 6.3)
      back.fill()
    }
    grains = grains.filter(each => {
      const before = each.y
      each.vy += GRAVITY * dt
      each.x += each.vx * dt
      each.y += each.vy * dt
      const rest = each.vy > 0 && under(each.x, before, each.y)
      if (rest) heap(rest.drift, rest.index, each.size * .25, 8)
      if (rest || each.y > height) return false
      front.beginPath()
      front.arc(each.x, each.y, each.size, 0, 6.3)
      front.fill()
      return true
    })
    front.fillStyle = colors.drift
    for (const drift of drifts.values()) {
      const { heights, fall, holds, left, top } = drift, end = heights.length - 1
      for (let index = 0; index <= end; index++) heights[index] = Math.min(DEEP * holds[index], heights[index] * (1 - THAW * dt))
      // Snow settles sideways, fast where it stands steep, so that heaps are round and grow together into a blanket.
      for (let index = 0; index < end; index++) {
        const steep = heights[index] - heights[index + 1], slide = steep * Math.min(.25, (.5 + 12 * Math.max(0, Math.abs(steep) - .35)) * dt)
        heights[index] -= slide
        heights[index + 1] += slide
      }
      front.beginPath()
      front.moveTo(left, top + fall[0])
      for (let index = 0; index <= end; index++) front.lineTo(left + index * STEP, top + fall[index] - heights[index])
      for (let index = end; index >= 0; index--) front.lineTo(left + index * STEP, top + fall[index] + (heights[index] > .3 ? .5 : 0))
      front.fill()
    }
  }
  const tick = now => {
    frame = requestAnimationFrame(tick)
    // Behind another window a third of the frames is enough.
    if (!document.hasFocus() && now - last < 45) return
    step(last ? Math.min(.05, (now - last) / 1000) : 0)
    last = now
  }
  const pause = () => { cancelAnimationFrame(frame); frame = last = 0 }
  // A hidden page has no size.
  const sized = new ResizeObserver(() => {
    if (!layers) return
    if (!host.clientHeight) return pause()
    fit()
    if (!frame) tick(performance.now())
  })

  const start = () => {
    layers = [-1, 1].map(level => {
      const canvas = document.createElement('canvas')
      canvas.setAttribute('aria-hidden', 'true')
      canvas.dataset.seasonLayer = level < 0 ? 'fall' : 'drift'
      canvas.style.cssText = `position:absolute;inset:0;z-index:${level};width:100%;height:100%;pointer-events:none`
      host.append(canvas)
      return { canvas, pen: canvas.getContext('2d') }
    })
    layers[0].canvas.animate({ opacity: [0, 1] }, { duration: FADE, easing: 'ease-out' })
    sized.observe(host)
  }
  const stop = quick => {
    if (!layers) return
    const old = layers
    layers = null
    flakes = []
    grains = []
    drifts = new Map()
    sized.disconnect()
    pause()
    for (const { canvas } of old) {
      if (quick) canvas.remove()
      else canvas.animate({ opacity: [1, 0] }, { duration: FADE / 4, fill: 'forwards' }).finished.finally(() => canvas.remove())
    }
  }
  // The theme, the switch, the date and the motion setting all arrive as attributes of the root element.
  const update = () => {
    const calm = root.dataset.motion === 'reduced' || still.matches
    const snows = !calm && SEASONS.some(({ id, fall }) => id === root.dataset.season && fall === 'snow')
    if (!snows) return stop(calm)
    const style = getComputedStyle(host)
    colors = { snow: style.getPropertyValue('--vora-season-snow').trim(), drift: style.getPropertyValue('--vora-season-drift').trim() }
    if (!layers) start()
  }
  /** The pointer takes the snow it passes through along with it. */
  const brush = event => {
    if (!layers) return
    const box = host.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top, push = Math.max(-90, Math.min(90, event.movementX * 9))
    for (const { left, top, heights, fall } of drifts.values()) {
      const middle = Math.round((x - left) / STEP), reach = Math.round(REACH / STEP)
      for (let index = Math.max(0, middle - reach); index <= Math.min(heights.length - 1, middle + reach); index++) {
        const surface = top + fall[index], deep = heights[index]
        if (deep < .4 || y < surface - deep - 5 || y > surface + 7) continue
        heights[index] *= .25
        if (Math.random() < deep * .16) throwUp(left + index * STEP, surface - deep, push * random(.5, 1.2) + random(-14, 14), random(-80, -30), random(.8, 1.5))
      }
    }
  }

  const watch = new MutationObserver(update)
  watch.observe(root, { attributes: true, attributeFilter: ['data-season', 'data-motion', 'data-theme'] })
  still.addEventListener('change', update)
  host.addEventListener('pointermove', brush)
  update()
  return () => {
    watch.disconnect()
    still.removeEventListener('change', update)
    host.removeEventListener('pointermove', brush)
    stop(true)
  }
}
