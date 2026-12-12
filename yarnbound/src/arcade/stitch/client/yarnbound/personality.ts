import type { BodyId } from "../../sim/types";
import { bodyCenter } from "../../sim/actor/knitbit";
import type { SimSnapshot } from "../../sim/sim";
import type { SimEvent } from "../../sim/core/events";
import type { Vec2 } from "../../sim/core/math";
import type { RobotMood, PartnerPose } from "./knitbit";

/** Presentation only: no random source, physics writes or extra agent inputs. */
export class Personality {
  private reactions: Partial<Record<BodyId,{mood:RobotMood;until:number}>>={};
  private quiet={stitch:0,circuit:0};
  private lastTick=-1;
  private cheerTick=-Infinity;
  private catchTick=-Infinity;
  private pointedAt=new Set<number>();
  private hint:{index:number;start:number}|null=null;
  private pulses:{at:Vec2;tick:number;strength:number}[]=[];
  reset(){this.cheerTick=this.catchTick=-Infinity;this.pointedAt.clear();this.hint=null;this.reactions={};this.quiet={stitch:0,circuit:0};this.lastTick=-1;this.pulses=[];}
  events(events:SimEvent[],s:SimSnapshot){
    for(const e of events){
      if((e.type==="saved"||e.type==="buddyCaught")&&e.by==="circuit"&&e.body==="stitch"){
        this.hint=null;
        if(s.tick-this.catchTick>45)this.catchTick=s.tick;
      }
      const at="at" in e?e.at:"body" in e?bodyCenter(s.bodies[e.body]):null;
      const cheer=e.type==="trick"&&e.kind==="perfect"||e.type==="wonder"&&["mastery","discovery"].includes(e.action)||
        e.type==="duo"&&["relay","bounce","toss"].includes(e.move)||e.type==="circuitClosed"||e.type==="spoolTaken";
      if(cheer)this.cheerTick=s.tick;
      if(cheer||["saved","buddyCaught","encounterHit","finished"].includes(e.type)){
        for(const id of ["stitch","circuit"] as const)this.reactions[id]={mood:"happy",until:s.tick+100};
      }else if(e.type==="stompChain"){
        this.reactions[e.body]={mood:"happy",until:s.tick+65};
      }else if(e.type==="enemyWarning"){
        for(const id of ["stitch","circuit"] as const)if(Math.hypot(s.bodies[id].pos.x-e.at.x,s.bodies[id].pos.y-e.at.y)<100)
          this.reactions[id]={mood:"worried",until:s.tick+40};
      }
      if(at&&["landed","springBounced","stomped","encounterHit","circuitClosed"].includes(e.type)){
        this.pulses.push({at:{...at},tick:s.tick,strength:e.type==="landed"?e.impact:1});
      }
    }
    this.pulses=this.pulses.filter(p=>s.tick-p.tick<45).slice(-12);
  }
  pose(id:BodyId,s:SimSnapshot,reduced:boolean):{mood:RobotMood;idle:number}{
    if(s.tick!==this.lastTick){
      const elapsed=this.lastTick<0?0:Math.max(0,Math.min(6,s.tick-this.lastTick));
      for(const who of ["stitch","circuit"] as const){
        const k=s.bodies[who],c=bodyCenter(k);
        const danger=s.encounter&&!["sleeping","mended"].includes(s.encounter.phase)&&Math.abs(c.x-s.encounter.pos.x)<180||
          s.crabs.some(b=>b.alive&&!b.flipped&&Math.hypot(b.pos.x-c.x,b.pos.y-c.y)<90)||
          s.moths.some(m=>m.alive&&Math.hypot(m.pos.x-c.x,m.pos.y-c.y)<65)||
          s.cycles.some(z=>c.x>z.area.x-30&&c.x<z.area.x+z.area.w+30&&c.y>z.area.y-45&&c.y<z.area.y+z.area.h+30);
        this.quiet[who]=k.life==="alive"&&k.grounded&&Math.abs(k.vel.x)<3&&!s.buddy.puller&&s.strands[who].phase==="idle"&&!danger?this.quiet[who]+elapsed:0;
      }
      this.lastTick=s.tick;
    }
    const k=s.bodies[id],reaction=this.reactions[id],q=this.quiet[id],period=id==="circuit"?780:990;
    const beat=(q-240)%period;
    const idle=!reduced&&q>240&&beat>=0&&beat<72?Math.sin(beat/72*Math.PI):0;
    const mood:RobotMood=k.life==="doomed"?"worried":s.buddy.puller===id||s.strands[id].tension>.7?"focused":
      reaction&&reaction.until>s.tick?reaction.mood:id==="circuit"&&q>480&&this.quiet.stitch>480?"sleep":idle>0?"curious":"neutral";
    return {mood,idle};
  }
  // Choose the glove on the partner’s side, independent of travel direction.
  // Never redirect a gripping hand or change either character's actual pose in physics.
  together(id:BodyId,s:SimSnapshot,reduced:boolean):PartnerPose{
    const k=s.bodies[id],p=s.bodies[id==="circuit"?"stitch":"circuit"];
    if(reduced||k.life!=="alive"||!p||s.strands[id].phase!=="idle"||s.tick-this.catchTick<60)return null;
    const dx=p.pos.x-k.pos.x,dy=p.pos.y-k.pos.y,side=dx*k.facing<0?-1:1;
    const age=s.tick-this.cheerTick;
    if(age>=0&&age<42&&p.life==="alive"){
      const together=Math.abs(dx)<32&&Math.abs(dy)<8;
      return {kind:"reach",side,up:together?(id==="stitch"?4:9):10+Math.sin(age*.38)*2,
        strength:Math.min(1,age/7,(42-age)/12)};
    }
    if(id==="circuit"&&k.grounded&&!p.grounded&&p.vel.y>25&&dy>2&&dy<82&&Math.abs(dx)<70)
      return {kind:"reach",side,up:-6,strength:Math.min(1,dy/14)};
    return null;
  }
  // A catch springs the antenna loose. During ordinary travel Circuit
  // offers one brief glance and point per uncollected high spool.
  gesture(s:SimSnapshot,reduced:boolean,spools:readonly Vec2[],ai:boolean):PartnerPose {
    const k=s.bodies.circuit;
    if(k.life!=="alive")return null;
    const age=s.tick-this.catchTick;
    if(age<60)return reduced?null:{kind:"spring",age};
    if(this.quiet.circuit>480&&this.quiet.stitch>480)return null;
    if(!ai||!k.grounded||s.buddy.puller||s.strands.circuit.phase!=="idle"||
      this.reactions.circuit?.mood==="worried"&&this.reactions.circuit.until>s.tick)return null;
    const from=bodyCenter(k);
    if(!this.hint){
      const index=spools.findIndex((to,i)=>!this.pointedAt.has(i)&&!s.spoolsTaken.includes(i)&&
        (to.x-from.x)*k.facing>18&&Math.abs(to.x-from.x)<135&&to.y<from.y-20&&to.y>from.y-190);
      if(index<0)return null;
      this.pointedAt.add(index);
      this.hint={index,start:s.tick};
    }
    const {index,start}=this.hint,to=spools[index];
    if(!to||s.tick-start>=78||s.spoolsTaken.includes(index)||(to.x-from.x)*k.facing<0){
      this.hint=null;
      return null;
    }
    const strength=reduced?1:Math.min(1,(s.tick-start)/8,(78-(s.tick-start))/12);
    return {kind:"point",angle:Math.atan2(to.y-from.y+7,Math.abs(to.x-from.x)),strength};
  }
  ripple(x:number,y:number,tick:number,reduced:boolean){
    if(reduced)return 0;
    let value=0;
    for(const p of this.pulses){
      const age=tick-p.tick,d=Math.hypot(x-p.at.x,y-p.at.y);
      if(age>=0&&age<45&&d<80)value+=Math.sin(age*.36-d*.055)*Math.exp(-age/15)*(1-d/80)*p.strength*3;
    }
    return Math.max(-3,Math.min(3,value));
  }
}
