// The map's canvas: frame loop, switching views, pointer and wheel input, the hover card and the island names.
// The page owns data, filters and selection and pushes them in; the stage reports clicks back through `onSelect`.
import { A, H, W, calm, clearTones, glide, installed, reset, tone } from './core.js'
import hex from './views/hex.js'
import mind from './views/mind.js'

export const VIEWS = [hex, mind]
const summary = (s) => s.note || s.description || '还没有说明'

// Canvas colours come from the theme: a probe element resolves each --skm-* value, a 1x1 canvas turns any CSS colour into rgba.
const COLORS = { ink: '--skm-t1', ink2: '--skm-t2', ink3: '--skm-t3', mark: '--skm-warn', plate: '--skm-surface', onInk: '--skm-on-primary', shelf1: '--skm-shelf1', shelf2: '--skm-shelf2' }
function readColors(probe) {
  const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const out = {}
  for (const [key, name] of Object.entries(COLORS)) {
    probe.style.color = `var(${name})`
    pixel.clearRect(0, 0, 1, 1); pixel.fillStyle = getComputedStyle(probe).color; pixel.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data
    out[key] = `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`
    if (key === 'ink') out.night = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5
  }
  return out
}

/**
 * @param {{ box: HTMLElement, map: HTMLCanvasElement, fly: HTMLCanvasElement, names: HTMLElement, peek: HTMLElement, probe: HTMLElement }} els
 * @param {{ onSelect(ids: string[], options: { focus: boolean }): void, onIsland(name: string): void }} hooks
 */
