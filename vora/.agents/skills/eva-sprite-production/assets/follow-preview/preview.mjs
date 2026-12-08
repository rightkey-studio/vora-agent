import {FollowEngine,DIRECTIONS} from './follow-engine.mjs';
const $=id=>document.getElementById(id);
const images=new Map(),gallery=new Map();
let spec,engine,mode='pointer',action='follow',playing=true,speed=1,last=null,actionClock=0,demoClock=0,rendered=0,error=null;
const route=['center','up-left','up','up-right','right','down-right','down','down-left','left','center'];
const ctx=$('sprite').getContext('2d');
function paint(context,image,frame){
  context.clearRect(0,0,256,384);context.imageSmoothingEnabled=false;
  context.drawImage(image,(frame%4)*256,Math.floor(frame/4)*384,256,384,0,0,256,384);
}
function directionFor(x,y){return DIRECTIONS.find(d=>d.x===x&&d.y===y);}
function selectDirection(id){
  const d=DIRECTIONS.find(d=>d.id===id);mode='fixed';action='follow';engine.setTarget(d.x,d.y);$('target').style.display='none';updateControls();render();
}
function updateControls(){
  $('play').textContent=playing?'暂停':'继续';$('play').setAttribute('aria-pressed',String(!playing));
  $('demo').setAttribute('aria-pressed',String(mode==='demo'&&action==='follow'));
  $('follow').setAttribute('aria-pressed',String(mode==='pointer'&&action==='follow'));
  $('followAction').setAttribute('aria-pressed',String(action==='follow'));
  document.querySelectorAll('[data-action]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.action===action)));
  $('stageLabel').textContent=action==='follow'?'鼠标跟随':spec.actions.find(a=>a.id===action).label;
  $('hint').textContent=action==='follow'?(mode==='pointer'?'鼠标停住时继续播放呼吸与眨眼。移出画面后回到正面。':mode==='demo'?'自动巡游正在经过九个方向。将鼠标移入画面即可接管。':'当前方向持续播放。点击“鼠标控制”恢复跟随。'):'原有动作循环播放。点击“鼠标跟随”返回方向动画。';
}
function render(){
  if(!engine)return;
  const sample=engine.sample();
  let frame,label;
  if(action==='follow'){
    if(sample.middle){
      frame=spec.transitions.coordinates.findIndex(([x,y])=>x*2===sample.x&&y*2===sample.y);
      if(frame<0)throw new Error(`Missing transition at ${sample.x},${sample.y}`);
      paint(ctx,images.get('transitions'),frame);label='转头中';
    }else{
      const d=directionFor(sample.x,sample.y);frame=sample.frame;paint(ctx,images.get(d.id),frame);label=`${d.label} · ${sample.blinking?'眨眼':'呼吸'}`;
    }
    $('status').textContent=`${playing?label:'已暂停'} · ${mode==='demo'?'自动巡游':mode==='fixed'?'固定方向':'鼠标控制'}`;
  }else{
    const clip=spec.actions.find(a=>a.id===action);frame=Math.floor(actionClock/(1000/clip.fps))%16;
    paint(ctx,images.get(`action-${action}`),frame);$('status').textContent=`${playing?'循环播放':'已暂停'} · ${String(frame+1).padStart(2,'0')} / 16`;
  }
  const destination=directionFor(engine.target.x,engine.target.y);
  $('demoProgress').textContent=mode==='demo'?`巡游 ${Math.floor(demoClock/2400)%route.length+1} / ${route.length}`:`目标方向：${destination.label}`;
  $('phaseBar').style.width=`${engine.phase/engine.cycle*100}%`;
  for(const d of DIRECTIONS){
    const context=gallery.get(d.id);paint(context,images.get(d.id),engine.frame);
    document.querySelectorAll(`[data-direction="${d.id}"]`).forEach(b=>b.setAttribute('aria-pressed',String(action==='follow'&&destination.id===d.id)));
  }
  Object.assign($('sprite').dataset,{
    action,frame:String(frame),direction:sample.middle?'transition':directionFor(sample.x,sample.y).id,
    turning:String(sample.turning),blinking:String(sample.blinking),clock:String(engine.clock),
    target:destination.id,playing:String(playing),rendered:String(rendered),mode,
  });
  rendered++;
}
function pointer(e){
  if(action!=='follow')return;
  if(mode==='fixed')return;
  if(mode==='demo'){mode='pointer';updateControls();}
  const stage=$('stage').getBoundingClientRect(),canvas=$('sprite').getBoundingClientRect();
  const x=(e.clientX-(canvas.left+canvas.width*.5))/(stage.width*.42);
  const y=(e.clientY-(canvas.top+canvas.height*.35))/(stage.height*.34);
  engine.pointer(x,y);$('target').style.display='block';$('target').style.left=`${e.clientX-stage.left}px`;$('target').style.top=`${e.clientY-stage.top}px`;
  if(!playing)render();
}
function follow(){action='follow';mode='pointer';engine.setTarget(0,0);$('target').style.display='none';updateControls();render();}
function tick(now){
  if(last===null)last=now;
  const dt=Math.min(Math.max(now-last,0),50)*speed;last=now;
  if(playing&&!document.hidden){
    if(mode==='demo'&&action==='follow'){
      demoClock+=dt;const d=DIRECTIONS.find(d=>d.id===route[Math.floor(demoClock/2400)%route.length]);engine.setTarget(d.x,d.y);
    }
    engine.tick(dt);actionClock+=dt;render();
  }
  requestAnimationFrame(tick);
}
window.followPreview={get state(){return {loaded:!!engine,error,mode,action,playing,speed,rendered,clock:engine?.clock,cycle:engine?.cycle,target:engine?.target,current:engine?.current,sample:engine?.sample(),transitions:engine?.transitions,actionFrame:spec?.actions.find(a=>a.id===action)?Math.floor(actionClock/(1000/spec.actions.find(a=>a.id===action).fps))%16:null};}};
async function init(){
  const response=await fetch('./preview.json');if(!response.ok)throw new Error(`素材清单读取失败：${response.status}`);spec=await response.json();
  const sources=[...spec.directions,{id:'transitions',file:spec.transitions.file},...spec.actions.map(a=>({...a,id:`action-${a.id}`}))];
  await Promise.all(sources.map(async item=>{const img=new Image();img.src=item.file;await img.decode();if(img.width!==1024||img.height!==1536)throw new Error(`图集尺寸错误：${item.id}`);images.set(item.id,img);}));
  engine=new FollowEngine(spec);
  for(const d of DIRECTIONS){
    const button=document.createElement('button');button.dataset.direction=d.id;button.textContent=d.label;button.onclick=()=>selectDirection(d.id);$('directions').append(button);
    const tile=document.createElement('button');tile.className='tile';tile.dataset.direction=d.id;tile.setAttribute('aria-label',`固定观看${d.label}动画`);
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=384;canvas.setAttribute('aria-hidden','true');gallery.set(d.id,canvas.getContext('2d'));
    const label=document.createElement('span');label.textContent=d.label;tile.append(canvas,label);tile.onclick=()=>selectDirection(d.id);$('gallery').append(tile);
  }
  for(const clip of spec.actions){const b=document.createElement('button');b.dataset.action=clip.id;b.textContent=clip.label;b.onclick=()=>{action=clip.id;actionClock=0;$('target').style.display='none';updateControls();render();};$('actions').append(b);}
  $('play').onclick=()=>{playing=!playing;last=null;updateControls();render();};
  $('demo').onclick=()=>{action='follow';mode='demo';demoClock=0;playing=true;engine.setTarget(0,0);$('target').style.display='none';updateControls();render();};
  $('follow').onclick=follow;$('followAction').onclick=follow;
  $('reset').onclick=()=>selectDirection('center');
  $('speed').oninput=e=>{speed=Number(e.target.value);$('speedValue').textContent=`${speed}×`;};
  $('stage').addEventListener('pointermove',pointer);
  $('stage').addEventListener('pointerleave',()=>{if(action==='follow'&&mode==='pointer'){engine.setTarget(0,0);$('target').style.display='none';}});
  $('stage').addEventListener('pointercancel',()=>{if(mode==='pointer')engine.setTarget(0,0);$('target').style.display='none';});
  document.querySelectorAll('[data-bg]').forEach(b=>b.onclick=()=>{$('stage').className=`stage ${b.dataset.bg}`;document.querySelectorAll('[data-bg]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
  document.querySelectorAll('[data-scale]').forEach(b=>b.onclick=()=>{const scale=Number(b.dataset.scale);$('sprite').style.width=`${256*scale}px`;$('sprite').style.height=`${384*scale}px`;document.querySelectorAll('[data-scale]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
  document.addEventListener('visibilitychange',()=>{last=null;});
  $('loading').hidden=true;updateControls();render();requestAnimationFrame(tick);
}
init().catch(e=>{error=e.message;$('loading').textContent=`加载失败：${e.message}`;$('loading').className='error';document.querySelectorAll('button').forEach(b=>b.disabled=true);});
