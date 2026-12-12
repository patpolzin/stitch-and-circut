import type {StitchSim} from "../../sim/sim";
import {PULL_TICKS, counterweight, goalHeight, hideout, type Wonders} from "../../sim/world/wonders";
import type {WonderCourse} from "../../levels/wonders";
import {TILE} from "../../sim/core/constants";
import {Tile} from "../../sim/world/tiles";
import {bodyCenter} from "../../sim/actor/knitbit";

type Ctx=CanvasRenderingContext2D;
const ink="#443749",paper="#fff1c4",gold="#ffbe44",blue="#80def0",dark="#174b56";
const turn=2*Math.PI;

function oval(c:Ctx,x:number,y:number,w:number,h:number,fill:string,edge?:string){
  c.beginPath();c.ellipse(x,y,w,h,0,0,turn);paint(c,fill,edge);
}
function box(c:Ctx,x:number,y:number,w:number,h:number,r:number,fill:string,edge?:string){
  c.beginPath();c.roundRect(x,y,w,h,r);paint(c,fill,edge);
}
function paint(c:Ctx,fill:string,edge?:string){
  c.fillStyle=fill;c.fill();
  if(edge){c.lineWidth=1;c.strokeStyle=edge;c.stroke();}
}
function line(c:Ctx,fill:string,width:number,...pts:number[]){
  c.beginPath();c.moveTo(pts[0],pts[1]);
  for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
  c.lineWidth=width;c.strokeStyle=fill;c.stroke();
}
function star(c:Ctx,x:number,y:number,r:number,color=paper){
  c.beginPath();
  for(let n=0;n<8;n++){
    const a=n*Math.PI/4,s=n%2?r*.32:r;
    c.lineTo(x+s*Math.sin(a),y+s*Math.cos(a));
  }
  c.closePath();paint(c,color);
}
function button(c:Ctx,x:number,y:number,r:number,dye:string){
  oval(c,x,y+.6,r,r,ink);
  oval(c,x,y,r-.45,r-.45,dye);
  oval(c,x,y,r*.69,r*.69,"#ffffff33",ink);
  for(const a of [-1,1])for(const b of [-1,1])oval(c,x+a*r*.24,y+b*r*.24,r*.105,r*.105,ink);
}
function progress(c:Ctx,x:number,y:number,part:number){
  c.beginPath();c.arc(x,y,11,-Math.PI/2,turn*(part-.25));c.lineWidth=4;c.strokeStyle=dark;c.stroke();
  c.lineWidth=2;c.strokeStyle=gold;c.stroke();
}

function spindle(c:Ctx,sim:StitchSim,w:Wonders,t:number){
  const {start:x,floor:y,bright,color,shade,kind}=w.course;
  const ready=counterweight(sim,"circuit")&&counterweight(sim,"stitch");
  // Blue bobbin on each side of the shared patch. Tension comes from the
  // other body standing inside its blue edge, whichever seat pulls first.
  // Never suggest a bridge over the lower path's pits.
  for(let n=-8;n<8;n++){
    if(sim.level.map.at(x/TILE+n,y/TILE)!==Tile.Solid)continue;
    const start=x+n*TILE;
    line(c,dark,3,start,y+1,start+TILE,y+1);
    c.setLineDash([3,3]);line(c,blue,1.4,start,y+.8,start+TILE,y+.8);c.setLineDash([]);
    if(n===-8||n===7)button(c,start+(n<0?2:TILE-2),y,3.4,blue);
  }
  if(ready&&!w.powered){
    for(const id of sim.present){
      const k=bodyCenter(sim.bodies[id]);
      c.beginPath();c.moveTo(x,y-12);c.quadraticCurveTo((x+k.x)/2,y+7,k.x,k.y);
      c.strokeStyle=id==="stitch"?"#c54c73":"#157a9c";c.lineWidth=1.8;c.stroke();
    }
  }
  if(!w.powered){
    c.save();c.translate(x,y-11);c.rotate(-.12);
    box(c,-8,-8,16,16,2,color,shade);
    for(let n=0;n<5;n++)line(c,n%2?paper:bright,1,-7,-7+3*n,7,-4+3*n);
    for(const yy of [-10,6])box(c,-11,yy,22,4,2,gold,shade);
    button(c,0,0,5,ready?blue:paper);
    c.restore();
    // Distinct silhouette and winding thread separate the pull from a latch.
    const h=y-65+Math.sin(t*.08)*1.5;
    line(c,shade,2,x+6,y-19,x+10,h+8,x,h);
    oval(c,x,h,9,9,ready?dark:shade,paper);
    c.beginPath();c.arc(x,h-2,3.5,-.25,5.6);c.quadraticCurveTo(x+7,h+5,x,h+5);
    c.quadraticCurveTo(x-4,h+5,x-3,h+2);c.strokeStyle=paper;c.lineWidth=1.5;c.stroke();
    if(w.tension)progress(c,x,h,w.tension/PULL_TICKS);
    else {line(c,ink,3,x-3,h+12,x,h+15,x+3,h+12);line(c,gold,1.5,x-3,h+12,x,h+15,x+3,h+12);}
    return;
  }
  // A load-bearing spring. It stretches only when the rider jumps.
  const age=sim.tick-w.lastLaunch;
  const dy=age>=0&&age<24&&t?Math.sin(age*.55)*9*Math.exp(-age/10):0;
  for(const side of [-1,1]){
    const xx=x+side*24;
    box(c,xx-2,y-6,4,9,2,bright,shade);
    button(c,xx,y-6,3.4,gold);
  }
  c.beginPath();c.moveTo(x-22,y-5);c.quadraticCurveTo(x,y+4-dy,x+22,y-5);
  c.lineWidth=5;c.strokeStyle=shade;c.stroke();c.lineWidth=3;c.strokeStyle=color;c.stroke();
  c.setLineDash([2,4]);c.strokeStyle=paper;c.lineWidth=1;c.stroke();c.setLineDash([]);
  if(kind!=="drum"||w.lift>60)for(let i=0;i<2;i++){
    const yy=y-13-i*7-(t?Math.sin(t*.15)*1.5:0);
    line(c,shade,3,x-5,yy,x,yy-4,x+5,yy);line(c,paper,1.4,x-5,yy,x,yy-4,x+5,yy);
  }
}

