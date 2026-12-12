import type { KnitBitState } from "../../sim/actor/knitbit";
import type { Vec2 } from "../../sim/core/math";

type Ink = string | CanvasGradient;
type Canvas = CanvasRenderingContext2D;
export type YarnPose = { target: Vec2; tension: number; suspended?: boolean } | null;
export type PartnerPose = {kind:"reach";side:number;up:number;strength:number}|{kind:"point";angle:number;strength:number}|{kind:"spring";age:number}|null;
export type RobotMood = "neutral" | "happy" | "focused" | "worried" | "curious" | "sleep";

/** Colors and silhouettes follow the owner's Stitch / Circuit reference sheets. */
export const KNITBIT_COLORS = {
  stitch: { yarn: "#db7395", knit: "#f6b0c3", shade: "#963e62", shell: "#f9edd8", mid: "#dfcdb3", edge: "#9b8066", metal: "#665249", eye: "#ffe7a3", accent: "#528b83" },
  circuit: { yarn: "#629ccc", knit: "#badff6", shade: "#335b7d", shell: "#fcf6e9", mid: "#c7c6bf", edge: "#898783", metal: "#454443", eye: "#aafaff", accent: "#54c3ef" },
} as const;
type Palette = Record<keyof typeof KNITBIT_COLORS.stitch,string> & {circuit?:boolean};
const circuitFinish:Palette={...KNITBIT_COLORS.circuit,circuit:true};
export type Outfit = {yarn:string;paint:string;hat:string;pattern:string};
export const PLAIN:Outfit = {yarn:"",paint:"",hat:"",pattern:""};

function suit(circuit:boolean,outfit:Outfit):Palette {
  const base=circuit?circuitFinish:KNITBIT_COLORS.stitch;
  const color=circuit?outfit.paint:outfit.yarn;
  if(!/^#[0-9a-f]{6}$/i.test(color))return base;
  return circuit?{...base,shell:color,accent:color}:{...base,yarn:color,shade:"#4c364c",knit:"#fff2d8"};
}

function hat(c:Canvas,p:Palette,style:string) {
  if(style==="beanie"){
    knit(c,p,-8.7,-37,17.6,7.5,4.5);
    round(c,-9.8,-32.4,19.7,3.1,1.5,p.knit,p.metal);
    for(let x=-8;x<=8;x+=2)line(c,p.shade,.45,x,-31.9,x+.45,-29.8);
    oval(c,2,-38,2.65,2.45,p.knit);
  }else if(style==="crown"){
    c.beginPath();c.moveTo(-7,-30);
    for(const [x,y] of [[-8,-37],[-4,-34],[0,-39],[4,-34],[8,-37],[7,-30]])c.lineTo(x,y);
    c.closePath();c.fillStyle="#ffd469";c.fill();c.strokeStyle="#754b2b";c.lineWidth=.8;c.stroke();
    round(c,-7.8,-32.5,15.6,2.5,.9,"#edab49","#855636");
    oval(c,0,-32.4,1.8,2.6,"#e15d70");oval(c,-.5,-33.3,.55,.75,"#fff2cc");
  }
}

function scarf(c:Canvas,p:Palette,pattern:string) {
  if(pattern==="quilt"){
    const patches=["#da5170","#ffcd5d","#32a18a","#6557a5"];
    round(c,-8,-19,16,4.8,1.2,"#ffedc3","#623646");
    round(c,-7,-16,4.3,9.1,.7,"#ffedc3","#623646");
    for(let i=0;i<8;i++){
      c.fillStyle=patches[i%4];
      c.fillRect(i*1.9-7.6,-18.7,1.8,3.9);
      c.fillStyle=patches[(i+1)%4];
      c.fillRect(-6.7+i%2*1.9,-15.4+Math.floor(i/2)*2,1.8,1.9);
    }
    for(let i=0;i<4;i++)line(c,"#ffedc3",.44,-6.4+i,-7,-6.6+i,-5.8);
    return;
  }
  if(pattern!=="check"&&pattern!=="stripe")return;
  round(c,-8.4,-19,16.8,4.4,1.5,p.yarn,p.shade);
  round(c,-7,-16,4,8,1,p.yarn,p.shade);
  c.fillStyle="#fff0c5";
  for(let i=0;i<8;i++)c.fillRect(i*2-8,-18.8+(i%2)*2,2,pattern==="check"?2:1);
  for(let i=0;i<4;i++)c.fillRect(-7+(pattern==="check"?(i%2)*2:0),-16+2*i,pattern==="check"?2:4,1.4);
  if(pattern==="stripe")line(c,p.shade,.9,-7.5,-16.9,7.5,-16.9);
}

function round(c: Canvas, x: number, y: number, w: number, h: number, r: number, ink: Ink, edge?: string) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = ink; c.fill();
  if (edge) { c.strokeStyle = edge; c.lineWidth = .55; c.stroke(); }
}
function oval(c: Canvas, x: number, y: number, rx: number, ry: number, ink: Ink) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = ink; c.fill();
}
function line(c: Canvas, ink: string, width: number, ...points: number[]) {
  c.strokeStyle = ink; c.lineWidth = width; c.beginPath(); c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}
