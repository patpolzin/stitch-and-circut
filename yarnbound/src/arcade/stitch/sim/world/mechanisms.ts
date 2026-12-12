import type { AABB, Vec2 } from "../core/math";

export interface MovingPlatformDef {
  id:string; from:Vec2; to:Vec2; width:number; period:number;
  dwell?:number; offset?:number; kind:"shuttle"|"lift"|"suspended"|"woven";
}
export interface MovingPlatform extends AABB {
  id:string; dx:number; dy:number; vx:number; vy:number;
  from:Vec2; to:Vec2; kind:MovingPlatformDef["kind"];
}
export interface CycleDef {
  id:string; kind:"press"|"current"|"wind"; area:AABB;
  period:number; warning:number; active:number; offset?:number; force?:number;
}
export interface CycleState extends CycleDef {
  phase:"safe"|"warning"|"active"; remaining:number;
}
export interface CameraZone {
  id:string; area:AABB; focus:Vec2; lookAhead?:number;
  /** Soft composition weight: never overrides the landing visibility guard. */
  weight?:number;
}

/** Deterministic endpoint dwell and cosine easing. Positions depend only on tick. */
export function platformAt(def:MovingPlatformDef,tick:number):MovingPlatform {
  const at=(t:number)=>{
    const period=Math.max(4,def.period),half=period/2,dwell=Math.min(half-1,Math.max(0,def.dwell??24));
    const phase=((t+(def.offset??0))%period+period)%period;
    const returning=phase>=half,p=phase%half;
    const u=Math.max(0,Math.min(1,(p-dwell)/(half-dwell)));
    const eased=(1-Math.cos(u*Math.PI))/2,ratio=returning?1-eased:eased;
    return {x:def.from.x+(def.to.x-def.from.x)*ratio,y:def.from.y+(def.to.y-def.from.y)*ratio};
  };
  const p=at(tick),prev=at(tick-1),dx=p.x-prev.x,dy=p.y-prev.y;
  return {...p,w:def.width,h:8,id:def.id,dx,dy,vx:dx*60,vy:dy*60,from:{...def.from},to:{...def.to},kind:def.kind};
}
export function cycleAt(def:CycleDef,tick:number):CycleState {
  const p=((tick+(def.offset??0))%def.period+def.period)%def.period,safe=def.period-def.warning-def.active;
  return {...def,area:{...def.area},phase:p<safe?"safe":p<safe+def.warning?"warning":"active",
    remaining:p<safe?safe-p:p<safe+def.warning?safe+def.warning-p:def.period-p};
}
