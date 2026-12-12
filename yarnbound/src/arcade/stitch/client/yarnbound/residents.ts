import type {Progress} from "./progress";
import {BOSSES,BOSS_STORIES} from "../../levels/bosses";
import {visitorColumns} from "./village";

/** The Circle is a safe backdrop. Its residents have no collision body. */
type Canvas = CanvasRenderingContext2D;
const ink = "#483744", cream = "#fff1c6";

function oval(c:Canvas, x:number, y:number, w:number, h:number, color:string, edge=false) {
  c.beginPath();
  c.ellipse(x,y,w,h,0,0,Math.PI*2);
  c.fillStyle=color;
  c.fill();
  if(edge){ c.strokeStyle=ink; c.lineWidth=1; c.stroke(); }
}

function seam(c:Canvas,color:string,width:number,...path:number[]) {
  c.strokeStyle=color; c.lineWidth=width;
  c.beginPath(); c.moveTo(path[0],path[1]);
  for(let i=2;i<path.length;i+=2)c.lineTo(path[i],path[i+1]);
  c.stroke();
}

function face(c:Canvas,y:number,blink:boolean) {
  for(const side of [-1,1]){
    oval(c,side*6,y+2,1.7,.95,"#d76760");
    oval(c,side*3.6,y,1.2,blink?.36:1.9,ink);
    if(!blink)oval(c,side*3.6-.25,y-.7,.46,.5,"#fff");
  }
  seam(c,ink,.9,-1.6,y+2,0,y+3,1.6,y+2);
}

function pip(c:Canvas,beat:number,blink:boolean) {
  // A round felt tailor, wearing a button beret and a tape measure.
  oval(c,0,-15,12,13,"#b94e5a",true);
  oval(c,0,-12,8,9,"#4c6874",true);
  c.setLineDash([1,2]);seam(c,cream,.8,-5,-16,-5,-8,5,-8,5,-16);c.setLineDash([]);
  seam(c,"#f8c252",3,-8,-19,-10,-11,-9,-4);
  seam(c,ink,.6,-10,-14,-8,-14);seam(c,ink,.6,-10,-9,-8,-9);
  oval(c,-11,-12,2.8,3,cream,true);
  oval(c,12,-15+beat*2,3,3.4,cream,true);
  oval(c,0,-24,11,10,"#ffd5a3",true);
  face(c,-24,blink);
  c.save();c.translate(-1,-33);c.rotate(-.18+beat*.085);
  oval(c,0,0,13,6.5,"#a83350",true);
  oval(c,0,-2,13,6.5,"#e36c6b",true);
  oval(c,0,-2,10,4.5,"#b84460");
  for(const x of [-3,3])for(const y of [-3.5,-.5])oval(c,x,y,1.3,1,ink);
  seam(c,cream,1.3,-3,-3.5,3,-.5);seam(c,cream,1.3,-3,-.5,3,-3.5);
  c.restore();
}

function nettle(c:Canvas,beat:number,blink:boolean) {
  // Folded leaves make an envelope-shaped coat and a pointed cap.
  c.beginPath(); c.moveTo(0,-30);c.quadraticCurveTo(-6,-25,-14,-5);
  c.quadraticCurveTo(-2,-2,13,-5); c.closePath();
  c.fillStyle="#28675c";c.fill();c.strokeStyle=ink;c.lineWidth=1;c.stroke();
  seam(c,"#ad733d",2,-8,-20,8,-8);
  c.save();c.translate(6,-11+beat);c.rotate(.17);
  c.fillStyle=cream;c.fillRect(-7,-4,14,9);
  c.strokeStyle=ink;c.lineWidth=1;c.strokeRect(-7,-4,14,9);
  seam(c,"#ab765c",.8,-7,-4,0,1,7,-4);oval(c,0,1,1.6,1.6,"#c3454e");c.restore();
  oval(c,-11,-14,2.7,3,"#fac78d",true);
  oval(c,0,-26,10,9,"#ffdd9d",true);
  face(c,-26,blink);
  c.save();c.translate(0,-31);c.rotate(beat*.09);
  c.beginPath();c.moveTo(-14,3);c.quadraticCurveTo(-8,-13,12,-17);
  c.quadraticCurveTo(10,-12,14,0);c.quadraticCurveTo(2,-4,-14,3);
  c.fillStyle="#74993f";c.fill();c.strokeStyle=ink;c.lineWidth=1;c.stroke();
  seam(c,"#e1e893",1.3,-11,1,0,-7,10,-15);
  seam(c,"#d5e692",1,-1,-7,0,-12);seam(c,"#d5e692",1,4,-10,10,-7);
  c.restore();
}

