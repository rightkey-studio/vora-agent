/** Text on the glass of menus and cards stays readable whatever picture lies behind it (DESIGN.md §5.1). */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const css = readFileSync(new URL('index.css', import.meta.url), 'utf8')
const [light, dark] = [0, 1].map(at => name => [...css.matchAll(new RegExp(`^  ${name}: (.+);$`, 'gm'))][at][1])
const grey = hex => { const digits = hex.slice(1); return parseInt(digits.length === 3 ? digits[0] + digits[0] : digits.slice(0, 2), 16) / 255 }
const luminance = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
const contrast = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + .05) / (low + .05) }
const clamp = value => Math.min(1, Math.max(0, value))

/** What a grey becomes behind the panel: blur and saturation leave an even grey as it is. */
function behind(filter, value) {
  for (const [, name, amount] of filter.matchAll(/(contrast|brightness)\(([\d.]+)\)/g)) value = clamp(name === 'contrast' ? (value - .5) * amount + .5 : value * amount)
  return value
}

for (const [name, of, elevate] of [['light', light, '--vora-canvas'], ['dark', dark, '--vora-control']]) {
  test(`muted text on the ${name} panel keeps 4.5:1 over black and over white`, () => {
    const share = Number(/(\d+)%/.exec(of('--vora-glass-panel'))[1]) / 100
    for (const picture of [0, 1]) {
      const ground = share * grey(of(elevate)) + (1 - share) * behind(of('--vora-glass-panel-filter'), picture)
      assert.ok(contrast(grey(of('--vora-muted')), ground) >= 4.5, `${picture ? 'white' : 'black'}: ${contrast(grey(of('--vora-muted')), ground).toFixed(2)}`)
    }
  })
}
