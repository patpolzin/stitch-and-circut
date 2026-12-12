import { COURSES, PLAYGROUND, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from '../levels/yarnbound';
import { StitchSim } from '../sim/sim';
import { emptyInput } from '../sim/input';
import { bodyCenter } from '../sim/actor/knitbit';
import { AgentBrain } from '../sim/agent/brain';
import { buildPlatformGraph } from '../sim/agent/navgraph';
import { buildWorldView } from '../sim/agent/worldview';
import { auditLevel } from '../sim/world/authoring';
import { mergeRun,parseProgress,ROUTE_REVISION } from '../client/yarnbound/progress';
import { parseResume } from '../client/yarnbound/resume';
import { ok,finish } from './harness';

for(const c of [...COURSES,PLAYGROUND]){
 const audit=auditLevel(c.level,ADVENTURE_MOVEMENT);
 ok(`${c.level.name}: expanded geometry passes authoring checks`,audit.findings.length===0,JSON.stringify(audit.findings));
}
for(const c of COURSES){
 ok(`${c.number}: chapter adds 64 authored tiles`,c.level.grid[0].length===c.chapter!+64);
 ok(`${c.number}: hidden exit depends on entering its pocket`,c.level.discoveries?.length===2&&c.level.discoveries[1].requires===c.level.discoveries[0].id);
}

// Practice exercises the real input/brain loop, with no repositioning or latches.
for(const seed of ['practice-a','practice-b','practice-c']){
 const sim=new StitchSim({level:PLAYGROUND.level,movement:ADVENTURE_MOVEMENT,sliders:{...ADVENTURE_SLIDERS},seed,checkpointRetries:true});
 const brain=new AgentBrain({id:'circuit',seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
 ok(`practice cannot produce an adventure checkpoint (${seed})`,sim.checkpointSave()===null);
 let ai=emptyInput(1),hold=0;
 for(let t=0;t<2400&&!sim.outcome;t++){
  const k=sim.bodies.stitch,c=bodyCenter(k),h=emptyInput(sim.tick+1);
  const goal=sim.snapshot().circuitsClosed.includes('b')?sim.level.looms.find(l=>l.finish)!.pos.x:sim.level.terminals[0].pos.x;
  h.axisX=Math.abs(goal-c.x)<4?0:Math.sign(goal-c.x);
  if(k.grounded&&h.axisX){
   const floor=Math.floor((k.pos.y+20)/16);
   for(let dx=7;dx<=28;dx+=7)if(sim.level.map.at(Math.floor((c.x+dx*h.axisX)/16),floor)===0){h.jumpPressed=true;hold=32;}
  }
  h.jumpHeld=hold-->0;sim.step({stitch:h,circuit:ai});brain.notePartnerInput(h);ai=brain.decide(buildWorldView(sim,'circuit'));
 }
 ok(`practice finishes together without a retry (${seed})`,sim.outcome?.result==='complete'&&sim.outcome.stats.deaths===0);
 ok(`practice partnership weave opens (${seed})`,sim.snapshot().circuitsClosed.includes('b'));
}

const course=COURSES[0],old=mergeRun(undefined,{time:22000,retries:1,spoolIds:[0],discoveries:['pocket'],par:course.par});
const next=mergeRun(old,{time:26000,retries:0,spoolIds:[1],discoveries:['pocket','secret-exit'],par:course.par});
const parsed=parseProgress(JSON.stringify({courses:{[course.level.id]:next}}));
ok('secrets bank across finished runs alongside existing spools',parsed.courses[course.level.id].discoveries?.length===2&&parsed.courses[course.level.id].spools===2);
const corrupt=parseProgress(JSON.stringify({courses:{[course.level.id]:{...next,discoveries:['pocket','pocket','unknown',null]}}}));
ok('device records reject unknown and duplicate secret IDs',JSON.stringify(corrupt.courses[course.level.id].discoveries)==='["pocket"]');
const legacy=parseProgress(JSON.stringify({courses:{[course.level.id]:{...old,revision:ROUTE_REVISION-1,trail:[[0,1,1],[6,2,2]],trailTime:22000}}}));
ok('route upgrade keeps earned rewards and discards stale trails',legacy.courses[course.level.id].spools===1&&!legacy.courses[course.level.id].trail);
ok('a previous-layout suspended course is rejected',parseResume(JSON.stringify({revision:ROUTE_REVISION-1,course:0,seed:'old',coop:false,challenge:false,checkpoint:{}}))===null);

const bridge=course.level.bridges![0],room=course.level.discoveries![0];
ok('authoring catches an orphan woven bridge',auditLevel({...course.level,bridges:[{...bridge,circuit:'z'}]},ADVENTURE_MOVEMENT).findings.some(f=>f.code==='bridge-pair'));
ok('authoring catches an out-of-bounds hidden room',auditLevel({...course.level,discoveries:[{...room,area:{...room.area,x:-100}}]},ADVENTURE_MOVEMENT).findings.some(f=>f.code==='secret-bounds'));
ok('authoring rejects an unsafe practice area',auditLevel({...PLAYGROUND.level,cycles:[{id:'bad',kind:'current',area:{x:200,y:312,w:32,h:8},period:240,warning:40,active:40}]},ADVENTURE_MOVEMENT).findings.some(f=>f.code==='unsafe-practice'));

finish();
