/**
 * Draws Vora, the small figure, on a canvas: her outfits, what she wears in a season, her clips and the turns of her
 * head. It knows nothing of windows, partners or voices.
 *
 * All clips are loops of the same length on one clock. The first frame of each is the resting pose, and most of them
 * share the body with `idle`, so a clip changes under a short fade without a jump.
 */
import catalog from './catalog.json' with { type: 'json' }
import { Follow } from './follow.mjs'
import { readWear } from './wear.mjs'

const { frame: CELL, turnMs, outfits } = catalog
const FADE_MS = 140
/** Decoded sheets kept at hand. A sheet at the default size on a Retina display takes about 9 MB. */
const KEPT_BYTES = 80 << 20
const DIRECTIONS = { '-1,-1': 'up-left', '0,-1': 'up', '1,-1': 'up-right', '-1,0': 'left', '0,0': 'idle', '1,0': 'right', '-1,1': 'down-left', '0,1': 'down', '1,1': 'down-right' }
const SOLID = 40
const RETRY_MS = 5000
/** Her resting pose as one small picture, there long before a sheet. */
const POSTER = 'poster'

/** Decoded sheets, the one used longest ago dropped first. */
function createSheets(load, onLoad) {
  const kept = new Map()
  const pending = new Set()
  /** Zero until the size of the canvas is known: nothing is read before, it could only be decoded at a wrong size. */
  let height = 0
  const bytes = () => [...kept.values()].reduce((sum, { image }) => sum + image.width * image.height * 4, 0)
  async function fetchSheet(name) {
    if (pending.has(name)) return
    pending.add(name)
    const wanted = height
    try {
      const blob = await load(name)
      // Whole frames of 8 × 13, so that no frame bleeds into the next. What is worn is one small picture.
      const unit = Math.ceil(wanted / 13)
      const image = await createImageBitmap(blob, wanted < CELL.height && name.startsWith('companion/') && !name.includes(POSTER) ? { resizeWidth: unit * 8 * 4, resizeHeight: unit * 13 * 4, resizeQuality: 'high' } : undefined)
      kept.get(name)?.image.close()
      kept.delete(name)
      kept.set(name, { image, height: wanted })
      while (bytes() > KEPT_BYTES && kept.size > 3) {
        const [oldest, { image: old }] = kept.entries().next().value
        old.close()
        kept.delete(oldest)
      }
    } catch (error) {
      console.error('companion: a sheet did not load', name, error)
      setTimeout(() => pending.delete(name), RETRY_MS)
      return
    }
    pending.delete(name)
    onLoad()
  }
  return {
    /** @returns {ImageBitmap | null} The sheet, or null while it is on its way. */
    get(name) {
      if (!height) return null
      const sheet = kept.get(name)
      if (!sheet || sheet.height !== height) void fetchSheet(name)
      if (!sheet) return null
      kept.delete(name)
      kept.set(name, sheet)
      return sheet.image
    },
    size(pixels) { height = Math.min(pixels, CELL.height) },
    clear() {
      for (const { image } of kept.values()) image.close()
      kept.clear()
    },
  }
}

/**
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas Shown at the size of one frame.
 * @param {(file: string) => Promise<Blob>} options.load Reads a file by its address in the app, such as `companion/tee/idle.webp`.
 * @param {Record<string, Record<string, number[][]>>} options.hats `art/hats.json`.
 * @param {(stage: 'poster' | 'ready') => void} [options.onStage] What the canvas shows for the first time: a rough
 *   picture of her while the first sheet is on its way, then herself. A sheet that is there at once skips the first.
 */
