import type { StitchSim } from "../sim";
import type { BodyId } from "../types";
import type { SimEvent } from "../core/events";
import type { MovementConfig, Sliders } from "../core/config";
import { BODY_H, BODY_W, TILE } from "../core/constants";
import { dist, type Fnv, type Vec2 } from "../core/math";
import { bodyCenter } from "../actor/knitbit";
import { Tile } from "./tiles";
import { platformAt, type MovingPlatform } from "./mechanisms";

export const PATTERNS = [
  ["Featherknit", "Float a little farther on the way down."],
  ["Spring Stitch", "Jump higher from Circuit’s helmet."],
  ["Elastic Thread", "Reach farther rings and stretch the swing."],
  ["Firefly Weave", "See through nearby secret curtains."],
  ["Magnetic Buttons", "Draw buttons in from three tiles away."],
  ["Double Knot", "Recast instantly once per flight."],
  ["Lightning Seam", "Chain perfect releases for extra points."],
  ["Cloud Cotton", "A short-lived shelf catches a long swing."]
] as const;

export type Spec = {
  seed: string; leg: number; fork: 0|1; week: number; patterns: number[];
};

export function encodeSpec(s: Spec){
  return `tapestry:v1:${s.seed}:${s.leg}:${s.fork}:${s.week}:${s.patterns.join("")}`;
}

export function decodeSpec(code:string):Spec|null{
  const m=/^tapestry:v1:([a-zA-Z0-9]{1,16}):([1-9]\d{0,11}):([01]):(0|[1-9]\d{0,5}):([0-7]{0,3})$/.exec(code);
  if(!m||new Set(m[5]).size!==m[5].length)return null;
  return {seed:m[1],leg:Number(m[2]),fork:Number(m[3]) as 0|1,week:Number(m[4]),patterns:Array.from(m[5],Number)};
}

export function patternTuning(s:Spec,base:MovementConfig,input:Sliders){
  const movement={...base},sliders={...input};
  if(s.patterns.includes(0)){
    movement.fallGravityMult*=.72;
    movement.maxFall*=.76;
  }
  if(s.patterns.includes(2)){
    sliders.yarnLenMult*=1.3;
    movement.yarnFlySpeed*=1.18;
  }
  return {movement,sliders};
}

export function patternEffects(seed:string){
  const parsed=decodeSpec(seed);
  return parsed?new PatternEffects(parsed.patterns):null;
}

