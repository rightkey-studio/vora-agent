/**
 * Plays the clips of the character pack at the rate of the screen, for a page on which she stands tall: there the 16
 * frames of 120 ms show as steps. `figure.mjs` draws her small and looking around, for less. The pack also
 * has the place of the hat, and so of the head, in every frame: with it two frames are laid on top of each other before they are mixed, so what lies between them stays sharp. A change of clip or clothes goes
 * the same way, and the head turns there instead of showing twice. What she wears in a season is drawn once, on top.
 *
 * A full sheet is 26 MiB. Keep speech and the smile for the current outfit, other expressions only while needed,
 * and one sheet for the next outfit.
 */
import catalog from './catalog.json' with { type: 'json' }
import { readWear } from './wear.mjs'

const { width: CELL_WIDTH, height: CELL_HEIGHT } = catalog.frame
const FRAMES = 16, FRAME_MS = 120, LOOP = FRAMES * FRAME_MS, CHANGE_MS = 280
/** Use whole refresh intervals: one at 60 Hz, two at 120 or 144 Hz. */
const SOONEST_MS = 10
/** At most one strip per animation frame once the figure is visible. */
const STRIP_BYTES = 4 << 20
const REST_MS = 600
const COMMON = ['talk', 'smile']
const VERTEX = `attribute vec2 at; varying vec2 p; void main() { p = vec2(at.x + 1., 1. - at.y) * vec2(256., 416.); gl_Position = vec4(at, 0., 1.); }`
// `pose` is the hat (x, y, angle) and, last, how high the chest is. Below the neck only the chest rises; the legs stand still.
const FRAGMENT = `precision highp float; varying vec2 p; uniform sampler2D from, to; uniform vec4 pose, poses[4]; uniform vec2 cells[4]; uniform float between, change;
vec2 place(vec4 own) {
  float turn = own.z - pose.z, c = cos(turn), s = sin(turn);
  vec2 q = p - pose.xy, head = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + own.xy;
  vec2 body = p + vec2(0., (own.w - pose.w) * (1. - smoothstep(400., 540., p.y)));
  return mix(head, body, smoothstep(380., 425., p.y));
}
vec4 look(sampler2D sheet, vec2 cell, vec4 own) { return texture2D(sheet, (cell * vec2(512., 832.) + clamp(place(own), vec2(.5), vec2(511.5, 831.5))) / vec2(2048., 3328.)); }
void main() {
  vec4 her = mix(mix(look(from, cells[0], poses[0]), look(from, cells[1], poses[1]), between), mix(look(to, cells[2], poses[2]), look(to, cells[3], poses[3]), between), change);
  gl_FragColor = her;
}`
// One thing she wears: its centre and size in a frame of 512 × 832, and its angle.
const WORN_VERTEX = `attribute vec2 at; varying vec2 on; uniform vec4 box; uniform float angle; void main() {
  vec2 q = at * box.zw / 2.; float c = cos(angle), s = sin(angle);
  on = at / 2. + .5; gl_Position = vec4((box.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y)) / vec2(256., -416.) + vec2(-1., 1.), 0., 1.);
}`
const WORN_FRAGMENT = `precision highp float; varying vec2 on; uniform sampler2D picture; void main() { gl_FragColor = texture2D(picture, on); }`

/** A smooth curve through the values of a loop. */
function curve([a, b, c, d], t) { return b + t / 2 * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))) }

/** Where the head is in each frame of a clip, `[x, y, angle, chest]`. The clips share one body, whose breath the smile shows; happy, she bobs as a whole. */
const posesOf = (hats, clip) => hats[clip].map(([x, y, , , angle], at) => [x, y, angle * Math.PI / 180, clip === 'happy' ? y : hats.smile[at][1]])
const frame = () => new Promise(requestAnimationFrame)

/**
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas It keeps the size its box has once that stands still; to grow her with the page, scale it.
 * @param {(file: string) => Promise<Blob>} options.load Reads a file by its address in the app, such as `companion/tee/idle.webp`.
 * @param {Record<string, Record<string, number[][]>>} options.hats `art/hats.json`.
 * @param {string[]} options.clips What she will be asked to play.
 * @param {number} [options.width] The widest she is shown, in CSS pixels: her pictures are decoded no larger than that needs.
 * @returns {object | null} Null where the page gets no WebGL.
 */
