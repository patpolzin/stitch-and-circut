import {teamMoves} from "../../sim/actor/team";
import type { SimEvent } from "../../sim/core/events";
import type { StitchSim } from "../../sim/sim";
import { bodyCenter } from "../../sim/actor/knitbit";
import { dist } from "../../sim/core/math";
import { BUDDY_REACH } from "../../sim/yarn/buddy";
import { duetReady, notch, tears, ribbonName, type EncounterState } from "../../sim/world/encounter";

export function encounterCue(e: EncounterState, latched = false): string {
  if(e.phase==="mended")return e.id==="unraveller" ? "Unhook and run to the home loom!" : "Mended! Reach the home loom together.";
  if(e.id!=="tanglekeeper"){
    if(e.phase==="mending")return e.id==="unraveller" ? "Unhook, then return to the handles." : "Restored! Back to the handles.";
    if(e.phase==="open"){
      if(e.id==="bobbin-baron"){
        if(!e.tugging)return "Hold Yarn to wind the wheel again.";
        return notch(e).ready ? "Let go of Yarn now!" : "Keep winding to the striped notch.";
      }
      if(e.id==="lantern-moth")return "Hold Jump and leap through the light!";
      return (latched ? "Ring held · walk through star " : "Tap Yarn to latch. Cross star ")+(e.beat+1)+" / "+tears(e).length;
    }
    if(e.phase==="sweep")return "Mind the ribbon! Both handles are safe.";
    if(duetReady(e.occupants))return "Both ready · stand still and hold Yarn.";
    return "Stand on a handle. Your partner takes the other.";
  }
  if(e.phase==="open")return "Shell open · JUMP on top!";
  if(e.phase==="mending")return "Knot loosened · return to the two handles.";
  if(e.phase==="warning" || e.phase==="sweep"){
    const beat=e.hits>0?` ${e.beat+1}/2`:"";
    const action=duetReady(e.occupants)?"hold YARN":e.sweep.y<e.ribbon.y?"stay low":"handles are safe";
    return `${e.phase==="warning"?"! ":""}${ribbonName(e)}${beat} · ${action}`;
  }
  if(duetReady(e.occupants))return "Both handles ready · hold YARN to loosen the shell.";
  return "Take a handle. Circuit takes the other. Then hold YARN.";
}

/** State words and shapes communicate what color and thrum alone cannot. */
export function yarnStatus(sim:StitchSim,pulling:boolean,hold:boolean):{symbol:string;text:string;urgent:boolean} {
  const s=sim.snapshot(),hero=s.bodies.stitch,friend=s.bodies.circuit;
  if(hero.life==="doomed"||friend.life==="doomed")return {symbol:"!",text:"Catch now · reach a ring or pull from safe footing",urgent:true};
  if(s.buddy.catcher)return {symbol:"↟",text:s.buddy.catcher==="circuit"?"Circuit is bracing · steer toward safety":"Stitch is bracing · hauling Circuit",urgent:false};
  if(s.encounter && s.encounter.id!=="tanglekeeper" && s.encounter.phase!=="sleeping"){
    if(s.encounter.id==="unraveller" && s.encounter.phase==="open" && s.strands.stitch.phase==="latched")
      return {symbol:"✓",text:"Ring held · walk through the star",urgent:false};
    // Instructions already occupy the upper panel. Leave the playfield clear.
    return {symbol:"∞",text:encounterCue(s.encounter),urgent:false};
  }
  if(s.encounter?.occupants.includes("stitch")&&s.encounter.phase!=="mended")return {symbol:"↔",text:s.encounter.tugging?"Pulling the shell · keep holding":"Tension handle · YARN loosens the shell when both are held",urgent:false};
  if(pulling&&!s.buddy.connected)return {symbol:"⊘",text:dist(bodyCenter(hero),bodyCenter(friend))>BUDDY_REACH?"Too far to pull · move closer":"Pull blocked · find a clear path around the cloth",urgent:false};
  if(pulling&&s.strands.circuit.phase==="latched")return {symbol:"⚓",text:hold?"Circuit is anchored · tap Circuit to haul":"Circuit is anchored · release the ring to haul",urgent:false};
  if(Math.max(s.strands.stitch.tension,s.strands.circuit.tension)>.78)return {symbol:"!",text:"Yarn under strain · ease away or release",urgent:true};
  if(hero.stompGrace>0||friend.stompGrace>0)return {symbol:"◇",text:"Brief protection · keep moving",urgent:false};
  return {symbol:s.buddy.connected?"∞":"⋯",text:s.buddy.connected?"Buddy line connected":"Buddy line out of reach",urgent:false};
}

