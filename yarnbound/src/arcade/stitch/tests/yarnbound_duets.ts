import {makeSim,finish,ok} from "./harness";
import {COURSES,ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS} from "../levels/yarnbound";
import {duet} from "../sim/world/duets";
import {bodyCenter} from "../sim/actor/knitbit";

for(const {level,number} of COURSES){
  const ride=duet(level)!;
  const sim=makeSim(level,{bodies:["stitch","circuit"]},ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS);
  ok(number+" dormant",!sim.snapshot().platforms.some(p=>p.id==="duet"));
  const save=sim.checkpointSave()!;
  ok(number+" resumes powered",sim.restoreCheckpoint({...save,circuits:["b"]})&&sim.snapshot().platforms.some(p=>p.id==="duet"));
  // Unit fixture starts on the powered car. Main and all-secret route tests
  // independently traverse the level and energise both pads with real inputs.
  const k=sim.bodies.stitch;
  k.pos={x:ride.platform.from.x+15,y:ride.platform.from.y-18.01};
  k.grounded=true;
  let count=0;
  for(let t=0;t<ride.platform.period/2+1;t++)
    count+=sim.step({}).filter(e=>e.type==="skyThread").length;
  ok(number+" carries its passenger to a unique thread",count===1&&sim.threadFound,JSON.stringify(bodyCenter(k)));
}
finish();
