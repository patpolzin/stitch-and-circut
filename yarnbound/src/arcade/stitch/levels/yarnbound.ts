import { COURSE_GRIDS } from "./yarnbound-grids";
import type { LevelDef } from "../sim/world/level";
import { CLASSIC, DEFAULT_SLIDERS } from "../sim/core/config";

export const ADVENTURE_MOVEMENT = { ...CLASSIC, runMax: 168, runAccelGround: 1450,
  runAccelAir: 720, groundFriction: 1750, coyoteMs: 135, bufferMs: 140,
  yarnMaxLenTiles: 10, yarnFlySpeed: 800, latchCooldownMs: 180,
  saveWindowMs: 950, reelRate: 96, wallGraceMs: 67, groundSnapPx: 3, apexControlMult: 1 };
export const ADVENTURE_SLIDERS = { ...DEFAULT_SLIDERS, coyoteMs: 135,
  bufferMs: 140, autoLatchRadiusPx: 12, wallJump: true,
  saveAggression: "medium" as const, cameraLeash: "wide" as const };

export interface Course {
  level: LevelDef;
  subtitle: string;
  theme: "meadow" | "copper" | "night";
  par: number;
  number: string;
  /** Start of the Wave 3 chapter, in tiles; useful to authoring tools. */
  chapter?:number;
}

/** Hand-authored routes. No randomly generated jump geometry. World units are
 * 16 px; an ordinary full running jump spans about six tiles. Every required
 * gap is <= 3 tiles; pins and springs lead to optional mastery routes. */
function course(index: number, name: string, theme: Course["theme"],
  subtitle: string, par: number, build: (b: CourseObjects) => void): Course {
  const grid = COURSE_GRIDS[index];
  const chapter = grid[0].length - 64;
  const b = new CourseObjects();
  build(b);
  expand(b,index,chapter);
  const level: LevelDef = { id: `yarnbound-${index + 1}`, name, yarnbound: true,
    catchZone: index === 0 ? {x:32*16,y:20*16,w:2*16,h:2*16} : undefined,
    sentries: index === 2 ? [79 * 16 + 8] : [],
    discoveries:b.discoveries,bridges:b.bridges,
    grid, spools: b.spools, springs: b.springs,
    platforms:b.platforms,cycles:b.cycles,cameraZones:b.cameraZones,signs: b.signs, requiredCircuit: b.gate ? "a" : undefined };
  return { level, theme, subtitle, par:par+6, number: `0${index + 1}`,chapter };
}

/** Geometry and cell markers live in LDtk. These objects use world coordinates. */
class CourseObjects {
  discoveries:NonNullable<LevelDef["discoveries"]>=[]; bridges:NonNullable<LevelDef["bridges"]>=[];
  platforms:NonNullable<LevelDef["platforms"]>=[]; cycles:NonNullable<LevelDef["cycles"]>=[]; cameraZones:NonNullable<LevelDef["cameraZones"]>=[];
  spools: {x: number; y: number}[] = [];
  springs: {x: number; y: number}[] = []; signs: Record<number, string> = {}; gate = false;
  spool(x: number, y: number) { this.spools.push({x:x*16+8,y:y*16+8}); }
  spring(x: number, y=20) { this.springs.push({x:x*16+8,y:y*16}); }
  sign(x: number, text: string) {this.signs[x]=text;}
  terminals(x: number) { this.cameraZones.push({id:"together-finale",area:{x:(x-5)*16,y:14*16,w:14*16,h:7*16},focus:{x:(x+3)*16,y:18*16},weight:.5});this.gate=true; }
}

