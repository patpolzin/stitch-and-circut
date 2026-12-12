type Canvas = CanvasRenderingContext2D;
type Theme = string;
const CELL = 32, DENSITY = 4;
const slots = { button:0, contrast:1, pin:2, edge:3, spring:4, spool:5, bud:6, sparkle:7 } as const;
type Sprite = keyof typeof slots;

/** Eight padded cells at 4×, 512 KiB per visited terrain. Brightness,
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
      circle(0,.5,5.3,key==="contrast"?"#231827":"#a85324");
      circle(0,-.1,5,"#ed942a");circle(0,-.8,4.8,"#ffe89a");
      circle(0,-.4,3.9,"#dc8627");circle(0,-.1,3.5,"#ffc651");
      if(key==="contrast")circle(0,-.3,5.4,"#3d2a10",1.3);
      for(const x of [-1.35,1.35])for(const y of [-1.25,1.25]){
        circle(x,y+.36,.86,"#fff1a2");circle(x,y,.8,"#8b491b");
      }
      c.beginPath();c.arc(0,-.5,4.4,3.6,5);c.strokeStyle="#fffcd4";c.lineWidth=1.25;c.stroke();
    }
    cell("pin");
    circle(0,0,6,"#513636",4.2);circle(0,.2,5.9,"#ed9247",2.8);
    circle(0,-.4,5.85,"#ffdd82",1.7);
    c.beginPath();c.arc(0,-.35,6,3.28,4.45);c.strokeStyle="#fffedf";c.lineWidth=1.8;c.stroke();
    for(let i=0;i<4;i++){circle(5.95,0,.72,"#9c613a");c.rotate(Math.PI/2);}
    cell("edge");
    panel(-8,-.3,16.2,6.7,1.6,"#1a142f65");
    panel(-8,-.7,16.2,5.5,1.5,top);c.beginPath();
    c.moveTo(-8,.2);c.lineTo(8,.2);c.strokeStyle="#fffacd99";c.lineWidth=1;c.stroke();
    c.beginPath();
    for(let x=-8;x<8;x+=4){c.moveTo(x,.5);c.quadraticCurveTo(x+2,4.2,x+4,.5);}
    c.lineWidth=1.05;c.strokeStyle=stitch;c.stroke();
    cell("spring");
    panel(-10,-3,20,4,1,"#78624a");c.beginPath();c.moveTo(-5,-3);
    for(let i=0;i<4;i++)c.lineTo(i%2?5:-5,-4-i*1.6);
    c.strokeStyle="#ebbf75";c.lineWidth=1.7;c.stroke();
    panel(-10,-12,20,5,2,"#e89860","#704a3a");
    c.strokeStyle="#ffe3ae";c.beginPath();c.moveTo(-3,-9);c.lineTo(0,-11);c.lineTo(3,-9);c.stroke();
    cell("spool");
    panel(-6,-6,12,12,2,"#ffbe2a","#8f4527");
    for(let y=-4;y<6;y+=2){
      c.beginPath();c.moveTo(-5,y);c.lineTo(5,y-1);
      c.lineWidth=1.1;c.strokeStyle="#be5923";c.stroke();
      c.beginPath();c.moveTo(-3,y+.8);c.lineTo(3,y+.2);
      c.lineWidth=.75;c.strokeStyle="#fff093";c.stroke();
    }
    for(const y of [-9,5]){
      panel(-8,y,16,4,1.6,"#df8c32","#793c24");
      panel(-7,y+.4,14,1.8,1.1,"#fff0a2");
    }
    cell("bud");
    for(const [x,y,angle] of [[0,-2,-1],[4,-3,.7],[-1,-3,-.45]]){
      c.beginPath();c.ellipse(x,y,1.8,3.6,angle,0,Math.PI*2);
      c.fillStyle=top;c.fill();c.strokeStyle=stitch;c.lineWidth=.6;c.stroke();
    }
    cell("sparkle");
    c.beginPath();c.moveTo(0,-4);c.quadraticCurveTo(.55,-.4,3.3,0);
    c.quadraticCurveTo(.5,.4,0,4);c.quadraticCurveTo(-.5,.4,-3.3,0);
    c.quadraticCurveTo(-.55,-.4,0,-4);c.fillStyle="#fffde6";c.fill();
    c.strokeStyle="#f7b53d";c.lineWidth=.4;c.stroke();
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
