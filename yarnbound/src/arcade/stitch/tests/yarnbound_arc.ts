import { emptyInput, finish, makeSim, ok } from "./harness";
import { COURSES, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
for (const hold of [false,true]) {
  const sim=makeSim(COURSES[0].level,{},ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS);
  for(let t=0;t<10;t++)sim.step({});
  const k=sim.bodies.stitch,start=k.pos.y;
  let height=0;
  for(let t=0;t<60;t++){
    sim.step({stitch:{...emptyInput(sim.tick+1),jumpPressed:t===0,jumpHeld:hold}});
    height=Math.max(height,start-k.pos.y);
    if(t===5)ok("still airborne after 100ms",!k.grounded);
  }
  ok(hold?"full arc":"short tap clears two tiles",hold?height>65&&height<74:height>32&&height<45,String(height));
}
finish();
