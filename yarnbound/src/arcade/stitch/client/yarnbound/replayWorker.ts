import * as TP from "./tapestry";
import {BOSSES} from "../../levels/bosses";
import {endlessCourse,parseLegSeed} from "../../levels/endless";
import { COURSES, MENDING_ROOM, PLAYGROUND, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../../levels/yarnbound";
import { StitchSim } from "../../sim/sim";
import { validBadge, type BadgeId } from "../../sim/equipment";
import type { InputState } from "../../sim/input";
import { ROUTE_REVISION } from "./progress";
import { variant, type Modifier } from "./runs";

interface Header {
  gameId:string; revision:number; seed:string; course:string; coop:boolean;
  settings:{
    checkpoint?:unknown; challenge?:boolean; badge?:BadgeId;
    runKind?:"tapestry"|"endless"|"daily"|"trial"|"remix"|null; modifier?:Modifier;
  };
}
interface Frame {
  stitch:InputState; circuit:InputState; hash:number; events:unknown[]; aiPartner?:boolean;
}
type Entry={matchId:string;seq:number;type:string;data:unknown};
type Result={matchId:string;ok:boolean;tick:number;frames:number;error?:string;expected?:number;actual?:number};

function recreate(header:Header):StitchSim {
  const {seed,settings,coop}=header;
  if(header.gameId!=="stitch_circuit"||header.revision!==ROUTE_REVISION)throw Error("Unsupported game or course revision");
  if(typeof seed!=="string"||typeof coop!=="boolean"||!validBadge(settings.badge??"none"))throw Error("Invalid match settings");
  const route=settings.runKind==="endless"?parseLegSeed(seed):null;
  if(settings.runKind==="endless"&&!route)throw Error("Invalid weave seed");
  const spec=settings.runKind==="tapestry"?TP.fromSeed(seed):null;
  if(settings.runKind==="tapestry"&&!spec)throw Error("Invalid tapestry code");
  const base=spec?.course??(route?endlessCourse(route.seed,route.leg):[...COURSES,PLAYGROUND,...BOSSES].find(c=>c.level.id===header.course));
  if(base&&base.level.id!==header.course)throw Error("Wrong leg");
  if(!base)throw Error("Unknown course");
  const kind=settings.runKind;
  const course=kind==="remix"||kind==="daily"?variant(base,seed,kind,kind==="remix"?settings.modifier:undefined):base;
  const sim=new StitchSim({seed,level:course.level,aiPartner:!coop,startThreads:kind?1:5,singleLife:kind==="endless"||kind==="tapestry",
    movement:spec?.movement??ADVENTURE_MOVEMENT,sliders:{...(spec?.sliders??ADVENTURE_SLIDERS)},badge:settings.badge??"none",
    checkpointRetries:!settings.challenge});
  if(settings.checkpoint&&!sim.restoreCheckpoint(settings.checkpoint))throw Error("Invalid resume point");
  return sim;
}

/** Recompute from both seats' actual actions, including any AI overrides.
 * A matching local recording is a diagnostic, never proof of a ranked score. */
export function verifyReplay(matchId:string,entries:Entry[]):Result {
  let tick=0,frames=0;
  const fail=(error:string):Result=>({matchId,ok:false,tick,frames,error});
  try{
    // A host can reopen a cabinet with the same ID. Do not splice two sessions.
    let first=entries.length-1;
    while(first>=0&&entries[first].type!=="arcade.match.started")first--;
    if(first<0)return fail("Recording not found");
    const sim=recreate(entries[first].data as Header);
    tick=sim.tick;
    for(let i=first;i<entries.length;i++){
      const row=entries[i];
      if(row.matchId!==matchId||row.seq!==i-first)return fail("Missing or reordered entry");
      if(i===first)continue;
      if(row.type==="arcade.match.ended"){
        const end=row.data as {tick:number;reason:string};
        if(end.tick!==tick||i!==entries.length-1)return fail("End tick mismatch");
        if((sim.outcome||end.reason==="complete"||end.reason==="failed")&&end.reason!==sim.outcome?.result)
          return fail("Outcome mismatch");
        if(!frames)return fail("No recorded inputs");
        return {matchId,ok:true,tick,frames};
      }
      if(row.type!=="arcade.match.frames")return fail("Unexpected entry");
      const batch=row.data as {tick:number;frames:Frame[]};
      for(const frame of batch.frames){
        tick++;
        if(sim.outcome||frame.stitch.tick!==tick||frame.circuit.tick!==tick)return fail("Input tick mismatch");
        if(typeof frame.aiPartner==="boolean")sim.cfg.aiPartner=frame.aiPartner;
        const events=sim.step({stitch:frame.stitch,circuit:frame.circuit});
        const actual=sim.hash();
        if(actual!==frame.hash)return {...fail("State hash mismatch"),expected:frame.hash,actual};
        if(JSON.stringify(events)!==JSON.stringify(frame.events))return fail("Event mismatch");
        frames++;
      }
      if(batch.tick!==tick)return fail("Batch tick mismatch");
    }
    return fail("Recording still open or missing its end");
  }catch(e){return fail(e instanceof Error?e.message:"Invalid recording");}
}

function recording(matchId:string):Promise<Entry[]> {
  return new Promise((resolve,reject)=>{
    const opening=indexedDB.open("yarnbound-replays",1);
    // The writer owns schema creation. A missing log stays missing.
    opening.onupgradeneeded=()=>opening.transaction?.abort();
    opening.onerror=opening.onblocked=()=>reject(Error("Replay storage unavailable"));
    opening.onsuccess=()=>{
      const db=opening.result;
      try {
        const request=db.transaction("events","readonly").objectStore("events").index("matchId").getAll(matchId);
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
      }catch(e){reject(e);}
      finally{db.close();}
    };
  });
}

if(typeof self!=="undefined"&&"importScripts" in self){
  self.onmessage=async({data}:MessageEvent<{matchId:string}>)=>{
    const matchId=data?.matchId;
    try{
      if(typeof matchId!=="string"||!matchId)throw Error("Match ID required");
      self.postMessage(verifyReplay(matchId,await recording(matchId)));
    }catch(e){
      self.postMessage({matchId,ok:false,tick:0,frames:0,error:e instanceof Error?e.message:"Storage unavailable"});
    }
  };
}
