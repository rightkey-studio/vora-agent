/**
 * A ball of moving cloud that shows what someone is doing: resting, listening, thinking or speaking.
 * Adapted from React Bits SignalOrb (MIT + Commons Clause, ReactBits-LICENSE.md). The shader is theirs.
 */
import React, { useEffect, useRef } from 'react'
import './orb.css'

/** How fast the currents move in each state. */
const RATES = { idle: .065, listening: .44, thinking: .82, speaking: .94 }
/** Resting, the cloud barely moves: half the frames look the same and cost half as much. */
const RESTING_FRAME = 30

const VERTEX = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform float time;
uniform vec2 resolution;
uniform vec3 tint;
uniform vec3 light;
uniform vec2 cursor;
uniform vec4 motion;
uniform float intensity;
out vec4 color;

float grain(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x),
             mix(grain(i + vec2(0, 1)), grain(i + 1.0), f.x), f.y) - 0.5;
}

float haze(vec2 p) {
  mat2 m = mat2(1.69, 1.27, -1.27, 1.69);
  return noise(p) + 0.48 * noise(m*p) + 0.24 * noise(m*m*p) + 0.12 * noise(m*m*m*p);
}

float speechRipple(float a, float t, float energy) {
  float roll = sin(2.0*a + t*3.1 + 0.6*sin(2.4*t));
  float swell = sin(3.0*a - t*3.9 + 1.2*sin(1.9*t));
  float ripple = sin(5.0*a + t*5.8 + roll) + 0.5*sin(7.0*a - t*4.4 + swell);
  return (0.51 + 0.49*energy) * (0.038*roll + 0.045*swell + 0.019*ripple);
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.x * 2.0 - 1.0;
  float t = time;
  float energy = motion.x, listen = motion.y, wave = motion.z, speak = motion.w;
  float small = 1.0 - smoothstep(36.0, 124.0, resolution.y);
  float radius = 0.84 + 0.024*listen + 0.006*sin(t*2.0) + energy*0.076 - 0.018*speak;
  float ripple = speechRipple(atan(uv.y, uv.x + 0.00001), t, energy);
  ripple *= speak * smoothstep(0.0, 0.68, length(uv));
  float peak = max(0.0, radius + ripple - 0.92);
  radius += ripple - peak * peak / (peak + 0.07);

  vec2 p = uv / radius;
  float phase = (5.1 - small*0.4)*p.x - 3.2*t + 0.34*sin(p.x*2.4 + t*1.6) - cursor.x*0.7;
  float crest = sin(phase);
  float swell = 0.5 + 0.5*sin(2.2*t);
  p /= vec2(1.0 + wave*0.032, 1.0 - wave*0.059);
  p.y -= wave * (0.03 + 0.019*swell) * crest;
  float d = length(p) - 1.0;
  float aa = max(1.0/resolution.x, 0.5*fwidth(d));
  float coverage = 1.0 - smoothstep(-aa, aa, d);
  if (coverage <= 0.0) { color = vec4(0.0); return; }

  vec3 mist = mix(light, vec3(1.0), 0.65);
  vec3 deep = tint * vec3(0.17, 0.14, 0.28);
  float z = sqrt(max(0.0, 1.0 - dot(p, p)));
  float arc = 1.0 - z;
  vec2 q = p - cursor * vec2(0.12, 0.16) * z;
  q *= 1.0 + 0.80*arc;
  float angle = (0.18 + 0.24*sin(0.82*t) + (0.56 + speak*0.32)*z) * (1.0 - 0.63*wave);
  q = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * q;
  float band = (0.23 + 0.094*swell) * sin(phase + 2.1*arc);
  q.y -= 0.54*arc;
  q.y += mix(0.24*sin(q.x*3.6 - t*1.3), -0.46*band, wave) - energy*0.22 + ripple*0.85;

  vec2 drift = vec2(haze(q*1.45 - vec2(t*0.42, 0.7)), haze(q*1.15 + vec2(2.0, t*0.36)));
  vec2 flow = q + 0.62*drift;
  float vapor = haze(flow*1.7 - vec2(0.31*t, 0.0));
  float wisps = haze(flow*vec2(2.6, 6.4) + vapor*0.78 - t*0.16);
  float h = q.y - 0.54*wave*band + (0.44*drift.y + 0.36*vapor + (1.0-small)*0.092*wisps)*(1.0 - 0.30*wave);

  float shade = 0.26*vapor + 0.35*drift.x - 0.18*drift.y;
  float offset = p.x + 0.27 + shade;
  float beam = exp(-1.85*offset*offset);
  float cloud = h + 0.072*wisps*(1.0-small) + 0.10*drift.y;
  float height = p.y + 0.61*drift.y + 0.15*vapor;
  vec3 air = mix(tint, light, 0.49 + 0.41*beam);
  vec3 sky = mix(air, tint*0.54, smoothstep(0.06, 1.57, height)*(0.77 + 0.23*wave));
  float density = smoothstep(-0.15, 0.28 + 0.06*wave, cloud);
  float scatter = smoothstep(-0.41, 0.16, h)*(1.0 - smoothstep(0.12, 0.68, cloud));
  sky = mix(sky, mist, (0.22 + 0.69*beam - 0.08*wave + 0.09*small)*scatter);

  float wake = p.y + 0.25 - 0.23*sin(phase + 0.84 + 2.3*arc) + 0.26*vapor;
  float fold = mix(h + 0.34 + 0.37*drift.x - 0.14*flow.x, wake, 0.55*wave);
  float front = smoothstep(-0.32, 0.13, fold);
  vec3 base = mix(deep, tint*0.94, smoothstep(-0.95, 0.0, h - shade));
  base = mix(base, light, 0.52*front*smoothstep(-0.45, 0.21, h + shade + 0.16));
  vec3 col = mix(base, sky, density);
  col = mix(col, deep, 0.44*(1.0-front));
  float layer = 1.0 - smoothstep(0.0, 0.21, abs(fold + 0.07*vapor));
  col = mix(col, light, layer*(0.035 + 0.20*beam));

  vec3 keyDir = normalize(vec3(-0.50, 0.58, 0.64) + vec3(cursor*0.14, 0.0));
  float key = dot(vec3(p, z), keyDir);
  float fill = smoothstep(-0.12, 0.98, dot(p, vec2(0.76, -0.65)));
  float rim = arc*arc;
  float diffuse = smoothstep(-0.18, 0.88, key + 0.10*shade);
  col *= 0.23 + 0.85*diffuse;
  col = mix(col, mist, 0.18*smoothstep(0.62, 1.0, key + 0.11*shade));
  col += tint * fill * (0.17 + 0.65*arc);
  col = mix(col, light, rim*(0.2 + 0.46*fill + 0.52*smoothstep(-0.31, 0.65, key)));
  col = pow(max(col, vec3(0.001)), vec3(1.0 / max(0.01, intensity)));
  col += (grain(gl_FragCoord.xy) - 0.5) * 0.068 * (1.0-small);
  color = vec4(clamp(col, 0.0, 1.0) * coverage, coverage);
}`

function createProgram(gl) {
  const program = gl.createProgram()
  if (!program) return null
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type)
    if (!shader) continue
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  return program
}

/** @param {string} hex `#rgb` or `#rrggbb`. @returns {number[]} Red, green and blue from 0 to 1. */
export function channels(hex) {
  const raw = hex.replace('#', '')
  const value = parseInt(raw.length === 3 ? Array.from(raw, digit => digit + digit).join('') : raw, 16)
  return [value >> 16 & 255, value >> 8 & 255, value & 255].map(part => part / 255)
}

