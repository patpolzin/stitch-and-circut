import {ok,finish} from "./harness";
import {encounterRoute} from "./_encounterRoute";
import {StitchSim} from "../sim/sim";
import {emptyInput} from "../sim/input";
import {MENDING_ROOM,COURSES,PLAYGROUND,ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS} from "../levels/yarnbound";
import {makeEncounter,stepEncounter,TUG_TICKS} from "../sim/world/encounter";
import {makeKnitBit} from "../sim/actor/knitbit";
import {auditLevel} from "../sim/world/authoring";
import {parseProgress,mergeRun} from "../client/yarnbound/progress";
import {Personality} from "../client/yarnbound/personality";
import {encounterCue,eventCue} from "../client/yarnbound/feedback";
import type {SimEvent} from "../sim/core/events";

// Complete encounter routes use only the public input contract. The same tapes
// must reproduce AI and human co-op victories without special simulation access.
for(const seed of ["encounter-a","warm-wool","brass-thread"]){
 for(const coop of [false,true]){
  const {sim,tape,events,make}=encounterRoute(seed,coop),label=`${seed}, ${coop?"two humans":"Circuit AI"}`;
  ok(`${label}: three knots and both partners reach home without deaths`,sim.outcome?.result==="complete"&&sim.outcome.stats.deaths===0&&sim.snapshot().encounter?.hits===3);
  ok(`${label}: exactly three stomps, each after a fresh paired pull`,events.filter(e=>e.type==="encounterHit").length===3&&events.filter(e=>e.type==="encounterPhase"&&e.phase==="open").length===3);
  const replay=make();for(const input of tape)replay.step(input);
  ok(`${label}: ordinary-input replay is identical`,JSON.stringify(replay.snapshot())===JSON.stringify(sim.snapshot()));
  if(!coop&&seed==="encounter-a"){
   const partial=make();let save=null;
   for(const input of tape){partial.step(input);if(partial.snapshot().encounter?.hits===1){save=partial.checkpointSave();break;}}
   const restored=make();ok("checkpoint keeps a mended knot and resets to a safe phase",!!save&&restored.restoreCheckpoint(save)&&restored.snapshot().encounter?.hits===1&&restored.snapshot().encounter?.phase==="sleeping");
   partial.step({stitch:{...emptyInput(partial.tick+1),retryPressed:true}});
   ok("manual retry keeps the knot and clears active attacks",partial.snapshot().encounter?.hits===1&&partial.snapshot().encounter?.phase==="sleeping"&&partial.snapshot().encounter?.charge===0);
   for(const bad of [-1,4,1.5,Infinity]){const fresh=make(),hash=fresh.hash();ok(`reject invalid knot count ${bad} atomically`,!fresh.restoreCheckpoint({...save,encounterHits:bad})&&fresh.hash()===hash);}
  }
 }
}

// Isolated phase fixtures probe missed windows and simultaneous actions.
const def=MENDING_ROOM.level.encounter!,e=makeEncounter(def);
const bodies={stitch:makeKnitBit("stitch",{x:def.pads[0].x-7,y:def.pads[0].y-9}),circuit:makeKnitBit("circuit",{x:def.pads[1].x-7,y:def.pads[1].y-9})};
for(const k of Object.values(bodies))k.grounded=true;
const inputs={stitch:{...emptyInput(1),pullHeld:true},circuit:emptyInput(1)},events:SimEvent[]=[];
for(let t=0;t<TUG_TICKS;t++)stepEncounter(e,bodies,["stitch","circuit"],inputs,events);
ok("two occupied handles and one PULL open the shell",e.phase==="open"&&e.hits===0);
inputs.stitch.pullHeld=false;
for(let t=0;t<360;t++)stepEncounter(e,bodies,["stitch","circuit"],inputs,events);
ok("missing an opening gives another readable warning, no free hit",e.phase==="warning"&&e.hits===0&&e.charge===0);
const solo=makeEncounter(def);for(let t=0;t<80;t++)stepEncounter(solo,bodies,["stitch"],{...inputs,stitch:{...inputs.stitch,pullHeld:true}},[]);
ok("one player cannot tension both handles",solo.charge===0&&solo.hits===0);
const sync=makeEncounter(def);sync.phase="open";sync.timer=360;
for(const k of Object.values(bodies)){k.grounded=false;k.pos={x:def.pos.x-7,y:def.pos.y-44};k.vel.y=100;}
stepEncounter(sync,bodies,["stitch","circuit"],inputs,events);
ok("simultaneous partner stomps mend exactly one knot",sync.hits===1&&String(sync.phase)==="mending");

