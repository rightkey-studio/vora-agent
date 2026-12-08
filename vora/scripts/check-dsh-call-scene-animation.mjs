import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FollowEngine,DIRECTIONS,axisDirection} from '../packages/dsh-call/visual/follow-engine.js';
const spec=JSON.parse(readFileSync(new URL('../packages/dsh-call/assets/sprites/eva/manifest.json',import.meta.url)));
const checks=[];
function check(name,fn){fn();checks.push({name,passed:true});}
const engine=()=>new FollowEngine(spec);
const advance=(e,ms,inspect=()=>{})=>{for(let n=0;n<ms;n+=10){e.tick(Math.min(10,ms-n));inspect(e.sample());}};
check('Nine stationary directions continue all 16 frames',()=>{for(const d of DIRECTIONS){const e=engine();e.setTarget(d.x,d.y);advance(e,1200);const seen=new Set();advance(e,6800,s=>{assert.equal(s.x,d.x);assert.equal(s.y,d.y);seen.add(s.frame);});assert.equal(seen.size,16);}});
check('All 72 directed changes finish and use valid intermediate poses',()=>{for(const from of DIRECTIONS)for(const to of DIRECTIONS){if(from.id===to.id)continue;const e=engine();e.setTarget(from.x,from.y);advance(e,1000);e.setTarget(to.x,to.y);let middle=0;advance(e,1200,s=>{if(s.middle){middle++;assert.ok(spec.transitions.coordinates.some(([x,y])=>x*2===s.x&&y*2===s.y));assert.equal(s.blinking,false);}});assert.ok(middle);assert.deepEqual(e.current,{x:to.x,y:to.y});}});
check('Blink remains complete while target changes',()=>{const e=engine();advance(e,1200);assert.ok(e.blinking);const frames=new Set();for(let t=0;t<240;t+=10){e.setTarget(t%20?-2:2,-2);e.tick(10);if(e.blinking){assert.deepEqual(e.current,{x:0,y:0});assert.equal(e.transition,null);frames.add(e.frame);}}assert.deepEqual([...frames],[5,6,7,8]);advance(e,1000);assert.deepEqual(e.current,e.target);});
check('Direction changes preserve the animation clock',()=>{const e=engine();advance(e,700);const before=e.clock;e.setTarget(2,2);assert.equal(e.clock,before);advance(e,500);assert.equal(e.clock,before+500);});
check('Rapid reversal keeps the intermediate pose and settles on latest target',()=>{const e=engine();e.setTarget(2,0);advance(e,100);const before=e.sample();assert.ok(before.middle);e.setTarget(-2,0);const after=e.sample();assert.equal(before.x,after.x);assert.equal(before.y,after.y);for(let t=0;t<300;t+=10){e.setTarget(t%20?2:-2,t%30?2:-2);e.tick(10);}e.setTarget(-2,2);advance(e,1500);assert.deepEqual(e.current,{x:-2,y:2});assert.equal(e.transition,null);});
check('Sustained target reversals cannot interrupt blinking',()=>{const e=engine();for(let t=0;t<20000;t+=10){const d=DIRECTIONS[Math.floor(t/30)%9];e.setTarget(d.x,d.y);e.tick(10);if(e.blinking){assert.equal(e.transition,null);assert.equal(e.sample().middle,false);}}e.setTarget(0,0);advance(e,1200);assert.deepEqual(e.current,{x:0,y:0});});
check('Boundary hysteresis rejects small pointer jitter',()=>{let axis=0;axis=axisDirection(.4,axis);assert.equal(axis,2);for(const value of [.36,.3,.25,.28,.37]){axis=axisDirection(value,axis);assert.equal(axis,2);}assert.equal(axisDirection(.23,axis),0);assert.equal(axisDirection(NaN,axis),0);});
check('Return to center completes from every direction',()=>{for(const d of DIRECTIONS){const e=engine();e.setTarget(d.x,d.y);advance(e,1000);e.setTarget(0,0);advance(e,1000);assert.deepEqual(e.current,{x:0,y:0});}});
check('Invalid timing and direction inputs fail explicitly',()=>{assert.throws(()=>new FollowEngine({frameDurations:[1]}));const e=engine();assert.throws(()=>e.setTarget(1,0));assert.throws(()=>e.tick(NaN));assert.throws(()=>e.tick(-1));});
check('Large elapsed time is bounded after suspension',()=>{const e=engine();e.tick(60000);assert.equal(e.clock,250);});
console.log(`${checks.length} adversarial animation checks passed`);