/** The practice and encounter rooms remain independent of the campaign. */
class Builder extends CourseObjects {
  grid: string[][];
  constructor(public width: number) {
    super();
    this.grid = Array.from({length: 25}, (_, y) => Array(width).fill(y >= 20 ? "#" : "."));
  }
  put(x: number, y: number, s: string) { this.grid[y][x] = s; }
  bar(x: number, y: number, n: number, s = "-") { for(let i = x; i < x+n; i++) this.put(i, y, s); }
  hill(x: number, n: number, rise: number) { for(let y=20-rise; y<20; y++) this.bar(x,y,n,"#"); }
  gap(x: number, n: number, recovery = false) {
    for(let y=20; y<24; y++) this.bar(x,y,n,y===23?"^":".");
    this.pin(x+n+1, 14);
    // A visible arc teaches when to leave the floor, not a floating coin wall.
    for(let i=-1;i<=n;i++)this.put(x+i,i<0||i===n?18:17,"o");
    if(recovery){this.bar(x,22,n,"#");this.bar(x,23,n,"#");}
  }
  coins(x: number, y: number, n: number) { this.bar(x,y,n,"o"); }
  pin(x: number, y: number) { this.put(x,y,"P"); }
}

/** Six authored second acts. Lower routes always rejoin the upper pockets;
 * the weave is permanent, so neither friend becomes a disposable doorstop. */
function expand(b:CourseObjects,index:number,x:number){
  const floor=index===3?8:index===5?6:14, shift=index===3?12:index===5?18:0;
  const shelf=x+9+shift,room=x+23+shift,exit=room+13;
  const names=["The Buttonwood Burrow","The Brassleaf Nest","The Weaver’s Workshop","The Lantern Attic","The Friendship Nook","The Tapestry Archive"];
  const chapters=["Rolling Ribbon Garden","The Ring Orchestra","The Bobbin Elevator","Lanterns to the Sky","The Friendship Weave","The Final Braid"];
  b.sign(x,`${chapters[index]}. Follow the high stitches, or take the gentle path below.`);
  b.sign(shelf,"Two matching pads weave a lasting bridge. Circuit will answer your pad.");
  b.bridges.push({id:"friendship-weave",circuit:"b",x:(shelf+8)*16,y:floor*16,width:6*16});
  b.discoveries.push({id:"pocket",name:names[index],kind:"room",area:{x:(room+1)*16,y:(floor-4)*16,w:8*16,h:4*16},clue:{x:room*16,y:(floor-2)*16}});
  b.discoveries.push({id:"secret-exit",name:"Hidden ribbon exit",kind:"exit",requires:"pocket",area:{x:exit*16,y:(floor-2)*16,w:20,h:32},clue:{x:exit*16+8,y:(floor-1)*16}});
  b.sign(room,"A loose pink-and-blue stitch marks a secret. Walk through the soft curtain.");
  // These setpieces are optional; the route below remains a clear landing.
  if(index===1){b.platforms.push({id:"ring-orchestra",from:{x:(x+34)*16,y:17*16},to:{x:(x+41)*16,y:15*16},width:64,period:360,dwell:48,kind:"suspended"});}
  if(index===2){b.platforms.push({id:"bobbin-elevator",from:{x:(x+1)*16,y:19*16},to:{x:(x+1)*16,y:13*16},width:48,period:360,dwell:54,kind:"lift"});}
  if(index===3){b.cycles.push({id:"sky-streamer",kind:"wind",area:{x:(x+42)*16,y:7*16,w:48,h:9*16},period:360,warning:60,active:100,force:80});}
  if(index===4){b.spring(x+38);}
  if(index===5){b.platforms.push({id:"final-braid",from:{x:(x+46)*16,y:17*16},to:{x:(x+52)*16,y:14*16},width:48,period:360,dwell:48,kind:"shuttle"});}
  b.cameraZones.push({id:"secret-pocket",area:{x:room*16,y:(floor-5)*16,w:15*16,h:6*16},focus:{x:(room+7)*16,y:(floor-2)*16},weight:.35});
}