// Close-range enemy fixtures exercise real movement/contact resolution.
const grid=Array.from({length:25},(_,y)=>Array<string>(60).fill(y>=20?"#":"."));
grid[18][2]="S";grid[18][1]="Z";grid[19][12]="c";grid[19][18]="c";grid[19][55]="L";
const flat={id:"enemy-check",name:"Enemy check",yarnbound:true,grid:grid.map(r=>r.join(""))};
const make=(sentry=false)=>new StitchSim({level:{...flat,sentries:sentry?[200]:[]},movement:ADVENTURE_MOVEMENT,sliders:{...ADVENTURE_SLIDERS},seed:"enemy-check",checkpointRetries:true});
const sentry=make(true);sentry.bodies.stitch.pos={x:140,y:302};sentry.bodies.stitch.grounded=true;
let cue=false,start=0;
for(let t=0;t<20;t++){const ev=sentry.step({});if(ev.some(e=>e.type==="enemyWarning")){cue=true;start=sentry.snapshot().crabs[0].pos.x;break;}}
for(let t=0;t<44;t++)sentry.step({});
ok("sentry warns motionlessly for a full 750 ms",cue&&sentry.snapshot().crabs[0].intent==="warning"&&sentry.snapshot().crabs[0].pos.x===start);
sentry.step({});ok("sentry commits to the telegraphed charge direction",sentry.snapshot().crabs[0].intent==="dash"&&sentry.snapshot().crabs[0].pos.x<start);
for(let t=0;t<30;t++)sentry.step({});ok("charge ends with a generous rest",sentry.snapshot().crabs[0].intent==="rest"&&(sentry.snapshot().crabs[0].timer??0)>80);

const chain=make();
for(let n=0;n<2;n++){
 const bug=chain.snapshot().crabs[n],k=chain.bodies.stitch;k.pos={x:bug.pos.x-7,y:bug.pos.y-24};k.vel={x:0,y:100};k.grounded=false;
 chain.step({});
}
ok("two different enemies in one airtime form a two-stomp chain",chain.snapshot().chains.stitch===2&&chain.checkpointSave()?.stats.bestChain===2);
const beforeThreads=chain.snapshot().threads;
chain.bodies.stitch.pos={x:400,y:302};chain.bodies.stitch.vel={x:0,y:0};chain.step({});
ok("grounding resets the live chain while preserving its record",chain.snapshot().chains.stitch===0&&chain.checkpointSave()?.stats.bestChain===2&&chain.snapshot().threads===beforeThreads);
const badChain=make();ok("corrupt chain record cannot enter a checkpoint",!badChain.restoreCheckpoint({...chain.checkpointSave(),stats:{deaths:0,saves:0,assists:0,bestChain:10}}));

// A real aimed shot hangs exposed yarn in a moth's lane. The warning must give
// the player time to choose release, without disabling the enemy's role.
for(const release of [false,true]){
 const g=grid.map(row=>row.map(c=>c==="c"?".":c));g[13][2]="P";g[16][2]="m";
 const moth=new StitchSim({level:{...flat,grid:g.map(r=>r.join(""))},movement:ADVENTURE_MOVEMENT,sliders:{...ADVENTURE_SLIDERS},seed:"moth-warning"});
 let warned=-1,snipped=-1,didRelease=false;
 for(let t=0;t<360;t++){
  const h=emptyInput(moth.tick+1);h.aimX=0;h.aimY=-1;h.yarnPressed=t===12||release&&warned>=0&&t===warned+12;
  if(release&&warned>=0&&t===warned+12)didRelease=true;
  const ev=moth.step({stitch:h});
  if(warned<0&&ev.some(e=>e.type==="enemyWarning"&&e.role==="moth"))warned=t;
  if(ev.some(e=>e.type==="popped"&&e.reason==="moth")){snipped=t;break;}
 }
 ok(release?"releasing during the moth warning prevents a snip":"moth allows at least 600 ms of warning before snipping",release?didRelease&&snipped<0:warned>=0&&snipped-warned>=35);
}