function luma(c:Canvas,beat:number,blink:boolean) {
  // Bell-shaped lantern, with a floating wick and a fringe of knotted tassels.
  c.translate(0,-2+beat*1.7);
  for(const side of [-1,1]){
    oval(c,side*12,-16,5,8,"#ddbddd",true);
    oval(c,side*12,-16,2,5,"#fff1db");
  }
  oval(c,0,-18,13,14,"#72567e",true);
  oval(c,0,-18,10,11,"#ffd263",true);
  oval(c,0,-18,8,9,cream);
  face(c,-19,blink);
  seam(c,ink,3,-10,-8,10,-8);
  for(let n=-2;n<=2;n++){
    seam(c,"#795577",1,n*4,-8,n*4+beat,-4);
    oval(c,n*4+beat,-4,1.5,1.6,"#ec9850",true);
  }
  oval(c,0,-34,4,6,"#d09252",true);oval(c,0,-34,2,3.7,"#fff3bf");
  oval(c,0,-29,10,3,"#765578",true);
  seam(c,"#f2c174",1.3,-7,-29,7,-29);
  oval(c,0,-40,2,3+beat*.7,"#ffbd43");
  oval(c,0,-40,1,2,"#fff9bf");
}

const residents = [
  {name:"Pip",col:9,draw:pip},
  {name:"Nettle",col:39,draw:nettle},
  {name:"Luma",col:71,draw:luma},
] as const;

function visitor(c:Canvas,i:number,beat:number,blink:boolean){
  const colors=["#569757","#7667b3","#884565","#aa5b33","#9d678d","#357879"];
  const coat=colors[i-3];
  c.save();
  c.translate(0,(i===7?beat*2-2:beat*.7));
  if(i===7){
    for(const side of [-1,1]){
      oval(c,side*(11+beat*2),-17,6,10,"#ffdc81",true);
      oval(c,side*(11+beat*2),-15,3,5,"#ffefbe");
    }
  }
  oval(c,0,-11,10,10,coat,true);
  for(const side of [-1,1]){
    oval(c,side*5,-2,4,2,"#85583b",true);
    oval(c,side*10,-12+side*beat*1.6,3,3,"#ffd797",true);
  }
  oval(c,0,-9,2,2,"#ffcc61");
  oval(c,0,-22,11,10,i===7?"#fff1ad":"#ffda9c",true);
  face(c,-21,blink);
  switch(i){
    case 3:
      c.beginPath();c.moveTo(-12,-27);c.quadraticCurveTo(-6,-40,11,-36);c.quadraticCurveTo(8,-26,-12,-27);
      c.fillStyle=coat;c.fill();c.lineWidth=1;c.strokeStyle=ink;c.stroke();
      seam(c,"#dceb92",.8,-10,-27,5,-34);break;
    case 4:
      c.fillStyle=coat;c.beginPath();c.moveTo(-11,-27);c.lineTo(0,-40);c.lineTo(11,-27);c.fill();
      oval(c,0,-32,2,2,"#ffffcb");break;
    case 5:
      for(let j=-2;j<=2;j++){
        const x=j*4.5,y=-30+(j%2)*2;
        oval(c,x,y,4,4,coat,true);oval(c,x-.6,y-.8,1.6,1.5,"#f09bc8");
      }
      break;
    case 6:
      c.fillStyle="#e2a742";c.fillRect(-6,-37,12,9);
      for(let y=-36;y<-28;y+=2)seam(c,"#ae613a",.8,-6,y,6,y);
      for(const y of [-37,-28])seam(c,ink,2.6,-9,y,9,y);
      break;
    case 7:
      for(const side of [-1,1]){
        seam(c,ink,1,side*4,-31,side*6,-37,side*10,-38);
        oval(c,side*10,-38,2,2,"#fdca5e");
      }
      break;
    case 8:
      c.fillStyle=coat;c.beginPath();c.roundRect(-8,-38,16,11,2);c.fill();
      for(let x=-6;x<8;x+=3)oval(c,x,-31,.8,.8,cream);break;
  }
  c.restore();
}

