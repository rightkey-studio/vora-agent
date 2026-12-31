/**
 * What was used hour by hour, read under the pointer or with the arrow keys.
 * Adapted from React Bits ActivityRibbon (MIT + Commons Clause, packages/ui/ReactBits-LICENSE.md) onto Vora's tokens and words.
 */
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Tooltip } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import './ribbon.css'

const clamp = (i, last) => Math.max(0, Math.min(last, Math.round(i)))
function Readout({ text, index, measure }) {
  const [roll, setRoll] = useState({
    from: { text, index },
    to: { text, index },
    direction: 1,
    position: 0,
    velocity: 0
  })
  const target = useRef({ text, index })
  const start = useRef(() => {})
  useLayoutEffect(() => {
    const wheel = { from: target.current, to: target.current, direction: 1, position: 0, velocity: 0 }
    let frame = 0
    let last = 0
    function settle() {
      cancelAnimationFrame(frame)
      frame = 0
      wheel.from = wheel.to = target.current
      wheel.position = wheel.velocity = 0
      setRoll({ ...wheel })
    }
    function tick(now) {
      const goal = target.current
      const reverse = (goal.index - wheel.from.index) * wheel.direction < 0
      const dest = goal.text === wheel.from.text ? 0 : goal.text === wheel.to.text ? 1 : reverse ? -1 : 2
      const dt = Math.max(0, Math.min((now - last) / 1000, 0.05))
      last = now
      const rate = dest === 2 || dest === -1 ? 18 : 27
      const distance = wheel.position - dest
      const slope = wheel.velocity + rate * distance
      const decay = Math.exp(-rate * dt)
      wheel.position = dest + (distance + slope * dt) * decay
      wheel.velocity = (wheel.velocity - rate * slope * dt) * decay
      if (dest === 2 && wheel.position >= 1) {
        wheel.from = wheel.to
        wheel.to = goal
        wheel.position -= 1
      } else if (dest === -1 && wheel.position <= 0) {
        wheel.to = wheel.from
        wheel.from = goal
        wheel.position += 1
      }
      if ((dest === 0 && wheel.position < 0.002) || (dest === 1 && wheel.position > 0.998)) {
        settle()
        return
      }
      setRoll({ ...wheel })
      frame = requestAnimationFrame(tick)
    }
    start.current = () => {
      const next = target.current
      if (still()) {
        settle()
        return
      }
      if (frame) {
        if (wheel.position < 0.03 && (next.index - wheel.from.index) * wheel.direction > 0) wheel.to = next
        return
      }
      if (next.text === wheel.from.text) {
        wheel.from = next
        return
      }
      wheel.direction = next.index >= wheel.from.index ? 1 : -1
      wheel.to = next
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    return () => cancelAnimationFrame(frame)
  }, [])
  useLayoutEffect(() => {
    target.current = { text, index }
    start.current()
  }, [text, index])
  const before = Array.from(roll.from.text)
  const after = Array.from(roll.to.text)
  const aligned = before.length === after.length
  const blur = Math.min(1.05, Math.abs(roll.velocity) * 0.072)
  const style = offset => {
    const y = (offset - roll.position) * roll.direction
    return {
      transform: `translateY(${y * 84}%) scaleY(${1 - y * y * 0.15})`,
      opacity: Math.min(1, (1 - Math.abs(y)) * 2.5),
      filter: blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : undefined
    }
  }
  return (
    <span className="activity-ribbon__number" data-measure={measure}>
      <span className="activity-ribbon__digits">
        {(aligned ? before : [roll.from.text]).map((char, i) => {
          const next = aligned ? after[i] : roll.to.text
          return (
            <span className="activity-ribbon__glyph" key={i}>
              {char === next ? (
                char
              ) : (
                <>
                  <span className="activity-ribbon__digit" style={style(0)}>
                    {char}
                  </span>
                  <span className="activity-ribbon__ghost" style={style(1)} data-in={next} />
                </>
              )}
            </span>
          )
        })}
      </span>
    </span>
  )
}

/** The curve through the values up to `now`, never above or below what it joins, and its height at any point of the day. */
function trace(data, now) {
  const values = data.slice(0, now + 1).map(p => p.value), hours = data.length - 1
  const peak = values.reduce((max, v) => Math.max(v, max), 0) || 1
  const order = 10 ** Math.floor(Math.log10(peak))
  const top = Math.ceil(peak / order) * order
  const last = values.length - 1
  const y = values.map(v => 100 - (v / top) * 100)
  const tangent = y.map((v, i) => {
    const left = v - y[i - 1],
      right = y[i + 1] - v
    if (!last) return 0
    if (i === 0) return right
    if (i === last) return left
    return left * right > 0 ? (2 * left * right) / (left + right) : 0
  })
  const step = 1000 / hours
  const d = y
    .map((v, i) => {
      if (i === 0) return `M0 ${v}`
      return `C${(i - 2 / 3) * step} ${y[i - 1] + tangent[i - 1] / 3} ${(i - 1 / 3) * step} ${v - tangent[i] / 3} ${i * step} ${v}`
    })
    .join('')
  const sampleY = f => {
    if (!last) return y[0]
    const i = Math.min(Math.floor(f * hours), last - 1)
    const u = Math.min(f * hours - i, 1)
    return y[i] + (y[i + 1] - y[i]) * u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * tangent[i] - u * tangent[i + 1])
  }
  return { d, sampleY, top, end: last * step }
}

