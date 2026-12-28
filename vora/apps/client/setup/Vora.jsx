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

/** @param {object} props `talking` while her words are written, then `moods` in turn. Every engine that starts to work (`nod`) pleases her once. `season` decides what she wears on her head. */
export function Vora({ talking, moods, nod, season, label }) {
  const canvas = useRef(null), pleased = useRef(nod)
  const [figure, setFigure] = useState(null)
  const [outfit] = useState(() => catalog.outfits[Math.floor(Math.random() * catalog.outfits.length)].id)
  const [plain, setPlain] = useState(false)
  useEffect(() => {
    let own = null, live = true
    const give = error => { console.error('[setup] figure:', error); if (live) setPlain(true) }
    const hat = catalog.accessories.find(row => row.season === season)?.id ?? null
    read('hats.json').then(response => response.json()).then(async hats => {
      if (!live) return
      own = createSmoothFigure({ canvas: canvas.current, load: async file => (await read(file)).blob(), hats, clips: CLIPS })
      if (!own) return setPlain(true)
      setFigure(own)
      await own.dress(outfit, hat)
      if (live) canvas.current.dataset.ready = ''
    }).catch(give)
    return () => { live = false; own?.dispose() }
  }, [])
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