const { createStage } = await import('../packages/dsh-call/visual/renderer.source.js')
const { alphaRectangles, alphaClipPath, createPixelHitArea } = await import('../packages/dsh-call/visual/pixel-hit-area.js')
const { mouthTarget } = await import('../packages/dsh-call/visual/animation.js')
const { normalizeView } = await import('../packages/dsh-call/visual/preferences.js')
const mask = ['01110','01010','01110','00000'], pixels = new Uint8Array(5*4*4)
mask.forEach((row,y) => [...row].forEach((v,x) => { pixels[(y*5+x)*4+3]=Number(v) }))
const rectangles = alphaRectangles(pixels,5,4)
for(let y=0;y<4;y++) for(let x=0;x<5;x++) assert.equal(rectangles.some(([a,b,w,h]) => x>=a && x<a+w && y>=b && y<b+h),mask[y][x]==='1')
assert.equal(alphaClipPath([]),'inset(50%)')
const styleValues = new Map(), hitCanvas = {clientWidth:10,clientHeight:8,style:{setProperty:(k,v)=>styleValues.set(k,v),removeProperty:k=>styleValues.delete(k)}}
const hit = createPixelHitArea(hitCanvas)
hit.update(pixels,5,4,{x:0,y:0,width:10,height:8},true)
assert.equal(hit.contains(3,3),true);assert.equal(hit.contains(5,3),false);assert.equal(hit.contains(-1,3),false)
const savedComputedStyle = Object.getOwnPropertyDescriptor(globalThis, 'getComputedStyle')
try {
  globalThis.getComputedStyle = () => ({width:'10.5px',height:'8.25px'})
  hit.update(pixels,5,4,{x:0,y:0,width:10,height:8},true)
  assert.ok(styleValues.get('--eva-hit-region').includes('M2.1 0H8.4'), 'CSS clip uses fractional local dimensions')
} finally {
  savedComputedStyle ? Object.defineProperty(globalThis,'getComputedStyle',savedComputedStyle) : delete globalThis.getComputedStyle
}
hit.clear();assert.equal(hit.contains(3,3),false);assert.equal(styleValues.size,0)
const speaking = {phase:'active',attention:'conversation',activity:'answering',playbackMeterSupported:true,playbackLevel:.2,playbackReceivedAt:Date.now()}
assert.ok(mouthTarget(speaking,1)>0)
for(const patch of [{phase:'idle'},{attention:'listening'},{muted:true},{autoplay:true},{connectionUnavailable:true},{attentionChanging:true},{activity:'interrupted'},{playbackReceivedAt:Date.now()-700},{playbackLevel:0}]) assert.equal(mouthTarget({...speaking,...patch},1),0)

