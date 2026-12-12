import type { EncounterState } from "../../sim/world/encounter";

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
    round(lane-13,y-67,26,14,4,"#513d42");
    c.fillStyle="#fff3ca";c.fillText(e.hits?`${glyph} ${e.beat+1}/2`:glyph,lane,y-57);
  }
  for(let n=0;n<2;n++){
    const p=e.pads[n],occupied=!!e.occupants[n];
    round(p.x-13,p.y+5,26,4,2,occupied?"#8ee2bf":"#d4aa66","#564a41");
    c.strokeStyle=n?"#89d3ee":"#e29ab9";c.lineWidth=e.tugging?2:1.2;
    c.beginPath();c.moveTo(p.x,p.y+7);c.quadraticCurveTo((p.x+x)/2,y+(e.tugging?-10:10),x+(n?20:-20),y-14);c.stroke();
    c.lineWidth=2;c.beginPath();c.arc(p.x,p.y,4,0,Math.PI*2);c.stroke();
    round(p.x-9,p.y-27,18,11,3,"#324a48");c.fillStyle="#fff3d3";c.font="bold 6px system-ui";c.textAlign="center";c.fillText(occupied?"✓":`${n+1}`,p.x,p.y-19);
  }
  oval(x,y+1,25,3,"#293e382b");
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