export const COURSES: Course[] = [
  course(0,"Buttonwood Meadow","meadow","Hold Jump for height. Tap Yarn at a lit ring.",22,b=>{
    b.sign(5,"Collect buttons as you run. Tap Jump for a hop. Hold for height.");
    b.spool(26,13);
    b.sign(28,"Missed a hop? I’ve got the other end!");
    b.spool(57,9);
    b.sign(46,"Tap Yarn at a lit ring. Hold to climb. Let go to swing free.");
    b.sign(62,"The buddy line catches falls. Try the upper path together.");
    b.sign(80,"Looms save progress. Gold spools reward exploring the high paths.");
    b.spring(88); b.spool(93,12);
    b.sign(89,"Spring spools launch you! Lean toward the next platform.");
    b.sign(106,"Jump on the scissor bug. Its top is the safe side.");
  }),
  course(1,"Brassleaf Canopy","meadow","Find your rhythm among the rings.",24,b=>{
    b.sign(5,"The high road is for swinging. The low road is for exploring.");
    b.spool(33,9);
    b.spring(66);
    b.spool(73,12);
    b.sign(92,"Two threads, one team. Circuit can catch you while you swing.");
    b.spool(108,12);
    b.platforms.push({id:"canopy-sling",from:{x:113*16,y:18*16},to:{x:120*16,y:17*16},width:48,period:300,dwell:36,kind:"suspended"});
    b.sign(113,"The hanging stitch carries you. Jump from it to keep its momentum.");
  }),
  course(2,"The Spoolworks","copper","Spring, swing, and keep the thread.",24,b=>{
    b.sign(5,"The workshop belts carry your momentum. Ride them into a jump.");
    b.spring(22);
    b.spool(28,12);
    b.platforms.push({id:"workshop-lift",from:{x:48*16,y:19*16},to:{x:48*16,y:15*16},width:48,period:300,dwell:42,kind:"lift"});
    b.sign(46,"Hop onto the brass lift. It waits at each end for your friend.");
    b.cameraZones.push({id:"lift-room",area:{x:45*16,y:10*16,w:15*16,h:11*16},focus:{x:53*16,y:16*16},weight:.45});
    b.spool(66,12);
    b.sign(84,"The press shows ! before it closes. Wait for the open circle, then cross.");
    b.sign(76,"Brass sentries ring ! before a short charge. Hop on top, or wait for their rest.");
    b.cycles.push({id:"thread-press",kind:"press",area:{x:88*16,y:17*16,w:32,h:48},period:270,warning:42,active:36});
    b.spool(108,10);
    b.spring(124);
  }),
  course(3,"Lantern Threadway","night","Chase the glow through the evening market.",26,b=>{
    b.sign(5,"Moths nibble taut yarn. Time your swing, then let it fly.");
    b.spool(31,12);
    b.spring(59); b.spool(76,10);
    b.cycles.push({id:"lantern-breeze",kind:"wind",area:{x:80*16,y:10*16,w:64,h:160},period:300,warning:48,active:96,force:110});
    b.sign(79,"Streamers point with the breeze. Lean into it, or ride it farther.");
    b.spool(123,10);
  }),
  course(4,"Two of a Kind","copper","A circuit only two friends can close.",30,b=>{
    b.sign(5,"Stay together. The final copper pads need both of you.");
    b.spool(26,12);
    b.cycles.push({id:"copper-lane",kind:"current",area:{x:54*16,y:20*16-8,w:48,h:8},period:240,warning:42,active:42});
    b.sign(51,"The copper lane warns before it sparks. Hop over it or wait for ○.");
    b.spring(62); b.spool(69,12);
    b.spool(119,11);
    b.terminals(140);
    b.sign(137,"Stand on a copper pad. Circuit will take the other one.");
  }),
  course(5,"The Grand Tapestry","night","Everything you have learned, woven together.",32,b=>{
    b.sign(5,"One last adventure. Make every thread count.");
    b.spring(33);
    b.spool(39,12);
    b.platforms.push({id:"tapestry-shuttle",from:{x:64*16,y:18*16},to:{x:69*16,y:18*16},width:48,period:240,dwell:30,kind:"shuttle"});
    b.spool(92,10);
    b.spring(124);
    b.spool(131,12); b.terminals(156);
    b.sign(152,"Close the circuit together. The tapestry is almost home.");
  }),
];