const names = ['window','document','HTMLCanvasElement','Image','fetch','requestAnimationFrame','cancelAnimationFrame','ResizeObserver','matchMedia','devicePixelRatio','location','getComputedStyle']
const saved = new Map(names.map(name => [name,Object.getOwnPropertyDescriptor(globalThis,name)]))
let imageHeight=1536
let rafId=0, time=1000, failImage=false, delayFetch=false, releaseFetch=[], view={...normalizeView(),presentation:'floating'}, voice={}, lastMetrics={}, requests=0
const raf=new Map(), decoded=[], drawCalls=[]
class Canvas extends EventTarget {
  clientWidth=256;clientHeight=384;width=256;height=384;parentElement=null
  captured=new Set()
  setPointerCapture(id){this.captured.add(id)}
  hasPointerCapture(id){return this.captured.has(id)}
  releasePointerCapture(id){this.captured.delete(id)}
  style={setProperty(){},removeProperty(){}}
  getBoundingClientRect(){return {left:0,top:0,width:256,height:384}}
  getContext(){return {setTransform(){},clearRect(){},drawImage(...args){drawCalls.push(args)},getImageData(_x,_y,w,h){const data=new Uint8Array(w*h*4);data[(100*256+100)*4+3]=255;return {data}}}}
}
class SpriteImage {
  naturalWidth=1024;naturalHeight=imageHeight
  set src(value){this.value=value;if(value) queueMicrotask(()=>failImage?this.onerror?.():this.onload?.())}
  constructor(){decoded.push(this)}
}
const documentFixture=Object.assign(new EventTarget(),{hidden:false,createElement:()=>new Canvas()})
Object.assign(globalThis,{
  window:new EventTarget(),document:documentFixture,HTMLCanvasElement:Canvas,Image:SpriteImage,
  fetch:async()=>{requests++;if(delayFetch)await new Promise(resolve=>{releaseFetch.push(resolve)});return new Response('image bytes')},
  requestAnimationFrame:fn=>{raf.set(++rafId,fn);return rafId},cancelAnimationFrame:id=>raf.delete(id),
  ResizeObserver:class{observe(){}disconnect(){}},matchMedia:()=>Object.assign(new EventTarget(),{matches:false}),devicePixelRatio:1,location:{href:'http://test/'},getComputedStyle:()=>({}),
})
const step=(count=1)=>{for(let i=0;i<count;i++){time+=20;const callbacks=[...raf.values()];raf.clear();callbacks.forEach(fn=>fn(time))}}
const options=()=>({canvas:new Canvas(),assetBase:'http://test/sprites/',manifest:spec,getSettings:()=>view,getVoiceState:()=>voice,onMetrics:v=>{lastMetrics=v}})
try {
  const controller=await createStage(options());step(200)
  assert.equal(requests,17,'center and idle decode once')
  assert.equal(lastMetrics.action,'idle');assert.ok(drawCalls.length>0)
  controller.setPointer({x:500,y:0});step(70);assert.equal(lastMetrics.direction,'up-right')
  const previousFrame=lastMetrics.spriteFrame;step(50);assert.notEqual(lastMetrics.spriteFrame,previousFrame,'stationary direction keeps animating')
  controller.setPointer(null);step(70);assert.equal(lastMetrics.direction,'center')
  for(const action of spec.actions){view={...view,action:action.id};step(11);assert.equal(lastMetrics.action,action.id)}
  voice={...speaking,playbackReceivedAt:Date.now()};step(11);assert.equal(lastMetrics.action,'talk')
  voice={...voice,muted:true};step(11);assert.equal(lastMetrics.action,view.action,'mute immediately restores selected action')
  view={...view,action:'idle',motion:false};step(11);assert.equal(lastMetrics.spriteFrame,0)
  assert.equal(controller.action('unknown'),false)
  documentFixture.hidden=true;documentFixture.dispatchEvent(new Event('visibilitychange'));assert.ok(raf.size,'floating animation remains live outside the main window')
  documentFixture.hidden=false;documentFixture.dispatchEvent(new Event('visibilitychange'));step(11);assert.ok(raf.size)
  controller.dispose();controller.dispose();assert.equal(raf.size,0);assert.ok(decoded.every(image=>image.value===''))
  const painted=JSON.parse(readFileSync(new URL('../packages/dsh-call/assets/sprites/eva-painted/manifest.json',import.meta.url)))
  imageHeight=1664;view={...normalizeView({model:'eva-painted'}),presentation:'floating'};voice={}
  const startDraw=drawCalls.length, paintedStage=await createStage({...options(),manifest:painted})
  step(100)
  assert.ok(drawCalls.slice(startDraw).some(call=>call[3]===256&&call[4]===416),'painted atlas uses full 416px frame')
  paintedStage.setPointer({x:500,y:0});step(70);assert.equal(lastMetrics.direction,'up-right')
  paintedStage.dispose();assert.equal(raf.size,0)
  imageHeight=1536
  view=normalizeView();voice={}
  const dragOptions=options(), positions=[]
  const dragStage=await createStage({...dragOptions,onPositionChange:value=>positions.push(value)})
  assert.equal(lastMetrics.action,'static');assert.equal(raf.size,0,'static immersion schedules no animation frames')
  const staticDraws=drawCalls.length;step(200);assert.equal(drawCalls.length,staticDraws)
  assert.equal(dragStage.action('talk'),false,'static immersion ignores actions and speech')
  dragStage.setView({...view,theme:'dark',action:'talk'});assert.equal(drawCalls.length,staticDraws,'unrelated snapshots do not redraw the illustration')
  dragStage.setView({...view,scale:1.1});assert.ok(drawCalls.length>staticDraws,'layout changes redraw the illustration')
  dragStage.setView({...view,scale:1})
  const pointer=(type,x,y,id=1,button=0)=>{
    const event=Object.assign(new Event(type,{cancelable:true}),{clientX:x,clientY:y,pointerId:id,button,pointerType:'mouse'})
    dragOptions.canvas.dispatchEvent(event);return event
  }
  assert.equal(pointer('pointerdown',0,0).defaultPrevented,false,'transparent pixels do not capture')
  assert.equal(pointer('pointerdown',100,98,1,2).defaultPrevented,false,'right click does not drag')
  assert.equal(pointer('pointerdown',100,98).defaultPrevented,true)
  pointer('pointermove',140,118,2);assert.equal(positions.length,0,'second pointer cannot move the character')
  pointer('pointermove',140,118);assert.equal(positions.length,1)
  assert.ok(positions[0].x>0&&positions[0].y>0)
  pointer('pointerup',140,118);step(11);assert.equal(lastMetrics.action,'static','drag cannot animate the illustration')
  assert.equal(dragOptions.canvas.captured.size,0)
  pointer('pointerdown',100,98);pointer('pointercancel',100,98)
  assert.equal(dragOptions.canvas.captured.size,0,'cancel releases capture')
  dragStage.dispose();assert.equal(raf.size,0)
  const abort=new AbortController();abort.abort();await assert.rejects(createStage({...options(),signal:abort.signal}),{name:'AbortError'})
  failImage=true;await assert.rejects(createStage(options()),/无法解码/);assert.equal(raf.size,0);failImage=false
  // A late successful fetch after disposal must never create a stage or retain a bitmap.
  delayFetch=true
  const cancellation=new AbortController(), pending=createStage({...options(),signal:cancellation.signal})
  cancellation.abort();delayFetch=false
  releaseFetch.forEach(resolve=>resolve())
  await assert.rejects(pending,{name:'AbortError'});assert.equal(raf.size,0)
} finally {
  for(const [name,descriptor] of saved) descriptor?Object.defineProperty(globalThis,name,descriptor):delete globalThis[name]
}
console.log('Static illustration and sprite renderer: 2D masks, alpha holes, eight actions, native speech gates, direction playback, pause/resume, decode failure and disposal passed')
