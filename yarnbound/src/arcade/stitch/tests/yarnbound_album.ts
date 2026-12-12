import {finish,ok} from "./harness";
import {RibbonRun,album,guardians,welcomeBoss,bossResult} from "../client/yarnbound/album";
import {parseProgress,reconcile,type Progress} from "../client/yarnbound/progress";
import {begin} from "../client/yarnbound/tapestry";
import {COURSES,ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS} from "../levels/yarnbound";
import {BOSSES} from "../levels/bosses";
import {StitchSim} from "../sim/sim";
import type {SimEvent} from "../sim/core/events";

const fresh=()=>parseProgress(null);
const load=(p:Progress)=>parseProgress(JSON.stringify(p));
const course=(index:number)=>new StitchSim({level:COURSES[index].level,seed:"album",
  movement:ADVENTURE_MOVEMENT,sliders:ADVENTURE_SLIDERS});
const perfect:SimEvent={type:"trick",body:"stitch",kind:"perfect",at:{x:100,y:0}};
const sling:SimEvent={type:"jumped",body:"stitch",sling:true};
const stomp:SimEvent={type:"stomped",body:"stitch",enemy:1};
function action(run:RibbonRun,sim:StitchSim,tick:number,x:number,event:SimEvent){
  sim.tick=tick;sim.bodies.stitch.pos.x=x;
  run.track(sim,[event]);
}
function line(sim:StitchSim,start=perfect){
  const run=new RibbonRun();
  action(run,sim,1,100,start);
  action(run,sim,25,250,sling);
  action(run,sim,50,410,stomp);
  return run;
}
function outcome(sim:StitchSim,result:"complete"|"failed"="complete",deaths=0){
  sim.outcome={result,stats:{timeMs:20000,deaths,buttons:1,saves:0,assists:0,interactionsUsed:[]}};
}

const sim=course(0),run=new RibbonRun(),p=fresh();
action(run,sim,1,100,perfect);
action(run,sim,11,201,sling);
action(run,sim,31,112,stomp);
action(run,sim,61,333,{type:"jumped",body:"stitch"});
action(run,sim,91,420,{type:"trick",body:"circuit",kind:"perfect",at:{x:420,y:0}});
ok("Same landmark, rapid repeats, regular jumps and Circuit cannot farm stamps",
  run.stamps.size===1&&run.perfects===1);
action(run,sim,100,250,sling);
action(run,sim,123,410,stomp);
run.track(sim,[{type:"doomed",body:"circuit"}]);
ok("A clean line spans three landmarks and ignores a partner's fall",run.stamps.size===3&&!run.broken);
sim.wonders!.mastery=sim.wonders!.discovery=true;
sim.step({});
const resumed=course(0);
ok("A checkpoint carries mastery and discovery across reloads",
  resumed.restoreCheckpoint(JSON.parse(JSON.stringify(sim.checkpointSave())))&&
  !!resumed.wonders?.mastery&&resumed.wonders.discovery);
ok("No mid-course reward",run.bank(p,sim,0,true).length===0);
outcome(sim,"failed");
ok("No reward for a failed course",run.bank(p,sim,0,true).length===0&&p.wardrobe.buttons===0);
outcome(sim);outcome(resumed);
ok("Resuming keeps both finds but requires a fresh run for perfect weave",
  run.bank(p,resumed,0,false).length===2&&p.finds.includes("mastery-1")&&p.finds.includes("discovery-1"));
ok("Three landmarks need a perfect release",line(sim,sling).bank(p,sim,0,true).length===0);
outcome(sim,"complete",1);
ok("Retry disqualifies perfect weave",run.bank(p,sim,0,true).length===0);
outcome(sim);
for(const event of [
  {type:"popped",body:"stitch",reason:"scissors",at:{x:410,y:0}},
  {type:"doomed",body:"stitch"},{type:"unraveled",body:"stitch",threadsLeft:1}
] satisfies SimEvent[]){
  const broken=line(sim);broken.track(sim,[event]);
  ok(event.type+" breaks the weave",broken.broken&&broken.bank(p,sim,0,true).length===0);
}
ok("A clean replay earns the missing ribbon",run.bank(p,sim,0,true).join()==="Perfect weave");
ok("Repeat awards are free of duplicate currency",!run.bank(p,sim,0,true).length&&p.wardrobe.buttons===9);

