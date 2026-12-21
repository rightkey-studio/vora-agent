// Mind map: group -> family -> skill. A family's entry skill is the family node; its name opens details, its count expands it.
import { A, H, area, calm, families, glide, groups, installed, planar, tone, FONT } from '../core.js'

const p = planar(.35, 2.4), nodes = new Map(), opened = new Map()
const ROW = 29; let box = [0, 0, 1, 1], auto = false, order = []
const width = (t, size, w) => { A.g.font = `${w} ${size}px ${FONT}`; return A.g.measureText(t).width; }
const isOpen = (key) => (opened.has(key) ? opened.get(key) : auto)

function build(how) {
  const list = A.data.skills.filter(A.visible); auto = list.length <= 45; if (how === 'filter') opened.clear()
  const root = { key: 'root', text: `${list.length} 个技能`, kind: 'root', kids: [], ids: list.map((s) => s.id) }
  for (const grp of groups(list)) {
    const key = A.groupKey + '|' + grp.name, n = { key, text: grp.name, kind: 'group', name: grp.name, kids: [], ids: grp.items.map((s) => s.id) }, single = []
    const leaf = (s) => ({ key: s.id, text: s.name, kind: 'leaf', name: grp.name, id: s.id, kids: [], ids: [s.id] })
    for (const f of families(grp.items)) {
      if (f.list.length < 2) { single.push(...f.list); continue; }
      const rest = f.hub ? f.list.slice(1) : f.list
      n.kids.push({ key: f.hub ? f.hub.id : key + '|' + f.key, text: f.hub ? f.hub.name : f.key + ' 系列', kind: 'family', name: grp.name, id: f.hub?.id, all: rest.map(leaf), ids: f.list.map((s) => s.id), fold: key + '|' + f.key })
    }
    if (single.length) n.kids.push(...(n.kids.length && single.length > 2 ? [{ key: key + '|单个', text: '单个的', kind: 'family', name: grp.name, all: single.sort((a, b) => installed(b) - installed(a) || a.name.localeCompare(b.name)).map(leaf), ids: single.map((s) => s.id), fold: key + '|单个' }] : single.map(leaf)))
    for (const k of n.kids) if (k.all) k.kids = isOpen(k.fold) ? k.all : []
    root.kids.push(n)
  }
  const size = (n) => (n.h = n.kids.length ? n.kids.reduce((t, k) => t + size(k), 0) + (n.kind === 'group' ? 16 : n.kind === 'family' ? 8 : 0) : ROW)
  const measure = (n) => { n.w = n.kind === 'root' ? width(n.text, 18, 600) + 44 : n.kind === 'group' ? width(n.text, 15, 600) + 30 : width(n.text, 13.5, n.kind === 'family' ? 600 : 500) + (n.kind === 'family' ? 22 : 18); n.kids.forEach(measure); }
  measure(root); root.kids.forEach(size)
  const sides = [[], []], sum = [0, 0]; for (const k of [...root.kids].sort((a, b) => b.h - a.h)) { const i = sum[0] <= sum[1] ? 0 : 1; sides[i].push(k); sum[i] += k.h; }
  const before = new Map([...nodes].map(([k, n]) => [k, [n.tx, n.ty]])), live = new Set(); order = []
  const put = (n, x, y, dir, up) => {
    live.add(n.key); order.push(n.key); const o = nodes.get(n.key)
    nodes.set(n.key, { x: o?.x ?? up?.x ?? 0, y: o?.y ?? up?.y ?? 0, a: o?.a ?? 0, ...n, tx: x, ty: y, dir, up: up?.key, on: 1 }); const me = nodes.get(n.key)
    let at = y - n.kids.reduce((t, k) => t + k.h, 0) / 2; const gap = n.kind === 'root' ? 90 : n.kind === 'group' ? 52 : 62
    for (const k of n.kids) { const d = k.side ?? dir; put(k, x + d * ((n.kind === 'root' ? n.w / 2 : n.w) + gap), at + k.h / 2, d, me); at += k.h; }
  }
  const kids = root.kids; root.kids = []; put(root, 0, 0, 1, null); const r = nodes.get('root')
  sides.forEach((s, i) => { s.sort((a, b) => kids.indexOf(a) - kids.indexOf(b)); let at = -sum[i] / 2; for (const k of s) { put(k, (i ? -1 : 1) * (root.w / 2 + 90), at + k.h / 2, i ? -1 : 1, r); at += k.h; } })
  for (const [k, n] of nodes) if (!live.has(k)) { n.on = 0; const u = nodes.get(n.up); if (u) { n.tx = u.tx + u.dir * u.w * .5; n.ty = u.ty; } }
  const on = [...nodes.values()].filter((n) => n.on), edge = (n) => n.x0 = n.kind === 'root' ? n.tx - n.w / 2 : n.dir > 0 ? n.tx : n.tx - n.w - 26
  box = [Math.min(...on.map(edge)), Math.min(...on.map((n) => n.ty)) - 22, Math.max(...on.map((n) => edge(n) + n.w + 26)), Math.max(...on.map((n) => n.ty)) + 22]
  if (how === 'enter') for (const n of nodes.values()) Object.assign(n, { x: 0, y: 0, a: 0 })
  return before
}
const rect = (n) => [n.kind === 'root' ? n.x - n.w / 2 : n.dir > 0 ? n.x : n.x - n.w, n.y - (n.kind === 'root' ? 22 : n.kind === 'group' ? 16 : 12.5), n.w, n.kind === 'root' ? 44 : n.kind === 'group' ? 32 : 25]
const badge = (n) => [n.x + n.dir * (n.w + 13), n.y]

