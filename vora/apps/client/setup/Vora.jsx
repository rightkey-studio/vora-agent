/** Q 版 Vora beside her words: she talks while they are written, then shows how things stand. */
import React, { useEffect, useRef, useState } from 'react'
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

/** @param {object} props `talking` while her words are written, then `moods` in turn. Every answer and every engine that starts to work (`nod`) pleases her once. On each `page` she wears something else; `season` decides what is on her head. */
export function Vora({ talking, moods, nod, page, season, label }) {
  const canvas = useRef(null), pleased = useRef(nod)
  const [figure, setFigure] = useState(null)
  const worn = useRef({ page, outfit: another() })
  if (worn.current.page !== page) worn.current = { page, outfit: another(worn.current.outfit) }
  const { outfit } = worn.current
  const [plain, setPlain] = useState(false)
  useEffect(() => {
    let own = null, live = true
    read('hats.json').then(response => response.json()).then(async hats => {
      if (!live) return
      own = createSmoothFigure({ canvas: canvas.current, load: async file => (await read(file)).blob(), hats, clips: CLIPS })
      if (!own) return setPlain(true)
      setFigure(own)
    }).catch(error => { console.error('[setup] figure:', error); if (live) setPlain(true) })
    return () => { live = false; own?.dispose() }
  }, [])
  useEffect(() => {
    if (!figure) return
    let live = true
    const hat = catalog.accessories.find(row => row.season === season)?.id ?? null
    figure.dress(outfit, hat).then(() => { if (canvas.current) canvas.current.dataset.ready = '' }, error => {
      console.error('[setup] figure:', error)
      // What she has on stays on; only without any clothes there is nothing to draw.
      if (live && canvas.current?.dataset.ready === undefined) setPlain(true)
    })
    return () => { live = false }
  }, [figure, outfit])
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
  // Without WebGL, or with a file missing, she stands still.
  if (plain) return <img className="setup-vora" data-ready="" src={`companion/${outfit}/poster.webp`} alt={label} />
  return <canvas ref={canvas} className="setup-vora" role="img" aria-label={label} />
}
