/**
 * Plays the clips of the character pack at the rate of the screen, for a page on which she stands tall: there the 16
 * frames of 120 ms show as steps. `figure.mjs` draws her small and looking around, for less. The pack also has the place of the hat, and so of the head, in every frame: with it two frames are laid
 * on top of each other before they are mixed, so what lies between them stays sharp. A change of clip or clothes goes
 * the same way, and the head turns there instead of showing twice. The hat is drawn once, on top.
 */
const FRAMES = 16, FRAME_MS = 120, LOOP = FRAMES * FRAME_MS, CHANGE_MS = 280
const VERTEX = `attribute vec2 at; varying vec2 p; void main() { p = vec2(at.x + 1., 1. - at.y) * vec2(256., 416.); gl_Position = vec4(at, 0., 1.); }`
// `pose` is the hat (x, y, angle) and, last, how high the chest is. Below the neck only the chest rises; the legs stand still.
const FRAGMENT = `precision highp float; varying vec2 p; uniform sampler2D from, to, hat; uniform vec4 pose, poses[4]; uniform vec2 cells[4]; uniform float between, change;
vec2 place(vec4 own) {
  float turn = own.z - pose.z, c = cos(turn), s = sin(turn);
  vec2 q = p - pose.xy, head = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + own.xy;
  vec2 body = p + vec2(0., (own.w - pose.w) * (1. - smoothstep(400., 540., p.y)));
  return mix(head, body, smoothstep(380., 425., p.y));
}
vec4 look(sampler2D sheet, vec2 cell, vec4 own) { return texture2D(sheet, (cell * vec2(512., 832.) + clamp(place(own), vec2(.5), vec2(511.5, 831.5))) / vec2(2048., 3328.)); }
void main() {
  vec4 her = mix(mix(look(from, cells[0], poses[0]), look(from, cells[1], poses[1]), between), mix(look(to, cells[2], poses[2]), look(to, cells[3], poses[3]), between), change);
  float c = cos(pose.z), s = sin(pose.z);
  vec2 q = p - pose.xy, on = vec2(c * q.x + s * q.y, c * q.y - s * q.x) / vec2(334.1, 248.4) + .5;
  // Read everywhere and cut after: read only inside, the picture picks a wrong size along its edge.
  vec4 worn = texture2D(hat, on) * float(all(equal(on, clamp(on, 0., 1.))));
  gl_FragColor = worn + her * (1. - worn.a);
}`

/** A smooth curve through the values of a loop. */
function curve([a, b, c, d], t) { return b + t / 2 * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))) }

/** Where the head is in each frame of a clip, `[x, y, angle, chest]`. The clips share one body, whose breath the smile shows; happy, she bobs as a whole. */
const posesOf = (hats, clip) => hats[clip].map(([x, y, , , angle], at) => [x, y, angle * Math.PI / 180, clip === 'happy' ? y : hats.smile[at][1]])

/**
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {(file: string) => Promise<Blob>} options.load Reads a file of `art/`.
 * @param {Record<string, Record<string, number[][]>>} options.hats `art/hats.json`.
 * @param {string[]} options.clips What she will be asked to play; all of an outfit is read at once.
 * @returns {object | null} Null where the page gets no WebGL.
 */