export function createSmoothFigure({ canvas, load, hats, clips, width: widest = Infinity }) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const [program, wornProgram] = [[VERTEX, FRAGMENT], [WORN_VERTEX, WORN_FRAGMENT]].map(sources => {
    const program = gl.createProgram()
    for (const [at, type] of [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].entries()) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, sources[at]); gl.compileShader(shader); gl.attachShader(program, shader)
    }
    gl.bindAttribLocation(program, 0, 'at')
    gl.linkProgram(program)
    return program
  })
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const places = (program, ...names) => Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]))
  const at = places(program, 'pose', 'poses', 'cells', 'between', 'change', 'from', 'to'), wornAt = places(wornProgram, 'box', 'angle', 'picture')
  gl.useProgram(program); gl.uniform1i(at.from, 0); gl.uniform1i(at.to, 1)
  gl.useProgram(wornProgram); gl.uniform1i(wornAt.picture, 3)

  // Whole frames of 8 × 13, so that no frame bleeds into the next.
  const unit = Math.ceil(widest * devicePixelRatio / 8)
  const smaller = unit * 8 < CELL_WIDTH ? { resizeWidth: unit * 8 * 4, resizeHeight: unit * 13 * 4, resizeQuality: 'high' } : {}

  let outfit = null, pending = null, season = null, worn = [], clip = 'smile', from = null, to = null, changed = 0, request = 0, start = 0, drawn = 0, uploaded = -1, held = null, still = false, disposed = false, filling = 0
  /** Clothes she may wear next, with their first clip. */
  let ready = null

  function texture(unit, filter) {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
    return texture
  }
  async function putOn(wanted) {
    if (!wanted || wanted === season) return
    const wear = await readWear(wanted, load, hats)
    const images = await Promise.all(wear.map(async ({ file }) => createImageBitmap(await load(file), { premultiplyAlpha: 'premultiply' })))
    if (disposed) return images.forEach(image => image.close())
    for (const { picture } of worn) gl.deleteTexture(picture)
    worn = wear.map(({ places }, index) => {
      const picture = texture(3, gl.LINEAR_MIPMAP_LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, images[index])
      gl.generateMipmap(gl.TEXTURE_2D)
      images[index].close()
      return { picture, places }
    })
    season = wanted
  }
  const clothes = id => ({ id, textures: {}, coming: {}, gone: false, poses: Object.fromEntries(clips.map(clip => [clip, posesOf(hats[id], clip)])) })
  function needed(own, name) {
    if (own.gone || disposed) return false
    if (own === ready || own === pending) return true
    if (own === outfit && (COMMON.includes(name) || name === clip)) return true
    return from?.outfit === own && from.clip === name || to?.outfit === own && to.clip === name
  }
  // A crossfade needs both sheets until its last frame, even if another outfit is already requested.
  function trim(own) {
    for (const name of Object.keys(own.textures)) {
      if (needed(own, name)) continue
      gl.deleteTexture(own.textures[name])
      delete own.textures[name]
      delete own.coming[name]
    }
  }
  async function fetchClip(own, name) {
    if (own.textures[name]) return
    return own.coming[name] ??= upload(own, name).finally(() => { delete own.coming[name] })
  }
  async function upload(own, name) {
    const blob = await load(`companion/${own.id}/${name}.webp`)
    if (!needed(own, name)) return
    const image = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply', ...smaller })
    let sheet = null
    try {
      const rows = outfit ? Math.max(1, Math.floor(STRIP_BYTES / (image.width * 4))) : image.height
      for (let top = 0; top < image.height; top += rows) {
        // Concurrent loads share the frame budget. The first picture has nothing to interrupt.
        if (outfit) {
          let now
          do {
            now = await frame()
            if (!needed(own, name)) return
          } while (now === uploaded)
          uploaded = now
        } else if (!needed(own, name)) return
        if (sheet) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sheet) }
        else { sheet = texture(2, gl.LINEAR); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, image.width, image.height) }
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, top)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, image.width, Math.min(rows, image.height - top), gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
      }
      own.textures[name] = sheet
    } finally {
      image.close()
      if (sheet && !own.textures[name] && !disposed) gl.deleteTexture(sheet)
    }
  }
  /** Sees to it that what she is to do in the clothes she wears can be drawn. */
  const show = name => { if (outfit) fetchClip(outfit, name).catch(error => console.error('companion: a sheet did not load', outfit.id, name, error)) }
  function drop(own) {
    own.gone = true
    for (const texture of Object.values(own.textures)) gl.deleteTexture(texture)
  }
  /** Only the two recurring clips are worth reading in advance. */
  function fill(own) {
    clearTimeout(filling)
    filling = setTimeout(async () => {
      try {
        for (const name of COMMON) {
          if (own !== outfit || disposed) return
          if (!clips.includes(name)) continue
          await fetchClip(own, name)
        }
      } catch (error) { console.error('companion: a sheet did not load', own.id, error) }
    }, REST_MS)
  }

  /** One change at a time: another one asked for meanwhile follows when this one is done. A clip that is still on its way is waited for. */
  function change(now) {
    if (from !== to || !outfit?.textures[clip] || to && to.outfit === outfit && to.clip === clip) return
    const next = { outfit, clip }
    ;[from, to, changed] = [to ?? next, next, to ? now : -Infinity]
  }

  /** The canvas has as many pixels as her box, and never more than her pictures. A new size costs a new drawing buffer, for which the page waits, so in a smaller box she keeps up to twice what it needs. */
  let size = null, ratio = 0, settling = 0
  function fit() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width) return
    ratio = devicePixelRatio
    const scale = Math.min(ratio, CELL_WIDTH / width)
    const wanted = [width, height].map(length => Math.round(length * scale))
    if (!size || wanted[0] > size[0] || wanted[0] * 2 < size[0]) size = wanted
  }
  // While the box is moving she is stretched.
  const observer = new ResizeObserver(() => { clearTimeout(settling); settling = setTimeout(fit, size ? 160 : 0) })
  observer.observe(canvas)

  function draw(now) {
    request = requestAnimationFrame(draw)
    if (now - drawn < SOONEST_MS || held !== null) return
    if (from !== to && (still || now - changed >= CHANGE_MS)) {
      if (from.outfit !== to.outfit) drop(from.outfit)
      from = to
      trim(outfit)
    }
    change(now)
    if (!to) return
    if (ratio !== devicePixelRatio) fit()
    if (!size) return
    drawn = now
    const [width, height] = size
    if (canvas.width !== width || canvas.height !== height) { Object.assign(canvas, { width, height }); gl.viewport(0, 0, width, height) }
    const time = still ? 0 : (Math.max(0, now - start) % LOOP) / FRAME_MS, frame = Math.floor(time), between = time - frame, next = (frame + 1) % FRAMES
    const passed = still ? 1 : Math.min(1, Math.max(0, (now - changed) / CHANGE_MS)), mixed = passed * passed * (3 - 2 * passed)
    const own = [from, to].map(({ outfit: { poses }, clip: name }) => poses[name])
    /** Where something is between two frames, and between the two clips. */
    const placed = ([old, next]) => {
      const [a, b] = [old, next].map(list => list[0].map((_, part) => curve([-1, 0, 1, 2].map(step => list[(frame + step + FRAMES) % FRAMES][part]), between)))
      return a.map((value, part) => value + (b[part] - value) * mixed)
    }
    gl.disable(gl.BLEND)
    gl.useProgram(program)
    gl.uniform4fv(at.pose, placed(own))
    gl.uniform4fv(at.poses, own.flatMap(list => [...list[frame], ...list[next]]))
    gl.uniform2fv(at.cells, [frame, next, frame, next].flatMap(cell => [cell % 4, Math.floor(cell / 4)]))
    gl.uniform1f(at.between, between); gl.uniform1f(at.change, mixed)
    for (const [unit, { outfit: worn, clip: name }] of [from, to].entries()) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, worn.textures[name]) }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    if (!worn.length) return
    gl.enable(gl.BLEND)
    gl.useProgram(wornProgram)
    gl.activeTexture(gl.TEXTURE3)
    for (const { picture, places } of worn) {
      const [x, y, wide, high, angle] = placed([from, to].map(({ outfit: { id }, clip: name }) => places[id][name]))
      gl.bindTexture(gl.TEXTURE_2D, picture)
      gl.uniform4f(wornAt.box, x, y, wide, high); gl.uniform1f(wornAt.angle, angle * Math.PI / 180)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }
  request = requestAnimationFrame(draw)

  return {
    /** Changes her clothes as soon as the clip she is in is there. The last choice counts. She wears what `season` has for her; it stays on once it is. */
    async dress(id, season = null) {
      if (pending) { drop(pending); pending = null }
      if (outfit?.id === id) return
      const next = ready?.id === id ? ready : clothes(id)
      pending = next
      if (next === ready) ready = null
      try {
        // Which clip she comes in is often said right after.
        await null
        if (disposed || pending !== next) return
        // She is not seen without what she wears: her first clothes wait for it.
        await Promise.all([putOn(season), fetchClip(next, clip)])
      } catch (error) {
        if (pending === next) { pending = null; drop(next); show(clip) }
        throw error
      }
      if (disposed || pending !== next) return
      pending = null
      const previous = outfit
      outfit = next
      if (previous) {
        if (previous === from?.outfit || previous === to?.outfit) trim(previous)
        else drop(previous)
      }
      trim(outfit)
      show(clip)
      fill(next)
    },
    /** Reads one clip of clothes she may be asked to wear next. */
    async prepare(id, name) {
      if (ready?.id === id || outfit?.id === id) return
      if (ready) drop(ready)
      await fetchClip(ready = clothes(id), name)
    },
    play(name) {
      clip = name
      if (outfit) trim(outfit)
      if (!pending) show(name)
    },
    /** With reduced motion she keeps the first frame. */
    rest(on) { still = on },
    /** Holds her where she is, and lets her go on from there. */
    pause(on) {
      if (on === (held !== null)) return
      const now = performance.now()
      if (on) return void (held = now)
      start += now - held
      changed += now - held
      held = null
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(request); clearTimeout(settling); clearTimeout(filling); observer.disconnect()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
