import type { Vec2 } from "../../sim/core/math";

type Canvas = CanvasRenderingContext2D;

/** A single transparent swatch shared by all three soil palettes. Keep the
 * fine individual stitches off the frame path, even on tall phone screens. */
export function knittedSoil(ctx:Canvas) {
  const tile=document.createElement("canvas");
  tile.width=768;tile.height=384;
  const c=tile.getContext("2d")!;
  c.scale(2,2);c.lineCap="round";c.lineJoin="round";
  function stroke(color:string,width:number) {
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  const shadow=c.createLinearGradient(0,0,0,192);
  shadow.addColorStop(0,"#11152800");shadow.addColorStop(.18,"#1115282b");
  shadow.addColorStop(.72,"#11152866");shadow.addColorStop(1,"#11152800");
  c.fillStyle=shadow;c.fillRect(0,0,384,192);
  // Interlocking stockinette loops with a raised light edge.
  for(let y=-4;y<=192;y+=4){
    c.beginPath();
    for(let x=0;x<384;x+=4){
      c.moveTo(x+.45,y);c.quadraticCurveTo(x+.5,y+2,x+2,y+3.3);
      c.quadraticCurveTo(x+3.55,y+2,x+3.6,y);
    }
    stroke("#0e182f35",1.85);
    c.save();c.translate(0,-.55);stroke("#fff8c82b",.95);c.restore();
  }
  // Slanting fabric repairs, secured with blanket stitches.
  for(const [x,y,w,h,angle] of [[76,53,59,27,-.11],[229,34,43,31,.16],[318,116,78,41,-.15]]){
    c.save();c.translate(x,y);c.rotate(angle);
    c.beginPath();c.roundRect(-w/2,-h/2,w,h,4);
    c.fillStyle=x===229?"#cd816538":"#89a59a44";c.fill();stroke("#201f2e70",2);
    c.setLineDash([2,3]);stroke("#ffe9b998",.95);
    c.restore();
  }
  // Tangled yarn roots with smaller trailing branches and loose loops.
  for(const [x,h,d] of [[21,36,1],[114,27,-1],[157,58,1],[280,34,-1],[331,52,1]]){
    c.save();c.translate(x,4);c.scale(d,1);
    c.beginPath();c.moveTo(0,0);
    c.bezierCurveTo(-14,13,13,19,1,h*.68);
    c.bezierCurveTo(-18,h,-13,h+8,-3,h+7);
    c.bezierCurveTo(11,h+5,-10,h-7,-3,h+5);
    c.quadraticCurveTo(3,h+14,12,h+9);
    c.moveTo(-2,11);c.quadraticCurveTo(-15,14,-17,23);
    c.moveTo(4,h*.54);c.quadraticCurveTo(14,h*.57,16,h*.8);
    stroke("#23213380",2.4);stroke("#ddbb8294",1.4);
    c.setLineDash([1.1,2]);stroke("#fff1bd95",.6);c.restore();
  }
  // Tiny embroidered heart, sleeping eyes and a moth tucked into the earth.
  const motifs=[
    {x:64,y:45,rows:[".##.##.","#######","#######",".#####.","..###..","...#..."],color:"#ed997f"},
    {x:216,y:29,rows:["#.#...#.#",".#.....#.","....#...."],color:"#ffe0b1"},
    {x:301,y:107,rows:["...#...#...","##..#.#..##","####.#.####","###########",".####.####.","..##.#.##..",".###.#.###.","..#.....#.."],color:"#c8b2de"},
  ];
  for(const {x,y,rows,color} of motifs){
    c.beginPath();
    rows.forEach((row,j)=>[...row].forEach((v,i)=>{
      if(v!== "#")return;
      const a=x+i*3,b=y+j*3;
      c.moveTo(a,b);c.lineTo(a+2,b+2);c.moveTo(a,b+2);c.lineTo(a+2,b);
    }));
    stroke("#25132655",1.8);stroke(color+"c4",1.05);
  }
  const pattern=ctx.createPattern(tile,"repeat");
  // Align the first row of roots with the courses' y=320 ground seam.
  pattern?.setTransform(new DOMMatrix([.5,0,0,.5,0,-64]));
  return pattern;
}

/** Sag belongs to each clear span of the line. Do not round the corners
 * determined by the obstacle solver. Tightening draws the braid toward
 * whichever spool is winching. */
export function braid(c:Canvas,points:Vec2[],tension:number,winch:number,tick:number,reduced:boolean) {
  const taut=winch?1:Math.min(1,Math.max(0,tension));
  c.lineCap="round";c.lineJoin="round";c.beginPath();
  c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    const sag=(1-taut)*Math.min(9,Math.abs(b.x-a.x)*.115);
    c.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2+sag,b.x,b.y);
  }
  c.strokeStyle="#3b2948ae";c.lineWidth=3+taut*.7;c.stroke();
  c.strokeStyle="#ef8bb1";c.lineWidth=2+taut*.6;c.stroke();
  c.setLineDash([2.4,2.4]);c.lineDashOffset=reduced?0:(tick*.42*winch)%4.8;
  c.strokeStyle="#9bddf7";c.stroke();
  c.lineWidth=.58;c.strokeStyle="#fff5db";c.setLineDash([.95,1.45]);c.stroke();
  c.setLineDash([]);c.lineDashOffset=0;
}

