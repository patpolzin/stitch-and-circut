import type { StitchSim } from "../sim";
import type { InputState } from "../input";
import type { SimEvent } from "../core/events";
import { type BodyId, other } from "../types";
import { bodyCenter } from "./knitbit";
import { BODY_H } from "../core/constants";
import { clearYarnShot } from "../world/aim";
import { dist, type Fnv, type Vec2 } from "../core/math";
import { platformAt, type MovingPlatform } from "../world/mechanisms";

type Hands=Record<BodyId,InputState>;
type Move=Extract<SimEvent,{type:"duo"}>["move"];
const seat=()=>({charge:0,gliding:false,glideTicks:0,relay:-1,locked:false});
export const teamMoves={
  sling:"Slingshot",toss:"Partner toss",glide:"Parasol",relay:"Double swing",bridge:"Yarn bridge",bounce:"Trampoline"
} as const;

/** The action belongs to the same seat until release. The support is a
 * one-way ledge, so a player can always decline it by dropping through. */
export class TeamPlay {
  readonly stitch=seat();
  readonly circuit=seat();
  bridge:{left:number;right:number;y:number;life:number}|null=null;
  reset(){
    Object.assign(this.stitch,seat());
    Object.assign(this.circuit,seat());
    this.bridge=null;
  }
  platforms(out:MovingPlatform[]){
    const b=this.bridge;
    if(!b)return;
    const point={x:b.left,y:b.y};
    out.push(platformAt({id:"team-line",from:point,to:point,width:b.right-b.left,kind:"woven",period:240},0));
  }
  step(sim:StitchSim,inputs:Hands,events:SimEvent[],riding:BodyId[]){
    if(!sim.cfg.level.yarnbound||sim.present.length!==2)return;
    const {stitch:a,circuit:b}=sim.bodies;
    const signal=(body:BodyId,move:Move)=>
      events.push({type:"duo",body,move,at:bodyCenter(sim.bodies[body])});
    if(this.bridge&&!riding.length&&--this.bridge.life<=0)this.bridge=null;
    const connected=sim.buddy.connected&&a.life==="alive"&&b.life==="alive"&&!sim.buddy.catcher;
    let woven=false;
    for(const id of sim.present){
      const friend=other(id),k=sim.bodies[id],p=sim.bodies[friend],h=inputs[id],peer=inputs[friend];
      const self=this[id],hook=sim.strands[id],second=sim.strands[friend];
      if(riding.includes(id)&&events.some(e=>e.type==="jumped"&&e.body===id)){
        k.vel.y=Math.min(k.vel.y,-1.29*sim.movement.jumpVel);
        k.bounceTicks=22;
        signal(id,"bounce");
      }
      if(k.grounded||k.life!=="alive"){self.glideTicks=0;self.relay=-1;self.locked=false;}
      // Relay arms only after two distinct anchors. Let go freely, then
      // explicitly cast again to follow the other spool onto its second pin.
      if(self.relay>=0&&events.some(e=>e.type==="latched"&&e.body===id)){
        if(hook.attach.kind==="pin"&&hook.attach.pinId===self.relay&&!k.grounded){
          if(h.axisX&&h.axisX*k.vel.x>=0)k.vel.x=h.axisX*Math.max(Math.abs(k.vel.x),sim.movement.runMax*1.35);
          signal(id,"relay");
        }
        self.relay=-1;
      }
      if(!connected||self.locked||hook.phase!=="idle"||h.jumpPressed||h.retryPressed||k.dropTicks){
        self.gliding=false;self.charge=0;continue;
      }
      if(h.teamHeld&&!k.grounded&&k.vel.y>=0&&self.glideTicks<88){
        if(!self.gliding)signal(id,"glide");
        self.gliding=true;self.glideTicks++;
        k.vel.y=Math.min(k.vel.y,68);
        // The other friend gets the canopy only by joining the same gesture.
        self.charge=0;
        continue;
      }
      self.gliding=false;
      if(!k.grounded||(!p.grounded&&second.phase!=="latched")){
        self.charge=0;continue;
      }
      if(h.teamHeld){self.charge=Math.min(42,self.charge+1);continue;}
      const charge=self.charge;
      self.charge=0;
      if(!h.teamReleased||charge<12)continue;
      const from=bodyCenter(k),to=bodyCenter(p);
      if(!clearYarnShot(sim.level.map,from,to))continue;
      const launch=(who:BodyId,dir:number,speed:number,lift:number)=>{
        const r=sim.bodies[who];
        r.vel.x=speed*dir*sim.movement.runMax;
        r.vel.y=-sim.movement.jumpVel*lift;
        r.grounded=false;r.supportId=undefined;r.bounceTicks=21;
        r.bufferTicks=r.coyoteTicks=0;
        // The tossed seat may have been processed first this tick.
        // Spend both charges immediately, regardless of seat order.
        this[who].charge=0;
        this[who].locked=true;
      };
      if(h.axisX){
        launch(id,h.axisX,1.45+charge/65,.86+charge/140);
        signal(id,"sling");
      }else if(!woven&&Math.abs(from.x-to.x)>54&&Math.abs(from.y-to.y)<20){
        const y=Math.min(k.pos.y,p.pos.y)+BODY_H;
        const lo=Math.min(from.x,to.x),hi=Math.max(from.x,to.x);
        if(clearYarnShot(sim.level.map,{x:lo,y:y-1},{x:hi,y:y-1})){
          // Both thumbs may lift in the same tick. Weave only once,
          // and support both endpoints before the next Jump sample.
          woven=true;
          this.bridge={left:lo,right:hi,y,life:240};
          for(const end of [k,p]){
            if(end.grounded&&!end.supportId&&Math.abs(end.pos.y+BODY_H-y)<1.5)
              end.supportId="team-line";
          }
          signal(id,"bridge");
        }
      }else if(dist(from,to)<=54&&p.grounded&&second.phase==="idle"&&
               !peer.axisX&&!peer.jumpPressed&&(peer.teamHeld||peer.crouch)&&!this[friend].locked){
        launch(friend,k.facing,1.23,1.24);
        signal(id,"toss");
      }
    }
  }
  armRelay(sim:StitchSim,id:BodyId){
    const k=sim.bodies[id],s=sim.strands[id],p=sim.strands[other(id)];
    if(k.grounded||p.phase!=="latched"||p.attach.kind!=="pin"||
      s.attach.kind!=="pin"||s.attach.pinId===p.attach.pinId)return;
    const target:Vec2=p.attach.pos,from=bodyCenter(k);
    if((target.x-from.x)*k.facing<=0||dist(target,from)>sim.movement.yarnMaxLenTiles*16||
       !clearYarnShot(sim.level.map,from,target))return;
    this[id].relay=p.attach.pinId;
    k.latchCooldown=0;
  }
  hash(f:Fnv){
    for(const [i,s] of [this.stitch,this.circuit].entries()){
      if(!s.charge&&!s.glideTicks&&s.relay<0&&!s.locked)continue;
      f.add(790+i);f.add(s.charge);f.add(s.glideTicks);f.add(s.relay);f.add(+s.locked);
    }
    if(this.bridge){
      const b=this.bridge;f.add(b.left);f.add(b.right);f.add(b.y);f.add(b.life);
    }
  }
}
