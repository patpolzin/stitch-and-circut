import { wonderCourse, type WonderCourse } from "../../levels/wonders";
import { BODY_H, TILE } from "../core/constants";
import type { SimEvent } from "../core/events";
import type { InputState } from "../input";
import type { StitchSim } from "../sim";
import { other, type BodyId } from "../types";
import {bodyCenter} from "../actor/knitbit";
import type { LevelDef } from "./level";
import type { MovingPlatform } from "./mechanisms";

/** An optional two-person machine. Everything that can move is a physical
 * one-way support. All values are local to this run, in ticks or world px. */
export type Wonders={
  course:WonderCourse;
  mastery:boolean;
  discovery:boolean;
  powered:boolean;
  open:boolean;
  tension:number;
  unpick:number;
  lift:number;
  rolling:number;
  repairs:number;
  bells:number;
  eye:boolean;
  folded:number;
  gliding:Record<BodyId,boolean>;
  grinding:Record<BodyId,boolean>;
  lastLaunch:number;
};
const T=TILE;
export const PULL_TICKS=12;
export function makeWonders(level:LevelDef):Wonders|null{
  const course=wonderCourse(level);
  return course?{
    course,mastery:false,discovery:false,powered:false,open:false,
    tension:0,unpick:0,lift:0,rolling:0,repairs:0,bells:0,eye:false,folded:0,
    gliding:{stitch:false,circuit:false},grinding:{stitch:false,circuit:false},lastLaunch:-100,
  }:null;
}
export function hashWonders(w:Wonders,f:{add(n:number):void}){
  for(const v of [w.mastery,w.discovery,w.powered,w.open,w.eye,w.gliding.stitch,
    w.gliding.circuit,w.grinding.stitch,w.grinding.circuit])f.add(Number(v));
  for(const n of [w.tension,w.unpick,w.lift,w.rolling,w.repairs,w.bells,w.folded,w.lastLaunch])f.add(n);
}

const atSpindle=(c:WonderCourse,x:number,y:number)=>
  Math.abs(x-c.start)<1.7*T&&Math.abs(y-c.floor)<3;
const atBow=(c:WonderCourse,x:number,y:number)=>
  Math.abs(x-c.start-c.bow)<1.6*T&&Math.abs(y-c.rail)<3;

export function wonderHandle(sim:StitchSim,id:BodyId):boolean{
  const w=sim.wonders;
  if(!w)return false;
  const k=sim.bodies[id];
  if(k.life!=="alive"||!k.grounded||sim.strands[id].phase!=="idle"||Math.abs(k.vel.x)>15)return false;
  const x=bodyCenter(k).x,y=k.pos.y+BODY_H;
  return !w.powered?atSpindle(w.course,x,y):!w.open&&atBow(w.course,x,y);
}

/** Circuit winds using the same counterweight as a human second seat.
 * The second player need only stand in the blue strip. A leaving partner
 * can never undo a completed crossing or dump a rider into a gap. */
export function counterweight(sim:StitchSim,id:BodyId){
  const w=sim.wonders;
  const k=sim.bodies[id];
  if(!w||!sim.present.includes(id)||k.life!=="alive"||!k.grounded)return false;
  const {start,floor}=w.course, x=bodyCenter(k).x;
  return Math.abs(x-start)<8*T&&Math.abs(k.pos.y+BODY_H-floor)<3*T;
}

export function goalHeight(c:WonderCourse){
  switch(c.kind){
    case "seam":return 12*T;
    case "cotton":return 15*T;
    case "bells":return 14*T;
    default:return 13*T;
  }
}
export function hideout(c:WonderCourse){
  return {x:c.start+c.bow-3*T,y:c.rail-3*T};
}
export function wonderPlatforms(w:Wonders):MovingPlatform[]{
  if(!w.powered)return [];
  const list:MovingPlatform[]=[];
  const c=w.course;
  function add(key:string,x:number,y:number,width:number,dx=0,dy=0){
    list.push({id:"wonder-"+key,kind:"woven",x,y,w:width,h:6,
      dx,dy,vx:dx*60,vy:dy*60,from:{x,y},to:{x,y}});
  }
  const a=c.start, y=c.rail;
  const motion=(t:number,n:number)=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(t,n))/n);
  if(c.kind==="drum"){
    const lift=(t:number)=>c.floor-(c.floor-y)*motion(Math.min(t,180-t),60);
    add("car",a-2*T,lift(w.lift),4.5*T,0,lift(w.lift)-lift(w.lift-1));
    add("entry",a+2.5*T,y,6.5*T);
    const drum=(t:number)=>a+(10+5*motion(t,78))*T;
    add("drum",drum(w.rolling),y,2.5*T,drum(w.rolling)-drum(w.rolling-1));
  }else add("entry",a-1.8*T,y,11*T);
  if(c.kind==="bells"){
    if(w.bells>=1)add("verse",a+10*T,y,4*T);
    if(w.bells>=2)add("echo",a+15*T,y,3*T);
  }
  if(c.kind==="repair"&&w.repairs)add("bridge",a+9*T,y,w.repairs);
  if(c.kind==="zipper"&&w.folded)add("teeth",a+9*T,y,w.folded);
  if(w.open){
    const p=hideout(c);
    add("room",p.x-2*T,p.y,4*T);
  }
  add("goal",a+c.span-2*T,goalHeight(c),4*T);
  return list;
}

