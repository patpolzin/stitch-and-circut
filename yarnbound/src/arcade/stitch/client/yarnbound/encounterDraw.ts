import { lantern, notch, tears, type EncounterState } from "../../sim/world/encounter";

/** Original cloth-and-brass art. Warning and active ribbon match the hurtbox. */
export function drawEncounter(c: CanvasRenderingContext2D, e: EncounterState, tick: number, reduced: boolean, contrast: boolean) {
  const { x, y }=e.pos, open=e.phase==="open", done=e.phase==="mended";
  const round=(x:number,y:number,w:number,h:number,r:number,fill:string,stroke="")=>{
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
  };
  const oval=(x:number,y:number,rx:number,ry:number,fill:string)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();};
  c.save();c.lineCap="round";
  const a=e.sweep,warning=e.phase==="warning",sweep=e.phase==="sweep";
  if(warning||sweep){
    c.fillStyle=sweep?"#c25d70":"#efc67633";c.fillRect(a.x,a.y,a.w,a.h);
    c.strokeStyle=contrast?"#172c32":"#ffefb5";c.lineWidth=1.4;c.setLineDash(warning?[3,3]:[]);c.strokeRect(a.x,a.y,a.w,a.h);c.setLineDash([]);
    for(let n=6;n<a.w;n+=12){c.beginPath();c.moveTo(a.x+n-3,a.y+6);c.lineTo(a.x+n,a.y+2);c.lineTo(a.x+n+3,a.y+6);c.stroke();}
    c.font="bold 9px system-ui";c.textAlign="center";c.fillStyle="#fff3ca";
    // The knot marker sits over the committed lane and survives muted or reduced play.
    const lane=a.x+a.w/2, glyph=warning?"!":"×";
    const flagY=e.id==="tanglekeeper"?y-67:y-31;
    round(lane-13,flagY,26,14,4,"#513d42");
    c.fillStyle="#fff3ca";c.fillText(e.id==="tanglekeeper"&&e.hits?`${glyph} ${e.beat+1}/2`:glyph,lane,flagY+10);
  }
  for(let n=0;n<2;n++){
    const p=e.pads[n],occupied=!!e.occupants[n];
    round(p.x-13,p.y+5,26,4,2,occupied?"#8ee2bf":"#d4aa66","#564a41");
    c.strokeStyle=n?"#89d3ee":"#e29ab9";c.lineWidth=e.tugging?2:1.2;
    const endpoint = e.id==="tanglekeeper"?14:e.id==="lantern-moth"?88:e.id==="unraveller"?56:40;
    c.beginPath();c.moveTo(p.x,p.y+7);
    c.quadraticCurveTo((p.x+x)/2,y+(e.tugging?-endpoint*.5+1:10),x+(n?20:-20),y-endpoint);c.stroke();
    c.lineWidth=2;c.beginPath();c.arc(p.x,p.y,4,0,Math.PI*2);c.stroke();
    if(!occupied&&!done){round(p.x-9,p.y-27,18,11,3,"#324a48");c.fillStyle="#fff3d3";c.font="bold 6px system-ui";c.textAlign="center";c.fillText(`${n+1}`,p.x,p.y-19);}
  }
  oval(x,y+1,25,3,"#293e382b");
  if(e.id!=="tanglekeeper"){
    c.translate(x,y);
    drawGuardian(c,e,reduced?0:tick,contrast);
    c.restore();
    return;
  }
  const bob=reduced||done?0:Math.sin(tick*.04)*.7;
  c.translate(x,y+bob);
  for(const side of [-1,1]){
    round(side*17-5,-5,10,6,2,"#8b694e","#413e39");
    c.strokeStyle="#8b7055";c.lineWidth=3;c.beginPath();c.moveTo(side*20,-19);c.quadraticCurveTo(side*31,warning?-35:-9,side*29,warning?-26:-5);c.stroke();
    oval(side*29,warning?-26:-5,4,4,"#d6ac71");
  }
  round(-22,-29,44,27,10,done?"#8dbba8":"#a88f9f","#514a58");
  c.strokeStyle=done?"#d8f0cc":"#e8c9cd";c.lineWidth=1;
  for(let yy=-24;yy<-5;yy+=4)for(let xx=-16;xx<17;xx+=5){c.beginPath();c.moveTo(xx,yy);c.lineTo(xx+2,yy+2);c.lineTo(xx+4,yy);c.stroke();}
  for(let n=0;n<3-e.hits;n++){
    const yy=-20+n*6;c.strokeStyle=open?"#f5d69a":"#7f596a";c.lineWidth=2;
    c.beginPath();c.moveTo(-21,yy);c.quadraticCurveTo(0,yy+(open?8:1),21,yy);c.stroke();
    oval(-15+n*15,yy,2.2,2.2,"#e6be76");
  }
  round(-15,-27,30,12,5,"#343c45","#e2cfae");
  c.strokeStyle="#fff0b5";c.lineWidth=1.7;
  for(const xx of [-6,6]){
    if(done){c.beginPath();c.arc(xx,-21,2.2,Math.PI,Math.PI*2);c.stroke();}
    else oval(xx,-21,1.8,open?2.6:1.7,open?"#c6f9d1":"#ffe9b2");
  }
  // This flat brass cap is the actual stomp surface, including reduced effects.
  round(-22,-31,44,5,2,open?"#ffe3a0":"#96735b",contrast?"#142c2e":"#5a4b45");
  if(open){
    c.fillStyle="#fef2c8";c.beginPath();c.moveTo(-5,-43);c.lineTo(5,-43);c.lineTo(0,-36);c.closePath();c.fill();
  }
  if(done){c.fillStyle="#f9dc92";c.font="bold 13px system-ui";c.textAlign="center";c.fillText("✦",0,-37);}
  c.restore();
}

