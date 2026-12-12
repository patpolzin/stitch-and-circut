import type {StitchSim} from "../../sim/sim";
import {bodyCenter} from "../../sim/actor/knitbit";

type Ctx=CanvasRenderingContext2D;
const ink="#422e41", gold="#ffc650",cream="#fff9d9";

function outline(c:Ctx,color:string,width:number){
  c.strokeStyle=ink;c.lineWidth=width+1.7;c.stroke();
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}

// The braided edge shows the actual height of the one-way trampoline.
// A short row of shrinking stitches reads as a timer without flashing.
function bridge(c:Ctx,b:NonNullable<StitchSim["team"]["bridge"]>){
  c.save();c.translate(b.left,b.y);
  const w=b.right-b.left;
  c.beginPath();c.moveTo(0,3);c.lineTo(w,3);outline(c,"#19797b",5);
  c.beginPath();c.moveTo(1,1);c.lineTo(1+(w-2)*b.life/240,1);
  c.lineWidth=1.5;c.strokeStyle=gold;c.stroke();
  c.beginPath();
  for(let x=2;x<w-5;x+=7){
    c.moveTo(x,2.5);c.lineTo(x+2,5);c.lineTo(x+4,2.5);
  }
  c.strokeStyle=cream;c.lineWidth=1;c.stroke();
  for(const x of [0,w]){
    c.beginPath();c.arc(x,2,3.7,0,Math.PI*2);
    c.fillStyle=gold;c.fill();outline(c,cream,.8);
  }
  c.restore();
}

// Five hand-sewn gores. Cords follow the body independently of the canopy.
function parasol(c:Ctx,age:number,sway:number){
  const x=sway*4,y=-34,span=24;
  c.beginPath();
  for(const d of [-1,1]){
    c.moveTo(d*6,-5);c.lineTo(d*span+x,y);
    c.moveTo(d*6,-5);c.lineTo(d*9+x,y);
  }
  outline(c,cream,.9);
  c.translate(x,y);
  for(let i=0;i<5;i++){
    const l=(i/5*2-1)*span,r=l+span*.4;
    c.beginPath();c.moveTo(0,-13);
    c.quadraticCurveTo(l*.93,-12,l,0);
    c.quadraticCurveTo((l+r)/2,4,r,0);
    c.quadraticCurveTo(r*.93,-12,0,-13);
    c.fillStyle=["#cb4770","#f9c366","#299d9a","#f9c366","#cb4770"][i];
    c.fill();c.lineWidth=.95;c.strokeStyle=ink;c.stroke();
    c.setLineDash([1.4,1.5]);c.beginPath();c.moveTo(l+1,-1.1);
    c.quadraticCurveTo((l+r)/2,.9,r-1,-1.1);c.strokeStyle=cream;c.stroke();c.setLineDash([]);
  }
  c.beginPath();c.arc(0,-14,2.2,0,2*Math.PI);
  c.fillStyle=gold;c.fill();outline(c,cream,.65);
  c.beginPath();c.arc(0,-5,3,-Math.PI/2,-Math.PI/2+Math.PI*2*(88-age)/88);
  outline(c,cream,1.1);
}

export function drawTeam(c:Ctx,sim:StitchSim,reduced:boolean){
  c.save();c.lineCap="round";c.lineJoin="round";
  if(sim.team.bridge)bridge(c,sim.team.bridge);
  for(const id of sim.present){
    const state=sim.team[id],k=sim.bodies[id];
    if(k.life!=="alive"||(!state.gliding&&!state.charge&&state.relay<0))continue;
    const {x,y}=bodyCenter(k);
    c.save();c.translate(x,y);
    if(state.gliding)parasol(c,state.glideTicks,reduced?0:Math.sin(sim.tick*.12));
    else if(state.charge){
      const ready=state.charge>=12;
      c.beginPath();c.arc(0,-3,19,Math.PI*.63,Math.PI*(.63+1.74*Math.min(1,state.charge/12)));
      outline(c,ready?gold:cream,1.7);
      if(ready){
        if(Math.abs(k.vel.x)>15)c.rotate(k.facing*1.05);
        c.beginPath();c.moveTo(-4,-25);c.lineTo(0,-29);c.lineTo(4,-25);
        outline(c,cream,1.7);
      }
    }else{
      const pin=sim.level.pins.find(v=>v.id===state.relay);
      if(pin){
        c.beginPath();c.moveTo(0,-9);c.lineTo(pin.pos.x-x,pin.pos.y-y);
        c.setLineDash([.7,5]);outline(c,gold,1.6);
      }
    }
    c.restore();
  }
  c.restore();
}