function collect(book:Progress,i:number){
  const level=course(i),route=line(level);
  level.wonders!.mastery=level.wonders!.discovery=true;
  outcome(level);
  return route.bank(book,level,i,true);
}
for(let i=1;i<COURSES.length;i++)ok(COURSES[i].level.name+" has three distinct ribbons",collect(p,i).length===3);
const all=load(p);
ok("All 18 ribbons and their earnings survive a reload",album(all).includes("18 / 18 RIBBONS")&&all.wardrobe.buttons===54);
ok("A replay after reload pays nothing",!collect(all,5).length&&all.wardrobe.buttons===54);

const old=parseProgress(JSON.stringify({tanglekeeper:true}));
ok("Legacy saves retain their first guardian",old.bosses.join()===BOSSES[0].level.id);
const malformed=parseProgress(JSON.stringify({finds:["mastery-1","mastery-1","perfect-7","discovery-0",null,1,{}],
  bosses:[BOSSES[1].level.id,BOSSES[1].level.id,"bogus"],rushBest:-3}));
ok("Ignore duplicates, invalid ids and corrupt rush records",
  malformed.finds.join()==="mastery-1"&&malformed.bosses.join()===BOSSES[1].level.id&&malformed.rushBest===undefined);
const friends=fresh();
for(let i=0;i<BOSSES.length;i++){welcomeBoss(friends,i);welcomeBoss(friends,i);}
ok("Each crest pays once",guardians(load(friends)).includes("4 / 4 FRIENDS HOME")&&friends.wardrobe.buttons===24);
bossResult(friends,2,30000,10000);bossResult(friends,3,null,10000);
ok("Only the final room of a rush records a time",friends.rushBest===undefined);
bossResult(friends,3,40000,10000);bossResult(friends,3,42000,12000);
ok("Keep the faster finish on reload",load(friends).rushBest===40000);

const previous=fresh(),local=load(previous),remote=load(previous);
collect(local,0);collect(remote,0);collect(remote,1);collect(local,2);
welcomeBoss(local,0);welcomeBoss(remote,0);welcomeBoss(remote,1);
local.rushBest=42000;remote.rushBest=39000;
Object.assign(local.village,{homes:[0],roof:1,beds:[1,0,0],seasons:[2],pennants:[0]});
Object.assign(remote.village,{homes:[1],door:3,beds:[0,4,0],seasons:[3],pennants:[1]});
local.tapestry.seen=[0];remote.tapestry.seen=[1];
remote.tapestry.saved=begin("SPOOL");
remote.tapestry.best={score:1200,cleared:2};
reconcile(local,load(remote),previous);
const merged=load(local);
ok("Merge both tabs' finds, guardians and fastest rush",
  merged.finds.length===9&&merged.bosses.length===2&&!!merged.tanglekeeper&&merged.rushBest===39000);
ok("Simultaneous duplicate awards pay once",merged.wardrobe.buttons===9*3+2*6);
const v=merged.village;
ok("Union village milestones and combine edits to separate plots",
  v.homes.join()==="0,1"&&v.seasons.join()==="2,3"&&v.pennants.join()==="0,1"&&v.roof===1&&v.door===3&&v.beds.join()==="1,4,0");
ok("A stale tab retains the other tab's expedition and both rooms",
  merged.tapestry.seen.length===2&&merged.tapestry.best.score===1200&&merged.tapestry.saved?.seed==="SPOOL");
const inFlight=load(merged),stale=load(merged);
inFlight.tapestry.pending=begin("LAMP");inFlight.tapestry.saved=undefined;
stale.rushBest=45000;
reconcile(inFlight,stale,merged);
const persisted=load(inFlight);
ok("A stale save cannot replace a local pending expedition or faster rush record",
  persisted.tapestry.pending?.seed==="LAMP"&&!persisted.tapestry.saved&&persisted.rushBest===39000);
finish();
