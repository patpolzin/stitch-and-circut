import type { StitchSim } from "../../sim/sim";
import type { SimEvent } from "../../sim/core/events";

/** Active time only. A catch followed by saved is one assist. */
export class Journey {
  firstSwingOrSave:number|null=null;
  catches:number[]=[];
  losses:{tick:number;x:number;y:number}[]=[];
  private danger?:{x:number;y:number};
  private falling=false;
  record(sim:StitchSim,event:SimEvent){
    if(!("body" in event)||event.body!=="stitch")return;
    if(event.type==="doomed")this.danger={...sim.bodies.stitch.pos};
    if(event.type==="unraveled")this.losses.push({tick:sim.tick,...(this.danger??sim.bodies.stitch.pos)});
    if(event.type==="saved"||event.type==="respawned")this.danger=undefined;
    if(event.type==="landed"||event.type==="respawned"||event.type==="latched")this.falling=false;
    if(event.type==="latched")this.firstSwingOrSave??=sim.tick;
    if((event.type==="buddyCaught"||event.type==="saved")&&event.by==="circuit"){
      this.firstSwingOrSave??=sim.tick;
      if(!this.falling)this.catches.push(sim.tick);
      this.falling=true;
    }
  }
}
declare global {
  interface Window {
    render_game_to_text?:()=>string;
    advanceTime?:(milliseconds:number)=>void;
    resumeRealtime?:()=>void;
  }
}