export function createSmoothFigure({ canvas, load, hats, clips }) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader)
  }
  gl.linkProgram(program); gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'at'); gl.vertexAttribPointer(gl.getAttribLocation(program, 'at'), 2, gl.FLOAT, false, 0, 0)
  const uniform = name => gl.getUniformLocation(program, name)
  const at = Object.fromEntries(['pose', 'poses', 'cells', 'between', 'change', 'from', 'to', 'hat'].map(name => [name, uniform(name)]))
  gl.uniform1i(at.from, 0); gl.uniform1i(at.to, 1); gl.uniform1i(at.hat, 3)

  let outfit = null, wanted = null, worn = null, clip = 'smile', from = null, to = null, changed = 0, request = 0, start = 0, still = false, disposed = false

  const picture = async file => createImageBitmap(await load(file), { premultiplyAlpha: 'premultiply' })
  function hand(unit, image, smaller) {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    if (smaller) gl.generateMipmap(gl.TEXTURE_2D)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, smaller ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
    image.close()
    return texture
  }
  // Nothing to wear until told otherwise: a texture without a picture would be black.
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)

  async function wardrobe(id, hat) {
    const [cap, ...images] = await Promise.all([hat !== worn && hat && picture(hat + '.webp'), ...clips.map(async clip => [clip, await picture(id + '/' + clip + '.webp')])])
    if (disposed) return null
    // She is not seen without it: her first clothes wait for it.
    if (cap) { hand(3, cap, true); worn = hat }
    const textures = {}
    for (const [clip, image] of images) {
      // One a frame: a sheet takes a few milliseconds to hand over, and she goes on breathing meanwhile.
      await new Promise(requestAnimationFrame)
      if (disposed) return null
      textures[clip] = hand(2, image)
    }
    return { id, textures, poses: Object.fromEntries(clips.map(clip => [clip, posesOf(hats[id], clip)])) }
  }
  const drop = worn => { for (const texture of Object.values(worn.textures)) gl.deleteTexture(texture) }
  /** One change at a time: another one asked for meanwhile follows when this one is done. */
  function change() {
    if (from !== to) return
    const next = { outfit, clip }
    if (to && to.outfit === outfit && to.clip === clip) return
    ;[from, to, changed] = [to ?? next, next, to ? performance.now() : -Infinity]
  }

  function draw(now) {
    request = requestAnimationFrame(draw)
    if (!to) return
    const box = canvas.getBoundingClientRect(), [width, height] = [box.width, box.height].map(size => Math.round(size * devicePixelRatio))
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
    gl.viewport(0, 0, width, height)
    const time = still ? 0 : ((now - start) % LOOP) / FRAME_MS, frame = Math.floor(time), between = time - frame, next = (frame + 1) % FRAMES
    const part = () => still ? 1 : Math.min(1, Math.max(0, (now - changed) / CHANGE_MS))
    if (from !== to && part() === 1) { if (from.outfit !== to.outfit) drop(from.outfit); from = to; change() }
    const passed = part(), mixed = passed * passed * (3 - 2 * passed)
    const own = [from, to].map(({ outfit: { poses }, clip: name }) => poses[name])
    const now1 = own.map(list => [0, 1, 2, 3].map(part => curve([-1, 0, 1, 2].map(step => list[(frame + step + FRAMES) % FRAMES][part]), between)))
    gl.uniform4fv(at.pose, now1[0].map((value, part) => value + (now1[1][part] - value) * mixed))
    gl.uniform4fv(at.poses, own.flatMap(list => [...list[frame], ...list[next]]))
    gl.uniform2fv(at.cells, [frame, next, frame, next].flatMap(cell => [cell % 4, Math.floor(cell / 4)]))
    gl.uniform1f(at.between, between); gl.uniform1f(at.change, mixed)
    for (const [unit, { outfit: worn, clip: name }] of [from, to].entries()) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, worn.textures[name]) }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  request = requestAnimationFrame(draw)

  return {
    /** Changes her clothes as soon as their pictures are there. The last choice counts. `hat` names an accessory; it stays on once it is. */
    async dress(id, hat = null) {
      wanted = id
      if (outfit?.id === id) return
      const worn = await wardrobe(id, hat)
      if (!worn) return
      if (wanted !== id || disposed) return drop(worn)
      if (outfit && outfit !== from?.outfit && outfit !== to?.outfit) drop(outfit)
      outfit = worn
      change()
    },
    play(name) { clip = name; if (outfit) change() },
    /** With reduced motion she keeps the first frame. */
    rest(on) { still = on },
    dispose() { disposed = true; cancelAnimationFrame(request); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
