import { FLOW, sweetSpot } from "../../sim/actor/flow";
import { bodyCenter } from "../../sim/actor/knitbit";
import type { StitchSim } from "../../sim/sim";

type Ctx=CanvasRenderingContext2D;
function thread(c:Ctx,color:string,width=1.6) {
  c.strokeStyle="#342e44";c.lineWidth=width+1.5;c.stroke();
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}

/** Position the timing stitches on the actual radius of the pendulum.
 * The lit window comes from the exact same test as the physics step. */
export function drawMotion(c:Ctx,sim:StitchSim,reduced:boolean) {
  for(const id of sim.present){
    const k=sim.bodies[id];
    if(k.life!=="alive")continue;
    const s=sim.strands[id];
    const swing=!k.grounded&&s.phase==="latched"&&s.attach.kind==="pin"&&s.restLen>=FLOW.minLength;
    if(!swing&&!k.catchTicks&&!k.trickTicks&&!k.flowTicks)continue;
    const at=bodyCenter(k),t=reduced?0:sim.tick;
    c.save();c.lineCap="round";c.lineJoin="round";
    if(swing&&s.attach.kind==="pin"){
      const pin=s.attach.pos,r=s.restLen+14;
      const open=sweetSpot(k,s,sim.movement);
      // Keep the guide below the feet. Outlined end stitches are
      // distinguishable even when a player cannot see the colour change.
      const arc=Math.atan(FLOW.cone);
      c.beginPath();
      for(let i=-2;i<=2;i++){
        const angle=i*arc/2;
        const sin=Math.sin(angle),cos=Math.cos(angle);
        c.moveTo(pin.x+sin*r,pin.y+cos*r);
        c.lineTo(pin.x+sin*(r+(Math.abs(i)===2?5:2)),pin.y+cos*(r+(Math.abs(i)===2?5:2)));
      }
      thread(c,open?"#fff578":"#f7ecdd",open?2.4:1.4);
      if(open){
        c.beginPath();c.arc(pin.x,pin.y,11,0,2*Math.PI);
        thread(c,"#ffdd62",1.5);
      }
    }
    c.translate(at.x,at.y);
    if(k.catchTicks){
      c.translate(0,Math.sin(t*.28));
      c.beginPath();
      for(const sign of [-1,1])for(let j=0;j<2;j++){
        const x=sign*17,y=-3+j*6;
        c.moveTo(x-3,y);c.lineTo(x,y-3);c.lineTo(x+3,y);
      }
      thread(c,"#a6fff4");
    }
    if(k.flowTicks&&Math.abs(k.vel.x)>sim.movement.runMax){
      const sign=-Math.sign(k.vel.x);
      c.beginPath();
      for(let j=0;j<3;j++){
        const y=-11+j*5;
        c.moveTo(sign*13,y);c.lineTo(sign*(23+(j===1?7:0)+Math.sin(t*.23+j)*2),y);
      }
      thread(c,id==="circuit"?"#adfbff":"#ffe59e",1.15);
    }
    if(k.trickTicks&&k.trick&&k.trick!=="carry"){
      const age=reduced?0:1-k.trickTicks/FLOW.flashTicks;
      const rocket=k.trick==="rocket";
      c.globalAlpha*=1-age*age;
      c.beginPath();
      for(const d of [-1,1]){
        const x=d*(rocket?5:10+10*age),y=rocket?12:6;
        c.moveTo(x,y);
        c.lineTo(x+(rocket?0:d*6),y+5+(rocket?15:0)*(1-age));
      }
      thread(c,rocket?"#7ef5ff":"#ffe66b",rocket?3:1.8);
      if(k.trick==="perfect"){
        c.beginPath();
        for(const d of [-1,1]){
          const x=d*19,y=-15-age*8;
          c.moveTo(x-4,y);c.lineTo(x+4,y);
          c.moveTo(x,y-5);c.lineTo(x,y+5);
        }
        thread(c,"#fff4a3",1.5);
      }
    }
    c.restore();
  }
}
