/**
 * How messages move in a talk (DESIGN.md §8.1). A sent message leaves the composer as a bubble: its right edge stays, its left edge draws
 * in to the words, it rises past its place and falls back. Every other row gives way at the same time. A partner's "typing" bubble grows
 * into what it says.
 */
import { useCallback, useLayoutEffect, useRef } from 'react'
import { still } from '../../../packages/ui/motion.mjs'

const MOTION = { collect: 200, rise: 640, frequency: 12, damping: .73, press: 520, dip: .945, give: 240, grow: 300, enter: 220, apart: 90, spread: 450, fade: 150 }
const COLLECT = 'cubic-bezier(.4,0,.2,1)', GIVE = 'cubic-bezier(.25,1,.5,1)'
// Near enough to the end to be reading it.
const NEAR_END = 80
// How far a bubble already stands out of the composer when the field empties: it is seen at once and covers nothing.
const SHOWS = 14

/** The step response of a spring as a CSS easing over `rise` ms. */
const SPRING = (() => {
  const { rise, frequency, damping } = MOTION, turn = frequency * Math.sqrt(1 - damping ** 2)
  const at = seconds => 1 - Math.exp(-damping * frequency * seconds) * (Math.cos(turn * seconds) + damping * frequency / turn * Math.sin(turn * seconds))
  return `linear(${Array.from({ length: 41 }, (_, step) => step === 40 ? 1 : at(step / 40 * rise / 1000).toFixed(4)).join(',')})`
})()

const bubbleOf = row => row.querySelector('.pc-user,.gc-bubble')

/** How far down a row stands from its place while it moves. */
const offsetOf = row => parseFloat(getComputedStyle(row).getPropertyValue('translate').split(' ')[1]) || 0

/**
 * The bubble leaves the composer, whose sides are `field` and whose place in the page starts at `edge`. The page is drawn anew in the
 * same moment, so all of it moves by transforms alone, which the compositor carries on with meanwhile.
 */
function launch(row, field, edge) {
  const bubble = bubbleOf(row), box = bubble.getBoundingClientRect()
  const extra = Math.max(0, box.left - field.left), words = [...bubble.children]
  // Two of the full width, one in the other: the inner slides to the right and the outer cuts it off, so both ends stay round.
  const fill = document.createElement('span'), color = document.createElement('i')
  fill.className = 'pt-fill'
  fill.style.width = box.width + extra + 'px'
  fill.append(color)
  bubble.dataset.flying = ''
  bubble.append(fill)
  color.animate([{ translate: '0 0' }, { translate: extra + 'px 0' }], { duration: MOTION.collect, easing: COLLECT, fill: 'forwards' })
  for (const node of words) node.animate([{ translate: `${-extra}px 0` }, { translate: '0 0' }], { duration: MOTION.collect, easing: COLLECT })
  bubble.animate([{ scale: 1, easing: COLLECT }, { scale: MOTION.dip, offset: MOTION.collect / MOTION.press, easing: 'cubic-bezier(.3,0,.3,1)' }, { scale: 1 }], MOTION.press)
  const land = () => { fill.remove(); delete bubble.dataset.flying }
  bubble.animate([{ translate: `0 ${edge - SHOWS - box.top}px` }, { translate: '0 0' }], { duration: MOTION.rise, easing: SPRING }).finished.then(land, land)
  row.querySelector('.gc-under')?.animate([{ opacity: 0 }, { opacity: 0, offset: .6 }, {}], 500)
}

/**
 * Keeps the newest words in sight, or what the user went back to where it is, and moves rows from where they were.
 * @param {{ view: object, list: object, dock: object }} refs `view` scrolls, `list` holds the rows (`data-key`, and `data-typing` while
 *   somebody writes there), `dock` lies over its lower end and holds the composer.
 * @param {object} talk
 * @param {object[]} talk.rows Looked at again only when they change.
 * @param {{ current: string | null }} talk.sent The key of the message that was just sent. It shows, wherever the user was.
 * @param {string} talk.chat Another conversation is there at once, without motion.
 * @param {boolean} talk.ready Whether the talk was read and is being followed. What a reading brings, the first or one after a break, was
 *   said before: it is there at once, and only what comes afterwards moves.
 * @param {boolean} talk.visible
 * @param {boolean} talk.returned Whether what a cleared screen hid has just come back.
 * @returns {() => void} Lets go of the newest words, for whoever goes elsewhere in the talk.
 */
