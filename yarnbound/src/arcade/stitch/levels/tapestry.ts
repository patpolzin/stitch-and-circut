import { Rng } from "../../engine/rng";
import { TILE } from "../sim/core/constants";
import type { Vec2 } from "../sim/core/math";
import type { CycleDef, MovingPlatformDef } from "../sim/world/mechanisms";
import type { Spec } from "../sim/world/patterns";
import { endlessCourse } from "./endless";
import type { Course } from "./yarnbound";

type Place = [x:number,y:number];
type Span = [x:number,y:number,width:number];
type Ride = [x:number,y:number,toX:number,toY:number,width:number];
type Room = {
  name:string; hint:string; rings:Place[]; ledges:Span[]; prize:Place;
  /** Horizontal belts, springboard locations and optional two-person stitches. */
  belts?: [x:number,columns:number][];
  bounce?: Place[];
  weave?: [first:Place,second:Place,bridge:Span];
  rides?: Ride[];
  currents?: [x:number,y:number,width:number,force:number][];
  hollows?: [x:number,columns:number][];
  gap?:[x:number,columns:number];
};

// Each card is an authored, 36-column middle passage. The left book is about
// carrying momentum through a release. The right book is about exploration.
// All locations, including the preview illustration, use the same tile units.
export const ROOMS:Room[]=[
  {name:"Dandelion Loop",hint:"Brush the low ring, then fly over the daisies.",
    rings:[[8,13],[20,10],[30,12]],ledges:[[4,17,4],[14,14,5],[26,15,4]],
    prize:[17,12],hollows:[[10,3],[22,2]]},
  {name:"Brass Whistle",hint:"Let the belt build speed for the tall ring.",
    rings:[[11,12],[24,8]],ledges:[[12,16,4],[18,13,5],[28,16,5]],
    prize:[22,11],belts:[[3,6],[23,5]],bounce:[[15,16]]},
  {name:"Kite Parade",hint:"A tailwind lifts the middle crossing.",
    rings:[[7,12],[16,9],[26,8]],ledges:[[5,17,6],[22,12,5],[30,16,3]],
    prize:[25,10],currents:[[10,10,9,165]],rides:[[11,16,17,13,3]]},
  {name:"Skipping Stone",hint:"Bounce from the low stitches to the far pin.",
    rings:[[12,10],[28,9]],ledges:[[11,15,7],[24,13,6]],prize:[28,11],
    bounce:[[6,20],[17,15],[21,20]],hollows:[[9,2],[29,3]]},
  {name:"Zipline Orchard",hint:"The fruit hangs in a downhill arc.",
    rings:[[5,12],[13,8],[21,10],[29,12]],ledges:[[7,16,4],[13,12,4],[21,14,4],[29,16,5]],
    prize:[15,10],belts:[[4,5],[17,7]],gap:[26,2]},
  {name:"Lilypad Waltz",hint:"Land on a moving leaf, then cast again.",
    rings:[[6,11],[18,10],[30,11]],ledges:[[3,17,3],[15,14,6],[30,16,3]],
    prize:[18,12],rides:[[7,17,10,14,3],[24,13,26,17,3]],hollows:[[8,3],[24,3]]},
  {name:"Treetop Telegraph",hint:"Cross the three high wires in a row.",
    rings:[[9,11],[17,8],[25,7],[32,10]],ledges:[[5,17,3],[14,14,4],[27,11,5]],
    prize:[30,9],bounce:[[7,17]],belts:[[12,6]],gap:[21,2]},
  {name:"Gale Alley",hint:"Wind changes direction above the street.",
    rings:[[8,12],[17,10],[26,13]],ledges:[[3,17,4],[11,16,3],[20,13,5],[29,16,5]],
    prize:[23,11],currents:[[6,13,7,140],[17,10,7,-110]],belts:[[19,5]]},
  {name:"Copper Shuttle",hint:"Cast from the shuttle as it rises.",
    rings:[[6,12],[21,7],[31,11]],ledges:[[4,17,3],[24,12,5]],
    prize:[25,10],rides:[[9,18,16,12,4],[30,14,30,19,3]],gap:[13,3]},
  {name:"Whirligig",hint:"Take the second spring to the crest.",
    rings:[[9,11],[18,8],[29,8]],ledges:[[6,16,6],[14,13,5],[23,10,6],[30,15,3]],
    prize:[26,8],bounce:[[4,20],[16,13]],currents:[[18,6,8,95]],hollows:[[13,2],[21,3]]},
  {name:"Windmill Run",hint:"Swing against the breeze, then catch the belt.",
    rings:[[9,12],[18,11],[27,9]],ledges:[[4,17,4],[12,15,4],[21,13,6]],
    prize:[23,11],currents:[[9,12,8,-145]],belts:[[17,8]],rides:[[29,17,29,12,3]],gap:[12,2]},
  {name:"Ribbon Slalom",hint:"Hop the dips or sail above all three.",
    rings:[[6,13],[14,9],[23,8],[31,12]],ledges:[[9,17,5],[17,14,4],[25,11,4]],
    prize:[26,9],hollows:[[7,2],[27,2]],gap:[18,3],rides:[[20,18,24,15,3]]},

  {name:"Thimble Bazaar",hint:"Ride the lift to the stall above the street.",
    rings:[[12,11],[24,10]],ledges:[[5,17,6],[20,14,9],[30,17,4]],
    prize:[26,12],rides:[[14,19,14,13,4]]},
  {name:"Twin Sundials",hint:"Stand on a copper dot. Circuit builds the path.",
    rings:[[9,12],[27,8]],ledges:[[6,17,8],[23,13,7]],
    prize:[27,11],weave:[[8,16],[12,16],[14,16,8]],hollows:[[16,3]]},
  {name:"The Music Box",hint:"Each spring plays a higher note.",
    rings:[[15,9],[26,6]],ledges:[[8,16,6],[17,12,5],[25,9,6]],
    prize:[27,7],bounce:[[5,20],[11,16],[20,12]],belts:[[25,5]]},
  {name:"Secret Stair",hint:"Climb past the spool and double back for it.",
    rings:[[22,11],[11,7]],ledges:[[26,17,6],[19,14,5],[12,11,6],[6,8,5]],
    prize:[8,6],rides:[[30,18,30,13,3]],hollows:[[11,2]]},
  {name:"Darning Dock",hint:"Stand by the dock while Circuit joins you.",
    rings:[[15,12],[30,10]],ledges:[[21,14,6],[29,16,4]],
    prize:[23,12],weave:[[7,19],[12,19],[13,17,7]],rides:[[27,18,27,14,3]]},
  {name:"Clockwork Pantry",hint:"Two lifts reach the top shelf.",
    rings:[[12,11],[24,5]],ledges:[[10,14,5],[23,10,8]],
    prize:[26,8],rides:[[5,19,5,14,4],[17,15,17,9,4]],currents:[[18,6,6,80]]},
  {name:"Paper Airship",hint:"Ride across the sky and drop onto the deck.",
    rings:[[7,12],[24,7]],ledges:[[4,17,5],[24,13,7]],
    prize:[25,11],rides:[[10,16,18,11,4]],currents:[[16,9,8,120]],hollows:[[10,3],[18,2]]},
  {name:"Grandmother’s Attic",hint:"Light the pads upstairs to open the attic.",
    rings:[[10,10],[25,6]],ledges:[[3,17,4],[8,14,8],[24,11,8]],
    prize:[27,9],weave:[[10,13],[14,13],[16,14,8]],bounce:[[12,20]]},
  {name:"Honeypot Hollow",hint:"The last high shelf leads back to the honey.",
    rings:[[9,11],[18,6],[28,10]],ledges:[[4,17,5],[14,10,6],[23,13,5],[29,17,5]],
    prize:[16,8],bounce:[[25,13]],hollows:[[10,3],[21,3]]},
  {name:"Cuckoo House",hint:"Take the first lift to the clock face.",
    rings:[[14,7],[28,10]],ledges:[[10,12,5],[24,12,7]],
    prize:[29,10],rides:[[6,19,6,12,3]],weave:[[11,11],[14,11],[15,12,9]],gap:[20,2]},
  {name:"Post Office",hint:"Carry the mail across two hanging baskets.",
    rings:[[6,12],[17,8],[28,6]],ledges:[[3,17,3],[15,13,3],[27,10,6]],
    prize:[30,8],rides:[[7,17,11,14,3],[19,13,23,10,3]],gap:[10,3]},
  {name:"Sapphire Grotto",hint:"Stand together above the blue ravine.",
    rings:[[10,9],[22,7],[32,9]],ledges:[[4,17,4],[10,14,6],[26,12,6]],
    prize:[29,10],weave:[[11,13],[15,13],[16,14,9]],rides:[[21,18,21,15,3]],gap:[18,2]}
];

