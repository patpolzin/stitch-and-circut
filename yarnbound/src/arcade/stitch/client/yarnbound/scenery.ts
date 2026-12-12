import type { Course } from "../../levels/yarnbound";

type Canvas = CanvasRenderingContext2D;
type Ink = string|CanvasGradient;
const W=640,SKY=960,H=320,TAU=Math.PI*2;
const skyWash:Record<string,string>={
  "01":"#ffdc9514","02":"#7bb5a442","03":"#eb945333","04":"#13225dda",
  "05":"#f28d9948","06":"#341965dc","✿":"#ffd19e25","✦":"#a5395148"
};
function layer(width=W){
  const sheet=document.createElement("canvas");
  sheet.width=width*2;sheet.height=H*2;
  const c=sheet.getContext("2d")!;
  c.scale(2,2);c.lineCap="round";c.lineJoin="round";
  return c;
}
function dot(c:Canvas,x:number,y:number,r:number,ink:Ink,ry=r){
  c.beginPath();c.ellipse(x,y,r,ry,0,0,TAU);c.fillStyle=ink;c.fill();
}
function line(c:Canvas,ink:string,width:number,stitch=0){
  c.strokeStyle=ink;c.lineWidth=width;if(stitch)c.setLineDash([stitch,stitch*.72]);c.stroke();if(stitch)c.setLineDash([]);
}
function glow(c:Canvas,x:number,y:number,r:number){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,"#ffda7ebd");g.addColorStop(.46,"#ffb65b4c");g.addColorStop(1,"#ff894400");
  dot(c,x,y,r,g);
}
function balloon(c:Canvas,x:number,y:number,scale:number,blue=false){
  c.save();c.translate(x,y);c.scale(scale,scale);
  const ink=blue?"#4e9290":"#cb6254",dark=blue?"#305864":"#903f42";
  c.beginPath();c.moveTo(-9,13);c.lineTo(-3,29);c.lineTo(3,29);c.lineTo(9,13);line(c,"#8e684e",1);
  c.beginPath();c.roundRect(-4.6,27,9.2,6,1.6);c.fillStyle="#996748";c.fill();
  c.beginPath();c.moveTo(-4,29);c.lineTo(4,29);line(c,"#f2bf76",1.4,1.6);
  for(const [w,color] of [[21,ink],[15,"#fff0bf"],[7,ink]] as const){
    c.beginPath();c.moveTo(0,-24);c.bezierCurveTo(w*1.4,-24,w*1.4,5,3.5,21);
    c.lineTo(-3.5,21);c.bezierCurveTo(-w*1.4,5,-w*1.4,-24,0,-24);
    c.fillStyle=color;c.fill();line(c,dark,.65);
    line(c,"#ffeaa3",.46,1.5);
  }
  const g=c.createLinearGradient(-19,-16,12,16);
  g.addColorStop(0,"#fff5c566");g.addColorStop(.53,"#ffefa900");g.addColorStop(1,"#79264150");
  c.beginPath();c.moveTo(0,-24);c.bezierCurveTo(29,-24,29,5,3.5,21);
  c.lineTo(-3.5,21);c.bezierCurveTo(-29,5,-29,-24,0,-24);c.fillStyle=g;c.fill();
  c.beginPath();c.moveTo(-21,-3);
  for(let i=-21;i<21;i+=10.5)c.quadraticCurveTo(i+5,5,i+10.5,-3);
  line(c,dark,1.8);line(c,"#ffe492",1.1,1.6);
  c.fillStyle=dark;c.fillRect(-4,19,8,2.3);c.restore();
}
function garland(c:Canvas,x:number,y:number,w:number,lights:boolean){
  const sag=30;
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+w/2,y+2*sag,x+w,y);
  line(c,lights?"#141633":"#8c594ccc",1.5);line(c,"#ffe4a6",.6,3);
  for(let j=0;j<8;j++){
    const f=(j+.5)/8,b=4*f*(1-f);
    c.save();c.translate(x+f*w,y+sag*b);
    if(lights){
      const h=j%2?25:10;
      c.beginPath();c.moveTo(0,0);c.lineTo(0,h);line(c,"#151f46",1);
      c.translate(0,h);glow(c,0,0,31);
      dot(c,0,0,7.4,j%3?"#ffae58":"#f38d77",10);
      dot(c,0,0,4.4,"#ffe8a4",9.8);
      for(let y=-6;y<=6;y+=3){c.beginPath();c.moveTo(-6,y);c.quadraticCurveTo(0,y+2,6,y);line(c,"#d266436b",.75);}
      c.fillStyle="#843d46";c.fillRect(-4,-11,8,2);c.fillRect(-4,9,8,2);
      c.fillStyle="#f7965e";c.fillRect(-1.4,11,2.8,5);
    }else{
      c.rotate(Math.atan((1-2*f)*4*sag/w));
      c.beginPath();c.moveTo(-9,0);c.lineTo(7,0);c.lineTo(1,17);c.closePath();
      c.fillStyle=["#b64951","#528e82","#efa334","#aa7796"][j%4];c.fill();
      line(c,"#976848",.7);line(c,"#fff1be",.6,1.8);
      dot(c,-.3,5,2,"#ffedc7");
    }
    c.restore();
  }
}
function leaf(c:Canvas,x:number,y:number,angle:number,r:number,base:string){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(r/16,r/16);
  c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-15,-8,0,-26);c.quadraticCurveTo(15,-8,0,0);
  c.fillStyle=base;c.fill();line(c,"#17364240",1);
  c.beginPath();c.moveTo(0,0);c.lineTo(0,-24);
  for(let i=5;i<=15;i+=5){c.moveTo(-5,-i-4);c.lineTo(0,-i);c.lineTo(5,-i-4);}
  line(c,"#fff5bf92",.95);
  c.restore();
}
function flower(c:Canvas,x:number,y:number,size:number,petal:string){
  c.save();c.translate(x,y);c.scale(size/14,size/14);
  c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(14,37,4,103);line(c,"#3d735a",3.8);line(c,"#abc782",1.6);
  leaf(c,7,34,-.88,17,"#678d5a");leaf(c,8,46,1.17,20,"#5e9377");
  for(let i=0;i<8;i++){
    c.rotate(TAU/8);dot(c,0,-9,4,petal,7);line(c,"#b7765d66",.9);
    c.beginPath();c.moveTo(0,-6);c.lineTo(0,-14);line(c,"#fffcceab",.9,1.1);
  }
  dot(c,0,0,5.2,"#d5803d");dot(c,-.7,-.6,3.5,"#ffcb47");
  for(let i=0;i<4;i++)dot(c,Math.cos(i*TAU/4)*1.9,Math.sin(i*TAU/4)*1.9,.7,"#b86e3e");
  c.restore();
}
function wheel(c:Canvas,x:number,y:number,size:number){
  c.save();c.translate(x,y);c.scale(size/38,size/38);
  for(let i=0;i<16;i++){
    c.rotate(TAU/16);c.fillStyle="#85523c";c.fillRect(-4,-40,8,12);
    c.fillStyle="#d68c45";c.fillRect(-3,-39,6,9);
    if(!(i%2)){c.fillStyle="#8b4838";c.fillRect(-3,-32,6,31);}
  }
  c.beginPath();c.arc(0,0,29,0,TAU);line(c,"#784438",10);line(c,"#e49c55",7);line(c,"#ffe2a8",1,2);
  dot(c,0,0,10,"#723c3e");dot(c,0,0,7,"#ebae5a");dot(c,0,0,3,"#6a6050");
  c.restore();
}
function mill(c:Canvas,x:number,y:number,color:string){
  c.fillStyle="#754f46";c.fillRect(x-30,y,60,240);
  for(let i=0;i<20;i++){c.fillStyle=i%3?color:"#f2ce9d";c.fillRect(x-29,y+i*3.4,58,2.8);}
  for(const yy of [y-4,y+66]){
    c.beginPath();c.roundRect(x-40,yy,80,10,4);c.fillStyle="#815049";c.fill();line(c,"#6f4841",1.5);
    c.beginPath();c.moveTo(x-36,yy+3);c.lineTo(x+36,yy+3);line(c,"#f1bc72",1.8);
    for(let i=-32;i<38;i+=16)dot(c,x+i,yy+6,1.6,"#ffd897");
  }
  wheel(c,x+19,y+49,24);
}
function cottage(c:Canvas,x:number,y:number,color:string){
  c.save();c.translate(x,y);
  c.fillStyle="#ae7652";c.fillRect(15,-33,9,40);
  c.fillStyle="#f6d59c";c.fillRect(-30,0,60,110);
  c.beginPath();c.moveTo(-42,5);c.bezierCurveTo(-28,-45,22,-48,42,5);
  c.quadraticCurveTo(0,13,-42,5);c.fillStyle=color;c.fill();line(c,"#733a37",1.3);line(c,"#fff8c7",1.1,2.2);
  for(let i=-3;i<=3;i++)dot(c,i*9,4,4.5,"#ffe6c8");
  dot(c,0,-13,9,"#fff1b3");line(c,"#7d554b",2.6);
  c.beginPath();c.moveTo(-8,-13);c.lineTo(8,-13);c.moveTo(0,-21);c.lineTo(0,-5);line(c,"#87543a",1.6);
  c.beginPath();c.roundRect(-9,17,18,42,8);c.fillStyle="#835048";c.fill();dot(c,-5,30,1.5,"#f7cd73");
  for(const i of [-19,19]){dot(c,i,23,6,"#fff1a8");line(c,"#a47756",2);}
  c.restore();
}
/** A patchwork kite with a hand-darned tail and three little hair bows. */
function kite(c:Canvas,x:number,y:number){
  c.save();c.translate(x,y);c.rotate(.45);
  c.beginPath();c.moveTo(0,14);c.bezierCurveTo(-12,30,6,39,-24,52);
  line(c,"#9a6a52",1);
  for(const [u,v] of [[-3,23],[-6,34],[-14,46]]){
    c.beginPath();c.moveTo(u-4,v-2);c.lineTo(u+4,v+2);c.lineTo(u+4,v-2);c.lineTo(u-4,v+2);
    c.fillStyle="#ca6e67";c.fill();
  }
  c.beginPath();c.moveTo(0,-13);c.lineTo(11,-3);c.lineTo(0,15);c.lineTo(-11,-3);c.closePath();
  c.fillStyle="#4d918f";c.fill();line(c,"#7d6048",1.2);
  c.beginPath();c.moveTo(0,-13);c.lineTo(0,15);c.lineTo(-11,-3);c.lineTo(11,-3);c.closePath();
  c.fillStyle="#edb560";c.fill();line(c,"#fff1cd",.8,1.6);c.restore();
}
function shrubs(c:Canvas,night:boolean){
  // A handful of differently scaled mounds stitched into one undulating ridge.
  const base=night?"#261e47":"#608d64";
  c.beginPath();c.moveTo(0,220);c.bezierCurveTo(77,245,81,180,165,209);
  c.bezierCurveTo(255,245,252,180,314,205);c.bezierCurveTo(426,246,501,170,W,220);
  c.lineTo(W,320);c.lineTo(0,320);c.closePath();c.fillStyle=base;c.fill();
  line(c,night?"#a68997":"#c9d589",1.4,2);
  for(const [x,y,r] of [[31,235,22],[78,232,14],[104,220,23],[148,220,13],[167,212,9],[229,233,25],[296,228,26],[432,224,18],[529,220,25],[590,221,15]]){
    const ink=night?"#412e59":x%2?"#6f864e":"#53876e";
    dot(c,x,y,r*1.35,ink,r);
    for(let i=1;i<5;i++){
      const v=(i*.18-.48)*Math.PI;
      const bx=x+Math.sin(v)*r*.85,by=y-Math.cos(v)*r*.72;
      dot(c,bx,by,r*.48,ink,r*.58);
      c.beginPath();c.moveTo(bx-1.8,by);c.quadraticCurveTo(bx,by+4,bx+1.8,by);
      line(c,night?"#a08992":"#b4c67f",1.4);
      if(i%2)dot(c,bx+2,by-5,1.2,night?"#e59ca0":"#f0a786");
    }
  }
}
function sky(c:Canvas,id:string){
  c.fillStyle=skyWash[id]??"#fff6db20";c.fillRect(0,0,SKY,H);
  if(id==="04"||id==="06"){
    for(let i=0;i<240;i++){
      const x=(i*217)%SKY,y=5+Math.abs(Math.sin(i*159.25)*176);
      dot(c,x,y,i%8?.65:1.6,"#ffe9bbae");
    }
    glow(c,112,87,72);dot(c,112,87,23,"#fff1bc");line(c,"#e0b275",1.4,2);
    if(id==="04"){
      garland(c,0,22,320,true);garland(c,320,22,410,true);garland(c,730,22,230,true);
    }else{
      for(let i=0;i<4;i++){
        c.beginPath();c.moveTo(0,92+i*7);c.bezierCurveTo(260,20+i*7,520,184+i*7,SKY,92+i*7);
        line(c,["#ff9fb5","#f9d595","#7de3d6","#a694ff"][i]+"85",5);line(c,"#fff3c5",.75,2);
      }
      for(let i=0;i<15;i++){
        const x=21+i*61,y=52+(i*47)%81;
        c.beginPath();c.moveTo(x,0);c.lineTo(x,y);line(c,"#f6e2b080",.9,2);
        glow(c,x,y,17);c.beginPath();
        for(let a=0;a<10;a++){const r=a%2?4:10;c.lineTo(x+Math.sin(a*Math.PI/5)*r,y-Math.cos(a*Math.PI/5)*r);}
        c.closePath();c.fillStyle="#f8cf83";c.fill();line(c,"#fff9b9",1,2);
      }
    }
  }else if(id==="02"){
    for(let x=0;x<SKY;x+=40){
      const y=47+20*Math.cos(x*Math.PI/160);
      c.beginPath();c.moveTo(x+6,-1);c.quadraticCurveTo(x-9,35,x+14,y+22);line(c,"#5d7049",2);
      for(let i=0;i<3;i++)leaf(c,x+8,y+i*8,i%2?1.8:-1.5,11+i*2,["#ba823c","#e6a637","#688f69"][i]);
    }
  }else if(id==="✦"){
    for(let i=0;i<4;i++){
      c.beginPath();c.moveTo(0,70+i*4);
      for(let a=0;a<6;a++){
        const x=a*160,y=70+i*4;
        c.bezierCurveTo(x+170,y+86,x+62,y-71,x+58,y-24);
        c.bezierCurveTo(x+54,y+15,x+124,y+11,x+160,y);
      }
      line(c,["#794252","#be655e","#538583","#963e4b"][i],3.8);line(c,"#fff0b478",1.1,2);
    }
  }else if(id==="03"){
    for(const [x,y,r] of [[41,63,29],[112,83,27],[150,55,15],[273,50,34],[470,44,19],[516,31,14],[683,61,30],[883,45,27]]){
      c.beginPath();c.moveTo(x,0);c.lineTo(x,y+2);line(c,"#79564b",4);line(c,"#fbc685",1.6,3);wheel(c,x,y,r);
    }
  }else if(id==="05"){
    for(const x of [102,529]){
      c.save();c.translate(x===102?0:165,x===102?0:9);c.scale(x===102?1:.67,x===102?1:.67);
      c.beginPath();c.moveTo(x-34,91);c.quadraticCurveTo(x,163,x+34,113);
      line(c,"#975379",2.5);line(c,"#ffddac",1.2,3);
      balloon(c,x-34,70,.77);balloon(c,x+34,93,.77,true);c.restore();
    }
  }else{
    garland(c,0,5,211,false);garland(c,211,5,189,false);garland(c,400,5,281,false);garland(c,681,5,279,false);
    balloon(c,133,95,.65);kite(c,427,74);
    for(const [x,y,r] of [[263,103,3],[276,96,4],[290,101,2.8],[693,77,3],[701,81,2.4],[850,114,2.8],[859,108,3.3]]){
      c.beginPath();c.moveTo(x-r,y-r*.5);c.quadraticCurveTo(x,y-r*.7,x,y);
      c.quadraticCurveTo(x,y-r*.7,x+r,y-r*.4);line(c,"#684e49aa",.9);
    }
  }
}
function foreground(c:Canvas,id:string){
  const night=id==="04"||id==="06";
  if(id==="02"){
    for(const [x,size,sway] of [[29,22,14],[188,34,-19],[316,18,-25],[397,15,21],[534,36,24]]){
      c.beginPath();c.moveTo(x+6,280);c.bezierCurveTo(x+26,162,x-sway*2,149,x+2,0);
      line(c,"#704f40",size*.5);line(c,"#c38b52",size*.36);line(c,"#f7ca84",1.3,4);
      for(let i=0;i<10;i++)leaf(c,x-sway*.46,104-i*5,1.5-i*.33,size,["#89573d","#ad9448","#d89546","#739057"][i%4]);
    }
  }else if(id==="03"||id==="✦"){
    for(const [x,y,size] of [[59,170,.65],[244,143,.94],[331,180,.47],[521,171,.59]]){
      c.save();c.translate(x,y);c.scale(size,size);
      mill(c,0,0,id==="✦"?"#ab5476":"#408b85");c.restore();
    }
  }else if(id==="✿"||id==="04"||id==="05"){
    for(const [x,y,size] of [[45,192,.6],[145,177,.78],[295,192,.5],[344,179,.69],[509,194,.53],[590,182,.87]]){
      c.save();c.translate(x,y);c.scale(size,size);
      cottage(c,0,0,["#cf6854","#458d7c","#983f5f"][x%3]);c.restore();
    }
  }else if(id==="01"){
    for(const [x,y,r] of [[23,178,12],[37,198,7],[158,182,7],[282,165,11],[303,179,7],[315,190,6],[479,198,8],[549,178,11]])
      flower(c,x,y,r,x%2?"#fff4c6":"#e68467");
  }
  shrubs(c,night);
  const veil=c.createLinearGradient(0,80,0,267);
  veil.addColorStop(0,night?"#291e5300":"#ffebc600");
  veil.addColorStop(.61,night?"#291e5344":"#ffebc655");
  veil.addColorStop(1,night?"#291e53":"#ffebc6ec");
  c.fillStyle=veil;c.fillRect(0,80,W,240);
}

/** Two transparent scenery strips per active room. Drawing uses only cropped
 * blits. Camera parallax is independent of game collisions and latch hints. */
export class Scenery {
  private far=layer(SKY);
  private near=layer();
  private room="";
  prepare(id:string){
    if(id!==this.room){
      this.room=id;
      this.far.clearRect(0,0,SKY,H);this.near.clearRect(0,0,W,H);
      sky(this.far,id);foreground(this.near,id);
    }
  }
  draw(c:Canvas,id:string,w:number,h:number,travel:number){
    this.prepare(id);
    const ratio=h/H;
    const strip=(source:Canvas,speed:number,opacity:number)=>{
      c.globalAlpha=opacity;
      const width=source.canvas.width/2;
      let sx=((travel*speed/ratio)%width+width)%width;
      for(let x=0;x<w;){
        const n=Math.min(width-sx,(w-x)/ratio);
        c.drawImage(source.canvas,sx*2,0,n*2,H*2,x,0,n*ratio,h);
        x+=n*ratio;sx=0;
        if(w-x<.01)break;
      }
    };
    strip(this.far,.145,.91);
    strip(this.near,.31,.82);
    c.globalAlpha=1;
  }
}