function seam(c:Ctx,x:number,y:number,width:number,d:WonderCourse,fast:boolean,t:number){
  box(c,x,y,width,7,3,d.shade);
  box(c,x,y+.7,width,4.8,2,d.color);
  c.setLineDash([3,3]);c.lineDashOffset=fast?-t*.42:0;
  line(c,paper,1,x+.3,y+1.3,x+width-.3,y+1.3);c.setLineDash([]);c.lineDashOffset=0;
  if(fast)for(let n=6;n<width-7;n+=13)line(c,d.bright,1.4,x+n,y+2.5,x+n+4,y+4,x+n,y+5.3);
  else for(let n=4;n<width-4;n+=7)line(c,paper,1,x+n-1.6,y+3,x+n,y+5,x+n+1.7,y+3);
}
function wheel(c:Ctx,x:number,y:number,a:number,r:number,d:WonderCourse){
  c.save();c.translate(x,y);c.rotate(a);
  oval(c,0,0,r,r,d.shade,ink);
  oval(c,0,0,r-2,r-2,gold);
  oval(c,0,0,r-3.3,r-3.3,d.color,ink);
  for(let n=0;n<8;n++){
    c.rotate(Math.PI/4);line(c,paper,.8,0,3,0,r-4);
  }
  button(c,0,0,r*.45,d.bright);
  c.restore();
}
function cloud(c:Ctx,x:number,y:number,w:number){
  for(let i=0;i<2;i++){
    const yy=y+(i?0:2),dye=i?"#fff1ef":"#8275aa";
    box(c,x,yy,w,8,4,dye);
    for(let xx=6;xx<w;xx+=10)oval(c,x+xx,yy+4,7,6+2*Math.sin(xx),dye);
  }
  c.setLineDash([3,3]);line(c,"#9c7192",1,x+2,y+1,x+w-2,y+1);c.setLineDash([]);
}
function bell(c:Ctx,x:number,y:number,hit:boolean,t:number){
  c.save();c.translate(x,y);c.rotate((hit?.42:.08)*Math.sin(t*.13));
  line(c,ink,2,0,0,0,-17);button(c,0,-11,3.6,hit?blue:gold);
  oval(c,0,6,3,4,hit?blue:gold,ink);
  c.beginPath();c.moveTo(-10,5);c.bezierCurveTo(-5,2,-10,-9,0,-9);
  c.bezierCurveTo(10,-9,5,2,10,5);c.closePath();paint(c,hit?blue:gold,ink);
  line(c,paper,2,-4,-4,-5,1);
  box(c,-10,4,20,3,1,hit?"#45afb8":"#d47727",ink);
  if(hit){
    line(c,paper,1.5,12,-4,12,-11,16,-12);
    oval(c,10,-4,2.3,1.8,paper);
  }
  c.restore();
}
function bow(c:Ctx,w:Wonders,t:number){
  const {start,bow,rail:y,color,shade}=w.course,x=start+bow;
  if(w.open)return;
  const dx=2*Math.sin(t*.12);
  c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+15,y-10,x-14+dx,y-19,x+dx,y-27);
  c.lineWidth=2;c.strokeStyle=shade;c.stroke();c.lineWidth=1;c.strokeStyle=paper;c.stroke();
  for(const side of [-1,1]){
    c.save();c.translate(x+dx,y-27);c.scale(side,1);
    line(c,shade,3,1,0,6,6);line(c,color,2,1,0,6,6);
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(14,-16,13,8,0,0);paint(c,color,ink);
    line(c,paper,1,2,0,7,-3);c.restore();
  }
  button(c,x+dx,y-27,3.8,gold);
  if(w.unpick)progress(c,x+dx,y-27,w.unpick/PULL_TICKS);
}