function cottage(c:Canvas,col:number,paint:string){
  c.save();c.globalAlpha=.78;c.translate((col+.5)*16,320);
  c.fillStyle="#efd7a6";c.beginPath();c.roundRect(-26,-39,52,39,4);c.fill();
  c.fillStyle=paint;c.beginPath();c.moveTo(-31,-36);c.quadraticCurveTo(0,-75,31,-36);
  c.quadraticCurveTo(0,-27,-31,-36);c.fill();
  c.setLineDash([2,2]);seam(c,cream,1,-27,-36,27,-36);c.setLineDash([]);
  c.fillStyle="#9b553c";c.beginPath();c.roundRect(-7,-22,14,22,6);c.fill();
  for(const side of [-1,1]){
    const x=17*side;
    oval(c,x,-21,6,6,"#976042");oval(c,x,-21,5,5,"#ffdc61");
    seam(c,"#975732",1,x-5,-21,x+5,-21);
    seam(c,"#975732",1,x,-26,x,-16);
  }
  c.restore();
}

export function drawResidents(c:Canvas,left:number,right:number,tick:number,reduced:boolean,p?:Progress) {
  if(p){
    for(const i of p.village.homes){
      const x=[7,37,69][i];if(x>=left-3&&x<=right+3)cottage(c,x,["#c54e65","#267c5e","#6e568a"][i]);
    }
  }
  for(let i=0;i<visitorColumns.length;i++){
    const col=visitorColumns[i];
    if(col<left-2||col>right+2)continue;
    if(i>=3&&(!p||(i===3&&p.village.seasons.length===0)||
      (i===4&&p.weave.patches.length<3&&!p.finds.some(k=>k.startsWith("mastery-")))||
      (i>=5&&!(i===5&&p.tanglekeeper)&&!p.bosses.includes(BOSSES[i-5].level.id))))continue;
    const name=i<3?residents[i].name:i===3?"Fern":i===4?"Wisp":BOSS_STORIES[i-5].name.replace(/^The /,"");
    c.save();c.translate(col*16+8,320);c.lineCap="round";c.lineJoin="round";
    oval(c,0,0,14,2,"#35253950");
    if(i<2)for(const side of [-1,1])oval(c,side*5,-2.4,4,2.6,"#985b45",true);
    const beat=reduced?0:Math.sin(tick*.052+col),blink=!reduced&&(tick+col*3)%193<6;
    if(i<3)residents[i].draw(c,beat,blink);
    else visitor(c,i,beat,blink);
    c.restore();
    c.save();c.translate(col*16+8,260);
    c.font="bold 8px system-ui";c.textAlign="center";
    const width=c.measureText(name).width+11;
    c.beginPath();c.roundRect(-width/2,-7,width,13,6);
    c.fillStyle="#25483f";c.fill();c.strokeStyle=cream;c.lineWidth=.9;c.stroke();
    c.fillStyle=cream;c.fillText(name,0,2.4);c.restore();
  }
}