function enamel(c: Canvas, p: Palette, x: number, y: number, w: number, h: number) {
  const g = c.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, p.shell); g.addColorStop(.32, p.shell);
  g.addColorStop(.72, p.mid); g.addColorStop(1, p.edge); return g;
}
function bolt(c: Canvas, x: number, y: number, p: Palette, r = .55) {
  oval(c, x, y, r + .2, r + .2, p.edge); oval(c, x, y, r, r, p.metal);
  line(c, p.mid, .25, x - r * .4, y - r * .45, x + r * .4, y + r * .45);
}
/** The blue panels use a continuous cable knit. Batch all loops into three
 * strokes, including a fine raised highlight on the left twist of each rib. */
function cable(c:Canvas,p:Palette,x:number,y:number,w:number,h:number,r:number){
  const dye=c.createLinearGradient(x,y,x+w,y);
  dye.addColorStop(0,p.shade);dye.addColorStop(.38,p.yarn);dye.addColorStop(1,p.shade);
  round(c,x,y,w,h,r,dye,p.shade);c.save();c.clip();
  c.beginPath();
  for(let u=x+.2;u<x+w;u+=1.84)for(let v=y-.4;v<y+h;v+=1.88){
    c.moveTo(u,v);c.quadraticCurveTo(u+.14,v+1.2,u+.8,v+1.71);
    c.quadraticCurveTo(u+1.58,v+1.2,u+1.65,v);
  }
  c.strokeStyle="#1d3f67";c.lineWidth=1.1;c.stroke();
  c.strokeStyle="#72a9d4";c.lineWidth=.77;c.stroke();
  c.translate(-.13,-.18);c.strokeStyle="#d7eeffd6";c.lineWidth=.23;c.stroke();
  c.restore();
}

function knit(c: Canvas, p: Palette, x: number, y: number, w: number, h: number, r: number) {
  if(p.circuit)return cable(c,p,x,y,w,h,r);
  round(c, x, y, w, h, r, p.yarn, p.shade);
  c.save(); c.clip();
  for (let yy = y; yy < y + h + 1; yy += 2) {
    for (let xx = x + .4; xx < x + w; xx += 2.3) {
      c.strokeStyle = p.shade; c.lineWidth = 1; c.beginPath();
      c.moveTo(xx, yy); c.quadraticCurveTo(xx + .1, yy + 1.3, xx + 1, yy + 1.8);
      c.quadraticCurveTo(xx + 1.9, yy + 1.3, xx + 2, yy); c.stroke();
      line(c, p.knit, .45, xx + .25, yy + .2, xx + 1, yy + 1.35, xx + 1.75, yy + .2);
    }
  }
  c.restore();
}

function pose(k: KnitBitState, t: number, landing: number, large: number, yarn: YarnPose) {
  const scale = large * (k.id === "circuit" ? .8 : 1);
  const speed = k.grounded ? Math.min(1, Math.abs(k.vel.x) / 100) : 0;
  const walk = Math.sin(t * .24 + (k.id === "circuit" ? 1 : 0)) * speed;
  const lean = Math.max(-.13, Math.min(.13, k.vel.x * k.facing / 1500));
  const sx = 1 + landing * .13 + (k.crouching ? .08 : 0);
  const sy = (1 - landing * .12) * (k.crouching ? .77 : 1);
  const bob = -Math.abs(walk) * .65 + Math.sin(t * .045) * .13;
  const x = k.pos.x + 7, y = k.pos.y + 18;
  const hand = { x: 9.7 - walk * 2, y: -11 + Math.min(0, walk) * 2 };
  if (!k.grounded) { hand.x = 10; hand.y = k.vel.y < 0 ? -21 : -16; }
  if (yarn) {
    // Inverse of the drawing transform; the glove reaches toward the real strand.
    const dx = (yarn.target.x - x) / (scale * k.facing), dy = (yarn.target.y - y) / scale;
    const tx = (dx * Math.cos(lean) + dy * Math.sin(lean)) / sx;
    const ty = (-dx * Math.sin(lean) + dy * Math.cos(lean)) / sy - bob;
    const a = Math.atan2(ty + 18, tx - 6);
    const reach = 7.4 + Math.min(1, yarn.tension) * 1.3;
    hand.x = 6 + Math.cos(a) * reach; hand.y = -18 + Math.sin(a) * reach;
  }
  // On the cover, reach around the outside of the visor. The rope and
  // articulated arm still share the same moving socket.
  if(yarn?.suspended){hand.x=12.7;hand.y=-25.1;}
  return { x, y, scale, walk, speed, lean, sx, sy, bob, hand };
}

