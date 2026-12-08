export const DIRECTIONS = [
  {id:'up-left',x:-2,y:-2,label:'左上'}, {id:'up',x:0,y:-2,label:'上方'}, {id:'up-right',x:2,y:-2,label:'右上'},
  {id:'left',x:-2,y:0,label:'左侧'}, {id:'center',x:0,y:0,label:'正面'}, {id:'right',x:2,y:0,label:'右侧'},
  {id:'down-left',x:-2,y:2,label:'左下'}, {id:'down',x:0,y:2,label:'下方'}, {id:'down-right',x:2,y:2,label:'右下'},
];
const same=(a,b)=>a.x===b.x&&a.y===b.y;
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
export function axisDirection(value,current){
  if(!Number.isFinite(value))return 0;
  if(current===-2&&value<-.24)return -2;
  if(current===2&&value>.24)return 2;
  return value<-.38?-2:value>.38?2:0;
}
export class FollowEngine {
  constructor({frameDurations,transitionMs=220}){
    if(frameDurations?.length!==16||frameDurations.some(v=>!Number.isFinite(v)||v<=0)||!Number.isFinite(transitionMs)||transitionMs<=0)throw new Error('Invalid animation timing');
    this.durations=frameDurations;this.transitionMs=transitionMs;
    this.cycle=frameDurations.reduce((a,b)=>a+b,0);
    this.blinkStart=frameDurations.slice(0,5).reduce((a,b)=>a+b,0);
    this.blinkEnd=frameDurations.slice(0,9).reduce((a,b)=>a+b,0);
    this.clock=0;this.current={x:0,y:0};this.target={x:0,y:0};this.transition=null;this.transitions=0;
  }
  setTarget(x,y){
    if(![-2,0,2].includes(x)||![-2,0,2].includes(y))throw new Error('Invalid direction');
    this.target={x,y};
    const t=this.transition;
    if(t&&distance(this.target,t.from)<distance(this.target,t.to)){
      this.transition={from:t.to,to:t.from,elapsed:this.transitionMs-t.elapsed};
    }
  }
  pointer(x,y){this.setTarget(axisDirection(x,this.target.x),axisDirection(y,this.target.y));}
  get phase(){return this.clock%this.cycle;}
  get frame(){let t=this.phase;for(let i=0;i<16;i++){if(t<this.durations[i])return i;t-=this.durations[i];}return 15;}
  get blinking(){return this.phase>=this.blinkStart&&this.phase<this.blinkEnd;}
  get canTurn(){return !this.blinking&&(this.phase>=this.blinkEnd||this.blinkStart-this.phase>this.transitionMs+20);}
  tick(ms){
    if(!Number.isFinite(ms)||ms<0)throw new Error('Invalid elapsed time');
    // Bounded steps keep blink/transition constraints valid after a delayed frame.
    for(let remaining=Math.min(ms,250);remaining>0;){
      const dt=Math.min(remaining,10);remaining-=dt;
      const phase=this.phase;
      // Reversals can extend a turn; defer an approaching blink until it settles.
      this.clock+=this.transition&&phase<this.blinkStart&&phase+dt>=this.blinkStart
        ? Math.max(0,this.blinkStart-phase-.001) : dt;
      if(this.transition){
        this.transition.elapsed+=dt;
        if(this.transition.elapsed>=this.transitionMs){this.current={...this.transition.to};this.transition=null;this.transitions++;}
      }
      if(!this.transition&&!same(this.current,this.target)&&this.canTurn){
        this.transition={from:{...this.current},to:{x:this.current.x+Math.sign(this.target.x-this.current.x)*2,y:this.current.y+Math.sign(this.target.y-this.current.y)*2},elapsed:0};
      }
    }
  }
  sample(){
    let point=this.current;let middle=false;
    if(this.transition){
      const t=this.transition,p=t.elapsed/this.transitionMs;
      if(p<.23)point=t.from;
      else if(p>.77)point=t.to;
      else{point={x:(t.from.x+t.to.x)/2,y:(t.from.y+t.to.y)/2};middle=true;}
    }
    return {x:point.x,y:point.y,middle,frame:middle?0:this.frame,phase:this.phase,blinking:this.blinking,turning:!!this.transition};
  }
}
