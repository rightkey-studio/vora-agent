import { canvasPoint, dragPosition, stageLayout, viewSettings } from './animation.js'

export async function createIllustrationStage({ canvas, assetBase, manifest, signal, getSettings = () => ({}), onStatus = () => {}, onError = () => {}, onMetrics = () => {}, onPositionChange = () => {} }) {
  const image = new Image(), loading = new AbortController(), cleanups = []
  const aborted = () => new DOMException('立绘加载已取消', 'AbortError')
  let destroyed = false, observer, url, context, pixels, rect, placement, viewOverride, drag, renderedFrames = 0, lastLayout = ''
  const settings = () => viewSettings(viewOverride || getSettings())
  const listen = (node, event, handler, options) => { node.addEventListener(event, handler, options); cleanups.push(() => node.removeEventListener(event, handler, options)) }
  function endDrag() {
    const start = drag; drag = null
    if (start && canvas.hasPointerCapture?.(start.id)) canvas.releasePointerCapture(start.id)
    canvas.style.removeProperty('cursor')
  }
  function dispose() {
    if (destroyed) return
    destroyed = true; loading.abort(); observer?.disconnect(); endDrag()
    cleanups.splice(0).forEach(fn => fn()); image.src = ''; pixels = null
    if (url) URL.revokeObjectURL(url)
    context?.clearRect(0, 0, canvas.width, canvas.height)
  }
  if (signal?.aborted) { dispose(); throw aborted() }
  if (signal) listen(signal, 'abort', dispose, { once: true })
  try {
    onStatus('loading')
    const resource = manifest.illustration
    const response = await fetch(new URL(resource.file, new URL(assetBase, location.href)), { signal: AbortSignal.any([loading.signal, AbortSignal.timeout(30000)]) })
    if (!response.ok) throw Error(`立绘读取失败 (${response.status})`)
    const blob = await response.blob()
    if (destroyed) throw aborted()
    url = URL.createObjectURL(blob)
    await new Promise((resolve, reject) => {
      const finish = error => { clearTimeout(timer); image.onload = image.onerror = null; loading.signal.removeEventListener('abort', cancel); error ? reject(error) : resolve() }
      const cancel = () => finish(aborted())
      const timer = setTimeout(() => finish(Error('立绘解码超时')), 30000)
      loading.signal.addEventListener('abort', cancel, { once: true })
      image.onload = () => finish(image.naturalWidth === resource.width && image.naturalHeight === resource.height ? null : Error('立绘尺寸无效'))
      image.onerror = () => finish(Error('立绘无法解码'))
      image.src = url
    })
    if (destroyed) throw aborted()
    URL.revokeObjectURL(url); url = null
    context = canvas.getContext('2d')
    const mask = document.createElement('canvas'); mask.width = 256; mask.height = 384
    const maskContext = mask.getContext('2d', { willReadFrequently: true })
    if (!context || !maskContext) throw Error('浏览器无法创建立绘画布')
    maskContext.drawImage(image, 0, 0, 256, 384)
    pixels = maskContext.getImageData(0, 0, 256, 384).data
    // Where the character stands, as shares of the picture: the lowest painted row and the middle of what is painted just above it.
    const foot = (() => {
      const painted = (x, y) => pixels[(y*256+x)*4+3] >= 128
      let bottom = 383
      while (bottom > 0 && !Array.from({ length: 256 }, (_, x) => painted(x, bottom)).some(Boolean)) bottom--
      let left = 255, right = 0
      for (let y = Math.max(0, bottom-24); y <= bottom; y++) for (let x = 0; x < 256; x++) if (painted(x, y)) { left = Math.min(left, x); right = Math.max(right, x) }
      return { x: left <= right ? (left+right+1)/512 : .5, y: (bottom+1)/384 }
    })()
    function draw() {
      if (destroyed) return
      const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight), ratio = Math.min(devicePixelRatio || 1, 2)
      const style = canvas.parentElement ? getComputedStyle(canvas.parentElement) : null
      const inset = side => Math.max(0, parseFloat(style?.[side]) || 0)
      const left = inset('paddingLeft'), top = inset('paddingTop'), view = settings()
      placement = { width: Math.max(1, width-left-inset('paddingRight')), height: Math.max(1, height-top-inset('paddingBottom')) }
      const layoutKey = [width,height,ratio,left,top,placement.width,placement.height,view.x,view.y,view.scale].join(':')
      if (layoutKey === lastLayout) return
      const layout = stageLayout(placement.width, placement.height, resource.width, resource.height, view)
      rect = { x: left+layout.x-layout.width/2, y: top+layout.y-layout.height/2, width: layout.width, height: layout.height }
      canvas.width = Math.round(width*ratio); canvas.height = Math.round(height*ratio)
      context.setTransform(canvas.width/width, 0, 0, canvas.height/height, 0, 0)
      context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high'
      context.clearRect(0, 0, width, height)
      context.drawImage(image, rect.x, rect.y, rect.width, rect.height)
      lastLayout = layoutKey
      onMetrics({ action: 'static', direction: 'center', spriteFrame: 0, mouth: 0, renderedFrames: ++renderedFrames, width, height, positionX: view.x, positionY: view.y, footX: rect.x+foot.x*rect.width, footY: rect.y+foot.y*rect.height, figureWidth: rect.width })
    }
    const point = event => canvasPoint({ x: event.clientX, y: event.clientY }, canvas.getBoundingClientRect(), { width: canvas.clientWidth, height: canvas.clientHeight })
    const contains = p => {
      const x = Math.floor((p.x-rect.x)*256/rect.width), y = Math.floor((p.y-rect.y)*384/rect.height)
      return x >= 0 && x < 256 && y >= 0 && y < 384 && pixels[(y*256+x)*4+3] >= 128
    }
    listen(canvas, 'pointerdown', event => {
      if (event.button !== 0 || drag || !contains(point(event))) return
      drag = { id: event.pointerId, point: point(event), view: settings(), x: event.clientX, y: event.clientY }
      canvas.setPointerCapture?.(event.pointerId); canvas.style.cursor = 'grabbing'; event.preventDefault()
    })
    listen(canvas, 'pointermove', event => {
      if (!drag) { canvas.style.cursor = contains(point(event)) ? 'grab' : ''; return }
      if (drag.id === event.pointerId && Math.hypot(event.clientX-drag.x, event.clientY-drag.y) > 6) onPositionChange(dragPosition(drag, point(event), placement))
    })
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(canvas, event, e => { if (drag?.id === e.pointerId) endDrag() })
    listen(window, 'blur', endDrag)
    listen(window, 'resize', draw)
    listen(document, 'visibilitychange', () => { endDrag(); if (!document.hidden) draw() })
    observer = new ResizeObserver(draw); observer.observe(canvas); if (canvas.parentElement) observer.observe(canvas.parentElement)
    draw(); onStatus('ready')
    return { dispose, action: () => false, setPointer() {}, setView(value) { viewOverride = value; draw() } }
  } catch (error) {
    const canceled = destroyed || signal?.aborted || error.name === 'AbortError'
    if (!canceled) { onError(error); onStatus('error') }
    dispose(); throw canceled ? aborted() : error
  }
}