export function mountStage(els, hooks) {
  reset()
  const { box, map: cv, fly: overlay, names, peek, probe } = els
  const g = cv.getContext('2d')
  A.g = g
  let raf = 0, last = 0, flight = null, disposed = false
  let mouse = [0, 0], over = false
  const touches = new Map()
  let drag = null

  const wake = () => { if (!raf && !disposed) raf = requestAnimationFrame(frame) }
  A.wake = wake

  function colors() {
    const { night, ...C } = readColors(probe)
    A.C = C; A.night = night; clearTones(); A.themed = true
  }
  function size() {
    const r = box.getBoundingClientRect()
    A.box = { w: Math.max(1, r.width), h: Math.max(1, r.height) }
    A.dpr = Math.min(devicePixelRatio || 1, 2)
    for (const c of [cv, overlay]) { c.width = A.box.w * A.dpr; c.height = A.box.h * A.dpr }
  }

  function frame(now) {
    raf = 0
    if (!A.data || !A.view || disposed) return
    A.dt = Math.min(50, now - (last || now)) || 16; last = now; A.now = now; A.busy = false
    for (const s of A.data.skills) {
      const st = A.st.get(s.id)
      glide(st, 'lit', installed(s) ? 1 : 0, 160); glide(st, 'dim', A.visible(s) ? 1 : 0, 90)
      glide(st, 'lift', s.id === A.hover?.id || A.picked.includes(s.id) ? 1 : 0, 70)
    }
    A.moving = A.busy || A.themed; A.themed = false
    g.setTransform(A.dpr, 0, 0, A.dpr, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W(), H())
    A.view.draw()
    placeNames(); fly(now); placePeek()
    if (A.busy) return wake()
    last = 0
    if (over && !touches.size) setHover(A.view.hit(...mouse)) // What is under a still pointer may have changed once the map settles.
  }

  // Switching views: every skill flies from its old place to its new one, so people can follow where it went.
  function fly(now) {
    if (!flight) return
    const o = overlay.getContext('2d'); o.setTransform(A.dpr, 0, 0, A.dpr, 0, 0); o.clearRect(0, 0, W(), H())
    const t = (now - flight.t) / 620
    cv.style.opacity = Math.max(0, Math.min(1, (t - 0.45) / 0.5))
    if (t >= 1.15) { flight = null; cv.style.opacity = ''; return }
    A.busy = true
    for (const d of flight.dots) {
      const p = Math.max(0, Math.min(1, t * 1.15 - d.lag)), e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2, to = A.view.at(d.id) || d.from
      const x = d.from[0] + (to[0] - d.from[0]) * e, y = d.from[1] + (to[1] - d.from[1]) * e
      if (x < -20 || y < -20 || x > W() + 20 || y > H() + 20) continue
      o.globalAlpha = Math.min(1, t * 8) * Math.max(0, 1 - Math.max(0, t - 0.75) / 0.4) * d.a; o.fillStyle = d.color; o.beginPath(); o.arc(x, y, d.r, 0, 7); o.fill()
    }
  }

  // Island names are buttons over the canvas: they take focus and select the island's visible skills.
  function renderNames() {
    names.replaceChildren()
    names.hidden = A.view?.id !== 'hex'
    if (names.hidden) return
    for (const island of hex.islands) {
      const n = A.data.skills.filter((s) => s[A.groupKey] === island.name && A.visible(s)).length
      const b = document.createElement('button')
      b.type = 'button'; b.className = 'skm-island'; b.style.opacity = n ? 1 : 0.35
      b.append(island.name, Object.assign(document.createElement('span'), { textContent: String(n) }))
      b.addEventListener('click', () => hooks.onIsland(island.name))
      names.append(b)
    }
  }
  function placeNames() {
    if (A.view.id !== 'hex') return
    hex.islands.forEach((island, i) => {
      const el = names.children[i]; if (!el) return
      const [x, y] = hex.screen(island.x, island.y); el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
    })
  }

  function placePeek() {
    const v = A.hover
    if (!v || v.toggle || v.quiet || (A.picked.length === 1 && A.picked[0] === v.id) || flight) return peek.classList.remove('is-on')
    const p = v.id && A.view.at(v.id), [x, y, r] = p || [...mouse, 8], w = peek.offsetWidth, h = peek.offsetHeight, gap = r + 8
    const left = Math.max(12, Math.min(W() - w - 12, x - w / 2)), top = y - gap - h > A.inset.t ? y - gap - h : Math.min(H() - h - 12, y + gap)
    peek.style.transform = `translate(${left}px, ${top}px)`; peek.classList.add('is-on')
  }
  const same = (a, b) => a === b || (a && b && a.id === b.id && a.toggle === b.toggle && a.title === b.title)
  function setHover(v) {
    if (same(v, A.hover)) return
    A.hover = v; cv.classList.toggle('is-over', !!v)
    if (v?.id) {
      const s = A.byId.get(v.id)
      peek.replaceChildren(Object.assign(document.createElement('b'), { textContent: s.name }), Object.assign(document.createElement('p'), { textContent: summary(s) }))
    } else if (v?.ids) {
      peek.replaceChildren(Object.assign(document.createElement('b'), { textContent: `${v.title}，${v.ids.length} 个` }), Object.assign(document.createElement('p'), { textContent: v.ids.slice(0, 9).join('、') + (v.ids.length > 9 ? ' 等' : '') }))
    }
    wake()
  }

  const point = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  function down(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    cv.setPointerCapture(e.pointerId); touches.set(e.pointerId, point(e))
    const [x, y] = point(e)
    drag = { x, y, moved: touches.size > 1 }
  }
  function move(e) {
    const prev = touches.get(e.pointerId), at = point(e); mouse = at
    if (!A.view) return
    if (!prev) { over = true; setHover(A.view.hit(...at)); if (A.hover) placePeek(); return }
    if (touches.size === 2) {
      const other = [...touches].find(([id]) => id !== e.pointerId)[1]
      A.view.zoom(Math.hypot(at[0] - other[0], at[1] - other[1]) / Math.max(1, Math.hypot(prev[0] - other[0], prev[1] - other[1])), (at[0] + other[0]) / 2, (at[1] + other[1]) / 2); wake()
    } else {
      if (!drag.moved && Math.hypot(at[0] - drag.x, at[1] - drag.y) > 4) { drag.moved = true; cv.classList.add('is-dragging'); setHover(null) }
      if (drag.moved) { A.view.pan(at[0] - prev[0], at[1] - prev[1]); wake() }
    }
    touches.set(e.pointerId, at)
  }
  function release(e) {
    if (!touches.delete(e.pointerId)) return
    cv.classList.remove('is-dragging')
    if (drag.moved) { A.view.release?.(); wake(); return }
    if (e.type !== 'pointerup') return
    const v = A.view.hit(...point(e)), more = e.metaKey || e.ctrlKey || e.shiftKey
    if (!v) { if (!more) hooks.onSelect([], { focus: false }) }
    else if (v.toggle) { A.view.toggle(v.toggle); wake() }
    else if (v.ids) hooks.onSelect(more ? [...new Set([...A.picked, ...v.ids])] : v.ids, { focus: false })
    else if (more) hooks.onSelect(A.picked.includes(v.id) ? A.picked.filter((p) => p !== v.id) : [...A.picked, v.id], { focus: false })
    else { setHover(null); hooks.onSelect([v.id], { focus: true }) }
  }
  const leave = () => { over = false; if (!touches.size) setHover(null) }
  function wheel(e) {
    e.preventDefault()
    if (!A.view) return
    if (e.ctrlKey || e.metaKey) A.view.zoom(Math.exp(-e.deltaY * 0.009), ...point(e)); else A.view.wheel(e.deltaX, e.deltaY)
    wake()
  }
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move)
  cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release); cv.addEventListener('pointerleave', leave)
  for (const el of [cv, names]) el.addEventListener('wheel', wheel, { passive: false })

  // A size change keeps the camera in place; only the first layout and a regrouping refit the map.
  const resized = new ResizeObserver(() => {
    const before = A.box
    size()
    // A rebuild can reorder the islands, and the name buttons are placed by island order.
    if (A.data && A.view && (before.w !== A.box.w || before.h !== A.box.h)) { A.view.build('data'); renderNames() }
    wake()
  })
  resized.observe(box)
  // The theme can change while the page is open, by whatever means it uses: a watcher whose colour follows the ink
  // token transitions for a moment, and its transitionend says the colours changed.
  const watch = Object.assign(document.createElement('span'), { className: 'skm-probe skm-probe-watch' })
  watch.setAttribute('aria-hidden', 'true')
  probe.after(watch)
  const themed = () => { colors(); wake() }
  watch.addEventListener('transitionend', themed)
  colors(); size()

  return {
    setData(next) {
      const first = !A.data
      A.data = next
      A.byId = new Map(next.skills.map((s) => [s.id, s])); clearTones()
      for (const s of next.skills) if (!A.st.has(s.id)) A.st.set(s.id, { lit: 0, dim: 1, lift: 0 })
      for (const id of A.st.keys()) if (!A.byId.has(id)) A.st.delete(id)
      if (A.view) { A.view.build(first ? undefined : 'data'); if (first) A.view.fit(true) }
      renderNames(); wake()
    },
    setVisible(test) {
      A.visible = test
      if (A.view && !A.view.keeps) A.view.build('filter')
      renderNames(); wake()
    },
    setGroup(key) {
      if (A.groupKey === key) return
      A.groupKey = key; clearTones(); A.themed = true
      if (A.data && A.view) { A.view.build('group'); A.view.fit() }
      renderNames(); wake()
    },
    setPicked(ids) { A.picked = ids; wake() },
    setInsets(inset) { A.inset = inset; wake() },
    show(id) {
      const next = VIEWS.find((v) => v.id === id) || hex
      if (next === A.view || !A.data) { A.view ||= next; return }
      const from = A.view && !calm ? A.data.skills.filter(A.visible).map((s) => [s, A.view.at(s.id)]).filter((x) => x[1]) : []
      A.view = next; setHover(null)
      next.build(calm || from.length ? undefined : 'enter'); next.fit(true); renderNames()
      if (A.picked.length === 1) next.focus(A.picked[0])
      if (from.length) {
        flight = {
          t: performance.now(),
          dots: from.map(([s, p]) => { const t = tone(s[A.groupKey]); return { id: s.id, from: [p[0], p[1]], lag: Math.random() * 0.15, r: installed(s) ? 4 : 2.6, a: installed(s) ? 0.95 : 0.7, color: installed(s) ? t.lit : t.edge } }),
        }
      }
      wake()
    },
    zoom(f) { A.view?.zoom(f); wake() },
    fit() { A.view?.fit(); wake() },
    focus(id) { A.view?.focus(id); wake() },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      resized.disconnect(); watch.removeEventListener('transitionend', themed); watch.remove()
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move)
      cv.removeEventListener('pointerup', release); cv.removeEventListener('pointercancel', release); cv.removeEventListener('pointerleave', leave)
      for (const el of [cv, names]) el.removeEventListener('wheel', wheel)
      reset()
    },
  }
}