export function eventCue(e:SimEvent,guardian?:EncounterState|null):{text:string;pattern:number[];priority:number}|null {
  if(guardian && guardian.id!=="tanglekeeper"){
    if(e.type==="encounterHit")return {text:e.hits===3?"Guardian restored!":e.hits+" of 3 restored",pattern:[15,30,15],priority:4};
    if(e.type==="encounterPhase" && (e.phase==="warning"||e.phase==="open"))
      return {text:e.phase==="warning"?"Sweep soon · handles are safe":encounterCue(guardian),pattern:[18,30,18],priority:3};
  }
  const who="body" in e?(e.body==="stitch"?"Stitch":"Circuit"):"";
  switch(e.type){
    case "trick":return {text:who+" · "+({perfect:"Perfect release",bank:"Momentum stored",rocket:"Helmet launch",scramble:"Wall scramble",carry:"Momentum carried"}[e.kind]),pattern:[10],priority:1};
    case "duo":return {text:who+" · "+teamMoves[e.move],pattern:[12,25,10],priority:2};
    case "wonder":return {text:e.name+(e.action==="mastery"||e.action==="discovery"?" · Ribbon found":" · Ready"),pattern:[10,35,18],priority:2};
    case "enemyWarning":return {text:e.role==="sentry"?"Sentry winding up · jump or wait":"Moth about to snip · move or release yarn",pattern:[12,45,12],priority:3};
    case "encounterHit":return {text:e.hits===3?"Tanglekeeper mended":`${e.hits} of 3 knots mended`,pattern:[15,30,15],priority:4};
    case "encounterPhase":return e.phase==="warning"?{text:"Ribbon sweep soon · handles are safe",pattern:[12,50,12],priority:3}:e.phase==="open"?{text:"Shell open · jump on top",pattern:[18,30,18],priority:4}:null;
    case "stompChain":return e.count>1?{text:`${who}: ${e.count}-stomp chain`,pattern:[10,25,10],priority:2}:null;
    case "latched":return {text:`${who}: yarn attached`,pattern:[12],priority:1};
    case "popped":return {text:`${who}: yarn snapped · ${e.reason}`,pattern:[25,35,25],priority:3};
    case "buddyCaught":case "saved":return {text:`${who}: caught safely`,pattern:[12,40,25],priority:4};
    case "doomed":return {text:`${who}: rescue window open`,pattern:[30,40,30],priority:5};
    case "unraveled":return {text:`${who}: returning to the loom`,pattern:[45],priority:4};
    case "spoolTaken":return {text:"Golden spool collected",pattern:[10,35,10],priority:2};
    case "loomTouched":return {text:"Loom reached",pattern:[18],priority:2};
    case "discovered":return {text:"Secret discovered",pattern:[20,40,20],priority:2};
    case "circuitClosed":return {text:"Circuit complete",pattern:[12,35,12,35,25],priority:3};
    case "springBounced":case "stomped":return {text: e.type==="stomped"?`${who}: stomp bounce`:`${who}: spring launch`,pattern:[15],priority:1};
    default:return null;
  }
}

/** Feature-detected, opt-in and rate-limited; never part of simulation. */
export class AdventureHaptics {
  private last=-Infinity;
  constructor(private vibrate:(pattern:number|number[])=>boolean=pattern=>navigator.vibrate?.(pattern)??false){}
  play(pattern:number[],now:number,enabled:boolean){
    if(!enabled||now-this.last<150)return;
    this.last=now;try{this.vibrate(pattern);}catch{/* Unsupported/blocked devices remain playable. */}
  }
  stop(){try{this.vibrate(0);}catch{/* no-op */}}
}
