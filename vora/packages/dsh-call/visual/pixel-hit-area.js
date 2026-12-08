// Canvas 2D rows and CSS rectangles both start at the top left.
export function alphaRectangles(pixels, width, height) {
  const rectangles = []
  let previous = new Map()
  for (let y = 0; y < height; y++) {
    const current = new Map()
    for (let x = 0; x < width;) {
      if (!pixels[(y * width + x) * 4 + 3]) { x++; continue }
      const start = x++
      while (x < width && pixels[(y * width + x) * 4 + 3]) x++
      const key = start + ':' + x, rectangle = previous.get(key) || { x: start, y, right: x, bottom: y }
      rectangle.bottom = y + 1; current.set(key, rectangle); previous.delete(key)
    }
    rectangles.push(...previous.values()); previous = current
  }
  rectangles.push(...previous.values())
  return rectangles.map(r => [r.x, r.y, r.right-r.x, r.bottom-r.y])
}
export function alphaClipPath(rectangles) {
  if (!rectangles.length) return 'inset(50%)'
  const n = value => Math.round(value * 1000) / 1000
  return `path('${rectangles.map(([x,y,w,h]) => `M${n(x)} ${n(y)}H${n(x+w)}V${n(y+h)}H${n(x)}Z`).join('')}')`
}
export function createPixelHitArea(canvas, onHitRegion = () => {}) {
  let pixels, rect, width = 0, height = 0
  return {
    update(data, frameWidth, frameHeight, placement, floating) {
      pixels = data; width = frameWidth; height = frameHeight; rect = placement
      const css = typeof getComputedStyle === 'function' ? getComputedStyle(canvas) : null
      const scaleX = (parseFloat(css?.width) || canvas.clientWidth) / canvas.clientWidth
      const scaleY = (parseFloat(css?.height) || canvas.clientHeight) / canvas.clientHeight
      const rows = alphaRectangles(pixels, width, height).map(([x,y,w,h]) => {
        const left = Math.max(0, rect.x+x*rect.width/width), top = Math.max(0, rect.y+y*rect.height/height)
        const right = Math.min(canvas.clientWidth, rect.x+(x+w)*rect.width/width), bottom = Math.min(canvas.clientHeight, rect.y+(y+h)*rect.height/height)
        return [left*scaleX, top*scaleY, (right-left)*scaleX, (bottom-top)*scaleY]
      }).filter(([, , w, h]) => w > 0 && h > 0)
      if (floating) canvas.style.setProperty('--eva-hit-region', alphaClipPath(rows))
      else canvas.style.removeProperty('--eva-hit-region')
      onHitRegion(rows)
    },
    contains(x, y) {
      if (!pixels || x < 0 || y < 0 || x >= canvas.clientWidth || y >= canvas.clientHeight) return false
      const column = Math.floor((x-rect.x)*width/rect.width), row = Math.floor((y-rect.y)*height/rect.height)
      return column >= 0 && row >= 0 && column < width && row < height && pixels[(row*width+column)*4+3] > 0
    },
    clear() { pixels = null; rect = null; canvas.style.removeProperty('--eva-hit-region'); onHitRegion([]) },
  }
}