/** Safe, repeatable practice. No needles, enemies, score submission or unlocks. */
export const PLAYGROUND:Course=(()=>{
  const b=new Builder(88);
  b.put(4,19,"S");b.put(2,19,"Z");b.put(43,19,"L");b.put(83,19,"L");
  b.coins(11,19,4);b.bar(15,17,6);b.bar(22,14,6);b.pin(26,9);
  b.spool(25,12);b.gap(32,3,true);b.pin(34,12);
  b.sign(5,"A safe place to experiment. Walk through buttons; short and long JUMPs feel different.");
  b.sign(21,"YARN grabs a ring. Hold to climb; JUMP to sling. Your buddy line works automatically.");
  b.sign(32,"Try catching each other over this soft dip. Nothing sharp below.");
  b.put(48,19,"b");b.put(52,19,"B");
  b.bridges.push({id:"practice-weave",circuit:"b",x:54*16,y:18*16,width:64});
  b.sign(47,"Stand on one copper pad. Circuit takes the other; the woven path stays open.");
  b.platforms.push({id:"practice-lift",from:{x:62*16,y:19*16},to:{x:62*16,y:14*16},width:48,period:360,dwell:54,kind:"lift"});
  b.bar(66,14,6);b.spool(69,12);b.spring(75);b.spool(78,13);
  b.sign(61,"Ride the lift together. Miss a landing? The floor is always there.");
  return {level:{id:"yarnbound-playground",name:"The Sewing Circle",yarnbound:true,practice:true,grid:b.grid.map(r=>r.join("")),spools:b.spools,springs:b.springs,platforms:b.platforms,bridges:b.bridges,signs:b.signs},theme:"meadow",subtitle:"Practice, play, and find your rhythm together.",par:0,number:"✿"};
})();

/** Optional encounter room. It never gates the six-course adventure. */
export const MENDING_ROOM: Course = (() => {
  const b = new Builder(66);
  b.put(4,19,"S"); b.put(2,19,"Z"); b.put(35,19,"L"); b.put(61,19,"L");
  for (const x of [12,17,22]) b.put(x,19,"c");
  b.bar(9,15,18); b.coins(10,14,8); // A clear bypass and a safe jump-off for chains.
  b.bar(6,17,5); b.pin(29,11); b.put(30,13,"m");
  b.coins(32,19,3);
  b.sign(5,"The Mending Room is optional. Take the upper stitches, or bounce across scissor bugs for a chain.");
  b.sign(20,"The brass sentry shows !, charges, then rests. Its top is always stompable.");
  b.sign(28,"Moths show ! before snipping yarn. Release or swing away during the warning.");
  b.sign(36,"Two handles loosen the Tanglekeeper. Take one; Circuit takes the other. Hold YARN, then JUMP on its open shell. Three knots to mend.");
  const encounter = { id: "tanglekeeper" as const, pos: { x: 736, y: 320 },
    pads: [{ x: 648, y: 311 }, { x: 824, y: 311 }] as [{x:number;y:number},{x:number;y:number}],
    sweep: { x: 680, y: 312, w: 112, h: 8 } };
  return { level: { id:"yarnbound-mending-room", name:"The Mending Room", yarnbound:true,
    grid:b.grid.map(r=>r.join("")), signs:b.signs, sentries:[22*16+8], encounter,
    cameraZones:[{id:"tanglekeeper",area:{x:610,y:240,w:256,h:96},focus:{x:736,y:286},weight:.45}] },
    theme:"copper", number:"✦", par:0, subtitle:"An optional duet with the Tanglekeeper." };
})();

export function medalFor(timeMs: number, retries: number, spools: number, par: number): number {
  // Each goal earns a stitch independently; collecting never requires a speed run.
  return 1 + Number(spools === 3) + Number(timeMs <= par * 1000 && retries === 0);
}