export function stepWonders(sim:StitchSim,input:Record<BodyId,InputState>,events:SimEvent[]):void{
  const w=sim.wonders;
  if(!w)return;
  if(!w.powered&&!w.tension&&!input.stitch.pullHeld&&!input.circuit.pullHeld)return;
  const c=w.course;
  const emit=(id:BodyId,action:"start"|"boost"|"mastery"|"discovery",name=c.name)=>{
    events.push({type:"wonder",action,body:id,name,at:bodyCenter(sim.bodies[id])});
  };
  const players=sim.present.filter(id=>id!=="circuit"||!sim.cfg.aiPartner);
  const tug=players.find(id=>input[id].pullHeld&&!input[id].axisX&&wonderHandle(sim,id));
  if(!w.powered){
    if(tug&&counterweight(sim,other(tug))){
      if(++w.tension===PULL_TICKS){
        w.powered=true;
        emit(tug,"start");
      }
    }else w.tension=Math.max(0,w.tension-1);
    return;
  }
  if(!w.open){
    if(tug){
      if(++w.unpick===PULL_TICKS){
        w.open=true;
        emit(tug,"boost",c.secret);
      }
    }else w.unpick=Math.max(0,w.unpick-1);
  }
  if(c.kind==="drum"){
    w.lift=Math.min(181,w.lift+1);
    if(w.rolling)w.rolling=Math.min(79,w.rolling+1);
  }
  for(const id of players){
    const k=sim.bodies[id],p=bodyCenter(k),i=input[id];
    const x=p.x-c.start,feet=k.pos.y+BODY_H;
    const lastGrind=w.grinding[id],lastGlide=w.gliding[id];
    w.gliding[id]=w.grinding[id]=false;
    if(k.life!=="alive"||x< -3*T||x>c.span+3*T)continue;
    const jumping=events.some(e=>e.type==="jumped"&&e.body===id&&!e.sling);
    const jumpingOffFloor=jumping&&atSpindle(c,p.x,feet-k.vel.y/60);
    const free=sim.strands[id].phase!=="latched"&&!sim.buddy.catcher;
    if(jumpingOffFloor&&free){
      // The player chooses both the release and the direction. An already
      // powered spring remains available after a miss, even under the lift.
      k.vel.y=Math.min(k.vel.y,-sim.movement.jumpVel*1.33);
      k.bounceTicks=26;w.lastLaunch=sim.tick;
      events.push({type:"springBounced",body:id,at:{x:p.x,y:c.floor}});
    }
    const support=k.supportId;
    if(w.open&&!w.discovery&&support==="wonder-room"){
      w.discovery=true;
      emit(id,"discovery",c.secret);
    }
    const high=feet<c.rail+3;
    if(!high)continue;
    const onRail=support==="wonder-entry"||support==="wonder-teeth";
    if((c.kind==="seam"||c.kind==="zipper")&&free&&i.axisX>0){
      if(onRail){
        w.grinding[id]=true;
        k.vel.x=Math.max(k.vel.x,c.kind==="seam"?297:260);
        if(!lastGrind)emit(id,"boost");
        if(c.kind==="zipper"&&x>=7*T)w.folded=Math.min(6*T,w.folded+8);
      }else if(jumping&&lastGrind){
        k.vel.x=Math.max(k.vel.x,288);
        k.bounceTicks=Math.max(k.bounceTicks,16);
      }
    }
    if(c.kind==="bells"&&w.bells<2){
      const bellX=(w.bells?14:8)*T;
      if(Math.abs(x-bellX)<1.8*T&&Math.abs(p.y-(c.rail-3.6*T))<2*T){
        w.bells++;
        emit(id,"boost",w.bells===1?"First bell":"Second bell");
      }
    }
    if(c.kind==="drum"&&support==="wonder-drum"&&!w.rolling){
      w.rolling=1;
      emit(id,"boost");
    }
    if(c.kind==="cotton"&&free&&i.jumpHeld&&!k.grounded&&k.vel.y>0&&x>6*T){
      k.vel.y=Math.min(30,k.vel.y);
      w.gliding[id]=true;
      if(!lastGlide)emit(id,"boost");
    }
    if(c.kind==="repair"&&x>7*T+w.repairs&&i.axisX>0&&
      (support==="wonder-entry"||support==="wonder-bridge")){
      w.repairs=Math.min(9*T,w.repairs+4);
      if(w.repairs===4)emit(id,"boost");
    }
    if(c.kind==="zipper"&&!w.eye&&w.folded&&Math.abs(x-17*T)<2*T&&Math.abs(p.y-(c.rail-4*T))<2*T){
      w.eye=true;
      emit(id,"boost","Through the eye");
    }
    const earned=c.kind==="bells"?w.bells===2:c.kind==="drum"?w.rolling>0:
      c.kind==="repair"?w.repairs>=8*T:c.kind==="zipper"?w.eye:true;
    if(earned&&!w.mastery&&Math.abs(x-c.span)<2*T&&Math.abs(feet-goalHeight(c))<2.3*T){
      w.mastery=true;
      emit(id,"mastery");
    }
  }
}
