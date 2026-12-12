import {ok,finish} from "./harness";
import {AdventureInput,type Action} from "../client/yarnbound/input";
import {StitchSim} from "../sim/sim";
import {COURSES,ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS} from "../levels/yarnbound";
import {DeviceCheck} from "../client/yarnbound/device";

// Event-target fixture exercises the shipped adapter and its registered
// listeners, including capture failures and out-of-root releases.
class Classes {
 set=new Set<string>();add(v:string){this.set.add(v);}remove(v:string){this.set.delete(v);}
 toggle(v:string,on?:boolean){if(on??!this.set.has(v))this.add(v);else this.remove(v);return this.set.has(v);}
 contains(v:string){return this.set.has(v);}
}
const win=new EventTarget(),doc=Object.assign(new EventTarget(),{hidden:false});
Object.defineProperty(globalThis,"window",{value:win,configurable:true});
Object.defineProperty(globalThis,"document",{value:doc,configurable:true});
Object.defineProperty(globalThis,"navigator",{value:{getGamepads:()=>[]},configurable:true});
const controls=(['left','right','down','jump','yarn','tow'] as Action[]).map((action,i)=>({
 dataset:{action},classList:new Classes(),capture:new Set<number>(),fail:false,
 closest(selector:string){return selector.includes('data-action')?this:null;},
 getBoundingClientRect(){return {left:i*80,top:100,width:64,height:64,right:i*80+64,bottom:164};},
 setPointerCapture(id:number){if(this.fail)throw new Error('capture interrupted');this.capture.add(id);},
 hasPointerCapture(id:number){return this.capture.has(id);},releasePointerCapture(id:number){this.capture.delete(id);}
}));
const root=Object.assign(new EventTarget(),{classList:new Classes(),closest:()=>null,
 querySelectorAll:(selector:string)=>selector==='.pressed'?controls.filter(b=>b.classList.contains('pressed')):controls,
 querySelector:(selector:string)=>controls.find(b=>selector.includes(`"${b.dataset.action}"`))});
const get=(a:Action)=>controls.find(b=>b.dataset.action===a)!;
const input=new AdventureInput(root as unknown as HTMLElement,()=>{},()=>{});input.enabled=true;
const make=()=>new StitchSim({level:COURSES[0].level,movement:ADVENTURE_MOVEMENT,sliders:{...ADVENTURE_SLIDERS},seed:'touch'});
const sim=make();
function send(type:string,id:number,action:Action,x?:number,y=130,extra:Record<string,unknown>={}){
 const el=get(action),e=new Event(type,{cancelable:true});
 Object.defineProperties(e,Object.fromEntries(Object.entries({target:el,pointerId:id,pointerType:'touch',button:0,buttons:1,clientX:x??el.getBoundingClientRect().left+30,clientY:y,...extra}).map(([key,value])=>[key,{value}])));
 (type==='pointerdown'||type==='lostpointercapture'?root:win).dispatchEvent(e);return e;
}
const neutral=()=>!controls.some(b=>input.state.is(b.dataset.action)||b.classList.contains('pressed'))&&input.activePointers===0;
send('pointerdown',1,'right');send('pointerdown',2,'jump');
ok('two thumbs independently hold movement and jump',input.sample(sim,'stitch').axisX===1&&input.sample(sim,'stitch').jumpHeld&&input.activePointers===2);
send('pointerup',2,'jump');ok('lifting jump keeps the direction thumb active',input.state.is('right')&&!input.state.is('jump')&&!get('jump').classList.contains('pressed'));
send('pointerup',1,'right');ok('normal release clears all visual and logical holds',neutral());input.clear();

send('pointerdown',3,'left');send('pointermove',3,'left',110);
ok('sliding across the pad changes direction without a second touch',input.state.is('right')&&!input.state.is('left'));
send('pointermove',3,'left',110,40);
ok('sliding above the pad reaches neutral instead of nearest-arrow drift',input.sample(sim,'stitch').axisX===0&&!get('right').classList.contains('pressed'));
send('pointermove',3,'left',25,130);ok('returning a direction thumb resumes only movement',input.state.is('left')&&!input.state.pressed.has('jump'));
send('pointermove',3,'left',270,130);ok('a direction finger cannot turn into an action button',input.sample(sim,'stitch').axisX===0&&!input.state.is('jump'));
send('pointerup',3,'left');ok('neutral-direction releases clean up their capture too',neutral()&&!get('left').capture.size);

for(const a of ['jump','yarn','tow'] as Action[]){
 input.clear();input.togglePull=a==='tow';send('pointerdown',4,a);input.sample(sim,'stitch');input.state.consume();
 send('pointermove',4,a,get(a).getBoundingClientRect().left+100);
 const sampled=input.sample(sim,'stitch');
 ok(`slide-off cancels ${a} without a phantom tap or stuck toggle`,neutral()&&!sampled.jumpHeld&&!sampled.yarnPressed&&!sampled.pullHeld);
 send('pointermove',4,a);ok(`${a} requires a fresh touch after deliberate cancellation`,neutral());
}
input.togglePull=false;input.clear();
sim.strands.stitch.phase='latched';send('pointerdown',20,'yarn');input.sample(sim,'stitch');input.state.consume();send('pointercancel',20,'yarn');
ok('canceled yarn touch never releases an existing grapple',!input.sample(sim,'stitch').yarnPressed);
send('pointerdown',21,'yarn');input.sample(sim,'stitch');input.state.consume();
const fallbackEnd=new Event('touchend');Object.defineProperty(fallbackEnd,'touches',{value:[]});win.dispatchEvent(fallbackEnd);
ok('a normal last-touch release still performs a deliberate yarn tap',input.sample(sim,'stitch').yarnPressed);sim.strands.stitch.phase='idle';input.clear();
const tabKey=new Event('keydown');Object.defineProperties(tabKey,{target:{value:root},code:{value:'Tab'}});win.dispatchEvent(tabKey);
ok('keyboard navigation restores focus styling after touch',!root.classList.contains('pointer-controls'));
send('pointerdown',5,'jump');send('pointerdown',6,'jump');send('pointercancel',5,'jump');
ok('canceling one of two fingers preserves the other owner',input.state.is('jump')&&get('jump').classList.contains('pressed'));
send('pointerup',6,'jump');ok('last finger releases a shared button',neutral());input.clear();