/** Presentation-only socket; never changes the simulation's rope endpoints. */
export function yarnHand(k: KnitBitState, t: number, landing: number, yarn: YarnPose): Vec2 {
  const p = pose(k, t, landing, 1, yarn);
  return worldSocket(k, p, p.hand);
}
export function yarnSpool(k: KnitBitState, t: number, landing: number, yarn: YarnPose): Vec2 {
  return worldSocket(k, pose(k, t, landing, 1, yarn), { x: 9.45, y: -9.5 });
}
function worldSocket(k: KnitBitState, p: ReturnType<typeof pose>, point: Vec2): Vec2 {
  const x = point.x * p.sx, y = (point.y + p.bob) * p.sy;
  return {
    x: p.x + (x * Math.cos(p.lean) - y * Math.sin(p.lean)) * p.scale * k.facing,
    y: p.y + (x * Math.sin(p.lean) + y * Math.cos(p.lean)) * p.scale,
  };
}

function backpack(c: Canvas, p: Palette, circuit: boolean) {
  if (circuit) {
    round(c, -10.2, -20, 6, 12, 2, enamel(c, p, -10, -20, 6, 12), p.metal);
    round(c, -9.8, -18, 3.1, 6.8, .8, p.mid, p.edge);
    for (let yy = -17; yy < -14; yy++) line(c, p.metal, .55, -9, yy, -7.4, yy);
    oval(c, -8.4, -12, 1.15, 1.15, p.metal); oval(c, -8.4, -12, .65, .65, p.eye);
  } else {
    round(c, -11, -20.5, 7.3, 13, 2, "#81684d", "#514438");
    round(c, -10.6, -20, 5.7, 4.1, 1.2, "#b69b75", "#695640");
    round(c, -10.7, -14.5, 5.2, 6.2, .8, "#a08865", "#695640");
    line(c, "#d2b894", .45, -10, -13.4, -10, -9.2, -6.2, -9.2);
    for (const xx of [-9.8, -6.8]) {
      round(c, xx, -17.2, 1.25, 7, .3, "#69543e");
      round(c, xx - .25, -13.2, 1.8, 1.8, .3, "#cfad76", "#6c523d");
    }
    round(c, -9.1, -16.4, 2.7, 2.8, .3, "#56897f");
    line(c, "#c4d1af", .3, -8.7, -15, -6.8, -15, -7.8, -16, -7.8, -14);
  }
}

function leg(c: Canvas, p: Palette, side: number, walk: number, airborne: boolean) {
  const step = walk * side;
  const x = side * 3.3 + step * 1.5;
  const lift = airborne ? (side < 0 ? 2.1 : .8) : Math.max(0, step) * 2.2;
  c.save(); c.translate(x, -lift);
  knit(c, p, -2.1, -9, 4.2, 5.5, 1.2);
  if(p.circuit){
    // Ankle welt and separate toe cap keep a little daylight between boots.
    round(c,-2.66,-5.6,5.4,4.2,1.35,enamel(c,p,-2,-6,3,5),p.metal);
    round(c,-2.88,-5.75,5.7,1.18,.42,p.mid,p.edge);
    round(c,-.65,-5.77,1.98,1.29,.25,p.metal);
    round(c,-.38,-5.56,1.43,.7,.18,p.accent);
    round(c,-3.02,-1.92,6.73,2.65,1.04,"#292827");
    for(const x of [-2,-.6,.8,2.2])line(c,"#59504b",.34,x,.4,x+.1,-.2);
    round(c,-3,-3.8,6.62,3.73,1.45,enamel(c,p,-1.9,-4,2.2,4.4),p.metal);
    line(c,"#fffdf1",.32,-1.77,-3.24,.67,-3.24);
    line(c,"#938675",.21,2,-1.65,2.43,-1.35,2.74,-1.59);
    bolt(c,-1.8,-4.08,p,.26);
    c.restore();return;
  }
  round(c, -2.8, -5.8, 5.6, 4.9, 1.2, enamel(c, p, -3, -6, 6, 5), p.edge);
  round(c, -3.1, -1.2, 7, 1.9, .65, "#414343");
  round(c, -3, -3.2, 6.8, 3.4, 1.4, enamel(c, p, -3, -4, 7, 4), p.edge);
  line(c, p.shell, .55, -1.8, -2.8, 1.6, -2.8);
  round(c, -.9, -5.6, 2.2, 1.6, .25, p.metal);
  round(c, -.55, -5.4, 1.5, .9, .2, p.accent);
  bolt(c, -1.9, -3.9, p, .3);
  line(c, p.edge, .3, 1.9, -1.4, 2.3, -.8, 2.7, -1.1);
  c.restore();
}

