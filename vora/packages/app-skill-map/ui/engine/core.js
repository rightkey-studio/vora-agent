// State and helpers every view shares. Views only lay out, draw and hit-test; grouping, filtering and selection
// come from the page through stage.js. One map is mounted at a time: stage.js resets this state on mount.
export const A = {}
export function reset() {
  Object.assign(A, {
    data: null, byId: new Map(), groupKey: 'purpose', visible: () => true,
    picked: [], hover: null, view: null, st: new Map(), C: {}, g: null, dt: 16, now: 0, busy: false, night: true, dpr: 1,
    box: { w: 1, h: 1 }, inset: { l: 0, t: 0, r: 0, b: 0 }, wake() {},
  })
}
reset()
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
export const W = () => A.box.w, H = () => A.box.h, narrow = () => A.box.w <= 820
export const FONT = '"Avenir Next","PingFang SC","Microsoft YaHei",sans-serif'
export const installed = (s) => s.agents.length > 0
export const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }

// The part of the stage that the filter list, the zoom buttons and the detail panel do not cover.
export const area = () => A.inset

export function glide(o, k, to, speed = 110) {
  const d = to - o[k]
  if (calm || Math.abs(d) < .0015) { o[k] = to; return; }
  o[k] += d * (1 - Math.exp(-A.dt / speed)); A.busy = true
}

export function write(t, x, y, size, color, { w = 500, a = 'center', halo = 0 } = {}) {
  const g = A.g
  g.font = `${w} ${size}px ${FONT}`; g.textAlign = a; g.textBaseline = 'middle'
  if (halo) { g.lineWidth = halo; g.lineJoin = 'round'; g.strokeStyle = A.C.plate; g.strokeText(t, x, y); }
  g.fillStyle = color; g.fillText(t, x, y)
}

// Category colours (DESIGN.md §12): one hue per group; installed skills are bright, project-only ones a dark shade of it.
function rgb(L, c, h) {
  const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180)
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]
    .map((v) => Math.max(0, Math.min(1, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)))
}
const css = (v, a = 1) => `rgba(${v.map((x) => Math.round(x * 255)).join(',')},${a})`
// Neighbouring indices get distant hues so adjacent groups never blur together.
const HUES = [350, 62, 292, 150, 240, 98, 24, 195]
const LIFT = { 98: .05, 62: .02, 292: -.03, 240: -.01 }
const cache = new Map()
export const clearTones = () => cache.clear()
export function tone(name, key = A.groupKey, shift = 0) {
  const id = key + '|' + name + '|' + shift + '|' + A.night
  if (cache.has(id)) return cache.get(id)
  const all = A.data[key + 's'].filter((n) => n !== '其他' && n !== '待确认'), i = all.indexOf(name)
  const h = i < 0 ? 230 : i < HUES.length ? HUES[i] : (i * 137.5 + 20) % 360, flat = i < 0 ? .16 : 1, up = (LIFT[h] || 0) + shift
  const n = A.night
  const lit = n ? rgb(.79 + up, .135 * flat, h) : rgb(.53 + up * .6, .14 * flat, h)
  const t = {
    h, rgb: lit, lit: css(lit), glow: (a) => css(lit, a),
    edge: css(n ? rgb(.57 + up, .115 * flat, h) : rgb(.38, .1 * flat, h)), ink: css(n ? rgb(.22, .045 * flat, h) : [1, 1, 1]),
    land: css(n ? rgb(.345 + shift * .5, .05 * flat, h) : rgb(.875 + shift * .4, .04 * flat, h)), landEdge: css(n ? rgb(.265, .04 * flat, h) : rgb(.78, .05 * flat, h)),
    soft: css(n ? rgb(.8, .045 * flat, h) : rgb(.4, .06 * flat, h)), shore: css(n ? rgb(.275, .032 * flat, h) : rgb(.94, .022 * flat, h)),
    dimRgb: n ? rgb(.5, .06 * flat, h) : rgb(.68, .07 * flat, h),
  }
  cache.set(id, t)
  return t
}
export const toneOf = (s) => tone(s[A.groupKey])

export function groups(list) {
  return A.data[A.groupKey + 's'].map((name) => ({ name, items: list.filter((s) => s[A.groupKey] === name) })).filter((x) => x.items.length)
    .sort((a, b) => b.items.length - a.items.length)
}
// Families stay together with their entry skill first; single skills go last.
export function families(items) {
  const m = new Map()
  for (const s of items) { if (!m.has(s.family)) m.set(s.family, []); m.get(s.family).push(s); }
  return [...m].map(([key, list]) => ({ key, hub: list.find((s) => s.id === key) || null, list: list.sort((a, b) => (b.id === key) - (a.id === key) || a.name.localeCompare(b.name)) }))
    .sort((a, b) => b.list.length - a.list.length || a.key.localeCompare(b.key))
}

// Pan and zoom shared by the flat views.
export function planar(min, max) {
  const cam = { x: 0, y: 0, k: 1, tx: 0, ty: 0, tk: 1 }
  return {
    cam, zooms: true,
    screen: (x, y) => [(x - cam.x) * cam.k + W() / 2, (y - cam.y) * cam.k + H() / 2],
    world: (x, y) => [(x - W() / 2) / cam.k + cam.x, (y - H() / 2) / cam.k + cam.y],
    step() { glide(cam, 'x', cam.tx); glide(cam, 'y', cam.ty); glide(cam, 'k', cam.tk); },
    pan(dx, dy) { cam.tx = cam.x -= dx / cam.k; cam.ty = cam.y -= dy / cam.k; cam.tk = cam.k; },
    wheel(dx, dy) { cam.tx += dx / cam.k; cam.ty += dy / cam.k; },
    zoom(f, px = W() / 2, py = H() / 2) {
      const k = Math.max(min, Math.min(max, cam.tk * f)), wx = (px - W() / 2) / cam.tk + cam.tx, wy = (py - H() / 2) / cam.tk + cam.ty
      cam.tk = k; cam.tx = wx - (px - W() / 2) / k; cam.ty = wy - (py - H() / 2) / k
    },
    frame([x0, y0, x1, y1], now, top = max) {
      const a = area(), k = Math.max(min, Math.min(top, (W() - a.l - a.r) / (x1 - x0), (H() - a.t - a.b) / (y1 - y0)))
      cam.tk = k; cam.tx = (x0 + x1) / 2 - (a.l - a.r) / 2 / k; cam.ty = (y0 + y1) / 2 - (a.t - a.b) / 2 / k
      if (now || calm) Object.assign(cam, { x: cam.tx, y: cam.ty, k })
    },
    center(x, y, k) { const a = area(); cam.tk = Math.max(cam.tk, k); cam.tx = x - (a.l - a.r) / 2 / cam.tk; cam.ty = y - (a.t - a.b) / 2 / cam.tk; },
  }
}
