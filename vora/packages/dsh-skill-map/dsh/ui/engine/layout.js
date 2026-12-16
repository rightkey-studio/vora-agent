// Each group of skills becomes a hexagonal island; islands are spread out around each other. Axial (q, r) coordinates.
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]
export const toXY = (q, r) => [Math.sqrt(3) * (q + r / 2), 1.5 * r]

function nearCells(n) {
  const out = []
  for (let q = -n; q <= n; q++) for (let r = Math.max(-n, -q - n); r <= Math.min(n, -q + n); r++) out.push([q, r])
  return out
}
const AROUND = nearCells(60).map(([q, r]) => { const [x, y] = toXY(q, r); return { x, y }; })
// Islands are slightly flat with an uneven rim, like land that grew there.
const BLOB = nearCells(14).map(([q, r]) => {
  const [x, y] = toXY(q, r); const a = Math.atan2(y, x)
  return { q, r, d: Math.hypot(x * 0.86, y) * (1 + 0.07 * Math.sin(a * 3 + 1)) }
}).sort((a, b) => a.d - b.d)

const family = (name) => name.toLowerCase().split('-')[0]

// One family (lark-, nuwa-, gsap- ...) stays together: the next tile is taken next to tiles of its family.
function grow(items) {
  const cells = BLOB.slice(0, items.length)
  const size = new Map()
  for (const s of items) size.set(family(s.name), (size.get(family(s.name)) || 0) + 1)
  const order = [...items].sort((a, b) => size.get(family(b.name)) - size.get(family(a.name)) || family(a.name).localeCompare(family(b.name)) || a.name.localeCompare(b.name))
  const free = new Map(cells.map((c) => [c.q + ',' + c.r, c]))
  const placed = []
  let last = null, mine = []
  for (const s of order) {
    const f = family(s.name)
    if (f !== last) { mine = []; last = f; }
    let best = null, score = Infinity
    for (const c of free.values()) {
      const touch = DIRS.filter(([q, r]) => mine.some((m) => m.q === c.q + q && m.r === c.r + r)).length
      const open = DIRS.filter(([q, r]) => free.has((c.q + q) + ',' + (c.r + r))).length
      const v = (mine.length ? -touch * 10 : 0) + open * 0.8 - c.d * 0.05
      if (v < score) { score = v; best = c; }
    }
    free.delete(best.q + ',' + best.r)
    mine.push(best)
    placed.push({ id: s.id, q: best.q, r: best.r })
  }
  return placed
}

// stretch: the stage's aspect ratio; wide stages lay islands out across, narrow ones down.
export function layout(skills, key, order, stretch = 1.6) {
  const around = AROUND.map((o) => ({ ...o, d: Math.hypot(o.x, o.y * stretch) })).sort((a, b) => a.d - b.d)
  const groups = order.map((name) => ({ name, items: skills.filter((s) => s[key] === name) })).filter((g) => g.items.length)
  groups.sort((a, b) => b.items.length - a.items.length)
  const taken = []
  const tiles = new Map()
  const islands = []
  for (const g of groups) {
    const land = grow(g.items).map((c) => { const [x, y] = toXY(c.q, c.r); return { ...c, x, y }; })
    const top = Math.min(...land.map((c) => c.y))
    const half = Math.max(3.2, g.name.length * 0.95)
    const label = []; // Space the island's name takes; no other island may cover it.
    for (let x = -half; x <= half; x += 1.6) label.push({ x, y: top - 2.6 })
    const shape = [...land, ...label]
    const spot = around.find((o) => shape.every((c) => taken.every((t) => { const dx = t.x - c.x - o.x, dy = t.y - c.y - o.y; return dx * dx + dy * dy > 19; }))) || around.at(-1)
    for (const c of shape) taken.push({ x: c.x + spot.x, y: c.y + spot.y })
    for (const c of land) tiles.set(c.id, { x: c.x + spot.x, y: c.y + spot.y, island: g.name })
    islands.push({ name: g.name, count: g.items.length, x: spot.x, y: top + spot.y - 2.3 })
  }
  return { tiles, islands }
}

// When a mark changes or a scan finds new skills only the affected tiles move, so people still recognise places.
// Returns null when the target island does not exist yet; the caller then lays everything out again.
export function settle(tiles, skills, key) {
  const next = new Map()
  for (const s of skills) { const t = tiles.get(s.id); if (t && t.island === s[key]) next.set(s.id, t); }
  for (const s of skills) {
    if (next.has(s.id)) continue
    const all = [...next.values()], home = all.filter((t) => t.island === s[key])
    if (!home.length) return null
    const cx = home.reduce((n, t) => n + t.x, 0) / home.length, cy = home.reduce((n, t) => n + t.y, 0) / home.length
    let best = null, score = Infinity
    for (const t of home) for (const d of DIRS) {
      const [dx, dy] = toXY(...d), x = t.x + dx, y = t.y + dy
      if (all.some((o) => { const v = Math.hypot(o.x - x, o.y - y); return v < 1 || (o.island !== s[key] && v < 3); })) continue
      const v = Math.hypot(x - cx, y - cy); if (v < score) { score = v; best = { x, y, island: s[key] }; }
    }
    if (!best) return null
    next.set(s.id, best)
  }
  const islands = [...new Set([...next.values()].map((t) => t.island))].map((name) => {
    const land = [...next.values()].filter((t) => t.island === name), top = Math.min(...land.map((t) => t.y))
    return { name, count: land.length, x: land.reduce((n, t) => n + t.x, 0) / land.length, y: top - 2.3 }
  })
  return { tiles: next, islands }
}
