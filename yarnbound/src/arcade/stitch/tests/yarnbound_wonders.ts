import { COURSES,ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS } from "../levels/yarnbound";
import { wonderRoute } from "./_wonderRoute";
import { makeSim, finish, ok, emptyInput } from "./harness";
import { bodyCenter } from "../sim/actor/knitbit";
import { wonderHandle } from "../sim/world/wonders";

for(const course of COURSES){
  const id=course.level.name;
  const route=wonderRoute(course,false);
  const {w}=route;
  const obstacle={seam:route.grind,bells:w.bells===2,drum:w.rolling>60,
    cotton:route.glide,repair:w.repairs===144,zipper:w.eye&&route.grind};
  ok(id+" solves "+w.course.name+" from spawn",!!route.powered&&w.mastery&&route.awards===1&&obstacle[w.course.kind],route.claimed+" ticks");
  const hidden=wonderRoute(course,true);
  ok(id+" visits "+w.course.secret+" on foot",hidden.w.open&&hidden.w.discovery&&hidden.awards===1,hidden.claimed+" ticks");
  for(const [label,pass] of [["mastery",route],["discovery",hidden]] as const){
    ok(id+" "+label+" rejoins and clears",pass.sim.outcome?.result==="complete"&&!pass.sim.outcome.stats.deaths,pass.sim.tick+" ticks");
    ok(id+" "+label+" replays every frame",pass.hashes);
    const checkpoint=pass.checkpoint;
    const fresh=makeSim(course.level,{bodies:["stitch","circuit"]},ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS);
    ok(id+" "+label+" survives checkpoint restore",!!checkpoint&&fresh.restoreCheckpoint(checkpoint)&&!!fresh.wonders?.[label]);
  }
}

// Both human seats use the same counterweight. The starting stretch in
// Canopy is flat, so the second player can approach without jump assistance.
for(const seat of ["stitch","circuit"] as const){
  const sim=makeSim(COURSES[1].level,{bodies:["stitch","circuit"],aiPartner:false},ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS);
  const w=sim.wonders!;
  for(let n=0;n<120;n++){
    const i=emptyInput(sim.tick+1);
    i.axisX=bodyCenter(sim.bodies[seat]).x<w.course.start-8?1:0;
    if(wonderHandle(sim,seat))i.pullHeld=true;
    sim.step({[seat]:i});
  }
  ok("human "+seat+" can power while their partner anchors",w.powered);
}
const solo=makeSim(COURSES[1].level,{},ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS);
for(let n=0;n<120;n++){
  const i=emptyInput(solo.tick+1);
  i.axisX=bodyCenter(solo.bodies.stitch).x<solo.wonders!.course.start-8?1:0;
  if(wonderHandle(solo,"stitch"))i.pullHeld=true;
  solo.step({stitch:i});
}
ok("the counterweight needs another body",wonderHandle(solo,"stitch")&&!solo.wonders!.powered);
finish();
