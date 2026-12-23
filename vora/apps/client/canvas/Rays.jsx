/** Light falling into the canvas home from its upper right corner. Drawn small and stretched: it is soft anyway. */
import React, { useEffect, useRef } from 'react'

const SCALE = 0.5
const FRAME_MS = 1000 / 30
const LEAN = 0.05

const VERTEX = 'attribute vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }'
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float time, lean, shown, day;

float beam(float angle, float centre, float width) { float off = (angle - centre) / width; return exp(-off * off); }
float slow(float speed, float phase) { return .5 + .5 * sin(time * speed + phase); }

void main() {
  // The light stands just outside the corner; angles run from straight down to straight left.
  vec2 away = vec2(size.x - gl_FragCoord.x, size.y - gl_FragCoord.y) / size.y + vec2(.1, .07);
  float far = length(away);
  float angle = atan(away.x, away.y) + lean;
  float cool = 0., warm = 0.;
  for (int i = 0; i < 7; i++) {
    float n = float(i), at = .3 + .165 * n + .05 * sin(n * 5.3), sway = .03 * sin(time * (.09 + .017 * n) + n * 2.4);
    cool += beam(angle, at + sway, .05 + .026 * mod(n * 2., 3.)) * (.25 + .75 * slow(.17 + .023 * n, n * 1.9));
    warm += beam(angle, at + .1 - sway, .045 + .022 * mod(n, 3.)) * (.25 + .75 * slow(.13 + .019 * n, n * 3.1 + 1.));
  }
  // A wide glow holds the beams together, and all of it fades with the distance.
  float fan = beam(angle, .85, .52), reach = exp(-far * far * 2.6) + .16 * exp(-far * 2.2);
  cool = (cool * .3 + fan * .2) * reach;
  warm = (warm * .3 + fan * .14) * reach;
  float core = exp(-far * far * 16.) * .5;
  float grain = (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) / 255.;
  vec3 light = vec3(.62, .77, 1.) * cool + vec3(1., .86, .64) * warm + vec3(.9, .95, 1.) * core;
  light = (1. - exp(-light * 1.25)) * shown;
  float bright = max(light.r, max(light.g, light.b));
  if (day > .5) {
    // On a light ground the beams tint it instead.
    float cover = min(1., bright * .74) + grain;
    gl_FragColor = vec4(mix(vec3(.6, .76, .9), vec3(.96, .87, .68), smoothstep(.36, .72, warm / max(cool + warm + core, .001))) * cover, cover);
  } else gl_FragColor = vec4(light + grain, bright);
}`

function program(gl) {
  const made = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(made, shader)
  }
  gl.linkProgram(made)
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return null
  gl.useProgram(made)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(made, 'at')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  return Object.fromEntries(['size', 'time', 'lean', 'shown', 'day'].map(name => [name, gl.getUniformLocation(made, name)]))
}

/**
 * @param {object} props
 * @param {boolean} props.moving Whether it moves; still, it draws one frame.
 * @param {{ current: number }} props.pointer Pointer's place across the page, -1 to 1.
 */
export function Rays({ moving, pointer }) {
  const canvas = useRef(null)
  useEffect(() => {
    const node = canvas.current
    const options = { alpha: true, antialias: false, powerPreference: 'low-power' }
    const quick = node.getContext('webgl', { ...options, failIfMajorPerformanceCaveat: true })
    // Drawn by the processor it stays still, and without WebGL the page keeps its plain ground.
    const gl = quick ?? node.getContext('webgl', options)
    const runs = moving && Boolean(quick)
    const at = gl && program(gl)
    if (!at) return
    const root = document.documentElement
    let frame = 0, last = 0, lean = 0, started = performance.now()
    function draw(now) {
      const width = Math.max(1, Math.round(node.clientWidth * SCALE)), height = Math.max(1, Math.round(node.clientHeight * SCALE))
      if (node.width !== width || node.height !== height) { node.width = width; node.height = height; gl.viewport(0, 0, width, height) }
      lean += (pointer.current * LEAN - lean) * 0.04
      gl.uniform2f(at.size, width, height)
      gl.uniform1f(at.time, now / 1000)
      gl.uniform1f(at.lean, lean)
      gl.uniform1f(at.shown, runs ? Math.min(1, (now - started) / 900) : 1)
      gl.uniform1f(at.day, root.dataset.theme === 'light' ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    function loop(now) {
      frame = requestAnimationFrame(loop)
      if (now - last < FRAME_MS - 2) return
      last = now
      draw(now)
    }
    // A still picture is drawn anew for another size or theme.
    const again = () => { if (!runs) draw(40_000) }
    const size = new ResizeObserver(again), theme = new MutationObserver(again)
    size.observe(node)
    theme.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    if (runs) frame = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(frame); size.disconnect(); theme.disconnect() }
  }, [moving])
  return <canvas ref={canvas} className="canvas-rays" />
}