export const WEEKLY = [
  {name:"Kite Festival",hint:"Tailwinds sweep the high road."},
  {name:"Button Bloom",hint:"Extra button trails bloom on the floor."},
  {name:"Spring Fair",hint:"A spring garden opens the high road."},
  {name:"Lantern Night",hint:"Moonlit rings shine above every stretch."}
];

export function weekOf(date:Date){
  // Monday, midnight UTC. Zero is reserved for the ordinary run.
  return Math.floor((date.getTime()-Date.UTC(1970,0,5))/604800000)+1;
}

export function roomIndex(s:Spec){
  const n=s.leg-1-Math.floor((s.leg-1)/4);
  const hand=new Rng("rooms:"+s.seed+":"+s.week+":"+Math.floor(n/12)+":"+s.fork)
    .shuffle(Array.from({length:12},(_,i)=>s.fork*12+i));
  return hand[n%12];
}
export const chamber=(s:Spec)=>ROOMS[roomIndex(s)];
export const floorLeg=(leg:number)=>leg-Math.floor(leg/4);

const WIDTH=36;
export function tapestryCourse(s:Spec):Course{
  // Use the same verified entrance and exit on both branches. The center,
  // including its moving mechanisms and high road, changes completely.
  const base=endlessCourse(s.seed,floorLeg(s.leg));
  const l=base.level,card=chamber(s);
  const cut=l.grid[19].indexOf("L")+1,tail=base.chapter!;
  const delta=(cut+WIDTH-tail)*TILE;
  const shift=<T extends Vec2>(p:T):T=>({...p,x:p.x>=tail*TILE?p.x+delta:p.x});
  const strip=Array.from({length:l.grid.length},(_,y)=>Array<string>(WIDTH).fill(y>=20?"#":"."));
  const roomX=(x:number)=>(cut+x)*TILE;
  const center=([x,y]:Place)=>({x:roomX(x)+TILE/2,y:y*TILE+TILE/2});
  const fill=(x:number,y:number,len:number,c:string)=>strip[y].fill(c,x,x+len);
  const bridges=l.bridges!.map(shift);
  const platforms:MovingPlatformDef[]=l.platforms!.map(p=>({...p,from:shift(p.from),to:shift(p.to)}));
  const cycles:CycleDef[]=l.cycles!.map(c=>({...c,area:shift(c.area)}));
  const springs=l.springs!.map(shift);
  const week=s.week?WEEKLY[s.week%WEEKLY.length]:undefined;
  const stage=Math.min(6,Math.floor(s.leg/4));
  for(const [x,y,w] of card.ledges){
    fill(x,y,w,"-");
    fill(x+1,y-1,Math.max(1,w-2),"o");
  }
  for(const [x,w] of card.belts??[])fill(x,20,w,">");
  for(const [x,w] of card.hollows??[])for(let row=20;row<22;row++)fill(x,row,w,".");
  if(card.gap){
    const [x,w]=card.gap;
    for(let row=20;row<=23;row++)fill(x,row,w,row===23?"^":".");
    for(let i=-1;i<=w;i++)strip[i===-1||i===w?18:17][x+i]="o";
  }
  for(const [x,y] of card.bounce??[])springs.push({x:roomX(x)+8,y:y*TILE});
  for(const [i,[x,y,tx,ty,w]] of (card.rides??[]).entries()){
    platforms.push({id:"tp-lift-"+i,kind:x===tx?"lift":"suspended",
      from:{x:roomX(x),y:y*TILE},to:{x:roomX(tx),y:ty*TILE},
      width:w*TILE,dwell:48,period:360-12*stage});
  }
  for(const [i,[x,y,w,force]] of (card.currents??[]).entries()){
    cycles.push({id:"tp-stream-"+i,kind:"wind",area:{x:roomX(x),y:y*TILE,w:w*TILE,h:4*TILE},
      period:270-10*stage,warning:44,active:84,force});
  }
  if(card.weave){
    const [[a,b],[c,d],[x,y,w]]=card.weave;
    strip[b][a]="a";strip[d][c]="A";
    bridges.push({id:"tp-bridge",circuit:"a",x:roomX(x),y:y*TILE,width:w*TILE});
  }
  if(week===WEEKLY[0])cycles.push({id:"tp-kites",kind:"wind",
    area:{x:roomX(3),y:9*TILE,w:29*TILE,h:7*TILE},period:320,warning:48,active:165,force:110});
  if(week===WEEKLY[1])for(let x=2;x<WIDTH-2;x+=2)if(strip[19][x]==="."&&strip[20][x]==="#")strip[19][x]="o";
  if(week===WEEKLY[2])springs.push({x:roomX(2)+8,y:20*TILE});
  if(week===WEEKLY[3])for(const x of [4,20,33])if(strip[9][x]===".")strip[9][x]="P";
  for(const [x,y] of card.rings)strip[y][x]="P";
  const [prizeX,prizeY]=card.prize;
  if(strip[prizeY][prizeX]==="o")strip[prizeY][prizeX]=".";
  const cameraZones=l.cameraZones!.map(z=>({...z,area:shift(z.area),focus:shift(z.focus)}));
  cameraZones.push({id:"tp-prize",area:{x:roomX(prizeX-5),y:(prizeY-3)*TILE,w:10*TILE,h:6*TILE},
    focus:center(card.prize),weight:.25});
  const [,end,start]=l.id.split("-");
  return {theme:week===WEEKLY[3]?"night":base.theme,number:week===WEEKLY[3]?"04":"0"+start,
    par:base.par+4,subtitle:card.hint,chapter:cut+WIDTH,
    level:{...l,id:`tapestry-${end}-${start}-${roomIndex(s)}-${s.leg}`,name:card.name,
      grid:l.grid.map((row,y)=>row.slice(0,cut)+strip[y].join("")+row.slice(tail)),
      spools:[l.spools![0],center(card.prize),shift(l.spools![2])],bridges,springs,platforms,cycles,cameraZones,
      discoveries:l.discoveries!.map(d=>({...d,area:shift(d.area),clue:shift(d.clue)})),
      signs:{[cut]:card.hint,[cut+WIDTH]:"Two copper pads weave a path to the secret room."}
    }};
}