function arm(c: Canvas, p: Palette, sx: number, sy: number, hand: Vec2, far: boolean, gripping: boolean) {
  const ex = (sx + hand.x) / 2 + (far ? -1 : 1.1), ey = (sy + hand.y) / 2 + 1;
  line(c, p.shade, 3.1, sx, sy, ex, ey);
  line(c, p.yarn, 2.2, sx, sy, ex, ey);
  for (let n = 1; n <= 3; n++) {
    const xx = sx + (ex - sx) * n / 4, yy = sy + (ey - sy) * n / 4;
    line(c, p.knit, .4, xx - .75, yy - .4, xx, yy + .3, xx + .65, yy - .3);
  }
  if(p.circuit){
    oval(c,sx,sy,2.41,1.65,p.metal);
    oval(c,sx,sy-.14,2.19,1.45,enamel(c,p,sx-1.4,sy-1.25,1.8,2.7));
    bolt(c,sx-.72,sy-.13,p,.34);
  }else oval(c, sx, sy, 2.5, 1.55, enamel(c, p, sx - 2, sy - 2, 4, 3));
  oval(c, ex, ey, 1.75, 1.75, p.metal);
  c.save(); c.translate(ex, ey); c.rotate(Math.atan2(hand.y - ey, hand.x - ex) - Math.PI / 2);
  const length = Math.hypot(hand.x - ex, hand.y - ey);
  round(c, -2, -.3, 4, Math.max(2, length - 1), .9, enamel(c, p, -2, 0, 4, length), p.edge);
  line(c, p.shell, .45, -1.3, .5, -1.3, length - 1.7);
  bolt(c, 1.15, .65, p, .3);
  c.restore();
  if(p.circuit){
    c.save();c.translate(hand.x,hand.y);c.rotate(gripping?.09:far?.16:-.16);
    oval(c,0,0,1.86,1.64,"#282a2c");
    line(c,"#8b8987",.24,-.95,-.61,-.25,-.9,.81,-.76);
    for(let n=-1;n<=1;n++){
      const x=n*1.05,y=n===0?.32:.09;
      const curl=gripping?.9:1.78;
      line(c,"#22242a",1.14,x,.28,x-n*.08,y+.85,x-n*.26,y+curl);
      line(c,"#635f59",.59,x,.31,x-n*.08,y+.7);
      line(c,"#625f5c",.57,x-n*.1,y+curl-.26,x-n*.25,y+curl);
    }
    const side=far?1:-1;
    line(c,"#292a2b",1.05,1.27*side,-.41,1.95*side,.14,(gripping?1.41:1.88)*side,.86);
    line(c,"#888581",.27,1.42*side,-.41,1.9*side,.03);
    c.restore();return;
  }
  oval(c, hand.x, hand.y, 1.9, 1.7, "#444747");
  for (let digit = 0; digit < 3; digit++) {
    round(c, hand.x - 1.45 + digit * .95, hand.y + .15, .75, gripping ? 1.25 : 2, .35, "#5c5b57", "#333b3c");
  }
  line(c, "#a6a49c", .3, hand.x - .9, hand.y - .6, hand.x + .7, hand.y - .6);
}

function chest(c: Canvas, p: Palette, circuit: boolean) {
  knit(c, p, -6.4, -18.5, 13.1, 11, 4.2);
  c.beginPath(); c.moveTo(-5.9, -18.6); c.quadraticCurveTo(.5, -20.6, 6, -18.6);
  c.lineTo(5, -13.6); c.quadraticCurveTo(0, -12.1, -5, -13.6); c.closePath();
  c.fillStyle = enamel(c, p, -6, -20, 12, 8); c.fill(); c.strokeStyle = p.edge; c.lineWidth = .5; c.stroke();
  if (circuit) {
    // A branching conductive thread terminates in a tiny lit power stud.
    c.beginPath();c.moveTo(-4.8,-13.9);c.quadraticCurveTo(0,-12.72,4.8,-13.9);
    c.strokeStyle="#fff9e5";c.lineWidth=.25;c.stroke();
    line(c,p.metal,.31,0,-14.35,0,-17.07);
    for(const side of [-1,1]){
      line(c,p.metal,.28,0,-15.31,side*1.56,-15.96,side*1.56,-16.54);
      oval(c,side*1.56,-16.57,.33,.33,p.metal);
    }
    oval(c,0,-17.03,.34,.34,p.metal);
    oval(c,0,-14.27,.83,.83,p.metal);oval(c,0,-14.27,.56,.56,"#4ac8f5");
    oval(c,-.1,-14.4,.36,.36,p.eye);
  } else {
    c.strokeStyle = "#956e50"; c.lineWidth = .5; c.beginPath(); c.arc(.7, -16.6, 1.85, 0, Math.PI * 2); c.stroke();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) line(c, "#956e50", .45, .7 + dx * 1.6, -16.6 + dy * 1.6, .7 + dx * 2.3, -16.6 + dy * 2.3);
    c.fillStyle = "#906449"; c.beginPath(); c.moveTo(1.6, -18); c.lineTo(1.3, -16); c.lineTo(-.15, -15.2); c.lineTo(.1, -17.1); c.closePath(); c.fill();
    oval(c, .7, -16.6, .3, .3, p.shell);
    line(c, "#6f553d", 2.15, -5.5, -20, 6.4, -9.5);
    line(c, "#baa07b", .45, -6, -19.5, 5.9, -9);
    c.save(); c.translate(-3.8, -17.9); c.rotate(-.85);
    round(c, -1.6, -1.45, 3.2, 2.9, .5, "#cba66e", "#74543c");
    round(c, -1, -.9, 2, 1.8, .2, "#735840"); c.restore();
  }
  for (const x of [-4.8, 4.8]) bolt(c, x, -14.2, p, .35);
  line(c, "#514b43", 1.45, -5.8, -8.5, -.5, -7.6, 5.8, -8.7);
}