function room(c:Ctx,d:WonderCourse,t:number,collected:boolean){
  const p=hideout(d);
  c.save();c.translate(p.x,p.y);
  // Tiny embroidered stars frame the cutaway without veiling the route.
  for(let i=0;i<12;i++){
    const a=i/11*Math.PI;
    const r=1.7+Math.sin(t*.08+i)*1.1;
    const dx=44*Math.cos(a),dy=-9-57*Math.sin(a);
    star(c,dx,dy,r+.7,d.shade);
    star(c,dx,dy,r,collected?blue:paper);
  }
  // Cutaway pocket, hand-sewn eaves and a tiny keepsake in each attic.
  box(c,-32,-42,64,45,5,d.shade,ink);
  box(c,-29,-38,58,38,4,"#f8ca87");
  for(let i=-26;i<27;i+=5)line(c,"#ce975955",1,i,-38,i,0);
  c.beginPath();c.moveTo(-37,-37);c.lineTo(-12,-56);c.quadraticCurveTo(0,-65,12,-56);
  c.lineTo(37,-37);c.closePath();paint(c,d.color,ink);
  c.setLineDash([2,3]);line(c,paper,1.1,-29,-39,-1,-57,29,-39);c.setLineDash([]);
  for(let n=-30;n<=30;n+=10)oval(c,n,-37,5,4,d.color);
  button(c,0,-47,6,d.bright);
  box(c,-22,-33,44,29,8,"#302848",d.shade);
  for(let i=0;i<5;i++)star(c,-17+i*8,-24+Math.sin(i*5)*4,1.4+Math.sin(t*.047+i)*.5);
  line(c,ink,2,-26,-5,26,-5);
  switch(d.kind){
    case "seam":
      for(let i=0;i<6;i++){
        const h=9+(i*5)%13;
        box(c,-17+i*6,-6-h,5,h,1,[d.color,gold,blue][i%3],ink);
        line(c,paper,1,-16+i*6,-4-h,-13+i*6,-4-h);
      }
      break;
    case "bells":
      for(let i=-1;i<=1;i++)oval(c,i*8,-16,4,6,i?paper:blue,ink);
      oval(c,0,-10,16,5,"#996244",ink);
      for(let n=-11;n<=11;n+=5)line(c,gold,1,n,-9,n+6,-12);
      break;
    case "drum":
      wheel(c,-8,-14,t*.02,9,d);wheel(c,8,-17,-t*.028,7,d);break;
    case "cotton":
      oval(c,0,-19,10,10,paper);oval(c,4,-22,8,8,"#302848");star(c,8,-23,4,gold);break;
    case "repair":
      button(c,-9,-18,8,"#e46784");button(c,1,-13,7,blue);button(c,11,-21,5,gold);break;
    case "zipper":
      line(c,blue,.8,-15,-22,-9,-11,0,-24,9,-18,15,-24);
      for(const [x,y] of [[-15,-22],[-9,-11],[0,-24],[9,-18],[15,-24]])star(c,x,y,4,blue);
  }
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    c.beginPath();c.moveTo(30,-34);c.lineTo(10,-34);
    c.quadraticCurveTo(12,-22,24,-16);c.quadraticCurveTo(15,-7,18,0);
    c.lineTo(30,0);c.closePath();paint(c,d.color,d.shade);
    box(c,21,-18,9,4,1,gold,d.shade);
    c.restore();
  }
  if(!collected){star(c,0,-18+Math.sin(t*.07)*2,8,d.bright);star(c,0,-18+Math.sin(t*.07)*2,4,paper);}
  else line(c,dark,2,-3,-47,-1,-45,3,-49);
  c.restore();
}