/**
 * @param {object} props `data` are the hours (`{ label, value }`), `now` the last that has begun: the number is of all of them until one is pointed at,
 * `help` is a question mark after the label, `format` and `short` write a number whole and for the axis, `against` says what the change is measured by.
 */
export function ActivityRibbon({ data, now, label, help, unit, format, short, against }) {
  const n = data.length
  const [cursor, setCursor] = useState(null)
  const selected = cursor ?? now
  const [engaged, setEngaged] = useState(false)
  const graphic = useMemo(() => trace(data, now), [data, now])
  // The whole is the widest number there is.
  const measure = format(data.reduce((sum, point) => sum + point.value, 0))
  const id = useId().replaceAll(':', '')
  const plot = useRef(null)
  const fraction = selected / (n - 1)
  const progress = useRef(fraction)
  const layoutLabels = useRef(() => {})
  useEffect(() => {
    const el = plot.current
    const stamp = el.querySelector('[data-stamp]')
    const ticks = Array.from(el.querySelectorAll('[data-tick]'))
    const resize = () => {
      const width = el.clientWidth,
        half = stamp.offsetWidth / 2
      const boxes = ticks.map(tick => {
        const left = Number(tick.dataset.tick) * (width - tick.offsetWidth)
        return { tick, left, right: left + tick.offsetWidth }
      })
      layoutLabels.current = f => {
        const x = Math.min(width - 12, Math.max(12, width * f))
        for (const { tick, left, right } of boxes) {
          const gap = Math.max(left - x, x - right) - half
          tick.style.opacity = String(Math.max(0, Math.min(1, (gap - 4) / 12)))
        }
      }
      layoutLabels.current(progress.current)
    }
    const observer = new ResizeObserver(resize)
    for (const target of [el, stamp, ...ticks]) observer.observe(target)
    resize()
    return () => {
      observer.disconnect()
      layoutLabels.current = () => {}
    }
  }, [n])
  useEffect(() => {
    const el = plot.current
    const from = progress.current
    const duration = still() ? 0 : Math.min(260, 80 + Math.abs(from - fraction) * 350)
    let frame = 0
    const start = performance.now()
    function draw(now) {
      const t = duration ? Math.max(0, Math.min(1, (now - start) / duration)) : 1
      const f = fraction + (from - fraction) * (1 - t) ** 3
      progress.current = f
      layoutLabels.current(f)
      el.style.setProperty('--ac-x', `${f * 100}%`)
      el.style.setProperty('--ac-y', `${graphic.sampleY(f)}%`)
      if (t < 1 && from !== fraction) frame = requestAnimationFrame(draw)
    }
    draw(start)
    return () => cancelAnimationFrame(frame)
  }, [fraction, graphic])
  const current = data[selected]
  const leave = () => { setEngaged(false); setCursor(null) }
  const choose = i => setCursor(clamp(i, now))
  const point = e => {
    const bounds = e.currentTarget.getBoundingClientRect()
    if (bounds.width) choose(((n - 1) * (e.clientX - bounds.left)) / bounds.width)
  }
  const value = cursor === null ? measure : format(current.value)
  const prev = cursor === null ? 0 : data[selected - 1]?.value
  const delta = prev > 0 ? ((current.value - prev) / prev) * 100 : null
  const scale = [graphic.top, graphic.top / 2, 0]
  const labels = [0, Math.floor(n / 2), n - 1]
  return (
    <div
      className="activity-ribbon"
      style={{ '--ac-x': `${fraction * 100}%`, '--ac-y': `${graphic.sampleY(fraction)}%` }}
    >
      <div className="activity-ribbon__header">
        <span className="activity-ribbon__label">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M2 12V9m4 3V4m4 8V7m4 5V2" />
          </svg>
          {label}
          {help}
        </span>
        {delta !== null && (
          <Tooltip label={against}><span className="activity-ribbon__delta">
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ transform: delta < 0 ? 'scaleY(-1)' : undefined }}
            >
              <path d={delta === 0 ? 'M2 8h12' : 'M1.5 11.5 6 7l3 3 5.5-6M10 4h4.5v4.5'} />
            </svg>
            {delta > 0 ? '+' : ''}
            {delta.toFixed(1)}%
          </span></Tooltip>
        )}
      </div>
      <div className="activity-ribbon__line" aria-hidden="true">
        <Readout index={selected} text={value} measure={measure} />
        <span className="activity-ribbon__unit">{unit}</span>
      </div>
      <div className="activity-ribbon__chart">
        <div
          role="slider"
          aria-label={label}
          aria-valuetext={(cursor === null ? '' : current.label + ', ') + value + ' ' + unit}
          aria-valuenow={selected}
          aria-valuemin={0}
          aria-valuemax={now}
          tabIndex={0}
          className="activity-ribbon__plot"
          ref={plot}
          data-engaged={engaged}
          onKeyDown={e => {
            const page = Math.max(1, Math.floor(n / 10))
            const map = {
              ArrowLeft: selected - 1,
              ArrowDown: selected - 1,
              ArrowUp: selected + 1,
              ArrowRight: selected + 1,
              Home: 0,
              End: now,
              PageUp: selected + page,
              PageDown: selected - page
            }
            if (Object.prototype.hasOwnProperty.call(map, e.key)) {
              e.preventDefault()
              choose(map[e.key])
            }
          }}
          onPointerEnter={e => {
            if (e.pointerType === 'mouse') setEngaged(true)
          }}
          onPointerMove={e => {
            if (e.pointerType === 'mouse' || e.currentTarget.hasPointerCapture(e.pointerId)) point(e)
          }}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            e.currentTarget.focus({ preventScroll: true })
            setEngaged(true)
            point(e)
          }}
          onPointerLeave={e => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) leave()
          }}
          onLostPointerCapture={e => {
            if (e.pointerType !== 'mouse' || !e.currentTarget.matches(':hover')) leave()
          }}
          onFocus={e => {
            if (e.currentTarget.matches(':focus-visible')) setEngaged(true)
          }}
          onBlur={leave}
        >
          {scale.map((v, i) => <span aria-hidden="true" key={i} className="activity-ribbon__guide" style={{ top: `${i * 50}%` }} />)}
          <svg
            aria-hidden="true"
            className="activity-ribbon__curve"
            viewBox="0 0 1000 100"
            preserveAspectRatio="none"
            fill="none"
          >
            <defs>
              <linearGradient id={id} x1="0" x2="0" y1="0" y2="100" gradientUnits="userSpaceOnUse">
                <stop stopColor="var(--ac-ink)" stopOpacity=".4" />
                <stop offset="1" stopColor="var(--ac-ink)" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <path
              d={graphic.d}
              vectorEffect="non-scaling-stroke"
              stroke="currentColor"
              opacity=".23"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g style={{ clipPath: 'inset(-10% calc(100% - var(--ac-x)) -10% -1%) view-box' }}>
              <path d={graphic.d + `L${graphic.end} 100H0Z`} fill={`url(#${id})`} />
              <path
                d={graphic.d}
                vectorEffect="non-scaling-stroke"
                stroke="var(--ac-ink)"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>
          <div className="activity-ribbon__hairline" aria-hidden="true" />
          <div className="activity-ribbon__point" aria-hidden="true" />
          {labels.map(i => {
            const at = i / (n - 1)
            return <span key={i} aria-hidden="true" data-tick={at} className="activity-ribbon__tick" style={{ left: `${at * 100}%`, transform: `translateX(-${at * 100}%)`, opacity: 0 }}>{data[i].label}</span>
          })}
          <span data-stamp="" className="activity-ribbon__stamp" aria-hidden="true">
            {current.label}
          </span>
        </div>
        <div className="activity-ribbon__scale" aria-hidden="true">{scale.map((v, i) => <span key={i}>{short(v)}</span>)}</div>
      </div>
    </div>
  )
}