export default {
  ...p, id: 'mind', name: '思维导图', build,
  icon: '<rect x="2.500" y="8" width="5" height="4" rx="1.500"/><path d="M7.500 10h3M10.500 10c2 0 1-5.500 3.500-5.500h3M10.500 10h6.500M10.500 10c2 0 1 5.500 3.500 5.500h3"/>',
  fit(now) { const a = area(), tall = box[3] - box[1], k = (H() - a.t - a.b) / tall; if (k > .62) p.frame(box, now, 1.15); else p.frame([box[0], -(H() - a.t - a.b) / 1.6, box[2], (H() - a.t - a.b) / 1.6], now, 1); },
  focus(id) {
    const s = A.byId.get(id); let n = nodes.get(id)
    if (!n?.on) { const f = [...nodes.values()].find((x) => x.on && x.kind === 'family' && x.ids.includes(id)); if (!f || !s) return; opened.set(f.fold, true); build(); n = nodes.get(id); }
    if (n) p.center(n.tx + n.dir * n.w / 2, n.ty, 1)
  },
  toggle(key) { const n = [...nodes.values()].find((x) => x.fold === key), x = n.tx, y = n.ty; opened.set(key, !isOpen(key)); build(); const m = nodes.get(n.key); p.cam.tx += m.tx - x; p.cam.ty += m.ty - y; },
  at(id) { const n = nodes.get(id) || [...nodes.values()].find((x) => x.on && x.kind === 'family' && x.ids.includes(id)); if (!n) return null; const [x, y, w, h] = rect(n); return [...p.screen(x + w / 2, y + h / 2), h / 2 * p.cam.k + 8]; },
  hit(px, py) {
    const [x, y] = p.world(px, py)
    for (const key of order) {
      const n = nodes.get(key); if (!n?.on) continue
      if (n.all) { const [bx, by] = badge(n); if (Math.hypot(bx - x, by - y) < 14) return { toggle: n.fold }; }
      const [a, b, w, h] = rect(n); if (x >= a && x <= a + w && y >= b - 1 && y <= b + h + 1) return n.id ? { id: n.id } : n.kind === 'family' ? { toggle: n.fold } : { ids: n.ids, title: n.kind === 'root' ? '全部' : n.text, quiet: true }
    }
    return null
  },
  draw() {
    const { g, C } = A; p.step(); const { cam } = p; g.save(); g.translate(...p.screen(0, 0)); g.scale(cam.k, cam.k)
    for (const [k, n] of nodes) { glide(n, 'x', n.tx, 120); glide(n, 'y', n.ty, 120); glide(n, 'a', n.on, n.on ? 160 : 80); if (!n.on && n.a < .02) nodes.delete(k); }
    const list = [...nodes.values()], focusId = A.hover?.id || (A.picked.length === 1 ? A.picked[0] : null), trail = new Set(); for (let n = nodes.get(focusId); n; n = nodes.get(n.up)) trail.add(n.key)
    g.lineCap = 'round'
    for (const n of list) {
      const u = nodes.get(n.up); if (!u) continue; const c = tone(n.name), x0 = u.kind === 'root' ? u.x + n.dir * u.w / 2 : u.x + n.dir * (u.w + (u.all ? 24 : 0)), x1 = n.x, m = (x0 + x1) / 2, hot = trail.has(n.key)
      g.globalAlpha = n.a * (hot ? 1 : u.kind === 'root' ? .85 : .5); g.strokeStyle = c.lit; g.lineWidth = u.kind === 'root' ? 3.5 : hot ? 2.2 : 1.5; g.beginPath(); g.moveTo(x0, u.y); g.bezierCurveTo(m, u.y, m, n.y, x1, n.y); g.stroke()
    }
    const me = nodes.get(focusId), s = A.byId.get(focusId); // Whom it names and who names it.
    if (me && s) for (const o of list) { const os = o.id && A.byId.get(o.id); if (!os || o === me || o.up === me.key || me.up === o.key || !(s.refs.includes(o.id) || os.refs.includes(s.id))) continue; const a = rect(me), b = rect(o), ax = a[0] + a[2] / 2, bx = b[0] + b[2] / 2, bow = 60 + Math.abs(me.y - o.y) * .18; g.globalAlpha = .7; g.strokeStyle = C.ink2; g.lineWidth = 1.2; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(ax, me.y); g.bezierCurveTo(ax + me.dir * bow, me.y, bx + o.dir * bow, o.y, bx, o.y); g.stroke(); g.setLineDash([]); }
    for (const n of list) {
      const [x, y, w, h] = rect(n), c = n.kind === 'root' ? null : tone(n.name), sk = A.byId.get(n.id), st = sk && A.st.get(n.id), lit = sk ? installed(sk) : n.kind === 'group', lift = st?.lift || 0; g.globalAlpha = n.a
      if (n.kind === 'root' || n.kind === 'group') { g.fillStyle = c ? c.lit : C.ink; g.beginPath(); g.roundRect(x, y, w, h, n.kind === 'root' ? 14 : 10); g.fill(); }
      else {
        g.beginPath(); g.roundRect(x, y, w, h, 8)
        // Keep crossing links out of the label while letting the wallpaper through.
        if (C.translucentPlate) {
          g.globalCompositeOperation = 'destination-out'
          g.fillStyle = C.ink; g.fill()
          g.globalCompositeOperation = 'source-over'
        }
        g.fillStyle = C.plate; g.fill()
        if (n.kind === 'family' || lift > .02) { g.globalAlpha = n.a * (n.kind === 'family' ? 1 : lift); g.fillStyle = lift > .02 ? c.landEdge : c.shore; g.fill(); g.globalAlpha = n.a; }
        if (n.kind === 'family') { g.strokeStyle = c.land; g.lineWidth = 1; g.stroke(); }
        if (sk) { const dx = n.dir > 0 ? x + 8 : x + w - 8; if (n.kind === 'leaf') { g.fillStyle = lit ? c.lit : c.land; g.beginPath(); g.arc(dx, n.y, 3.6, 0, 7); g.fill(); } if (sk.variants > 1) { g.fillStyle = C.mark; g.beginPath(); g.arc(n.dir > 0 ? x + w - 1 : x + 1, y + 3, 2.6, 0, 7); g.fill(); } }
      }
      if (A.picked.includes(n.id)) { g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, w, h, 8); g.stroke(); }
      const leaf = n.kind === 'leaf', size = n.kind === 'root' ? 18 : n.kind === 'group' ? 15 : 13.5; g.font = `${leaf ? 500 : 600} ${size}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = leaf ? (n.dir > 0 ? 'left' : 'right') : 'center'
      g.fillStyle = n.kind === 'root' ? C.onInk : n.kind === 'group' ? c.ink : sk && !lit ? C.ink3 : C.ink; g.fillText(n.text, leaf ? (n.dir > 0 ? x + 17 : x + w - 17) : x + w / 2, n.y + .5)
      if (n.all) { const [bx, by] = badge(n), over = A.hover?.toggle === n.fold, t = isOpen(n.fold) ? '−' : String(n.all.length); g.fillStyle = over ? c.lit : c.land; g.beginPath(); g.arc(bx, by, 10.5, 0, 7); g.fill(); g.fillStyle = over ? c.ink : C.ink; g.textAlign = 'center'; g.font = `600 11.5px ${FONT}`; g.fillText(t, bx, by + .5); }
    }
    g.restore(); g.globalAlpha = 1
  },
}
