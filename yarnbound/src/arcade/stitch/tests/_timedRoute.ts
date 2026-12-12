import type { StitchSim } from '../sim/sim';
import type { InputState } from '../sim/input';
/** Route driver reads the visible cycle cue, just as a player can. */
export function waitForCycle(sim:StitchSim,input:InputState){
 const k=sim.bodies.stitch,feet=k.pos.y+18,x=k.pos.x+7,dir=input.axisX;
 if(!dir||!k.grounded)return;
 for(const c of sim.snapshot().cycles){
  if(c.kind==='wind')continue;
  const distance=((dir>0?c.area.x:c.area.x+c.area.w)-x)*dir;
  if(distance<8||distance>58||feet<c.area.y||feet>c.area.y+c.area.h+12)continue;
  const crossTicks=(c.area.w+58)/sim.movement.runMax*60;
  if(c.phase!=='safe'||c.remaining<crossTicks+8){input.axisX=0;input.jumpHeld=false;input.jumpPressed=false;}
 }
}