export function useTalkMotion({ view, list, dock }, { rows, sent, chat, ready, visible, returned }) {
  const before = useRef({ rows: new Map(), top: 0, pinned: true, chat: null, ready: false })
  const now = useRef()
  now.current = {
    read() {
      const places = new Map()
      for (const row of list.current.children) {
        if (!row.dataset.key) continue
        const bubble = bubbleOf(row)
        places.set(row.dataset.key, { y: row.offsetTop, end: row.offsetTop + row.offsetHeight, width: bubble?.offsetWidth, height: bubble?.offsetHeight, typing: 'typing' in row.dataset })
      }
      before.current = { ...before.current, rows: places, top: view.current.scrollTop }
    },
    settle() { view.current.style.setProperty('--dock', dock.current.offsetHeight + 'px') },
    end() { view.current.scrollTop = view.current.scrollHeight },
  }
  useLayoutEffect(() => {
    if (!visible) {
      before.current.chat = null
      return
    }
    // A talk in which nothing was said yet has no list, and its first message moves like any other.
    if (!list.current) {
      before.current = { rows: new Map(), top: 0, pinned: true, chat, last: chat, ready }
      return
    }
    const { read, settle, end } = now.current
    const old = before.current, own = sent.current, followed = old.ready && ready
    old.ready = ready
    sent.current = null
    settle()
    if (old.chat !== chat) {
      // Back from another page it is where it was left.
      if (old.last !== chat) before.current.pinned = true
      before.current.chat = before.current.last = chat
      if (before.current.pinned) end()
      return read()
    }
    if (own) before.current.pinned = true
    if (before.current.pinned) end()
    else {
      // What the user reads stays where it is, whatever comes above it.
      const held = [...list.current.children].find(row => old.rows.get(row.dataset.key)?.end > view.current.scrollTop)
      if (held) view.current.scrollTop += held.offsetTop - old.rows.get(held.dataset.key).y
    }
    const { rows: was, top } = old
    read()
    if (!followed) return
    const { rows: places, top: scrolled } = before.current, calm = still()
    let known = was.size === 0 && !returned, late = 0
    const entering = []
    for (const row of list.current.children) {
      const { key } = row.dataset, last = was.get(key), next = places.get(key)
      if (!next) continue
      if (!last) {
        // Earlier messages are read, not said.
        if (!known || 'flown' in row.dataset) continue
        if (calm) row.animate([{ opacity: 0 }, {}], MOTION.fade)
        else if (key === own && bubbleOf(row)) launch(row, dock.current.querySelector('.pc-composer').getBoundingClientRect(), dock.current.getBoundingClientRect().top)
        else entering.push([row, late++])
        continue
      }
      known = true
      const bubble = bubbleOf(row)
      const grew = bubble && last.width && (last.width !== next.width || last.height !== next.height)
      // From far away it comes one screen at most.
      const far = view.current.clientHeight, moved = Math.max(-far, Math.min(far, last.y - top - (next.y - scrolled)))
      const seen = last.end > top && last.y < top + far || next.end > scrolled && next.y < scrolled + far
      // It sets out from where it is seen, so a second change on the way does not make it jump. An animation added to the
      // running one would do the same, but waits for the page whenever that is busy.
      if (!calm && seen && Math.abs(moved) > .5) row.animate([{ translate: `0 ${moved + offsetOf(row)}px` }, { translate: '0 0' }], { duration: grew ? MOTION.grow : MOTION.give, easing: GIVE })
      if (!last.typing || next.typing || !bubble) continue
      late++
      for (const node of bubble.children) node.animate([{ opacity: 0 }, {}], { duration: calm ? MOTION.fade : MOTION.collect, easing: 'ease-out' })
      if (!calm) {
        const radius = getComputedStyle(bubble).borderRadius
        bubble.animate([{ clipPath: `inset(0 ${Math.max(0, next.width - last.width)}px ${Math.max(0, next.height - last.height)}px 0 round ${radius})` }, { clipPath: `inset(0 0 0 0 round ${radius})` }], { duration: MOTION.grow, easing: GIVE })
      }
    }
    // A row is unseen until its turn, so many that come together come closer after one another.
    const apart = Math.min(MOTION.apart, MOTION.spread / late)
    for (const [row, turn] of entering) row.animate([{ opacity: 0, translate: '0 16px' }, { opacity: 1, translate: '0 0' }], { duration: MOTION.enter, easing: GIVE, delay: turn * apart, fill: 'backwards' })
  }, [rows, chat, ready, visible])
  const there = Boolean(rows.length)
  useLayoutEffect(() => {
    const node = view.current
    if (!node || !list.current) return
    const onScroll = () => {
      if (!node.clientHeight) return
      before.current.top = node.scrollTop
      before.current.pinned = node.scrollHeight - node.scrollTop - node.clientHeight < NEAR_END
    }
    // A window or composer of another size, or a picture that takes its place late, moves everything at once; only messages glide.
    const watch = new ResizeObserver(() => {
      if (!node.clientHeight || !list.current || !dock.current) return
      now.current.settle()
      if (before.current.pinned) now.current.end()
      now.current.read()
    })
    node.addEventListener('scroll', onScroll, { passive: true })
    for (const part of [node, list.current, dock.current]) watch.observe(part)
    return () => { node.removeEventListener('scroll', onScroll); watch.disconnect() }
  }, [chat, there])
  return useCallback(() => { before.current.pinned = false }, [])
}
