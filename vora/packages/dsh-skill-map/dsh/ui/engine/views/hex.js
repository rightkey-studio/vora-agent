// Honeycomb: one tile per skill, each group an island. Positions stay put, which suits marking.
import { A, W, H, installed, planar, tone, toneOf, FONT, calm, glide } from '../core.js'
import { layout, settle } from '../layout.js'

const p = planar(7, 110), tiles = new Map(), sprites = new Map()
let islands = []
const CORNERS = [...Array(6)].map((_, i) => [Math.sin(i * Math.PI / 3), -Math.cos(i * Math.PI / 3)])
function hex(x, y, r, round, fresh = true) {
  const g = A.g; if (fresh) g.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = CORNERS[(i + 5) % 6], c = CORNERS[i], n = CORNERS[(i + 1) % 6]
    g[i ? 'lineTo' : 'moveTo'](x + (c[0] + (a[0] - c[0]) * round) * r, y + (c[1] + (a[1] - c[1]) * round) * r)
    g.quadraticCurveTo(x + c[0] * r, y + c[1] * r, x + (c[0] + (n[0] - c[0]) * round) * r, y + (c[1] + (n[1] - c[1]) * round) * r)
  }
  g.closePath()
}
export function glow(t) {
  if (!sprites.has(t.lit)) {
    const c = document.createElement('canvas'); c.width = c.height = 128
    const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 4, 64, 64, 64)
    for (const [at, a] of [[0, .5], [.3, .24], [.6, .07], [1, 0]]) r.addColorStop(at, t.glow(a))
    x.fillStyle = r; x.fillRect(0, 0, 128, 128); sprites.set(t.lit, c)
  }
  return sprites.get(t.lit)
}
function nameLines(name, width) {
  const out = []; let line = ''
  for (const part of name.split(/(?<=-)/)) { if (line && A.g.measureText(line + part).width > width) { out.push(line); line = part; } else line += part; }
  out.push(line)
  return out.length > 4 ? [...out.slice(0, 3), '…'] : out
}
const stretch = () => Math.max(.55, Math.min(1.7, (W() - 260) / (H() - 96)))

export default {
  ...p, id: 'hex', name: '蜂巢', keeps: true,
  icon: '<path d="M10 2.500l6.500 3.750v7.500L10 17.500l-6.500-3.750v-7.500z"/>',
  build(how) {
    const still = new Map([...tiles].map(([id, t]) => [id, { x: t.tx, y: t.ty, island: t.island }]))
    const next = (how === 'data' && tiles.size && settle(still, A.data.skills, A.groupKey)) || layout(A.data.skills, A.groupKey, A.data[A.groupKey + 's'], stretch())
    const now = performance.now()
    for (const [id, t] of next.tiles) {
      const old = tiles.get(id), far = old && Math.hypot(old.tx - t.x, old.ty - t.y) > .01
      tiles.set(id, { x: old?.x ?? t.x, y: old?.y ?? t.y, tx: t.x, ty: t.y, island: t.island, sx: old?.x ?? t.x, sy: old?.y ?? t.y, t0: far ? now + Math.random() * 220 : old?.t0 ?? -1e9 })
    }
    for (const id of tiles.keys()) if (!next.tiles.has(id)) tiles.delete(id)
    islands = next.islands; this.islands = islands
  },
  fit(now) {
    const t = [...tiles.values()], xs = t.map((a) => a.tx), ys = t.map((a) => a.ty)
    p.frame([Math.min(...xs) - 1.5, Math.min(...ys) - 4, Math.max(...xs) + 1.5, Math.max(...ys) + 1.5], now)
  },
  focus(id) { const t = tiles.get(id); if (t) p.center(t.tx, t.ty, 52); },
  at(id) { const t = tiles.get(id); return t && [...p.screen(t.x, t.y), p.cam.k * 1.15]; },
  hit(px, py) {
    const [x, y] = p.world(px, py); let best = null, d = .9
    for (const [id, t] of tiles) { const v = Math.hypot(t.x - x, t.y - y); if (v < d) { d = v; best = id; } }
    return best && { id: best }
  },
  draw() {
    const { g, C } = A, R = p.cam.k, list = []
    p.step()
    for (const [id, t] of tiles) {
      const s = A.byId.get(id); if (!s) continue
      const q = calm ? 1 : Math.max(0, Math.min(1, (A.now - t.t0) / 620)); if (q < 1) A.busy = true
      const e = q < .5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2
      t.x = t.sx + (t.tx - t.sx) * e; t.y = t.sy + (t.ty - t.sy) * e; t.fly = Math.sin(q * Math.PI)
      const [x, y] = p.screen(t.x, t.y)
      if (x > -3 * R && y > -3 * R && x < W() + 3 * R && y < H() + 3 * R) list.push({ id, s, t, x, y, st: A.st.get(id), c: toneOf(s) })
    }
    // The shallows are translucent over the wallpaper: each ring is one path, so overlapping tiles do not darken it.
    for (const [k, r] of [['shelf1', 2.75], ['shelf2', 1.95]]) { g.beginPath(); for (const o of list) hex(o.x, o.y, r * R, .3, false); g.fillStyle = C[k]; g.fill() }
    for (const o of list) { g.fillStyle = o.c.shore; hex(o.x, o.y, 1.3 * R, .3); g.fill() }
    if (A.night) {
      g.globalCompositeOperation = 'lighter'
      for (const o of list) { const a = o.st.lit * o.st.dim; if (a > .02) { g.globalAlpha = a * .42; const z = R * 5; g.drawImage(glow(o.c), o.x - z / 2, o.y - z / 2, z, z); } }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1
    }
    list.sort((a, b) => (a.st.lift + a.t.fly) - (b.st.lift + b.t.fly) || a.y - b.y)
    for (const { id, s, t, x, y: y0, st, c } of list) {
      const r = R * .9, y = y0 - (st.lift * .13 + t.fly * .5) * R, deep = R * .11, show = .16 + .84 * st.dim
      const face = (color, at, a) => { g.globalAlpha = a; g.fillStyle = color; hex(x, at, r, .22); g.fill(); }
      face(c.landEdge, y0 + deep, show); if (st.lit > .01) face(c.edge, y0 + deep, show * st.lit)
      face(c.land, y, show); if (st.lit > .01) face(c.lit, y, show * st.lit)
      g.globalAlpha = show
      if (s.orphan) { hex(x, y, r * .8, .22); g.setLineDash([R * .16, R * .14]); g.lineWidth = Math.max(1, R * .045); g.strokeStyle = c.edge; g.stroke(); g.setLineDash([]); }
      if (s.variants > 1) { g.beginPath(); g.arc(x, y - r * .58, Math.max(2, R * .115), 0, 7); g.fillStyle = C.mark; g.fill(); if (R > 16) { g.lineWidth = R * .05; g.strokeStyle = c.ink; g.stroke(); } }
      if (A.picked.includes(id)) { hex(x, y, r, .22); g.lineWidth = 2.5; g.strokeStyle = C.ink; g.stroke(); }
      if (R > 33) {
        const fs = Math.min(15, R * .27); g.globalAlpha = show * Math.min(1, (R - 33) / 8)
        g.font = `600 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = st.lit > .5 ? c.ink : C.ink
        const lines = nameLines(s.name, R * 1.36); lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * fs * 1.14 + R * .06, R * 1.42))
      }
    }
    g.globalAlpha = 1
  },
}
