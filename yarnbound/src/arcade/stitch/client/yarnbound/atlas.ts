import type { Course } from "../../levels/yarnbound";

type Canvas = CanvasRenderingContext2D;
type Theme = Course["theme"];
const CELL = 32, DENSITY = 4;
const slots = { button:0, contrast:1, pin:2, edge:3, spring:4, spool:5 } as const;
type Sprite = keyof typeof slots;

/** Six padded cells at 4×, 384 KiB per visited terrain. Brightness,
 * targeting marks and motion stay live above the static stitches. */
export class TerrainAtlas {
  private sheet = document.createElement("canvas");
  constructor(top:string,stitch:string) {
    const size = CELL * DENSITY;
    this.sheet.width = size * Object.keys(slots).length;
    this.sheet.height = size;
    const c = this.sheet.getContext("2d")!;
    const cell = (key:Sprite)=>c.setTransform(DENSITY,0,0,DENSITY,(slots[key]+.5)*size,size/2);
    const circle = (x:number,y:number,r:number,color:string,width=0)=>{
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      if(width){ c.strokeStyle=color;c.lineWidth=width;c.stroke(); }
      else { c.fillStyle=color;c.fill(); }
    };
    const panel = (x:number,y:number,w:number,h:number,r:number,color:string,edge?:string)=>{
      c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
      if(edge){c.lineWidth=1;c.strokeStyle=edge;c.stroke();}
    };
    for(const key of ["button","contrast"] as const){
      cell(key);
      circle(0,0,4.8,"#9f653850");circle(0,-1,4.4,"#ffcd67");
      if(key==="contrast")circle(0,-1,5,"#3d2a10",1.2);
      circle(0,-1,3.3,"#fff0b1",.75);
      for(const x of [-1.2,1.2])for(const y of [-1.2,1.2])circle(x,y-1,.55,"#a06834");
    }
    cell("pin");
    circle(0,0,5,"#956132",3);circle(-.4,-.5,4.7,"#ffda83",1.5);
    cell("edge");
    panel(-8,-.7,16.2,5.5,1.5,top);c.beginPath();
    for(let x=-8;x<8;x+=4){c.moveTo(x,.5);c.quadraticCurveTo(x+2,4.2,x+4,.5);}
    c.lineWidth=1.05;c.strokeStyle=stitch;c.stroke();
    cell("spring");
    panel(-10,-3,20,4,1,"#78624a");c.beginPath();c.moveTo(-5,-3);
    for(let i=0;i<4;i++)c.lineTo(i%2?5:-5,-4-i*1.6);
    c.strokeStyle="#ebbf75";c.lineWidth=1.7;c.stroke();
    panel(-10,-12,20,5,2,"#e89860","#704a3a");
    c.strokeStyle="#ffe3ae";c.beginPath();c.moveTo(-3,-9);c.lineTo(0,-11);c.lineTo(3,-9);c.stroke();
    cell("spool");
    panel(-5,-6,10,12,2,"#e8a14e","#fff0bc");c.beginPath();
    for(let y=-4;y<6;y+=2){c.moveTo(-4,y);c.lineTo(4,y-1);}
    c.lineWidth=.7;c.strokeStyle="#ffe3aa";c.stroke();
    panel(-8,-8,16,3,1,"#f5d89c");panel(-8,5,16,3,1,"#f5d89c");
  }

  draw(c:Canvas,key:Sprite,x:number,y:number) {
    const size=CELL*DENSITY;
    c.drawImage(this.sheet,slots[key]*size,0,size,size,x-CELL/2,y-CELL/2,CELL,CELL);
  }
}

const cache = new Map<Theme,TerrainAtlas>();
export function atlasFor(theme:Theme,palette:{top:string;stitch:string}){
  let atlas=cache.get(theme);
  if(!atlas){
    atlas=new TerrainAtlas(palette.top,palette.stitch);
    cache.set(theme,atlas);
  }
  return atlas;
}