/** A convex soft square, shared by Circuit's casting, gasket and glass.
 * The curved top and bottom leave a real lip for the two specular edges. */
function dome(c:Canvas,x:number,y:number,w:number,h:number,fill:Ink){
  c.beginPath();c.moveTo(x,y-h);
  c.bezierCurveTo(x+w*.82,y-h,x+w,y-h*.72,x+w,y);
  c.bezierCurveTo(x+w,y+h*.77,x+w*.75,y+h,x,y+h);
  c.bezierCurveTo(x-w*.75,y+h,x-w,y+h*.77,x-w,y);
  c.bezierCurveTo(x-w,y-h*.72,x-w*.82,y-h,x,y-h);
  c.fillStyle=fill;c.fill();
}

function circuitDome(c:Canvas,p:Palette,t:number,k:KnitBitState,tugging:boolean,mood:RobotMood,gesture:PartnerPose,style:string){
  // Far puck appears from behind the casting at the three-quarter angle.
  oval(c,9.42,-25.3,1.77,3.73,p.metal);oval(c,9.7,-25.3,1.17,3.21,p.mid);
  oval(c,10.24,-25.34,.75,2.69,p.accent);
  const pearl=c.createLinearGradient(-5,-34,2,-17.4);
  pearl.addColorStop(0,"#fffdf1");pearl.addColorStop(.24,p.shell);
  pearl.addColorStop(.55,p.mid);pearl.addColorStop(.74,p.shell);pearl.addColorStop(1,"#998d7e");
  dome(c,0,-25.56,10.24,7.85,"#4d4743");
  dome(c,-.09,-25.67,9.82,7.38,pearl);
  c.beginPath();c.moveTo(-8.03,-30.49);c.quadraticCurveTo(-6.32,-32.66,-1.3,-32.54);
  c.strokeStyle="#fffdf6";c.lineWidth=.43;c.stroke();
  // Inset vent, two seams and sparse nicks in the raised metal.
  round(c,-.31,-32.46,4.38,.99,.43,"#6a6861");
  for(let i=0;i<6;i++)line(c,"#c9cbc4",.24,.18+i*.62,-32.29,.23+i*.62,-31.62);
  line(c,"#958b7e",.25,-5.6,-32.27,-5.24,-31.22,-5.77,-30.4);
  line(c,"#958b7e",.21,5.45,-32.32,5.16,-31.27,5.48,-30.9);
  line(c,"#877662",.18,-4.92,-19.28,-4.39,-19.25,-4.14,-19.47);
  line(c,"#796950",.16,3.67,-18.93,3.92,-19.12);
  bolt(c,-7.58,-30.27,p,.27);bolt(c,-7.82,-21.58,p,.31);bolt(c,8.22,-21.86,p,.25);
  dome(c,.76,-25.28,8.24,5.86,"#fff9e7");
  dome(c,.76,-25.5,8.21,5.74,"#564d47");
  const glass=c.createLinearGradient(0,-30.8,.88,-20.22);
  glass.addColorStop(0,"#242629");glass.addColorStop(.45,"#0a1016");
  glass.addColorStop(.75,"#101317");glass.addColorStop(1,"#302e2b");
  dome(c,.76,-25.49,7.92,5.41,glass);
  c.save();c.clip();
  // A curved studio reflection follows the top bevel without crossing the eyes.
  c.beginPath();c.moveTo(-7.1,-25);c.bezierCurveTo(-6.4,-29.2,-3.6,-30,4.81,-29.66);
  c.quadraticCurveTo(4.29,-30.47,2.46,-31.17);
  c.lineTo(-7.1,-31.3);c.closePath();c.fillStyle="#fffaf03d";c.fill();
  c.beginPath();c.moveTo(-4.91,-29.6);c.quadraticCurveTo(-3.5,-30.31,-1.25,-30.36);
  c.strokeStyle="#fffeee74";c.lineWidth=.19;c.stroke();
  c.beginPath();c.moveTo(-4.7,-21.56);c.quadraticCurveTo(.72,-20.03,5.8,-21.41);
  c.strokeStyle="#fff2d626";c.lineWidth=.31;c.stroke();
  line(c,"#fffaf040",.21,7.74,-25.9,7.69,-24.31,7.45,-23.23);
  const pointing=gesture?.kind==="point"?gesture.strength:0;
  c.translate(.83*pointing,-.42*pointing);
  const blink=mood==="sleep"||Math.sin(t*.027+1.8)>.996;
  const worried=k.life==="doomed"||mood==="worried",happy=mood==="happy";
  const focused=!happy&&(mood==="focused"||tugging&&!k.grounded);
  for(const side of [-1,1]){
    const x=.78+side*3.16,y=-24.83-(happy?.22:0);
    const tall=mood==="curious"&&side>0;
    const h=worried||tall?4.42:focused?3.22:3.98;
    // Two translucent bands give the emitters a soft halo without blur passes.
    if(blink)line(c,p.eye,.6,x-.98,y,x+.98,y);
    else{
      const halo=c.createRadialGradient(x,y,0,x,y,3.4);
      halo.addColorStop(0,"#72eaffac");halo.addColorStop(1,"#00cfff00");
      oval(c,x,y,3.4,3.4,halo);
      round(c,x-1.12,y-h/2-.17,2.24,h+.34,1.12,"#50d8ff");
      round(c,x-.89,y-h/2,1.78,h,.89,p.eye);
      line(c,"#efffff",.26,x-.35,y-.71,x-.35,y+.48);
    }
    const tilt=side*(worried?.57:focused?-.55:0);
    const brow=-27.76-(happy?.24:tall?.57:0);
    c.beginPath();c.moveTo(x-1.31,brow-tilt);c.quadraticCurveTo(x,brow-(happy?1.63:1.08),x+1.32,brow+tilt);
    c.strokeStyle="#16dfff35";c.lineWidth=1.01;c.stroke();c.strokeStyle=p.eye;c.lineWidth=.49;c.stroke();
  }
  c.restore();
  // Concentric ear bearings, polished face and a dark recess for the blue puck.
  oval(c,-9.65,-25.51,2.45,4.18,p.metal);
  oval(c,-9.83,-25.56,2.14,3.86,pearl);
  oval(c,-10.06,-25.52,1.69,3.21,"#374248");
  oval(c,-10.18,-25.58,1.41,2.86,"#317ca4");
  const puck=c.createLinearGradient(-10.84,-28.1,-9.73,-23.43);
  puck.addColorStop(0,"#caeaff");puck.addColorStop(.45,p.accent);puck.addColorStop(1,"#226386");
  oval(c,-10.39,-25.74,1.18,2.37,puck);
  oval(c,-10.76,-26.51,.39,.8,"#ccf4ff");
  const age=gesture?.kind==="spring"?gesture.age:0;
  const wobble=age?Math.sin(age*.39)*Math.exp(-age/18):0;
  const tip=-3.05+Math.sin(t*.06)*.59-k.vel.x*k.facing*.002+8*wobble;
  const top=-37.01-(style?5:0)-(age?12*Math.abs(Math.sin(age*.19))*Math.exp(-age/20):0);
  line(c,"#3c4244",1.18,-3.2,-32.66,tip,top);
  line(c,"#dfe3dd",.38,-3.4,-33.17,tip-.18,top);
  round(c,-4.11,-33.67,1.97,.92,.27,p.metal);
  hat(c,p,style);
  const blue=c.createRadialGradient(tip-.6,top-.77,.04,tip,top,1.59);
  blue.addColorStop(0,"#d9f8ff");blue.addColorStop(.32,"#84e2ff");
  blue.addColorStop(.77,"#3197cc");blue.addColorStop(1,"#245569");
  oval(c,tip,top,1.62,1.62,blue);oval(c,tip-.56,top-.73,.4,.33,"#fff");
}