export function createFigure({ canvas, load, hats, onStage = () => {} }) {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const before = new OffscreenCanvas(1, 1)
  const next = new OffscreenCanvas(1, 1)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const sheets = createSheets(file => load(file), () => wake())
  let look = { outfit: outfits[0], wear: [], follow: false }
  let season = null
  let follow = createFollow()
  let base = 'idle'
  let once = null
  let pointer = null
  let shown = null
  let stage = null
  let dressed = false
  let fade = null
  let last = 0
  let timer = 0
  let request = 0
  let disposed = false

  const sheetOf = (outfit, name) => sheets.get(`companion/${outfit.id}/${name}.webp`)
  function createFollow() {
    return new Follow({ ms: CELL.ms, blink: look.outfit.blink, turnMs, ready: ({ x, y }) => Boolean(sheetOf(look.outfit, 'turns') && sheetOf(look.outfit, DIRECTIONS[x + ',' + y])) })
  }

  function aim() {
    if (!look.follow || reduced.matches || once || base !== 'idle' || !pointer) return follow.aim(0, 0)
    const { clientWidth: width, clientHeight: height } = canvas
    follow.aim((pointer.x - width / 2) / (width * 1.1), (pointer.y - height * .32) / (height * .5))
  }

  /** The sheet and frame for this moment; null while what she wears is not there yet. */
  function pick() {
    const still = reduced.matches
    const clip = once?.started ? once.clip : base
    if (clip !== 'idle' && (still || follow.settled) && sheetOf(look.outfit, clip)) return { sheet: clip, frame: still ? 0 : follow.frame }
    const { point, between } = follow.sample()
    if (between) return { sheet: 'turns', frame: look.outfit.turns.findIndex(([x, y]) => x === point.x && y === point.y) }
    return { sheet: DIRECTIONS[point.x + ',' + point.y], frame: still ? 0 : follow.frame }
  }

  function enter(next) {
    if (stage === next) return
    stage = next
    onStage(next)
  }

  /** @returns {boolean} Whether the frame was there to be drawn. */
  function compose(target, { sheet, frame }) {
    const poster = sheet === POSTER
    // All are asked for at once, so she does not get her hat after she came.
    const image = sheetOf(look.outfit, sheet)
    const worn = look.wear.map(({ file, places }) => ({ picture: sheets.get(file), places })).filter(({ picture }) => picture)
    if (!image) return false
    const { width, height } = target.canvas
    const cell = poster ? { width: image.width, height: image.height } : { width: image.width / 4, height: image.height / 4 }
    target.clearRect(0, 0, width, height)
    target.imageSmoothingQuality = 'high'
    target.drawImage(image, frame % 4 * cell.width, Math.floor(frame / 4) * cell.height, cell.width, cell.height, 0, 0, width, height)
    for (const { picture, places } of worn) {
      const [x, y, w, h, angle] = places[look.outfit.id][poster ? 'idle' : sheet][frame]
      target.save()
      target.scale(width / CELL.width, height / CELL.height)
      target.translate(x, y)
      target.rotate(angle * Math.PI / 180)
      target.drawImage(picture, -w / 2, -h / 2, w, h)
      target.restore()
    }
    return true
  }

  function draw(now) {
    timer = request = 0
    if (disposed || !canvas.width) return
    const passed = last ? now - last : 0
    last = now
    aim()
    const cycles = Math.floor(follow.clock / follow.cycle)
    if (!reduced.matches) follow.tick(passed)
    if (once) {
      const turned = Math.floor(follow.clock / follow.cycle) > cycles
      if (once.started && (turned || reduced.matches && now > once.until)) once = null
      else if (!once.started && follow.settled && (turned || !once.calm || reduced.matches)) {
        if (!turned) follow.clock = 0
        Object.assign(once, { started: true, until: now + follow.cycle })
      }
    }
    const choice = pick()
    // A clip that is asked for has the head come back to the middle first.
    if (compose(next.getContext('2d'), choice)) {
      const changed = shown && (shown.sheet !== choice.sheet || shown.outfit !== look.outfit || shown.wear !== look.wear)
      const turning = follow.turn || shown && [shown.sheet, choice.sheet].includes('turns')
      if (changed && !turning && !reduced.matches) {
        before.getContext('2d').clearRect(0, 0, before.width, before.height)
        before.getContext('2d').drawImage(canvas, 0, 0)
        fade = now
      }
      shown = { ...choice, outfit: look.outfit, wear: look.wear }
      const mix = fade === null ? 1 : Math.min(1, (now - fade) / FADE_MS)
      if (mix === 1) fade = null
      context.clearRect(0, 0, canvas.width, canvas.height)
      // Added up, two halves of the same pixel are the whole pixel: nothing shines through in the middle of a fade.
      context.globalCompositeOperation = 'lighter'
      if (mix < 1) {
        context.globalAlpha = 1 - mix
        context.drawImage(before, 0, 0)
      }
      context.globalAlpha = mix
      context.drawImage(next, 0, 0)
      context.globalAlpha = 1
      context.globalCompositeOperation = 'source-over'
      enter('ready')
    } else if (!shown && compose(context, { sheet: POSTER, frame: 0 })) enter('poster')
    if (fade !== null || follow.turn) request = requestAnimationFrame(draw)
    else if (!reduced.matches) timer = setTimeout(() => draw(performance.now()), CELL.ms - follow.phase % CELL.ms + 1)
    else if (once) timer = setTimeout(() => draw(performance.now()), 200)
  }
  function wake() {
    if (disposed || request) return
    clearTimeout(timer)
    timer = 0
    request = requestAnimationFrame(draw)
  }

  const resize = () => {
    const ratio = devicePixelRatio || 1
    const [width, height] = [canvas.clientWidth, canvas.clientHeight].map(size => Math.round(size * ratio))
    if (!width || canvas.width === width && canvas.height === height) return
    for (const target of [canvas, before, next]) Object.assign(target, { width, height })
    fade = null
    sheets.size(height)
    wake()
  }
  const observer = new ResizeObserver(resize)
  reduced.addEventListener('change', wake)

  return {
    /** @param {{ outfit: string, season: string | null, follow: boolean }} wanted She wears what the season has for her. An unknown outfit is the first one. */
    dress({ outfit, season: wanted, follow: follows }) {
      const chosen = outfits.find(row => row.id === outfit) ?? outfits[0]
      const changed = chosen !== look.outfit
      look = { ...look, outfit: chosen, follow: follows && Boolean(chosen.turns) }
      if (wanted !== season) {
        season = wanted
        readWear(wanted, load, hats).then(wear => {
          if (disposed || season !== wanted) return
          look = { ...look, wear }
          wake()
        }, error => {
          // The next look asks again.
          if (season === wanted) season = null
          console.error('companion: what she wears did not load', wanted, error)
        })
      }
      if (changed) {
        const { clock } = follow
        follow = createFollow()
        follow.clock = clock
      }
      if (!dressed) {
        dressed = true
        observer.observe(canvas)
        addEventListener('resize', resize)
      }
      // The page may just have given the canvas its size: measured now, the first sheet is decoded for it.
      resize()
      wake()
    },
    /** The clip she goes on with until told another one. */
    play(clip) {
      if (base === clip) return
      base = clip
      wake()
    },
    /** One round of a clip, at once or, with `calm`, when the round under way is over. */
    once(clip, { calm = false } = {}) {
      sheetOf(look.outfit, clip)
      once = { clip, calm, started: false, until: 0 }
      wake()
    },
    /** @param {{ x: number, y: number } | null} at Where the pointer is, in the pixels of the canvas' own box. */
    look(at) { pointer = at },
    /** @returns {boolean} Whether a point of the canvas' own box lies on her. */
    contains({ x, y }) {
      if (x < 0 || y < 0 || x >= canvas.clientWidth || y >= canvas.clientHeight || !canvas.width) return false
      const scale = canvas.width / canvas.clientWidth
      return context.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data[3] > SOLID
    },
    dispose() {
      disposed = true
      clearTimeout(timer)
      cancelAnimationFrame(request)
      observer.disconnect()
      removeEventListener('resize', resize)
      reduced.removeEventListener('change', wake)
      sheets.clear()
    },
  }
}
