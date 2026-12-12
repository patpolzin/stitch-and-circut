import { MENDING_ROOM, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
import { StitchSim } from "../sim/sim";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { bodyCenter } from "../sim/actor/knitbit";
import { emptyInput, type InputState } from "../sim/input";
import type { SimEvent } from "../sim/core/events";

export function encounterRoute(seed: string, coop = false) {
  const make = () => new StitchSim({level:MENDING_ROOM.level,movement:ADVENTURE_MOVEMENT,
    sliders:{...ADVENTURE_SLIDERS},seed,checkpointRetries:true});
  const sim=make(),brain=new AgentBrain({id:"circuit",seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
  const tape:{stitch:InputState;circuit:InputState}[]=[],events:SimEvent[]=[];
  let ai=emptyInput(1),hold=0,secondHold=0;
  for(let t=0;t<6000&&!sim.outcome;t++){
    const snap=sim.snapshot(),e=snap.encounter!,k=sim.bodies.stitch,c=bodyCenter(k),h=emptyInput(sim.tick+1);
    const goal=e.hits===3?sim.level.looms.find(l=>l.finish)!.pos.x:e.phase==="open"?e.pos.x:e.pads[0].x;
    const dx=goal-c.x;
    h.axisX=Math.abs(dx)>4?Math.sign(dx):Math.abs(k.vel.x)>15?-Math.sign(k.vel.x):0;
    if(k.grounded){
      if((e.phase==="open"&&Math.abs(dx)<105)||snap.crabs.some(b=>b.alive&&!b.flipped&&Math.abs(b.pos.x-c.x)<43&&Math.abs(b.pos.y-c.y)<24)){
        h.jumpPressed=true;hold=32;
      }
      if(Math.abs(c.x-e.pads[0].x)<13&&e.phase!=="open"&&e.hits<3)h.pullHeld=true;
    }
    h.jumpHeld=hold-->0;
    if(coop){
      const buddy=sim.bodies.circuit,at=bodyCenter(buddy),second=emptyInput(sim.tick+1);
      const target=e.hits===3?goal:e.pads[1].x,dd=target-at.x;
      second.axisX=Math.abs(dd)>4?Math.sign(dd):Math.abs(buddy.vel.x)>15?-Math.sign(buddy.vel.x):0;
      if(buddy.grounded&&snap.crabs.some(b=>b.alive&&!b.flipped&&Math.abs(b.pos.x-at.x)<43&&Math.abs(b.pos.y-at.y)<24)){second.jumpPressed=true;secondHold=32;}
      if(e.phase==="sweep"&&buddy.grounded&&at.x>e.sweep.x-30&&at.x<e.sweep.x+e.sweep.w){second.jumpPressed=true;secondHold=32;}
      second.jumpHeld=secondHold-->0;ai=second;
    }
    const input={stitch:{...h},circuit:{...ai}};tape.push(input);
    events.push(...sim.step(input));brain.notePartnerInput(h);
    if(!coop)ai=brain.decide(buildWorldView(sim,"circuit"));
  }
  return {sim,tape,events,make};
}
