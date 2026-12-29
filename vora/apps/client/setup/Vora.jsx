/** Q 版 Vora beside her words: she talks while they are written, then shows how things stand. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import catalog from '../../../packages/companion/catalog.json' with { type: 'json' }
import { createSmoothFigure } from '../../../packages/companion/smooth.mjs'
import { still } from '../../../packages/ui/motion.mjs'

const CLIPS = ['talk', 'smile', 'question', 'acknowledge', 'happy']
const LOOP = catalog.frame.ms * 16
const read = async file => {
  const response = await fetch('companion/' + file)
  if (!response.ok) throw new Error('companion: ' + file)
  return response
}

const another = than => {
  const others = catalog.outfits.filter(({ id }) => id !== than)
  return others[Math.floor(Math.random() * others.length)].id
}

/** The widest she stands on any page (setup.css). */
const WIDTH = 350
/** How long she is kept after a page has let go of her. The tour follows the first-run pages within that. */
const KEEP = 10_000
let one = null

/**
 * There is one of her: a second would have to be set up and dressed from the start, which stops the page for a moment,
 * just when the first-run pages give way to the app.
 */
function borrow(host) {
  if (!one) {
    const canvas = document.createElement('canvas')
    one = { canvas, outfit: another(), figure: read('hats.json').then(response => response.json()).then(hats =>
      createSmoothFigure({ canvas, load: async file => (await read(file)).blob(), hats, clips: CLIPS, width: WIDTH })) }
  }
  clearTimeout(one.timer)
  one.host = host
  host.append(one.canvas)
  return one
}
function giveBack(her, host) {
  if (her.host !== host) return
  her.timer = setTimeout(() => {
    if (one === her) one = null
    her.figure.then(figure => figure?.dispose(), () => { /* Said when it was borrowed. */ })
  }, KEEP)
}

/** @param {object} props `talking` while her words are written, then `moods` in turn. Every answer and every engine that starts to work (`nod`) pleases her once. On each new `page` she wears something else; without pages she keeps on what she has; `season` decides what is on her head. While she is `paused` she holds what she does. */
export function Vora({ talking, paused = false, moods, nod, page, season, label, onReady }) {
  const host = useRef(null), her = useRef(null), pleased = useRef(nod), stood = useRef(page)
  const [figure, setFigure] = useState(null), [dressed, setDressed] = useState(false), [plain, setPlain] = useState(null)
  useLayoutEffect(() => {
    let live = true
    const place = host.current, own = her.current = borrow(place)
    own.figure.then(got => { if (live) got ? setFigure(got) : setPlain(own.outfit) }, error => { console.error('[setup] figure:', error); if (live) setPlain(own.outfit) })
    return () => { live = false; giveBack(own, place) }
  }, [])
  useEffect(() => {
    if (!figure) return
    let live = true
    const hat = catalog.accessories.find(row => row.season === season)?.id ?? null, turned = stood.current !== page
    stood.current = page
    const own = her.current
    if (turned) own.outfit = own.next ?? another(own.outfit)
    const { outfit } = own
    figure.dress(outfit, hat).then(() => {
      if (!live) return
      setDressed(true)
      if (page === undefined) return
      // What she wears on the next page is there when it turns: she begins every page talking.
      own.next = another(outfit)
      return figure.prepare(own.next, 'talk')
    }).catch(error => {
      console.error('[setup] figure:', error)
      // What she has on stays on; only without any clothes there is nothing to draw.
      if (live) setDressed(old => { if (!old) setPlain(outfit); return old })
    })
    return () => { live = false }
  }, [figure, page])
  useEffect(() => {
    if (!figure) return
    figure.rest(still())
    if (talking) return figure.play('talk')
    // A mood lasts two loops, the smile after it a little longer.
    const list = [moods[0], 'smile', moods[1], 'smile'].flatMap((clip, at) => Array(at % 2 ? 3 : 2).fill(clip))
    let at = 0
    if (pleased.current < nod) list.unshift('happy', 'smile')
    pleased.current = nod
    figure.play(list[0])
    if (still()) return
    const beat = setInterval(() => { at = (at + 1) % list.length; figure.play(list[at]) }, LOOP)
    return () => clearInterval(beat)
  }, [figure, talking, moods, nod])
  useEffect(() => { figure?.pause(paused) }, [figure, paused])
  const ready = Boolean(dressed || plain)
  useEffect(() => { if (ready) onReady?.() }, [ready])
  // Without WebGL, or with a file missing, she stands still.
  return <span ref={host} className="setup-vora" role="img" aria-label={label} data-ready={ready ? '' : undefined}>{plain && <img src={`companion/${plain}/poster.webp`} alt="" />}</span>
}
