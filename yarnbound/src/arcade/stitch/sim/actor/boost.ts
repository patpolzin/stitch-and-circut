import { BODY_H, BODY_W, DT } from "../core/constants";
import type { SimEvent } from "../core/events";
import type { InputState } from "../input";
import type { BodyId } from "../types";
import type { StitchSim } from "../sim";
import { Tile } from "../world/tiles";
import { bodyCenter } from "./knitbit";

/** Circuit is a one-way support. The rider, never the brace, chooses to launch. */
export function stepBoost(sim:StitchSim,input:Record<BodyId,InputState>,events:SimEvent[],onHelmet=false):void {
  if(!sim.cfg.level.yarnbound || sim.present.length!==2)return;
  const {stitch:rider,circuit:base}=sim.bodies;
  if(base.life!=="alive"||rider.life!=="alive"||!base.grounded||rider.dropTicks||
     sim.strands.stitch.phase==="latched"||Math.abs(base.vel.x)>1||input.circuit.axisX!==0)return;
  // A human Circuit can steady the helmet by simply releasing movement.
  if(!input.circuit.crouch && sim.cfg.aiPartner!==false)return;
  if(Math.abs(rider.pos.x-base.pos.x)>BODY_W)return;
  const top=base.pos.y;
  if(onHelmet && rider.vel.y<0 && events.some(e=>e.type==="jumped"&&e.body==="stitch")){
    // Movement already consumed the jump buffer. Add only a vertical impulse;
    // next tick's sweep resolves any ceiling or platform overhead.
    rider.vel.y=-sim.movement.jumpVel*1.24;
    rider.bounceTicks=20;
    events.push({type:"springBounced",body:"stitch",at:bodyCenter(base)});
    return;
  }
  if(rider.grounded||rider.vel.y<=0)return;
  const feet=rider.pos.y+BODY_H;
  if(feet<top||feet-rider.vel.y*DT>top+.01)return;
  const landing={x:rider.pos.x,y:top-BODY_H,w:BODY_W,h:BODY_H};
  if(sim.level.map.touches(landing,Tile.Solid))return;
  if(!onHelmet)events.push({type:"landed",body:"stitch",impact:Math.min(1,rider.vel.y/sim.movement.maxFall)});
  rider.pos.y=landing.y;
  rider.vel.y=0;
  rider.grounded=true;
  rider.supportId="circuit-helmet";
}