/** The knots follow the same interpolated chain as the yarn. Only the first
 * few points move with the glove. Rest length drives the winding highlights. */
export function drawStrand(
  c:Canvas,points:Vec2[],hand:Vec2,tension:number,length:number,
  yarn:string,twist:string,flying:boolean,reduced:boolean
){
  const count=points.length,start=points[0],end=points[count-1];
  const width=2.8-.66*Math.min(1,tension);
  c.save();c.lineCap="round";c.lineJoin="round";
  c.beginPath();c.moveTo(hand.x,hand.y);
  let x=hand.x,y=hand.y;
  for(let i=1;i<count;i++){
    const blend=Math.max(0,1-i/Math.min(3,count-1)),pt=points[i];
    const nextX=pt.x+(hand.x-start.x)*blend,nextY=pt.y+(hand.y-start.y)*blend;
    c.quadraticCurveTo(x,y,(x+nextX)/2,(y+nextY)/2);
    x=nextX;y=nextY;
  }
  c.lineTo(end.x,end.y);
  c.strokeStyle="#382537";c.lineWidth=width+1.45;c.stroke();
  c.strokeStyle=yarn;c.lineWidth=width;c.stroke();
  c.setLineDash([1.3,2.6]);c.lineDashOffset=reduced?0:-length%3.9;
  c.strokeStyle=twist;c.lineWidth=width*.64;c.stroke();
  c.strokeStyle="#fff5d9";c.setLineDash([.6,3.3]);c.lineWidth=.82;c.stroke();
  c.setLineDash([]);
  c.beginPath();c.arc(end.x,end.y,flying?3.4:2.6,0,Math.PI*2);
  c.fillStyle=yarn;c.fill();c.lineWidth=1.1;c.strokeStyle="#593247";c.stroke();
  c.beginPath();c.arc(end.x,end.y,1.7,3,5.4);c.strokeStyle="#fff1d7";c.stroke();
  c.restore();
}

/** A short arc shows the transferable momentum, never a promised landing.
 * Gravity, speed and take-off angle use world units. */
export function slingCue(c:Canvas,center:Vec2,vx:number,vy:number,gravity:number){
  c.save();c.lineCap="round";c.lineJoin="round";
  c.beginPath();
  for(let i=0;i<4;i++){
    const a=.085+i*.025,b=a+.011;
    c.moveTo(center.x+vx*a,center.y+vy*a+gravity*a*a*.5);
    c.lineTo(center.x+vx*b,center.y+vy*b+gravity*b*b*.5);
  }
  c.strokeStyle="#563346";c.lineWidth=3.6;c.stroke();
  c.strokeStyle="#ffe88e";c.lineWidth=1.9;c.stroke();
  c.restore();
}

/** Only visible while the real cooperative support is available. */
export function helmetCue(c:Canvas,x:number,y:number,t:number,occupied:boolean){
  c.save();c.translate(x,y);
  c.lineCap="round";c.lineJoin="round";c.beginPath();
  for(const d of [-1,1]){
    c.moveTo(7*d,-.8);c.lineTo(12*d,-.8);c.lineTo(14*d,-3);
    if(occupied){
      c.moveTo(11*d,-6);c.lineTo(14*d,-9);c.lineTo(17*d,-6);
    }
  }
  if(!occupied){
    c.translate(0,Math.sin(t*.1)*1.1);
    for(const a of [-12,-7]){c.moveTo(-4,a);c.lineTo(0,a-3);c.lineTo(4,a);}
  }
  c.strokeStyle="#193f46";c.lineWidth=3.6;c.stroke();
  c.strokeStyle="#a9fff0";c.lineWidth=1.8;c.stroke();c.restore();
}