const ink="#3c3048", cream="#fff4c6", mint="#71d8bd", brass="#ffc85c", blush="#e97371";
type Ctx = CanvasRenderingContext2D;

const emblems=[
  '<path d="M17 38Q7 25 12 22M75 38Q85 25 80 22" fill="none" stroke-width="5"/><rect x="21" y="14" width="50" height="42" rx="15" fill="#9c8aab"/><rect x="17" y="10" width="58" height="8" rx="4" fill="#ffbe72"/><path d="M21 40L70 45M23 47L68 51" stroke="#ffc6a5" stroke-width="3"/><circle cx="47" cy="43" r="5" fill="#ffad63"/>',
  '<path d="M13 45L5 33 9 19 20 13 37 24 53 24 70 13 83 19 87 33 79 45Z" fill="#ce7936"/><circle cx="18" cy="30" r="9" fill="#ffe191"/><circle cx="74" cy="30" r="9" fill="#ffe191"/><rect x="24" y="16" width="44" height="35" rx="6" fill="#247e70"/><rect x="19" y="49" width="54" height="8" rx="4" fill="#e5923e"/><rect x="19" y="11" width="54" height="8" rx="4" fill="#ffbc53"/><path d="M35 38Q30 32 18 46Q29 51 46 43Q64 51 74 46Q62 32 57 38Z" fill="#fff1cf"/>',
  '<path d="M42 28C21-4-9 5 13 37Q-1 61 35 54L46 45 57 54Q93 61 79 37C101 5 71-4 50 28Z" fill="#e6715f"/><path d="M13 20L30 31 9 26M79 20L62 31 83 26" stroke="#ffe4ab"/><circle cx="24" cy="43" r="8" fill="#ffd656"/><circle cx="68" cy="43" r="8" fill="#ffd656"/><ellipse cx="46" cy="42" rx="12" ry="20" fill="#f9b14a"/><path d="M46 27Q29 15 37 7M46 27Q63 15 55 7" fill="none"/>',
  '<path d="M16 58L24 31Q16 5 44 8Q73 5 68 31L77 58Z" fill="#715281"/><path d="M29 21L33 7Q46 2 59 7L63 21Z" fill="#b6cae0"/><path d="M34 15H58" stroke="#6c758f" stroke-dasharray="2 4" stroke-width="4"/><path d="M25 40L67 56 60 62 22 48ZM66 38L30 56 24 48 61 34Z" fill="#62bdaa"/><path d="M44 33L47 38 54 39 48 44 50 51 44 47 38 51 40 44 34 39 41 38Z" fill="#ffc857"/>',
];

/** Original inline portraits, usable without fonts, textures or a DOM. */
export function bossPortrait(index:number):string {
  return `<svg aria-hidden="true" width="74" height="55" viewBox="0 0 92 68" fill="${ink}" stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
  <ellipse fill="#78534f25" stroke="none" cx="46" cy="60" rx="32" ry="5"/>
  ${emblems[index]??emblems[0]}
  <rect x="29" y="21" width="34" height="16" rx="8"/>
  <path d="M39 27V31M53 27V31" stroke="${cream}" stroke-width="4"/></svg>`;
}