/** @param {string} hex `#rgb` or `#rrggbb`. @returns {string} The highlight that goes with a color: the same color on its way to white. */
export const lightOf = hex => '#' + channels(hex).map(part => Math.round((part + (1 - part) * .56) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()

/**
 * @param {object} props
 * @param {'idle' | 'listening' | 'thinking' | 'speaking'} [props.state]
 * @param {number | (() => number)} [props.level] Loudness from 0 to 1, or what answers it for each frame. Without it listening and speaking keep a rhythm of their own.
 * @param {string} [props.color] Deep color of the cloud, in hex.
 * @param {string} [props.highlight] Light above the cloud, in hex.
 * @param {number} [props.size] Diameter in pixels, never wider than what it is placed in.
 * @param {number} [props.speed] @param {number} [props.intensity] Brightness. @param {number} [props.sensitivity] How much it answers to loudness.
 * @param {boolean} [props.followPointer] The cloud leans toward the pointer.
 * @param {boolean} [props.paused] Stands still in its present shape.
 * @param {React.ReactNode} [props.children] Stands on the ball, such as a face.
 * @param {() => void} [props.onClick] Makes it a button. Everything else a button takes is passed on, so a tooltip or a menu can hold it.
 */
export const SignalOrb = React.forwardRef(function SignalOrb({ state = 'thinking', level, size = 204, color = '#2852f5', highlight = '#7ec9ff', speed = 1, intensity = 1, sensitivity = 1,
  followPointer = true, paused = false, onClick, className = '', style, children, 'aria-label': label, ...rest }, ref) {
  const canvas = useRef(null)
  const settings = useRef(null)
  settings.current ??= { state, level, color, highlight, speed, intensity, sensitivity, followPointer, paused }
  const update = useRef(() => {})
  useEffect(() => {
    settings.current = { state, level, color, highlight, speed, intensity, sensitivity, followPointer, paused }
    update.current()
  }, [state, level, color, highlight, speed, intensity, sensitivity, followPointer, paused])
  const pressed = Boolean(onClick)
  useEffect(() => {
    const element = canvas.current
    const gl = element.getContext('webgl2', { antialias: false, depth: false })
    if (!gl) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible = true, frame = 0, previous = 0, time = 0
    let x = 0, y = 0, leanX = 0, leanY = 0
    let program = null, uniforms = {}
    let last = settings.current, energy = 0
    let velocity = RATES[last.state] ?? RATES.thinking
    const now = { listening: Number(last.state === 'listening'), thinking: Number(last.state === 'thinking'), speaking: Number(last.state === 'speaking') }

    function stop() {
      cancelAnimationFrame(frame)
      frame = 0
      previous = 0
    }
    function paint(at) {
      frame = 0
      if (!visible || !program) return
      const options = settings.current
      const still = reduced.matches || options.paused
      const settled = options.state === 'idle' && last === options && velocity - RATES.idle < .01 && Math.abs(leanX - x) + Math.abs(leanY - y) < .01
      if (!still && settled && previous && at - previous < 1000 / RESTING_FRAME - 4) {
        frame = requestAnimationFrame(paint)
        return
      }
      const passed = previous ? Math.min(.05, (at - previous) / 1000) : .016
      const freeze = options.paused && previous !== 0 && last.state === options.state && last.level === options.level
      const step = still ? Number(!freeze) : 1 - Math.exp(-passed * 7.5)
      previous = at
      last = options
      velocity += ((RATES[options.state] ?? RATES.thinking) - velocity) * step
      for (const name of Object.keys(now)) now[name] += (Number(options.state === name) - now[name]) * step
      const speech = .16 + .68 * Math.abs(Math.sin(8 * time) * Math.sin(5.4 * time + .72))
      const told = typeof options.level === 'function' ? options.level() : options.level
      const signal = told ?? now.speaking * speech + now.listening * (.24 + .15 * Math.sin(time * 5))
      const loudness = Math.max(0, Math.min(1, signal * options.sensitivity))
      if (!freeze) energy += (loudness - energy) * (still ? 1 : 1 - Math.exp(-passed * 16))
      if (!still) time += passed * velocity * options.speed
      const leans = options.followPointer && !still
      leanX += ((leans ? x : 0) - leanX) * step
      leanY += ((leans ? y : 0) - leanY) * step
      gl.uniform1f(uniforms.time, time)
      gl.uniform2f(uniforms.cursor, leanX, leanY)
      gl.uniform4f(uniforms.motion, energy, now.listening, now.thinking, now.speaking)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (!still) frame = requestAnimationFrame(paint)
    }
    function sync() {
      if (!program) return
      const options = settings.current
      gl.uniform1f(uniforms.intensity, options.intensity)
      gl.uniform3fv(uniforms.tint, channels(options.color))
      gl.uniform3fv(uniforms.light, channels(options.highlight))
      if (visible && !frame) frame = requestAnimationFrame(paint)
    }
    function resize() {
      if (!program) return
      const wide = element.clientWidth
      const density = wide < 100 ? 3 : Math.min(devicePixelRatio, 2)
      const pixels = Math.max(1, Math.min(900, Math.round(wide * density)))
      element.width = element.height = pixels
      gl.viewport(0, 0, pixels, pixels)
      gl.uniform2f(uniforms.resolution, pixels, wide)
      sync()
    }
    function start() {
      program = createProgram(gl)
      if (!program) return
      uniforms = Object.fromEntries(['time', 'intensity', 'resolution', 'tint', 'light', 'cursor', 'motion'].map(name => [name, gl.getUniformLocation(program, name)]))
      resize()
      element.dataset.ready = ''
    }
    function lost(event) {
      event.preventDefault()
      stop()
      program = null
      delete element.dataset.ready
    }
    function move(event) {
      if (!settings.current.followPointer || reduced.matches) return
      const box = element.getBoundingClientRect()
      x = (event.clientX - box.left) / box.width * 2 - 1
      y = 1 - (event.clientY - box.top) / box.height * 2
    }
    function leave() { x = y = 0 }
    const sizes = new ResizeObserver(resize)
    const sight = new IntersectionObserver(entries => {
      visible = entries.at(-1).isIntersecting
      if (visible) sync()
      else stop()
    })
    start()
    update.current = sync
    sizes.observe(element)
    sight.observe(element)
    reduced.addEventListener('change', sync)
    const heard = { webglcontextlost: lost, webglcontextrestored: start, pointermove: move, pointerleave: leave }
    for (const [name, listener] of Object.entries(heard)) element.addEventListener(name, listener)
    return () => {
      update.current = () => {}
      stop()
      sizes.disconnect()
      sight.disconnect()
      reduced.removeEventListener('change', sync)
      for (const [name, listener] of Object.entries(heard)) element.removeEventListener(name, listener)
      if (program) {
        gl.useProgram(null)
        gl.deleteProgram(program)
      }
    }
  }, [pressed])
  const Tag = pressed ? 'button' : 'div'
  return <Tag ref={ref} type={pressed ? 'button' : undefined} role={pressed ? undefined : 'img'} aria-label={label} {...rest} onClick={onClick} data-doing={state}
    className={'signal-orb ' + className} style={{ width: size, '--orb-tint': color, '--orb-light': highlight, ...style }}>
    <span className="signal-orb-glow" aria-hidden="true" />
    <canvas ref={canvas} className="signal-orb-surface" aria-hidden="true" />
    {children}
  </Tag>
})
