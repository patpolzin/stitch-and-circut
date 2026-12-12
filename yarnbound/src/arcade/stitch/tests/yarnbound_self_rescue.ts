import { AdventureActions, autoTarget } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
import { ok, finish, StitchSim } from "./harness";

const grid=Array.from({length:25},(_,y)=>Array(50).fill(y>=20?"#":"."));
grid[19][4]="S";grid[14][4]="P";grid[19][32]="Z";grid[19][46]="L";
const sim=new StitchSim({
  level:{id:"last-stitch",name:"Last stitch",yarnbound:true,grid:grid.map(r=>r.join(""))},
  movement:ADVENTURE_MOVEMENT,sliders:ADVENTURE_SLIDERS,seed:"last-stitch",
});
const hero=sim.bodies.stitch;
const input=new AdventureActions();
input.contextual=true;
const step=()=>{
  const events=sim.step({stitch:input.sample(sim,"stitch")});
  input.state.consume();
  return events;
};
for(let i=0;i<20;i++)step();
hero.life="unraveling";
ok("a lost thread cannot target a ring",!autoTarget(sim,"stitch"));
hero.life="doomed";hero.doomTicks=40;hero.latchCooldown=3;
ok("cooling spool never advertises a shot",!autoTarget(sim,"stitch"));
for(let i=0;i<3;i++)step();
ok("the self-rescue window highlights a viable ring",!!autoTarget(sim,"stitch"));
input.state.set("yarn","touch",true);
ok("one press launches a rescue without the buddy line",step().some(e=>e.type==="yarnFired")&&!sim.buddy.connected);
const saved=Array.from({length:15},step).flat();
ok("a real ring shot restores life",hero.life as string==="alive"&&saved.some(e=>e.type==="saved"&&e.by==="self"));
ok("the original hold reels after recovery",input.sample(sim,"stitch").reel===1);
input.state.set("yarn","touch",false);step();
ok("no new ring during retraction",sim.strands.stitch.phase==="retracting"&&!autoTarget(sim,"stitch"));
finish();