for(const type of ['pointercancel','lostpointercapture']){
 send('pointerdown',7,'jump');send(type,7,'jump');
 ok(`${type} clears even a tap not yet sampled`,neutral()&&!input.sample(sim,'stitch').jumpPressed);
}
get('right').fail=true;send('pointerdown',8,'right');send('pointerup',8,'right',1000,1000);
ok('capture failure still releases through the window fallback',neutral());get('right').fail=false;
send('pointerdown',9,'left');send('pointerdown',9,'right');send('pointerup',9,'right');
ok('reused pointer IDs cannot strand an earlier direction',neutral());input.clear();

for(const event of ['blur','pagehide','resize','orientationchange']){
 send('pointerdown',10,'right');send('pointerdown',11,'jump');win.dispatchEvent(new Event(event));
 ok(`${event} cancels gestures, pending taps and capture`,neutral()&&!input.sample(sim,'stitch').jumpPressed&&controls.every(b=>b.capture.size===0));
}
send('pointerdown',12,'tow');doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));doc.hidden=false;
ok('backgrounding releases touch state',neutral());
send('pointerdown',13,'right');const touchEnd=new Event('touchend');Object.defineProperty(touchEnd,'touches',{value:[]});win.dispatchEvent(touchEnd);
ok('last-touch fallback recovers a missing pointer-up',neutral());
send('pointerdown',14,'jump');input.enabled=false;ok('disabling controls cancels active fingers immediately',neutral());input.enabled=true;

const right=get('right');const ignored=send('pointerdown',15,'right',110,130,{pointerType:'mouse',button:2});
ok('secondary mouse clicks do not engage movement',neutral()&&!ignored.defaultPrevented);
send('pointerdown',16,'right',110,130,{pointerType:'mouse'});send('pointermove',16,'right',110,130,{pointerType:'mouse',buttons:0});
ok('mouse button-state fallback releases a lost mouse-up',neutral());
const context=new Event('contextmenu',{cancelable:true});Object.defineProperty(context,'target',{value:right});root.dispatchEvent(context);
ok('gameplay buttons suppress native long-press menus',context.defaultPrevented);
input.state.set('right','key:ArrowRight',true);send('pointerdown',17,'right');send('pointercancel',17,'right');
ok('canceling touch cannot release a keyboard owner',input.state.is('right'));input.clear();
// Stationary touch on a one-way shelf can drop without a second action.
input.contextual=true;
const grid=Array.from({length:22},(_,y)=>Array(40).fill(y>=18?"#":"."));
for(let x=2;x<10;x++)grid[15][x]="-";
grid[13][4]="S";grid[17][24]="Z";grid[17][33]="L";
const shelf=new StitchSim({level:{id:"shelf",name:"Shelf",yarnbound:true,grid:grid.map(r=>r.join(""))},
  movement:ADVENTURE_MOVEMENT,sliders:ADVENTURE_SLIDERS,seed:"shelf"});
for(let i=0;i<10;i++)shelf.step({});
const sample=()=>{
 const stitch=input.sample(shelf,"stitch");input.state.consume();
 return shelf.step({stitch});
};
send("pointerdown",26,"jump");
sample();send("pointercancel",26,"jump");
ok("canceling during a swipe never queues a jump",!sample().some(e=>e.type==="jumped")&&shelf.bodies.stitch.grounded);
send("pointerdown",27,"jump");sample();
send("pointermove",27,"jump",270,162);send("pointerup",27,"jump",270,162);
ok("one-thumb downward swipe drops through a shelf",!sample().some(e=>e.type==="jumped")&&shelf.bodies.stitch.dropTicks>0);
for(let i=0;i<25;i++)sample();
ok("drop settles on the solid cloth below",shelf.bodies.stitch.grounded&&shelf.bodies.stitch.pos.y>255);
send("pointerdown",28,"jump");
ok("touch jump on the floor still launches immediately",sample().some(e=>e.type==="jumped"));
input.clear();
send('pointerdown',18,'jump');input.dispose();send('pointerdown',19,'right');ok('dispose releases holds and removes pointer listeners',neutral());

const device=new DeviceCheck();device.input(90);device.frame(100,100,104,1);device.frame(117,117,120,1);device.pause();device.frame(9000,9000,9003,1);
const report=device.report(390,844,3,0);
ok('device report excludes background time from frame intervals',report.includes('17.0 ms / 17.0 ms')&&!report.includes('8900'));
ok('input timing measures event-to-draw and states its limits',report.includes('14.0 ms / 14.0 ms')&&report.includes('excludes physical touchscreen'));
for(let i=0;i<4000;i++)device.frame(9020+i*17,9020+i*17,9023+i*17,1);
ok('device sampling remains bounded during long play',device.report(390,844,3,0).includes('/ 3600'));
finish();