// The only pattern state lives on the simulation. A replay reconstructs all
// effects from the stamped seed, independent of the local wardrobe or clock.
class PatternEffects {
  perfect=0;
  lightning=0;
  private streak=0;
  private furthest=-Infinity;
  private lastPerfect=-1;
  private clouds: {x:number;y:number;until:number;id:string}[]=[];
  private stretch={stitch:0,circuit:0};
  private used:Record<BodyId,boolean>={stitch:false,circuit:false};
  private moved=new Map<number,Vec2>();
  constructor(readonly ids:readonly number[]){}
  reveals(sim:StitchSim,at:Vec2){
    return this.ids.includes(3)&&sim.present.some(id=>dist(bodyCenter(sim.bodies[id]),at)<12*TILE);
  }
  launch(sim:StitchSim,events:SimEvent[],onHelmet:boolean){
    if(this.ids.includes(2)){
      for(const id of sim.present){
        const k=sim.bodies[id],rope=sim.strands[id];
        if(rope.phase!=="latched"||rope.attach.kind!=="pin"){this.stretch[id]=0;continue;}
        // Extend a small amount under a falling load and return the length
        // on the upswing. Reeling remains independent of the extra give.
        const give=this.stretch[id],cap=sim.movement.yarnMaxLenTiles*TILE;
        const force=k.vel.y>0&&!k.grounded?Math.min(.7,rope.tension):-.45;
        const change=Math.min(cap-rope.restLen,Math.max(TILE-rope.restLen,Math.max(-give,Math.min(8-give,force))));
        rope.restLen+=change;this.stretch[id]+=change;
      }
    }
    if(!this.ids.includes(1))return;
    if(onHelmet&&events.some(e=>e.type==="springBounced"&&e.body==="stitch"))
      sim.bodies.stitch.vel.y=Math.min(sim.bodies.stitch.vel.y,-1.43*sim.movement.jumpVel);
  }
  platforms(sim:StitchSim,out:MovingPlatform[]){
    if(!this.clouds.length)return;
    this.clouds=this.clouds.filter(c=>sim.tick<c.until||sim.present.some(id=>{
      const k=sim.bodies[id];
      return k.grounded&&k.pos.x+BODY_W>c.x&&k.pos.x<c.x+52&&Math.abs(k.pos.y+BODY_H-c.y)<2;
    }));
    for(const c of this.clouds){
      const point={x:c.x,y:c.y};
      out.push(platformAt({id:c.id,from:point,to:point,width:52,period:240,kind:"woven"},sim.tick));
    }
  }
  private cloud(sim:StitchSim,id:BodyId){
    const k=sim.bodies[id];
    const x=Math.round(k.pos.x+BODY_W/2+Math.max(-45,Math.min(45,k.vel.x*.22))-26);
    const y=Math.round(k.pos.y+BODY_H+14);
    const map=sim.level.map;
    if(x<0||x+52>map.widthPx||y>=map.heightPx-2*TILE||
      map.touches({x,y:y-BODY_H,w:52,h:BODY_H+8},Tile.Solid))return;
    if(this.clouds.some(c=>Math.abs(c.x-x)<40&&Math.abs(c.y-y)<28))return;
    if(this.clouds.length<4)this.clouds.push({x,y,until:sim.tick+112,id:"cloud-"+id+"-"+sim.tick});
  }
  private attract(sim:StitchSim,taken:ReadonlySet<number>){
    for(const b of sim.level.buttons){
      if(taken.has(b.id))continue;
      let closest:Vec2|undefined,range=3*TILE;
      for(const id of sim.present){
        const k=sim.bodies[id];
        if(k.life!=="alive"||Math.abs(k.pos.x-b.pos.x)>range+BODY_W)continue;
        const at=bodyCenter(k),distance=dist(at,b.pos);
        if(distance<range){range=distance;closest=at;}
      }
      if(!closest||range<1)continue;
      const step=Math.min(1,4/range);
      const x=b.pos.x+(closest.x-b.pos.x)*step,y=b.pos.y+(closest.y-b.pos.y)*step;
      if(sim.level.map.at(Math.floor(x/TILE),Math.floor(y/TILE))===Tile.Solid)continue;
      b.pos.x=x;b.pos.y=y;
      this.moved.set(b.id,b.pos);
    }
  }
  step(sim:StitchSim,events:SimEvent[],taken:ReadonlySet<number>){
    if(this.ids.includes(4))this.attract(sim,taken);
    if(this.ids.includes(0))for(const id of sim.present){
      const glide=sim.team[id],k=sim.bodies[id];
      if(glide.gliding&&k.life==="alive"){
        k.vel.y=Math.min(52,k.vel.y);
        if(sim.tick%3===0)glide.glideTicks=Math.max(0,glide.glideTicks-1);
      }
    }
    for(const id of sim.present)if(sim.bodies[id].grounded)this.used[id]=false;
    for(const e of events){
      if(this.ids.includes(1)&&e.type==="duo"&&["toss","sling","bounce"].includes(e.move)){
        const launched=sim.bodies[e.move==="toss"?(e.body==="stitch"?"circuit":"stitch"):e.body];
        if(launched.life==="alive"&&launched.vel.y<0)launched.vel.y*=1.12;
      }
      if(e.type==="released"){
        const k=sim.bodies[e.body],strand=sim.strands[e.body];
        if(k.grounded||k.life!=="alive")continue;
        if(this.ids.includes(5)&&!this.used[e.body]&&strand.phase==="retracting"){
          // Immediate readiness includes the contextual aim sampler.
          this.used[e.body]=true;
          k.latchCooldown=0;
          strand.phase="idle";strand.retractTicks=0;strand.points=[];strand.prev=[];
        }
        if(this.ids.includes(7))this.cloud(sim,e.body);
      }
      if(e.type==="trick"&&e.kind==="perfect"&&e.body==="stitch"&&e.at.x>this.furthest+2*TILE){
        // No farming the same ring. A second clean release within six seconds
        // starts the extra award. Streaks are bounded and never grant lives.
        this.furthest=e.at.x;
        this.perfect++;
        this.streak=sim.tick-this.lastPerfect<=360?Math.min(5,this.streak+1):1;
        this.lastPerfect=sim.tick;
        if(this.ids.includes(6))this.lightning+=200*(this.streak-1);
      }
      if(e.type==="popped"&&e.body==="stitch")this.streak=0;
    }
  }
  hash(f:Fnv){
    for(const id of this.ids)f.add(id+1);
    f.add(this.perfect);f.add(this.lightning);f.add(this.streak);f.add(this.lastPerfect);
    if(this.perfect)f.add(this.furthest);
    f.add(this.stretch.stitch);f.add(this.stretch.circuit);
    f.add(Number(this.used.stitch));f.add(Number(this.used.circuit));
    for(const c of this.clouds){f.add(c.x);f.add(c.y);f.add(c.until);}
    for(const [id,p] of this.moved){f.add(id);f.add(p.x);f.add(p.y);}
  }
}
