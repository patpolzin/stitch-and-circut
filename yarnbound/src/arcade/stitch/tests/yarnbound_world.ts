import { ok, finish, emptyInput, StitchSim } from './harness';
import { COURSES, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from '../levels/yarnbound';
import { bodyBox } from '../sim/actor/knitbit';
import type { LevelDef } from '../sim/world/level';
import { Tile } from '../sim/world/tiles';
import { AgentBrain } from '../sim/agent/brain';
import { buildPlatformGraph } from '../sim/agent/navgraph';
import { buildWorldView } from '../sim/agent/worldview';
import { equip } from '../sim/equipment';
import { parseResume } from '../client/yarnbound/resume';
import { ROUTE_REVISION, parseProgress, mergeRun } from '../client/yarnbound/progress';
import { frameZone } from '../client/yarnbound/camera';
import { auditLevel, jumpEnvelope } from '../sim/world/authoring';
import { stepMovement } from '../sim/actor/movement';
import { platformAt, cycleAt } from '../sim/world/mechanisms';

function room(build?:(g:string[][])=>void):LevelDef {
 const g=Array.from({length:25},(_,y)=>Array(50).fill(y>=20?'#':'.'));
 g[19][3]='S';g[19][2]='Z';g[19][47]='L';build?.(g);
 return {id:'world',name:'World lab',yarnbound:true,grid:g.map(r=>r.join(''))};
}
function make(level:LevelDef,over={}){return new StitchSim({level,movement:ADVENTURE_MOVEMENT,sliders:ADVENTURE_SLIDERS,seed:'world',checkpointRetries:true,...over});}
const platform={id:'ride',from:{x:80,y:288},to:{x:176,y:288},width:64,period:240,dwell:24,kind:'shuttle' as const};
for(const id of ['stitch','circuit'] as const){
 const sim=make({...room(),platforms:[platform]}),k=sim.bodies[id];
 k.pos={x:100,y:270-.01};k.grounded=true;
 for(let t=0;t<65;t++)sim.step({});
 const p=sim.snapshot().platforms[0];
 ok(`${id}: a moving platform carries idle feet without drift`,Math.abs(k.pos.x-p.x-20)<.1&&k.supportId==='ride');
 const vx=p.vx;
 sim.step({[id]:{...emptyInput(sim.tick+1),jumpPressed:true,jumpHeld:true}});
 ok(`${id}: a platform jump inherits horizontal momentum once`,k.vel.x>vx*.9&&k.vel.x<vx+5&&k.vel.y<0&&!k.grounded);
}
{
 const sim=make({...room(),platforms:[{...platform,to:{x:80,y:224},kind:'lift'}]});
 const k=sim.bodies.stitch;k.pos={x:100,y:269.99};k.grounded=true;
 for(let t=0;t<65;t++)sim.step({});
 const lift=sim.snapshot().platforms[0];
 ok('rising lift carries feet to its visible top',Math.abs(k.pos.y+18-lift.y)<.05&&k.supportId==='ride');
 sim.step({stitch:{...emptyInput(66),jumpPressed:true,jumpHeld:true}});
 ok('rising lift adds upward launch momentum',k.vel.y< -ADVENTURE_MOVEMENT.jumpVel+ADVENTURE_MOVEMENT.gravity/60);
}
{
 const sim=make({...room(g=>{for(let x=5;x<9;x++)g[14][x]='#';}),platforms:[{...platform,to:{x:80,y:224},kind:'lift'}]});
 const k=sim.bodies.stitch;k.pos={x:100,y:269.99};k.grounded=true;let overlap=false;
 for(let t=0;t<160;t++){sim.step({});overlap ||= sim.level.map.touches(bodyBox(k),Tile.Solid);}
 ok('lift passes behind a blocked helmet instead of pushing through terrain',!overlap&&k.life==='alive');
}
{
 const sim=make({...room(),platforms:[platform]});const k=sim.bodies.stitch;k.pos={x:100,y:269.99};k.grounded=true;
 sim.step({stitch:{...emptyInput(1),crouch:true,jumpPressed:true}});
 for(let t=0;t<12;t++)sim.step({});
 ok('crouch+jump drops through a moving platform',k.pos.y>280&&!k.supportId);
}
{
 const sim=make(room(g=>{g[19][10]='/';for(let x=11;x<16;x++)g[19][x]='#';g[19][16]='\\';}));
 let peak=999,air=0,overlap=false;
 for(let t=0;t<120;t++){
  sim.step({stitch:{...emptyInput(t+1),axisX:1}});const k=sim.bodies.stitch;
  if(k.pos.x>150&&k.pos.x<280){peak=Math.min(peak,k.pos.y);if(!k.grounded)air++;}
  overlap ||= sim.level.map.touches(bodyBox(k),Tile.Solid);
 }
 ok('rolling terrain walks up and down without hopping',sim.bodies.stitch.pos.x>300&&peak<287&&air===0,`x=${sim.bodies.stitch.pos.x}, air=${air}`);
 ok('slope collision follows the drawn triangle',!overlap);
 const map=sim.level.map;
 const wall=map.move({x:130,y:302,w:14,h:18},200,0,{drop:false,prevBottom:320});
 ok('a high-speed traversal follows the slope without entering cloth',!map.touches({x:wall.x,y:wall.y,w:14,h:18},Tile.Solid));
 const up=map.move({x:170,y:330,w:14,h:18},0,-100,{drop:false,prevBottom:348});
 ok('a slope underside blocks an upward body',up.hitY&&up.y>=320);
}
{
 const c={id:'press',kind:'press' as const,area:{x:30,y:270,w:80,h:50},period:180,warning:36,active:36};
 const sim=make({...room(),cycles:[c]});let safe=true,warn=true,hit=false;
 for(let t=0;t<160;t++){sim.step({});const phase=sim.snapshot().cycles[0].phase;
  if(phase==='safe')safe&&=sim.bodies.stitch.life==='alive';if(phase==='warning')warn&&=sim.bodies.stitch.life==='alive';if(phase==='active')hit ||=sim.bodies.stitch.life==='doomed';}
 ok('safe and warning phases cannot hurt a player',safe&&warn);
 ok('an active press opens the normal rescue window',hit);
 ok('cycles repeat exactly on simulation ticks',JSON.stringify(cycleAt(c,23))===JSON.stringify(cycleAt(c,203)));
 ok('platform paths repeat exactly',platformAt(platform,65).x===platformAt(platform,305).x);
}

{
 const sim=make(room(g=>{for(let y=10;y<20;y++)g[y][15]='#';})),map=sim.level.map;
 for(const speed of [168,500,1200,4000]){
  const r=map.move({x:200,y:250,w:14,h:18},speed/60,0,{drop:false,prevBottom:268});
  ok(`${speed}px/s collision cannot cross a solid wall`,r.x+14<=240);
 }
}
{
 const sim=make(room()),k=sim.bodies.stitch;
 k.pos={x:160,y:200};k.grounded=false;k.wallDir=1;k.vel={x:0,y:40};
 stepMovement(k,emptyInput(1),sim.movement,sim.level.map,{swinging:false,wallJump:true,preserveMomentum:true});
 const events=stepMovement(k,{...emptyInput(2),jumpPressed:true,jumpHeld:true},sim.movement,sim.level.map,{swinging:false,wallJump:true,preserveMomentum:true});
 ok('a fresh tap just after leaving a wall still wall-jumps',events.some(e=>e.type==='jumped')&&k.vel.x<0&&k.vel.y<0);
 const next=stepMovement(k,{...emptyInput(3),jumpPressed:true,jumpHeld:true},sim.movement,sim.level.map,{swinging:false,wallJump:true,preserveMomentum:true});
 ok('wall grace cannot be reused for a mid-air double jump',!next.some(e=>e.type==='jumped'));
}
{
 const calm=make(room()),wind=make({...room(),cycles:[{id:'breeze',kind:'wind',area:{x:0,y:0,w:800,h:320},period:240,warning:30,active:120,offset:120,force:110}]});
 for(const s of [calm,wind])for(const id of ['stitch','circuit'] as const){s.bodies[id].pos={x:id==='stitch'?200:160,y:180};s.bodies[id].grounded=false;}
 for(let t=0;t<10;t++){calm.step({});wind.step({});}
 ok('active wind affects both players through the same movement rules',(['stitch','circuit'] as const).every(id=>wind.bodies[id].pos.x>calm.bodies[id].pos.x+1));
 ok('wind never opens a damage window',wind.bodies.stitch.life==='alive'&&wind.bodies.circuit.life==='alive');
}
{
 const g=room(g=>{g[19][3]='.';g[19][2]='.';g[19][7]='S';g[19][5]='Z';for(let x=13;x<20;x++)g[14][x]='-';});
 const sim=make({...g,platforms:[{id:'lift',from:{x:128,y:304},to:{x:128,y:224},width:64,period:360,dwell:60,kind:'lift'}]});
 const brain=new AgentBrain({id:'circuit',seed:'world',mc:sim.movement,graph:buildPlatformGraph(sim.level,sim.movement)});
 let ai=emptyInput(1),phase=0,hold=0,rode=false,exited=false;
 const tape:Parameters<StitchSim['step']>[0][]=[];
 for(let t=0;t<1200&&!exited;t++){
  const k=sim.bodies.stitch,h=emptyInput(t+1),p=sim.snapshot().platforms[0];
  if(phase===0){h.axisX=Math.abs(152-k.pos.x)<5?(Math.abs(k.vel.x)>15?-Math.sign(k.vel.x):0):Math.sign(152-k.pos.x);if(k.grounded&&k.pos.x>100&&!k.supportId){h.jumpPressed=true;hold=25;}if(k.supportId)phase=1;}
  else if(phase===1){h.axisX=Math.abs(k.pos.x-152)>5?Math.sign(152-k.pos.x):0;if(p.y<=225&&sim.bodies.circuit.supportId){phase=2;h.jumpPressed=true;hold=28;}}
  else h.axisX=k.pos.x<242?1:0;
  h.jumpHeld=hold-->0;const input={stitch:h,circuit:ai};tape.push(input);sim.step(input);brain.notePartnerInput(h);ai=brain.decide(buildWorldView(sim,'circuit'));
  rode ||= !!sim.bodies.circuit.supportId&&sim.bodies.circuit.pos.y<230;
  exited ||= phase===2&&sim.bodies.circuit.grounded&&sim.bodies.circuit.pos.x>208&&!sim.bodies.circuit.supportId;
 }
 ok('Circuit boards, rides and exits a lift using only ordinary inputs',rode&&exited&&sim.checkpointSave()?.stats.deaths===0);
 const replay=new StitchSim(sim.cfg);for(const i of tape)replay.step(i);
 ok('moving-support AI input replay reproduces the full world snapshot',JSON.stringify(sim.snapshot())===JSON.stringify(replay.snapshot())&&sim.hash()===replay.hash());
 const view=buildWorldView(sim,'circuit');view.platforms![0].from.x=-1000;view.platforms![0].x=-1000;
 ok('platform perception is a deep copy, never live state',sim.snapshot().platforms[0].x>=0&&sim.cfg.level.platforms![0].from.x===128);
}
{
 const c={id:'lane',kind:'current' as const,area:{x:160,y:312,w:48,h:8},period:240,warning:42,active:42,offset:180};
 const sim=make({...room(),cycles:[c]});sim.bodies.stitch.pos={x:240,y:301.99};sim.bodies.stitch.grounded=true;sim.bodies.circuit.pos={x:119,y:301.99};sim.bodies.circuit.grounded=true;
 const brain=new AgentBrain({id:'circuit',seed:'world',mc:sim.movement,graph:buildPlatformGraph(sim.level,sim.movement)});let waited=true,crossed=false;
 for(let t=0;t<180;t++){const input=brain.decide(buildWorldView(sim,'circuit'));sim.step({circuit:input});if(t<55)waited&&=sim.bodies.circuit.pos.x<150;crossed ||=sim.bodies.circuit.pos.x>210;}
 ok('Circuit waits for a warned lane then crosses its safe phase',waited&&crossed&&sim.checkpointSave()?.stats.deaths===0);
}
{
 const base=ADVENTURE_MOVEMENT,feather=equip(base,'feather'),spool=equip(base,'spool'),footing=equip(base,'footing');
 ok('badges change only their advertised mechanics',feather.apexControlMult===1.25&&spool.yarnMaxLenTiles===base.yarnMaxLenTiles+2&&footing.coyoteMs===base.coyoteMs+50&&base.yarnMaxLenTiles===10);
 ok('unknown saved badge falls back to standard movement',parseProgress('{"preferences":{"badge":"cheat"}}').preferences.badge==='none');
 ok('saved badge selection survives parsing',parseProgress('{"preferences":{"badge":"spool"}}').preferences.badge==='spool');
 const record=mergeRun(undefined,{time:1000,retries:0,spoolIds:[0,1,2],par:30,eligible:false});
 ok('badge runs keep exploration without a speed medal or clean trail',record.medals===2&&!record.swift&&!record.timeEligible&&!record.trail);
}
{
 const zone={id:'show',area:{x:100,y:0,w:400,h:400},focus:{x:450,y:40},weight:.65};
 for(const width of [256,400,640]){
  const hero={x:300,y:220},f=frameZone({x:170,y:80},hero,{x:168,y:220},{x:width,y:220},{x:1000,y:400},[zone]);
  ok(`${width}px camera zone keeps the player and next landing in view`,hero.x-f.x>=32&&f.x+width-hero.x>=96&&hero.y-f.y>40&&hero.y-f.y<180);
 }
 const edge=frameZone({x:0,y:0},{x:100,y:150},{x:0,y:0},{x:256,y:220},{x:1000,y:400},[zone]);
 const plain=frameZone({x:0,y:0},{x:100,y:150},{x:0,y:0},{x:256,y:220},{x:1000,y:400},[]);
 ok('camera zones blend in from their boundary without a target jump',JSON.stringify(edge)===JSON.stringify(plain));
}
{
 const invalid={...room(),platforms:[{...platform,to:{x:176,y:330}}],cycles:[{id:'unsafe',kind:'press' as const,area:{x:90,y:250,w:80,h:70},period:60,warning:2,active:50}]};
 const audit=auditLevel(invalid,ADVENTURE_MOVEMENT);
 ok('authoring rejects lift headroom and unreadable timing',audit.findings.some(f=>f.code==='rider-clearance')&&audit.findings.some(f=>f.code==='cycle-timing')&&audit.findings.some(f=>f.code==='crossing-window'));
 const wide=room(g=>{for(let x=10;x<20;x++)for(let y=20;y<24;y++)g[y][x]=y===23?'^':'.';});
 ok('authoring rejects an impossible mandatory ground gap',auditLevel(wide,ADVENTURE_MOVEMENT).findings.some(f=>f.code==='jump-envelope'));
 const jump=jumpEnvelope(ADVENTURE_MOVEMENT);
 ok('authoring measures the shipping discrete jump controller',jump.range>90&&jump.range<100&&jump.apex>65&&jump.apex<74);
}
{
 const sim=make(COURSES[2].level,{badge:'spool'});for(let t=0;t<170;t++)sim.step({});
 const saved=sim.checkpointSave()!,raw={revision:ROUTE_REVISION,course:2,seed:'world',coop:false,challenge:false,badge:'spool',checkpoint:saved};
 const parsed=parseResume(JSON.stringify(raw));
 ok('checkpoint envelope preserves equipped badge and rejects invalid equipment',parsed?.badge==='spool'&&!parseResume(JSON.stringify({...raw,badge:'unknown'})));
 const resumed=make(COURSES[2].level,{badge:parsed?.badge});
 ok('resume restores platform positions and cycle phases at the saved tick',resumed.restoreCheckpoint(saved)&&JSON.stringify(resumed.snapshot().platforms)===JSON.stringify(sim.snapshot().platforms)&&JSON.stringify(resumed.snapshot().cycles)===JSON.stringify(sim.snapshot().cycles));
}
finish();
