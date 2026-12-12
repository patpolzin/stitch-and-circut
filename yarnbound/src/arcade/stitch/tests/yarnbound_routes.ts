import { waitForCycle } from "./_timedRoute";
import { COURSES, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from '../levels/yarnbound';
import { StitchSim } from '../sim/sim';
import { emptyInput, type InputState } from '../sim/input';
import { AgentBrain } from '../sim/agent/brain';
import { buildPlatformGraph } from '../sim/agent/navgraph';
import { buildWorldView } from '../sim/agent/worldview';
import { bodyCenter } from '../sim/actor/knitbit';
import { autoTarget } from '../client/yarnbound/input';
import { ok, finish } from './harness';

/** Authored optional-route acceptance. Every action goes through InputState:
 * no body teleport, direct latch, collectible mutation, or AI state writes.
 * Waypoints describe shelf lips, spring approaches, and visible ring targets.
 * Forward-moving ring release tests mastery routes with the real companion. */
type Way = {x:number,y:number,kind?:'spring'|'spool'|'pin'|'pad'|'discovery',spool?:number,discovery?:string};
const routes: Way[][] = [
 [{x:18.5,y:18},{x:20.5,y:18},{x:25,y:15},{x:26.5,y:13.5,kind:'spool',spool:0},{x:46,y:17},{x:49.4,y:17},{x:53,y:14},{x:56.5,y:10.5,kind:'pin'},{x:57.5,y:9.5,kind:'spool',spool:1},{x:88.5,y:20,kind:'spring'},{x:93.5,y:12.5,kind:'spool',spool:2}],
 [{x:18,y:17},{x:21.4,y:17},{x:25,y:14},{x:30.5,y:9.5,kind:'pin'},{x:33.5,y:9.5,kind:'spool',spool:0},{x:66.5,y:20,kind:'spring'},{x:73.5,y:12.5,kind:'spool',spool:1},{x:101,y:17},{x:103.4,y:17},{x:107,y:14},{x:108.5,y:12.5,kind:'spool',spool:2}],
 [{x:22.5,y:20,kind:'spring'},{x:28.5,y:12.5,kind:'spool',spool:0},{x:55,y:18},{x:58.5,y:11.5,kind:'pin'},{x:66.5,y:12.5,kind:'spool',spool:1},{x:92,y:17},{x:95.4,y:17},{x:100,y:15},{x:104,y:13},{x:107.5,y:10.5,kind:'pin'},{x:108.5,y:10.5,kind:'spool',spool:2}],
 [{x:21,y:17},{x:27.5,y:11.5,kind:'pin'},{x:31.5,y:12.5,kind:'spool',spool:0},{x:59.5,y:20,kind:'spring'},{x:64,y:14},{x:72.5,y:9.5,kind:'pin'},{x:76.5,y:10.5,kind:'spool',spool:1},{x:106,y:17},{x:108.4,y:17},{x:113,y:14},{x:119.5,y:9.5,kind:'pin'},{x:123.5,y:10.5,kind:'spool',spool:2}],
 [{x:13,y:17},{x:21.5,y:11.5,kind:'pin'},{x:26.5,y:12.5,kind:'spool',spool:0},{x:62.5,y:20,kind:'spring'},{x:69.5,y:12.5,kind:'spool',spool:1},{x:100,y:17},{x:102.4,y:17},{x:107,y:14},{x:117.5,y:10.5,kind:'pin'},{x:119.5,y:11.5,kind:'spool',spool:2}],
 [{x:33.5,y:20,kind:'spring'},{x:39.5,y:12.5,kind:'spool',spool:0},{x:73,y:17},{x:75.4,y:17},{x:80,y:14},{x:88.5,y:9.5,kind:'pin'},{x:92.5,y:10.5,kind:'spool',spool:1},{x:124.5,y:20,kind:'spring'},{x:131.5,y:12.5,kind:'spool',spool:2}],
];
for(let ci=0;ci<COURSES.length;ci++){
 const x=COURSES[ci].chapter!,shift=ci===3?12:ci===5?18:0,y=ci===3?8:ci===5?6:14;
 for(let n=0;n<=shift/6;n++)routes[ci].push({x:x+4+n*6,y:17-n*3},{x:x+7.4+n*6,y:17-n*3});
 routes[ci].push({x:x+10+shift,y});
 routes[ci].push({x:x+(ci===4?14.5:10.5)+shift,y:y-.5,kind:'pad'},
  {x:x+16.4+shift,y},{x:x+20+shift,y},
  {x:x+26+shift,y,kind:'discovery',discovery:'pocket'},
  {x:x+36.5+shift,y,kind:'discovery',discovery:'secret-exit'});
}
for(let ci=0;ci<COURSES.length;ci++)for(const seed of ["route-audit","warm-wool","brass-thread"]){

 const course=COURSES[ci],sim=new StitchSim({level:course.level,movement:ADVENTURE_MOVEMENT,sliders:{...ADVENTURE_SLIDERS},seed,startThreads:5,checkpointRetries:true});
 const brain=new AgentBrain({id:'circuit',seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
 let ai=emptyInput(1), wi=0, hold=0, ticks=0, fresh=true, pinTicks=0, fail='';
 const tape: {stitch:InputState;circuit:InputState}[]=[];
 let checkpoint:ReturnType<StitchSim["checkpointSave"]>=null;
 for(let t=0;t<8000&&wi<routes[ci].length;t++){
  const w=routes[ci][wi], k=sim.bodies.stitch,c=bodyCenter(k),foot=k.pos.y+18,tx=w.x*16,ty=w.y*16,h=emptyInput(sim.tick+1),dx=tx-c.x;
  h.axisX=Math.abs(dx)<5?Math.abs(k.vel.x)<20?0:-Math.sign(k.vel.x):Math.sign(dx);h.jumpHeld=hold-->0;
  if(w.kind==='pin'){
   h.yarnHeld=true;
   const p=autoTarget(sim,'stitch');
   if(sim.strands.stitch.phase==='latched'){
    h.axisX=1;h.reel=pinTicks>=12?1:0;pinTicks++;
    if((Math.hypot(c.x-tx,c.y-ty)<27&&k.vel.x>30)||pinTicks>220){wi++;fresh=true;ticks=0;pinTicks=0;continue;}
   }else if(p&&Math.abs(p.x-tx)<8){h.yarnPressed=sim.strands.stitch.phase==='idle';h.aimX=p.x-c.x;h.aimY=p.y-c.y;}
   if(k.grounded&&sim.strands.stitch.phase!=='latched'&&Math.abs(dx)<100){h.jumpPressed=true;h.jumpHeld=true;hold=35;}
  }else {
   if(sim.strands.stitch.phase==='latched'&&fresh){h.jumpPressed=true;h.jumpHeld=true;hold=35;fresh=false;}
   if(w.kind==='pad'&&sim.snapshot().circuitsClosed.includes('b')){wi++;fresh=true;ticks=0;continue;}
   if(w.kind==='discovery'&&sim.snapshot().discoveries.includes(w.discovery!)){wi++;fresh=true;ticks=0;continue;}
   if(w.kind==='spool'&&sim.snapshot().spoolsTaken.includes(w.spool!)){wi++;fresh=true;ticks=0;continue;}
   if(w.kind==='spring'&&k.vel.y< -500){wi++;fresh=true;ticks=0;continue;}
   if(!w.kind&&Math.abs(dx)<9&&foot<=ty+2&&k.grounded){wi++;fresh=true;ticks=0;continue;}
   if(k.grounded&&w.kind!=='spring'){
    const floor=Math.floor((foot+2)/16);let jump=ty<foot-12&&Math.abs(dx)<104;
    for(let d=7;d<=Math.min(28,Math.abs(dx)-4);d+=7){const x=Math.floor((c.x+d*h.axisX)/16),tile=sim.level.map.at(x,floor);if(tile!==1&&tile!==5&&tile!==6&&tile!==2)jump=true;if(sim.level.map.at(x,floor-1)===1)jump=true;}
    if(sim.snapshot().crabs.some(b=>b.alive&&!b.flipped&&Math.abs(b.pos.x-c.x)<43&&Math.abs(b.pos.y-c.y)<24))jump=true;
    if(jump){h.jumpPressed=true;h.jumpHeld=true;hold=35;}
   }
   if(w.kind==='spring'&&k.grounded){if(sim.snapshot().crabs.some(b=>b.alive&&!b.flipped&&Math.abs(b.pos.x-c.x)<43&&Math.abs(b.pos.y-c.y)<24)){h.jumpPressed=true;h.jumpHeld=true;hold=35;}const floor=Math.floor((foot+2)/16);for(let d=7;d<=Math.min(28,Math.abs(dx)-4);d+=7){const x=Math.floor((c.x+d*h.axisX)/16),tile=sim.level.map.at(x,floor);if(tile!==1&&tile!==5&&tile!==6||sim.level.map.at(x,floor-1)===1){h.jumpPressed=true;h.jumpHeld=true;hold=35;}}}
  }
  waitForCycle(sim,h);tape.push({stitch:{...h},circuit:{...ai}});sim.step({stitch:h,circuit:ai});brain.notePartnerInput(h);ai=brain.decide(buildWorldView(sim,'circuit'));
  if(sim.snapshot().discoveries.length===2)checkpoint=sim.checkpointSave();
  ticks++;if(ticks>800){fail=JSON.stringify({wi,w,pos:c,foot,vel:k.vel,phase:sim.strands.stitch.phase,spools:sim.snapshot().spoolsTaken,friend:bodyCenter(sim.bodies.circuit),closed:sim.snapshot().circuitsClosed});break;}
 }
 for(let t=0;t<3000&&!sim.outcome&&!fail;t++){
   const h=emptyInput(sim.tick+1),k=sim.bodies.stitch,c=bodyCenter(k),floor=Math.floor((k.pos.y+20)/16);
   const gate=sim.level.terminals.find(t=>t.circuitId===course.level.requiredCircuit),closed=sim.snapshot().circuitsClosed.includes(course.level.requiredCircuit??"");
   const finish=sim.level.looms.find(l=>l.finish)!;const goal=gate&&!closed?gate.pos.x:finish.pos.x;
   h.axisX=Math.abs(c.x-goal)<4?0:Math.sign(goal-c.x);h.jumpHeld=hold-->0;
   if(sim.strands.stitch.phase==='latched'){h.jumpPressed=true;h.jumpHeld=true;hold=32;}
   if(k.grounded&&h.axisX){let jump=false;
    for(let dx=7;dx<=28;dx+=7){const x=Math.floor((c.x+dx*h.axisX)/16),tile=sim.level.map.at(x,floor);if(tile!==1&&tile!==5&&tile!==6&&tile!==2)jump=true;if(sim.level.map.at(x,floor-1)===1)jump=true;}
    if(sim.snapshot().crabs.some(b=>b.alive&&!b.flipped&&Math.abs(b.pos.x-c.x)<43&&Math.abs(b.pos.y-c.y)<24))jump=true;
    if(jump){h.jumpPressed=true;h.jumpHeld=true;hold=32;}
   }
   waitForCycle(sim,h);tape.push({stitch:{...h},circuit:{...ai}});sim.step({stitch:h,circuit:ai});brain.notePartnerInput(h);ai=brain.decide(buildWorldView(sim,'circuit'));
 }
 ok(`${course.number} optional route collects every spool and finishes (${seed})`,wi===routes[ci].length&&sim.snapshot().spoolsTaken.length===3&&sim.outcome?.result==='complete',fail||`${(sim.tick/60).toFixed(2)}s`);
 ok(`${course.number} both friends survive the optional route (${seed})`,sim.outcome?.stats.deaths===0);
 ok(`${course.number} optional partnership weave opens (${seed})`,sim.snapshot().circuitsClosed.includes('b'));
 ok(`${course.number} hidden room and exit are discovered (${seed})`,sim.snapshot().discoveries.length===2);
 if(seed==='route-audit'){
  const resumed=new StitchSim(sim.cfg);
  ok(`${course.number} exploration and woven bridge survive a loom resume`,!!checkpoint&&resumed.restoreCheckpoint(checkpoint)&&resumed.snapshot().discoveries.length===2&&resumed.snapshot().platforms.some(p=>p.kind==='woven'));
  const invalid=new StitchSim(sim.cfg);
  ok(`${course.number} unknown secret cannot enter a checkpoint save`,!invalid.restoreCheckpoint({...checkpoint,discoveries:['invented-secret']}));
  const replay=new StitchSim(sim.cfg);for(const frame of tape)replay.step(frame);
  ok(`${course.number} optional route replay is deterministic`,sim.hash()===replay.hash()&&JSON.stringify(sim.outcome)===JSON.stringify(replay.outcome));
 }
}

finish();