const audit=auditLevel(MENDING_ROOM.level,ADVENTURE_MOVEMENT);
ok("Mending Room passes encounter and level authoring checks",audit.findings.length===0,JSON.stringify(audit.findings));
ok("authoring rejects missing sentry actors",auditLevel({...flat,sentries:[999]},ADVENTURE_MOVEMENT).findings.some(f=>f.code==="sentry-role"));
ok("authoring rejects handles in the active ribbon",auditLevel({...MENDING_ROOM.level,encounter:{...def,pads:[{x:736,y:311},def.pads[1]]}},ADVENTURE_MOVEMENT).findings.some(f=>f.code==="encounter-handle"));
ok("safe practice can never contain a miniboss",auditLevel({...PLAYGROUND.level,encounter:def},ADVENTURE_MOVEMENT).findings.some(f=>f.code==="unsafe-practice"));
const old=mergeRun(undefined,{time:25000,retries:1,spoolIds:[0],par:22,bestChain:2});
const next=mergeRun(old,{time:30000,retries:2,spoolIds:[1],par:22,bestChain:1});
const progress=parseProgress(JSON.stringify({courses:{[COURSES[0].level.id]:next},tanglekeeper:true,bestChain:2}));
ok("crest and chain persist without losing existing medals and spools",progress.tanglekeeper===true&&progress.bestChain===2&&progress.courses[COURSES[0].level.id].bestChain===2&&progress.courses[COURSES[0].level.id].spools===2&&progress.courses[COURSES[0].level.id].time===25000);
ok("corrupt optional rewards remain bounded",parseProgress('{"tanglekeeper":"yes","bestChain":999}').tanglekeeper===false&&parseProgress('{"bestChain":999}').bestChain===9);
ok("attack and opening cues work without sound or color",!!eventCue({type:"enemyWarning",enemy:1,role:"sentry",at:{x:0,y:0}})?.text&&encounterCue({...e,phase:"open"}).toLowerCase().includes("jump"));

const calm=new StitchSim({level:{...flat,grid:flat.grid.map(r=>r.replaceAll("c","."))},movement:ADVENTURE_MOVEMENT,sliders:{...ADVENTURE_SLIDERS},seed:"quiet"}),personality=new Personality();for(let t=0;t<20;t++)calm.step({});
let habits=0,still=0;
for(let t=0;t<1000;t++){calm.step({});const s=calm.snapshot(),hash=calm.hash(),p=personality.pose("circuit",s,false);if(p.idle>0)habits++;else still++;okIfMutated(hash,calm.hash());}
function okIfMutated(a:number,b:number){if(a!==b)throw new Error("Presentation changed simulation");}
ok("Circuit has occasional idle habits, mostly quiet waiting",habits>0&&still>habits*8);
ok("reduced effects suppress all idle movement",personality.pose("circuit",calm.snapshot(),true).idle===0);
personality.events([{type:"encounterHit",body:"stitch",hits:3,at:{x:40,y:310}}],calm.snapshot());
ok("a shared success makes both partners visibly happy",personality.pose("stitch",calm.snapshot(),false).mood==="happy"&&personality.pose("circuit",calm.snapshot(),false).mood==="happy");
ok("textile ripples are bounded and optional",Math.abs(personality.ripple(45,310,calm.tick+4,false))<=3&&personality.ripple(45,310,calm.tick+4,true)===0);
finish();