function courseArt(c:Ctx,w:Wonders,sim:StitchSim,t:number){
  const d=w.course,{start:x,rail:y,color,shade,bright}=d;
  switch(d.kind){
    case "seam":
      for(const i of [0,135,190]){
        c.save();c.translate(x+i,y-11);
        line(c,dark,2,0,10,0,0);c.rotate(t*.017);
        for(let n=0;n<7;n++){c.rotate(turn/7);oval(c,5,0,4,2.5,paper,shade);}
        button(c,0,0,4,gold);c.restore();
      }
      break;
    case "bells":
      for(let n=0;n<2;n++)bell(c,x+128+96*n,y-57.6,w.bells>n,t+n*18);
      break;
    case "drum":
      for(const a of [x-30,x+38]){
        line(c,shade,2,a,d.floor,a,y-32);line(c,gold,.8,a+1,d.floor,a+1,y-32);
        wheel(c,a,y-32,w.lift*.08,9,d);
      }
      line(c,ink,2,x-30,y-32,x+38,y-32);
      line(c,shade,1.7,x+157,y+40,x+286,y+40);
      c.setLineDash([3,5]);line(c,gold,1.3,x+157,y+40,x+286,y+40);c.setLineDash([]);
      break;
    case "cotton":
      for(const id of sim.present){
        if(!w.gliding[id])continue;
        const a=bodyCenter(sim.bodies[id]);
        for(const side of [-1,1])line(c,ink,1,a.x+side*9,a.y-4,a.x+side*19,a.y-39);
        cloud(c,a.x-23,a.y-44,46);
      }
      for(let i=0;i<7;i++)star(c,x+170+i*21,y-34-16*Math.sin(i/2)+Math.cos(t*.06+i)*3,4,gold);
      break;
    case "repair":{
      const r=x+144+w.repairs;
      if(w.repairs<144){
        c.setLineDash([4,3]);line(c,shade,1,r,y+3,x+288,y+3);c.setLineDash([]);
      }
      c.save();c.translate(r-11,y-11);c.rotate(w.repairs/11);
      oval(c,0,0,11,11,color,ink);
      for(let i=-2;i<=2;i++){
        c.beginPath();c.ellipse(0,0,9,3,i*.55,0,turn);c.lineWidth=1.3;c.strokeStyle=blue;c.stroke();
      }
      line(c,paper,1.5,-7,-3,1,-8);c.restore();break;
    }
    case "zipper":{
      const slider=x+144+w.folded;
      for(const side of [-1,1]){
        line(c,shade,2,slider,y+4,x+240,y+4+side*(96-w.folded)*.3);
        for(let n=0;n<96;n+=6){
          const split=Math.max(0,n-w.folded)*.3;
          box(c,x+144+n,y+2+(side===1?2:-2)+side*split,4,4,1,gold,ink);
        }
      }
      box(c,slider-4,y-3,7,12,3,bright,ink);
      // Thread through the lit eye. The blunt needle is a gate, never a spike.
      const eye=x+272;
      oval(c,eye,y-64,18,26,"#ffe8bc55",ink);
      c.beginPath();c.ellipse(eye,y-64,17,25,0,0,turn);c.strokeStyle=w.eye?blue:gold;c.lineWidth=3;c.stroke();
      line(c,paper,1.5,eye-12,y-74,eye-9,y-80,eye-6,y-82);
      if(w.eye){line(c,bright,3,slider,y,eye,y-58,eye+16,y-58);star(c,eye,y-64,6);}
      break;
    }
  }
}

export function drawWonders(c:Ctx,sim:StitchSim,reduced:boolean):void{
  const w=sim.wonders;
  if(!w)return;
  const d=w.course;
  const m=c.getTransform();
  if(m.a>0&&(m.e+(d.start-145)*m.a>c.canvas.width||m.e+(d.start+d.span+64)*m.a<0))return;
  const t=reduced?0:sim.tick;
  c.save();c.lineJoin="round";c.lineCap="round";
  spindle(c,sim,w,t);
  if(!w.powered){c.restore();return;}
  if(w.open)room(c,d,t,w.discovery);
  for(const p of sim.level.map.platforms){
    if(!p.id.startsWith("wonder-"))continue;
    if(p.id==="wonder-drum")wheel(c,p.x+p.w/2,p.y+20,p.x/20,20,d);
    if(d.kind==="cotton"&&p.id!=="wonder-room")cloud(c,p.x,p.y,p.w);
    else seam(c,p.x,p.y,p.w,d,(d.kind==="seam"||d.kind==="zipper")&&p.id==="wonder-entry",t);
  }
  courseArt(c,w,sim,t);
  bow(c,w,t);
  // A stitched rosette at the end of the mastery route.
  const x=d.start+d.span,y=goalHeight(d)-20;
  line(c,d.shade,2,x,y,x,y+20);
  for(const side of [-1,1])line(c,d.color,4,x,y+5,x+side*5,y+16);
  c.save();c.translate(x,y);c.rotate(t*.015);
  for(let i=0;i<8;i++){c.rotate(turn/8);oval(c,7,0,5,3,w.mastery?blue:d.color,d.shade);}
  c.restore();
  oval(c,x,y,7,7,gold,ink);
  if(w.mastery)line(c,dark,2,x-4,y,x-1,y+3,x+4,y-3);
  else star(c,x,y,5+Math.sin(t*.13),paper);
  c.restore();
}