function head(c: Canvas, p: Palette, circuit: boolean, t: number, k: KnitBitState, tugging: boolean, mood: RobotMood, idle: number, gesture: PartnerPose, style:string) {
  c.save(); c.translate(.45, Math.sin(t * .045) * .15);
  c.rotate(idle * (circuit ? -.055 : .035));
  if(gesture?.kind==="point"){
    // Tilt about the collar, keeping the neck attached.
    c.translate(0,-19);c.rotate(gesture.angle*.26*gesture.strength);c.translate(0,19);
  }
  if(!circuit)knit(c, p, -4.5, -20.8, 9, 3.4, 1.3);
  if(mood==="sleep"){
    c.translate(0,-19);c.rotate(.14);c.translate(0,20);
    for(let i=0;i<2;i++){
      const x=-13+3*i,y=-31-5*i;
      line(c,"#283f4e",1.9,x,y,x+3,y,x,y+3,x+3,y+3);
      line(c,"#dafffd",.9,x,y,x+3,y,x,y+3,x+3,y+3);
    }
  }
  if(circuit){circuitDome(c,p,t,k,tugging,mood,gesture,style);c.restore();return;}
  // Ceramic / brushed-metal dome, dark gasket, then the curved visor.
  round(c, -9.7, -32.7, 19.4, 14.5, 5.4, enamel(c, p, -9, -33, 18, 16), p.metal);
  line(c,"#fffaf0",.75,-5.6,-31.8,-3,-31.9,-1,-31.9);
  line(c,p.metal,.65,-5,-18.6,5,-18.6);
  line(c, p.edge, .5, -5.6, -32, -5.2, -29.7, -6.1, -28.4);
  line(c, p.edge, .4, 5, -32, 4.6, -30, 6.2, -28.5);
  round(c, -.9, -32.6, 3.3, 2, .5, p.mid, p.edge);
  round(c, -.15, -32.2, 1.8, .75, .25, p.metal);
  round(c, -7.1, -29.4, 15.5, 9.7, 3.7, "#504940", p.shell);
  const glass = c.createLinearGradient(-6, -29, 6, -20);
  glass.addColorStop(0, "#504b4d"); glass.addColorStop(.42, "#242b31"); glass.addColorStop(1, "#161b20");
  round(c, -6.6, -28.9, 14.5, 8.7, 3.2, glass);
  c.save(); c.clip();
  c.fillStyle = "#ffffff13"; c.beginPath(); c.moveTo(-6, -29); c.lineTo(4, -29); c.lineTo(-3, -20); c.lineTo(-6, -20); c.fill();
  line(c, "#ffffff24", .45, -4.3, -28.3, 3.2, -28.3); c.restore();
  const blink = Math.sin(t * .027) > .996;
  const worried = k.life === "doomed" || mood === "worried", effort = tugging && !k.grounded || mood === "focused";
  if(gesture?.kind==="point")c.translate(1.2*gesture.strength,-.65*gesture.strength);
  for (const x of [-2.5, 3.65]) {
    if (blink) line(c, p.eye, .75, x - 1, -24, x + 1, -24);
    else if(mood==="happy"&&!worried){
      c.strokeStyle=p.eye;c.lineWidth=1;c.beginPath();c.arc(x,-23.5,1.35,Math.PI,Math.PI*2);c.stroke();
    } else {
      oval(c, x, -24, 1.45, worried ? 2.1 : 1.9, "#f9bd6836");
      oval(c, x, -24, 1.05, effort ? 1.2 : mood==="curious"&&x>0?2.1:1.65, p.eye);
      oval(c, x - .18, -24.5, .3, .55, "#fff9e58a");
    }
    c.strokeStyle = p.eye; c.lineWidth = .65; c.beginPath();
    const tilt = (worried ? -.6 : effort ? .4 : 0) * (x < 0 ? -1 : 1);
    c.moveTo(x - 1, -26.6 + tilt); c.quadraticCurveTo(x, -27.5, x + 1.05, -26.6 - tilt); c.stroke();
  }
  if(gesture?.kind==="point")c.translate(-1.2*gesture.strength,.65*gesture.strength);
  // Earpieces retain their own metal rings and colored hubs.
  oval(c, -9.5, -25.7, 2.35, 4.2, p.metal);
  oval(c, -9.8, -25.8, 1.95, 3.7, enamel(c, p, -12, -29, 4, 7));
  oval(c, -10.1, -25.9, 1.35, 2.65, p.metal);
  oval(c, -10.15, -25.95, .94, 1.96, p.accent);
  oval(c, -10.35, -26.3, .35, .65, "#cad8bb");
  oval(c, 9.3, -25, 1.05, 2.9, p.metal); line(c, p.accent, .75, 9.7, -26.5, 9.7, -23.7);
  for (const [x, y] of [[-7.8, -21.6], [7.8, -21.5], [-7.7, -29.4]]) bolt(c, x, y, p, .4);
  line(c, p.edge, .3, 3.4, -31.5, 3.7, -31.1, 4.2, -31.4);
  line(c, p.edge, .3, -4, -19.4, -3.3, -19.2, -2.9, -19.5);
  {
    const sway = Math.sin(t * .08) * .6 - k.vel.x * k.facing * .004;
    for (const [endX, endY] of [[-3.8, -36.4], [-.7, -37.2], [2.7, -35.6]]) {
      c.strokeStyle = p.shade; c.lineWidth = 1.6; c.beginPath(); c.moveTo(.6, -32.4);
      c.bezierCurveTo(.7 + sway, -34.3, endX + sway + 1, endY - 1.5, endX + sway, endY); c.stroke();
      c.strokeStyle = p.yarn; c.lineWidth = 1.15; c.stroke();
      line(c, p.knit, .35, endX + sway, endY, endX + sway + .25, endY + .75);
    }
  }
  c.restore();
}

