import {makeKnitBit} from "../../sim/actor/knitbit";
import {drawRobot, PLAIN, yarnHand, type Outfit} from "./knitbit";

const icons: Record<string,string> = {
  play:'<path d="M6 4q0-2 2-1l13 8q1.6 1 0 2L8 21q-2 1-2-1z" fill="currentColor" stroke="none"/>',
  map:'<path d="m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15"/>',
  circle:'<path d="M2 11 12 2l10 9M4 10v11h16V10m-11 11v-7h6v7"/><circle cx="12" cy="9" r="1.5"/>',
  endless:'<path d="M12 12C8 4 2 6 2 12s6 8 10 0 10-6 10 0-6 8-10 0Z" stroke-width="2.8"/>',
  options:'<circle cx="12" cy="12" r="3"/><path d="m10 2 4 0 .6 2.5 2.2 1.3 2.6-.7 2 3.6L19.5 11v2l1.9 2.3-2 3.6-2.6-.7-2.2 1.3L14 22h-4l-.6-2.5-2.2-1.3-2.6.7-2-3.6L4.5 13v-2L2.6 8.7l2-3.6 2.6.7 2.2-1.3z"/>',
  wardrobe:'<path d="M8 3a4 4 0 0 0 8 0l6 4-3 5-2-1v10H7V11l-2 1-3-5z"/>',
  pair:'<rect x="2" y="3" width="8" height="15" rx="2"/><rect x="14" y="6" width="8" height="15" rx="2"/><path d="M5 15h2m10 3h2"/>',
};
export const symbol=(id:string)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2">${icons[id]}</svg>`;

export function homePage(next:string, resume:string, rooms:boolean, coop:boolean) {
  const tool=(id:string,label:string,art=id)=>`<button type="button" data-ui="${id}">${symbol(art)}${label}</button>`;
  return `<section aria-label="Title screen" class="yb-home">
    <h1 aria-label="Stitch and Circuit, Yarnbound"><span class="yb-brand-text" aria-hidden="true"><span>Stitch</span><b>&amp;</b><span>Circuit</span></span>
    <span class="yb-ribbon" aria-hidden="true"><i>Yarnbound</i></span></h1>
    <div class="yb-hero"><canvas width="1000" height="720" aria-hidden="true"></canvas></div>
    <div class="yb-starts">
      <button class="yb-start" data-ui="${resume?"resume-saved":"play"}">${symbol("play")}<span>${resume?"Resume adventure":next?"Continue adventure":"Play adventure"}${resume||next||coop?`<small>${[resume||next,coop?"Local duo":""].filter(Boolean).join(" · ")}</small>`:""}</span></button>
      <div class="pair-modes">
        <button class="yb-start yb-infinite" data-ui="tapestry">${symbol("endless")}<span>Infinite<br>Tapestry</span></button>
        <button class="yb-start yb-infinite" data-ui="endless"><span>Endless Weave<small>Classic</small></span></button>
      </div>
      <nav>${tool("map","Map")}${tool("circle","Circle")}${tool("wardrobe","Wardrobe")}${rooms?tool("rooms","Pair phones","pair"):""}</nav>
      ${resume?'<button class="yb-fresh" data-ui="play">Start course over</button>':""}
    </div>
  </section>`;
}

type Ctx=CanvasRenderingContext2D;
function cord(c:Ctx,ink:string,shine:string,width:number) {
  c.lineCap="round";
  c.lineWidth=width+2;c.strokeStyle="#653e31";c.stroke();
  c.lineWidth=width;c.strokeStyle=ink;c.stroke();
  c.setLineDash([1.4,4]);c.lineWidth=width*.52;c.strokeStyle=shine;c.stroke();
  c.setLineDash([]);
}

function spark(c:Ctx,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r,r);
  c.fillStyle="#fff7c7";c.strokeStyle="#d87920";c.lineWidth=.12;
  c.beginPath();c.moveTo(0,-1.25);
  for(let n=0;n<4;n++){c.quadraticCurveTo(0,0,1.25,0);c.rotate(Math.PI/2)}
  c.fill();c.stroke();c.restore();
}

/** A suspended pair on a shared brass ring. Each character is drawn in its
 * own rotating frame so the hand, rope and helmet move together. */
export function cover(canvas:HTMLCanvasElement,outfit:Outfit=PLAIN) {
  const c=canvas.getContext("2d")!;
  const heroes=[makeKnitBit("stitch",{x:0,y:-9}),makeKnitBit("circuit",{x:0,y:-9})];
  let previous=-1;
  return (tick:number)=>{
    if(tick===previous)return;
    previous=tick;
    const a=tick/60;
    c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,500,360);
    c.save();
    c.lineCap="round";
    // Stitched loop and loose tails, beneath the two swinging bodies.
    const suspension=heroes.map((_,i)=>{
      const sign=i?1:-1,phase=a*1.75+i*.7;
      const angle=sign*(i?.55:.49)+Math.sin(phase)*.065;
      const r=(i?292:279)+Math.cos(phase)*2;
      return {x:255+Math.sin(angle)*r,y:37+Math.cos(angle)*r,spin:-angle*.55};
    });
    const [stitch,circuit]=suspension;
    c.beginPath();c.moveTo(stitch.x+35,stitch.y-57);
    c.bezierCurveTo(stitch.x+5,355,253,359,288,312);
    c.bezierCurveTo(328,262,205,268,262,318);
    c.bezierCurveTo(323,354,circuit.x-12,324,circuit.x-40,circuit.y-46);
    cord(c,outfit.yarn||"#cc4563","#ffa7ad",6);
    for(const [i,k] of heroes.entries()){
      const {x,y,spin}=suspension[i];
      c.save();c.translate(x,y);c.rotate(spin);c.scale(6.05,6.05);
      const dx=255-x,dy=34-y;
      const hook={x:(dx*Math.cos(spin)+dy*Math.sin(spin))/6.05,y:(dy*Math.cos(spin)-dx*Math.sin(spin))/6.05};
      k.grounded=false;k.facing=i?-1:1;k.vel.y=-30;
      const strand={target:hook,tension:.9,suspended:true};
      const grip=yarnHand(k,tick,0,strand);
      c.beginPath();c.moveTo(grip.x,grip.y);c.lineTo(hook.x,hook.y);
      cord(c,i?"#297f9a":outfit.yarn||"#ce426a",i?"#aeebff":"#ffc3cb",1);
      drawRobot(c,k,tick,0,1,strand,false,i?"happy":"focused",0,null,outfit);
      c.restore();
    }
    // Ribbon knot above the suspension ring.
    c.beginPath();c.moveTo(255,24);
    c.bezierCurveTo(218,32,218,2,238,11);
    c.bezierCurveTo(252,17,259,28,273,23);
    c.bezierCurveTo(294,18,278,-5,255,22);
    cord(c,"#297465","#a8e0c8",6);
    for(const [r,w,color] of [[17,13,"#85432b"],[17,9,"#e39722"],[17,4,"#ffdf6f"],[21,1.8,"#fff0ac"]] as const){
      c.beginPath();c.arc(255,34,r,0,Math.PI*2);c.strokeStyle=color;c.lineWidth=w;c.stroke();
    }
    [[22,209,9],[45,75,14],[19,101,6],[327,76,8],[468,115,16],[486,145,7],[226,201,8],[441,302,8]].forEach(([x,y,r],i)=>{
      spark(c,x,y+Math.sin(i+a)*4,r*(.93+.15*Math.cos(a*3+i)));
    });
    c.restore();
  };
}
