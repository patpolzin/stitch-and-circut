import type { KnitBitState } from "./knitbit";
import { bodyCenter } from "./knitbit";
import type { YarnStrand } from "../yarn/strand";
import type { MovementConfig } from "../core/config";
import type { SimEvent } from "../core/events";
import type { InputState } from "../input";
import type { BodyId } from "../types";
import { other } from "../types";
import type { StitchSim } from "../sim";

export type Trick = Extract<SimEvent, {type:"trick"}>["kind"];

// All timing here is in 60 Hz simulation ticks. Only the horizontal impulse
// is shared. Each member of a pair has to already be running into the move.
export const FLOW = {
  catchTicks:18, landTicks:16, scrambleTicks:14, flashTicks:22,
  releaseSpeed:1.56, launchSpeed:1.41, cap:1.8, carryDecay:.65,
  minRun:.76, minLength:26, cone:.32,
} as const;

export function trick(k:KnitBitState,kind:Trick,events:SimEvent[]){
  // Landing one tick later should not hide a perfect-release flash.
  if(kind!=="carry"||!k.trickTicks){
    k.trick=kind;
    k.trickTicks=FLOW.flashTicks;
  }
  events.push({type:"trick",body:k.id,kind,at:bodyCenter(k)});
}

/** Only a taut line directly below the pin has enough spring for a
 * perfect release. Same function for the preview and the simulation. */
export function sweetSpot(k:KnitBitState,s:YarnStrand,mc:MovementConfig) {
  if(s.phase!=="latched" || s.attach.kind!=="pin" || k.life!=="alive" ||
      k.grounded || k.wallDir || k.dropTicks || s.tension<.24 || s.restLen<FLOW.minLength ||
      Math.abs(k.vel.x)<mc.runMax*FLOW.minRun)return false;
  const at=bodyCenter(k),dy=at.y-s.attach.pos.y;
  return dy>0 && Math.abs(at.x-s.attach.pos.x)<=dy*FLOW.cone;
}

function kick(k:KnitBitState,dir:number,speed:number,mc:MovementConfig) {
  k.vel.x=dir*Math.max(Math.abs(k.vel.x),Math.min(mc.runMax*FLOW.cap,speed));
  k.flowTicks=FLOW.landTicks;
}

/** The direction and height of a free release remain the tangent of
 * the pendulum. A ground launch requires Jump and a pin ahead. */
export function launch(sim:StitchSim,id:BodyId,inputs:Record<BodyId,InputState>,
                       events:SimEvent[],perfect:boolean,wasGrounded:boolean) {
  const k=sim.bodies[id],s=sim.strands[id],input=inputs[id],mc=sim.movement;
  const dir=Math.sign(input.axisX);
  if(k.life!=="alive" || input.crouch || !dir || k.wallDir || k.dropTicks ||
      s.attach.kind!=="pin" || k.vel.x*dir<mc.runMax*FLOW.minRun)return;
  const at=bodyCenter(k);
  const jump=events.some(e=>e.type==="jumped"&&e.body===id);
  // Running launches use an overhead pin in a 45° cone. A distant,
  // shallow line keeps the ordinary short hop for precision landings.
  const lead=(s.attach.pos.x-at.x)*dir;
  const runUp=wasGrounded&&jump&&lead>=18&&at.y-s.attach.pos.y>=Math.max(lead,42);
  if(!perfect&&!runUp)return;
  const speed=mc.runMax*(perfect?FLOW.releaseSpeed:FLOW.launchSpeed);
  kick(k,dir,speed,mc);
  // Do not cut the upward tangent when a thumb releases Yarn alone.
  if(perfect&&k.vel.y<0)k.bounceTicks=Math.max(k.bounceTicks,12);
  trick(k,perfect?"perfect":"carry",events);

  const friend=other(id),p=sim.bodies[friend],intent=inputs[friend];
  if(sim.buddy.connected&&p.life==="alive"&&(p.grounded||p.vel.y>0)&&!intent.crouch&&
    !intent.pullHeld&&sim.strands[friend].phase==="idle"&&intent.axisX*dir>0&&
    (k.pos.x-p.pos.x)*dir>0&&p.vel.x*dir>=mc.runMax*FLOW.minRun&&
    Math.abs(k.pos.y-p.pos.y)<32&&(!sim.cfg.aiPartner||id==="stitch")){
    kick(p,dir,speed,mc);
    // Footing carries the draft for approximately one short hop.
    p.flowTicks=50;
    trick(p,"carry",events);
  }
}

/** Jump turns a recent catch into a slingshot. The option ends the
 * instant the player stands, grapples, drops or loses control. */
export function rebound(sim:StitchSim,id:BodyId,input:InputState,events:SimEvent[]) {
  const k=sim.bodies[id];
  if(!k.catchTicks)return;
  if(k.life!=="alive" || k.grounded || k.dropTicks || input.crouch || input.yarnPressed ||
      sim.strands[id].phase!=="idle" || !sim.buddy.connected){
    k.catchTicks=0;return;
  }
  k.catchTicks--;
  if(!input.jumpPressed)return;
  k.catchTicks=0;
  // A catch can happen during coyote time. Upgrade that same jump
  // rather than consuming the bank with no bonus or emitting twice.
  const jumped=events.some(e=>e.type==="jumped"&&e.body===id);
  if(jumped&&events.some(e=>e.type==="trick"&&e.body===id&&e.kind==="scramble"))return;
  const mc=sim.movement,dir=Math.sign(input.axisX);
  k.vel.y=Math.min(k.vel.y,-mc.jumpVel*1.04);
  k.bounceTicks=18;
  k.bufferTicks=k.coyoteTicks=0;
  if(dir&&dir*k.vel.x>=0)kick(k,dir,mc.runMax*1.2,mc);
  if(!jumped)events.push({type:"jumped",body:id});
  trick(k,"bank",events);
}