/** Articulated, foot-anchored art; physics retains the shared 14×18 bodies. */
export function drawRobot(c: Canvas, k: KnitBitState, t: number, landing = 0, large = 1, yarn: YarnPose = null, flashes = true, mood: RobotMood = "neutral", idle = 0, gesture:PartnerPose=null, outfit:Outfit=PLAIN) {
  const circuit = k.id === "circuit", p = suit(circuit,outfit), a = pose(k, t, landing, large, yarn);
  c.save(); c.translate(a.x, a.y); c.scale(a.scale * k.facing, a.scale);
  if (k.life === "unraveling") c.globalAlpha *= Math.max(.12, Math.min(1,k.unravelTicks / 24));
  if (k.life === "doomed" && flashes) c.globalAlpha *= .6 + .4 * Math.sin(t * .5) ** 2;
  c.lineCap = "round"; c.lineJoin = "round";
  if (k.grounded) {
    oval(c,0,1.3,10,1.8,"#17212b36");
    oval(c,0,.7,7.2,1.2,"#1e21305c");
  }
  c.rotate(a.lean); c.scale(a.sx, a.sy); c.translate(0, a.bob);
  backpack(c, p, circuit);
  const farHand = { x: -9.1 + a.walk * 1.5, y: k.grounded ? -11 - a.walk * 2 : -18 };
  // Rare idle habits live entirely in the drawing: Circuit checks his antenna;
  // Stitch adjusts the backpack strap. Neither changes collision or input.
  if(idle>0&&!yarn){farHand.x+=idle*(circuit?4:3);farHand.y-=idle*(circuit?15:6);}
  if(gesture?.kind==="spring"){
    const kick=Math.exp(-gesture.age/22);
    farHand.x-=kick*6;farHand.y-=kick*(9+8*Math.sin(gesture.age*.42));
    if(!yarn){a.hand.x+=kick*5;a.hand.y-=kick*(9-8*Math.sin(gesture.age*.42));}
  }else if(gesture?.kind==="reach"&&!yarn){
    const {side,up,strength}=gesture;
    const hand=side>0?a.hand:farHand;
    hand.x+=(side*(up>0?13.6:15.2)-hand.x)*strength;
    hand.y+=(-17-up-hand.y)*strength;
  }else if(gesture?.kind==="point"&&!yarn){
    const {angle,strength}=gesture;
    a.hand.x+=(9+Math.cos(angle)*10-a.hand.x)*strength;
    a.hand.y+=(-18+Math.sin(angle)*10-a.hand.y)*strength;
  }
  arm(c, p, -5.9, -18, farHand, true, false);
  leg(c, p, -1, a.walk, !k.grounded); leg(c, p, 1, a.walk, !k.grounded);
  chest(c, p, circuit);
  // Waist-mounted spool, with the free tail or feed line to the gripping hand.
  c.strokeStyle = p.yarn; c.lineWidth = 1.15; c.beginPath(); c.moveTo(7, -9);
  if (yarn) c.quadraticCurveTo(a.hand.x + 1.5, -8, a.hand.x, a.hand.y);
  else c.bezierCurveTo(11, -8, 7 + Math.sin(t * .12) * 2, -1.5, 12 - a.walk, -3.4);
  c.stroke();
  round(c, 4.8, -12.1, 5.5, 5.6, 1.4, p.yarn, p.shade);
  for (let xx = 5.6; xx < 9.6; xx += .9) line(c, p.knit, .4, xx, -11.6, xx + .35, -7.2);
  for (const xx of [4.8, 9.2]) {
    oval(c, xx, -9.4, 1.3, 3.2, p.edge); oval(c, xx - .15, -9.6, .95, 2.7, p.shell);
  }
  oval(c, 9.45, -9.5, .7, 1.6, p.accent); bolt(c, 9.5, -9.5, p, .35);
  if(!circuit)scarf(c,p,outfit.pattern);
  head(c, p, circuit, t, k, !!yarn, gesture?.kind==="point"?"curious":mood, idle, gesture,outfit.hat);
  arm(c, p, 6, -18, a.hand, false, !!yarn);
  c.restore();
}
