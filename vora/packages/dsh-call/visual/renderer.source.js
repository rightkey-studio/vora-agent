import { canvasPoint, clamp, dragPosition, mouthTarget, stageLayout, viewSettings } from './animation.js'
import { FollowEngine } from './follow-engine.js'
import { validateModelManifest } from './model-manifest.js'
import { createPixelHitArea } from './pixel-hit-area.js'
import { createIllustrationStage } from './illustration-stage.js'

const aborted = () => new DOMException('角色加载已取消', 'AbortError')
export async function createStage(options) {
  const { canvas, assetBase, manifest, signal, onStatus = () => {}, onError = () => {}, onMetrics = () => {}, onPositionChange = () => {}, onActivate = () => {}, onHitRegion = () => {}, getVoiceState = () => ({}), getSettings = () => ({}) } = options
  if (!(canvas instanceof HTMLCanvasElement)) throw TypeError('精灵图需要 canvas')
  validateModelManifest(manifest)
  if (viewSettings(getSettings()).presentation === 'immersive') return createIllustrationStage(options)
  const { frameWidth: fw, frameHeight: fh, columns, rows } = manifest.layout
  const loading = new AbortController(), cleanups = [], images = new Map(), urls = new Set()
  const follow = new FollowEngine(manifest), actions = new Map(manifest.actions.map(entry => [entry.id, entry]))
  const directions = new Map(manifest.directions.map(entry => [entry.coordinate.join(','), entry]))
  const transitions = new Map(manifest.transitions.coordinates.map((point, index) => [point.join(','), index]))
  let destroyed = false, frame = 0, previous = 0, clock = 0, pointer = null, tap = null, taps = 0, override = null, temporary = null
  let lastDraw = '', lastMetrics = 0, renderedFrames = 0, observer, context, scratchContext, hitArea, layout, placement, lastSettings, host
  const emit = (fn, value) => { try { fn(value) } catch (error) { console.error('[eva sprite]', error) } }
  const listen = (node, event, handler, options) => { node.addEventListener(event, handler, options); cleanups.push(() => node.removeEventListener(event, handler, options)) }
  const assertLive = () => { if (destroyed || loading.signal.aborted) throw aborted() }
  const settings = () => viewSettings(override || getSettings())
  function endDrag() {
    const start = tap; tap = null
    if (start && canvas.hasPointerCapture?.(start.id)) canvas.releasePointerCapture(start.id)
    canvas.style.removeProperty('cursor'); return start
  }
  function dispose() {
    if (destroyed) return
    destroyed = true; loading.abort(); cancelAnimationFrame(frame); frame = 0; endDrag()
    observer?.disconnect(); cleanups.splice(0).forEach(remove => remove()); hitArea?.clear()
    for (const image of images.values()) image.src = ''
    images.clear(); for (const url of urls) URL.revokeObjectURL(url); urls.clear()
    context?.clearRect(0, 0, canvas.width, canvas.height)
  }
  if (signal?.aborted) { dispose(); throw aborted() }
  if (signal) listen(signal, 'abort', dispose, { once: true })
  async function loadImage(entry) {
    const response = await fetch(new URL(entry.file, new URL(assetBase, location.href)), { signal: AbortSignal.any([loading.signal, AbortSignal.timeout(30000)]) })
    if (!response.ok) throw Error(`角色图集读取失败 (${response.status})`)
    const blob = await response.blob(); assertLive()
    const url = URL.createObjectURL(blob); urls.add(url)
    const image = new Image(); images.set(entry.file, image)
    await new Promise((resolve, reject) => {
      const finish = error => { clearTimeout(timer); image.onload = image.onerror = null; loading.signal.removeEventListener('abort', cancel); error ? reject(error) : resolve() }
      const cancel = () => finish(aborted())
      const timer = setTimeout(() => finish(Error('角色图集解码超时')), 30000)
      loading.signal.addEventListener('abort', cancel, { once: true })
      image.onload = () => finish(image.naturalWidth === fw*columns && image.naturalHeight === fh*rows ? null : Error('角色图集尺寸无效'))
      image.onerror = () => finish(Error('角色图集无法解码'))
      image.src = url
    })
    assertLive()
    URL.revokeObjectURL(url); urls.delete(url)
  }
  try {
    emit(onStatus, 'loading')
    await Promise.all([...new Map([...manifest.actions, ...manifest.directions, manifest.transitions].map(entry => [entry.file, entry])).values()].map(loadImage))
    assertLive()
    context = canvas.getContext('2d')
    const scratch = document.createElement('canvas'); scratch.width = fw; scratch.height = fh
    scratchContext = scratch.getContext('2d', { willReadFrequently: true })
    if (!context || !scratchContext) throw Error('浏览器无法创建角色画布')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    hitArea = createPixelHitArea(canvas, onHitRegion)
    function resize() {
      if (destroyed) return
      const view = settings(), width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight)
      const ratio = Math.min(devicePixelRatio || 1, 2)
      if (canvas.width !== Math.round(width*ratio) || canvas.height !== Math.round(height*ratio)) { canvas.width = Math.round(width*ratio); canvas.height = Math.round(height*ratio) }
      if (canvas.parentElement !== host) { host = canvas.parentElement; observer.disconnect(); observer.observe(canvas); if (host) observer.observe(host) }
      const style = view.presentation === 'immersive' && host ? getComputedStyle(host) : null
      const inset = side => Math.max(0, parseFloat(style?.[side]) || 0)
      const left = inset('paddingLeft'), top = inset('paddingTop')
      placement = { width: Math.max(1, width-left-inset('paddingRight')), height: Math.max(1, height-top-inset('paddingBottom')) }
      layout = stageLayout(placement.width, placement.height, fw, fh, view); layout.x += left; layout.y += top
      if (lastSettings?.presentation !== view.presentation) { endDrag(); hitArea.clear() }
      lastSettings = view; lastDraw = ''
    }
    const point = event => canvasPoint({ x: event.clientX, y: event.clientY }, canvas.getBoundingClientRect(), { width: canvas.clientWidth, height: canvas.clientHeight })
    const pageVisible = () => !document.hidden || settings().presentation === 'floating'
    function render(now) {
      frame = 0
      if (destroyed || !pageVisible()) return
      try {
        const delta = previous ? clamp(now-previous, 0, 64) : 0; previous = now
        const view = settings(), moving = view.motion && !reduced.matches
        if (!lastSettings || ['x','y','scale','presentation'].some(key => view[key] !== lastSettings[key])) resize()
        if (moving) clock += delta
        const target = pointer && canvasPoint(pointer, canvas.getBoundingClientRect(), { width: canvas.clientWidth, height: canvas.clientHeight })
        if (view.tracking && moving && target) follow.pointer((target.x-layout.x)/Math.max(1,layout.width*.65), (target.y-(layout.y-layout.height*.24))/Math.max(1,layout.height*.42))
        else follow.setTarget(0, 0)
        if (moving) follow.tick(delta)
        const mouth = mouthTarget(getVoiceState() || {}, clock/1000)
        if (temporary && clock >= temporary.until) temporary = null
        const action = mouth > 0 ? 'talk' : temporary?.id || view.action
        let entry = actions.get(action), index = moving ? Math.floor(clock*entry.fps/1000)%16 : 0, direction = 'center', turning = false
        if (action === 'idle' && moving) {
          const sample = follow.sample(), key = [sample.x/2,sample.y/2].join(',')
          entry = sample.middle ? manifest.transitions : directions.get(key)
          index = sample.middle ? transitions.get(key) : sample.frame
          direction = sample.middle ? key : entry.id; turning = sample.turning
        }
        const rect = { x: layout.x-layout.width/2, y: layout.y-layout.height/2, width: layout.width, height: layout.height }
        const key = `${entry.file}:${index}`
        if (lastDraw !== key) {
          const sx = index%columns*fw, sy = Math.floor(index/columns)*fh
          context.setTransform(canvas.width/canvas.clientWidth, 0, 0, canvas.height/canvas.clientHeight, 0, 0)
          context.imageSmoothingEnabled = manifest.smoothing; context.imageSmoothingQuality = 'high'; context.clearRect(0,0,canvas.clientWidth,canvas.clientHeight)
          context.drawImage(images.get(entry.file), sx,sy,fw,fh,rect.x,rect.y,rect.width,rect.height)
          scratchContext.clearRect(0,0,fw,fh); scratchContext.drawImage(images.get(entry.file),sx,sy,fw,fh,0,0,fw,fh)
          hitArea.update(scratchContext.getImageData(0,0,fw,fh).data,fw,fh,rect,view.presentation === 'floating')
          lastDraw = key; renderedFrames++
        }
        if (now-lastMetrics >= 200) { emit(onMetrics,{ action, spriteFrame:index, direction, turning, mouth, renderedFrames, positionX:view.x, positionY:view.y, width:canvas.clientWidth, height:canvas.clientHeight }); lastMetrics=now }
        frame = requestAnimationFrame(render)
      } catch (error) { emit(onError,error); emit(onStatus,'error'); dispose() }
    }
    function visibility() {
      endDrag(); cancelAnimationFrame(frame); frame=0; previous=0
      if (pageVisible() && !destroyed) { resize(); frame=requestAnimationFrame(render); emit(onStatus,'ready') }
      else if (!destroyed) emit(onStatus,'paused')
    }
    function action(id) {
      if (destroyed || !actions.has(id)) return false
      temporary = id === 'idle' ? null : {id,until:clock+16000/actions.get(id).fps}; lastDraw=''; return true
    }
    listen(window,'pointermove',event => { if(event.pointerType !== 'touch') pointer={x:event.clientX,y:event.clientY} },{passive:true})
    listen(document,'pointerleave',() => { pointer=null })
    listen(window,'blur',() => { pointer=null; endDrag(); taps=0 })
    listen(canvas,'pointerdown',event => {
      if(event.button !== 0 || tap) return
      const p=point(event)
      if(!hitArea.contains(p.x,p.y)) { taps=0; return }
      tap={id:event.pointerId,x:event.clientX,y:event.clientY,point:p,view:settings(),dragging:false}
      canvas.setPointerCapture?.(event.pointerId); canvas.style.cursor='grabbing'; event.preventDefault()
    })
    listen(canvas,'pointermove',event => {
      if(!tap) { const p=point(event); canvas.style.cursor=hitArea.contains(p.x,p.y)?'grab':''; return }
      if(tap.id !== event.pointerId || Math.hypot(event.clientX-tap.x,event.clientY-tap.y)<=6) return
      tap.dragging=true; taps=0
      if(tap.view.presentation !== 'floating') emit(onPositionChange,dragPosition(tap,point(event),placement))
    })
    listen(canvas,'pointerup',event => {
      if(!tap || tap.id !== event.pointerId) return
      const start=endDrag()
      if(start.dragging || Math.hypot(event.clientX-start.x,event.clientY-start.y)>6) return
      taps=Math.min(2,taps+1); action('acknowledge')
    })
    listen(canvas,'dblclick',event => { if(taps===2 && settings().presentation==='floating') { event.preventDefault(); emit(onActivate) }; taps=0 })
    for(const name of ['pointercancel','lostpointercapture']) listen(canvas,name,event => { if(tap?.id===event.pointerId) { endDrag(); taps=0 } })
    listen(document,'visibilitychange',visibility); listen(reduced,'change',visibility)
    observer=new ResizeObserver(resize); resize(); visibility()
    return { dispose, action, setView(value) { override=value; resize() }, setPointer(value) { pointer=value && Number.isFinite(value.x) && Number.isFinite(value.y) ? value : null } }
  } catch(error) { const canceled=signal?.aborted || error.name==='AbortError'; if(!destroyed && !canceled) { emit(onError,error); emit(onStatus,'error') }; dispose(); throw canceled?aborted():error }
}