function rect(c:Ctx,x:number,y:number,w:number,h:number,r:number,color:string,border=ink){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  if(border){c.lineWidth=1.2;c.strokeStyle=border;c.stroke();}
}
function ellipse(c:Ctx,x:number,y:number,rx:number,ry:number,color:string){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
}
function stitch(c:Ctx,color:string,width:number,...xy:number[]){
  c.beginPath();c.moveTo(xy[0],xy[1]);
  for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
  c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function star(c:Ctx,x:number,y:number,r:number,bright:boolean){
  c.beginPath();
  for(let i=0;i<10;i++){
    const a=(i*2-5)*Math.PI/10,k=i%2?r*.52:r;
    c.lineTo(x+Math.cos(a)*k,y+Math.sin(a)*k);
  }
  c.closePath();c.fillStyle=bright?cream:brass;c.fill();
  c.lineWidth=1.4;c.strokeStyle=ink;c.stroke();
}
function face(c:Ctx,done:boolean){
  rect(c,-13,-5,26,11,5,ink);
  for(const x of [-6,6]){
    if(done)stitch(c,cream,1.6,x-2,1,x,-1,x+2,1);
    else{
      ellipse(c,x,.5,1.75,2.7,cream);
      ellipse(c,x-.5,-.8,.7,.8,"white");
    }
  }
}
function wheel(c:Ctx,x:number,y:number,t:number){
  c.save();c.translate(x,y);c.rotate(t*.045);
  ellipse(c,0,0,13,13,ink);
  for(let i=0;i<8;i++){
    c.rotate(Math.PI/4);
    rect(c,-2,-15,4,8,1,"#d4813e");
  }
  ellipse(c,0,0,11,11,brass);ellipse(c,0,0,8.5,8.5,"#995130");
  for(let i=0;i<4;i++){c.rotate(Math.PI/2);stitch(c,brass,2,0,0,0,-9);}
  ellipse(c,0,0,4,4,ink);ellipse(c,0,0,3,3,cream);
  c.restore();
}

function drawBaron(c:Ctx,e:EncounterState,t:number,contrast:boolean){
  const done=e.phase==="mended", open=e.phase==="open";
  c.save();c.translate(0,-43);
  for(const n of [-1,1])wheel(c,n*23,1,(e.tugging?2:1)*n*t);
  rect(c,-19,-14,38,33,6,done?mint:"#188073");
  for(let i=-12;i<16;i+=4)stitch(c,"#a2e8c0",1,-17,i,17,i+3);
  for(const y of [-20,17]){
    rect(c,-24,y,48,7,3,"#dc8841");
    stitch(c,brass,2,-21,y+2,21,y+2);
  }
  face(c,done);
  c.fillStyle=cream;c.beginPath();c.moveTo(0,8);c.bezierCurveTo(-8,3,-12,13,-22,8);
  c.quadraticCurveTo(-18,20,0,12);c.quadraticCurveTo(18,20,22,8);c.bezierCurveTo(12,13,8,3,0,8);c.fill();
  for(let i=0;i<3;i++)ellipse(c,i*10-10,-16,2,2,i<e.hits?mint:ink);
  c.restore();
  if(open){
    const zone=notch(e),x=(e.charge-21)*2;
    rect(c,-47,-88,94,15,6,ink,cream);
    const left=(zone.center-zone.width-21)*2;
    rect(c,left,-86,zone.width*4,11,3,zone.ready?mint:brass,"");
    for(let dx=2;dx<zone.width*4-5;dx+=5)stitch(c,contrast?"#1f272f":"#6b4532",1,left+dx,-77,left+dx+4,-84);
    // The marker represents the actual held pointer on this simulation tick.
    stitch(c,cream,1.3,0,-62,x,-80);
    star(c,x,-80,zone.ready?9:7,true);
  }
  if(e.phase==="mending"||done){
    const rising=done?1:Math.min(1,(100-e.timer)/36);
    const x=(e.hits-2)*28*rising;
    wheel(c,x,-51-rising*33,-t);
    star(c,x,-51-rising*33,6,true);
  }
}

function drawMoth(c:Ctx,e:EncounterState,t:number){
  const done=e.phase==="mended", open=e.phase==="open";
  c.save();c.translate(0,-88+Math.sin(t*.046)*1.4);
  for(const n of [-1,1]){
    c.save();c.scale(n*(.85+.12*Math.cos(t*.13)),1);
    c.beginPath();c.moveTo(3,-5);c.bezierCurveTo(30,-34,60,-13,31,6);
    c.bezierCurveTo(51,25,16,33,3,6);c.closePath();c.fillStyle=done?mint:blush;c.fill();
    c.lineWidth=1.5;c.strokeStyle=ink;c.stroke();
    stitch(c,cream,1.3,32,-12,25,-7,32,-6,22,0,13,1);
    ellipse(c,22,11,8,7,"#904263");ellipse(c,22,11,6,5,brass);ellipse(c,23,10,3,3,cream);
    stitch(c,ink,1.7,3,-6,9,-18,15,-19);ellipse(c,15,-19,2.4,2.4,brass);
    c.restore();
  }
  ellipse(c,0,3,11,16,ink);ellipse(c,0,3,10,15,brass);
  stitch(c,blush,2,-9,8,0,10,9,8);
  face(c,done);c.restore();
  for(let i=0;i<e.hits;i++)star(c,(i-1)*17,-54,5,true);
  if(open){
    const light=lantern(e),x=light.x-e.pos.x,y=light.y-e.pos.y;
    ellipse(c,x,y,20,20,"#ffd04a65");ellipse(c,x,y,15,15,"#fff56375");
    rect(c,x-6,y-11,12,22,3,brass);ellipse(c,x,y,9,8,blush);
    ellipse(c,x,y,6,8,cream);star(c,x,y,5,false);
    stitch(c,cream,1,x-4,y+16,x,y+12,x+4,y+16);
  }
}
function drawTailor(c:Ctx,e:EncounterState,t:number){
  const done=e.phase==="mended";
  c.save();c.translate(0,-61+Math.sin(t*.045)*1.25);
  for(const n of [-1,1]){
    const dy=Math.sin(t*.07)*3*n;
    stitch(c,ink,4,13*n,4,25*n,13,32*n,dy);
    stitch(c,mint,2,13*n,4,25*n,13,32*n,dy);
    ellipse(c,32*n,dy,4,4,mint);
    stitch(c,cream,1.5,26*n,dy+9,42*n,dy-17);
    ellipse(c,42*n,dy-17,2,2,brass);
  }
  rect(c,-19,-10,38,29,11,done?"#449776":"#866397");
  for(let xx=-14;xx<=14;xx+=5)stitch(c,"#daacca",1,xx,10,xx+2,14,xx+4,10);
  rect(c,-13,-22,26,14,5,"#adc1e1");
  for(let xx=-9;xx<=9;xx+=4)for(let yy=-19;yy<-10;yy+=4)ellipse(c,xx,yy,1,1,"#656889");
  rect(c,-16,-12,32,4,2,"#fff0bf");
  face(c,done);
  stitch(c,mint,5,-16,7,17,17);
  stitch(c,mint,5,16,7,-18,18);
  star(c,0,12,7,true);
  c.restore();
  if(e.phase==="open" || done){
    rect(c,-53,-17,106,15,4,"#55364d",cream);
    const holes=tears(e);
    for(let x=-48;x<52;x+=8)stitch(c,done?mint:"#ac808d",1,x,-14,x+3,-7,x+6,-14);
    holes.forEach((x,i)=>{
      if(i<e.beat){
        stitch(c,mint,2,x-5,-14,x+5,-4);
        stitch(c,mint,2,x+5,-14,x-5,-4);
      }else if(i===e.beat){
        ellipse(c,x,-9,14,14,"#ffbb5388");
        star(c,x,-9,10,true);
        stitch(c,cream,1.5,x-4,-26,x,-22,x+4,-26);
      }else ellipse(c,x,-9,4,4,ink);
    });
  }
}

function drawGuardian(c:Ctx,e:EncounterState,tick:number,contrast:boolean){
  c.lineJoin="round";
  if(e.id==="bobbin-baron")drawBaron(c,e,tick,contrast);
  if(e.id==="lantern-moth")drawMoth(c,e,tick);
  if(e.id==="unraveller")drawTailor(c,e,tick);
}
