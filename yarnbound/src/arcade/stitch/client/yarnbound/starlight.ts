import {Application,Sprite,Texture} from "pixi.js";
import type {StitchSim} from "../../sim/sim";
import type {AdventureRenderer} from "./render";
import type {Course} from "../../levels/yarnbound";

/** Optional additive pass. One generated light texture and a bounded sprite
 * pool, no simulation writes. A lost context leaves the game playable. */
export async function starlight(view:AdventureRenderer){
  const canvas=document.createElement("canvas");
  const app=new Application();
  await app.init({canvas,preference:"webgl",backgroundAlpha:0,autoStart:false,
    sharedTicker:false,antialias:false,autoDensity:false,resolution:1,eventMode:"none"});
  canvas.setAttribute("aria-hidden","true");
  canvas.className="yb-lights";
  canvas.hidden=true;
  view.canvas.after(canvas);
  const tile=document.createElement("canvas");
  tile.width=tile.height=48;
  const c=tile.getContext("2d")!;
  const g=c.createRadialGradient(24,24,0,24,24,24);
  g.addColorStop(0,"#fff");g.addColorStop(.13,"#fff8b5cc");g.addColorStop(.38,"#ffd2844d");g.addColorStop(1,"#ffad5700");
  c.fillStyle=g;c.fillRect(0,0,48,48);
  c.fillStyle="#ffffdf";c.beginPath();c.moveTo(24,10);
  for(const [x,y] of [[26,22],[34,24],[26,26],[24,38],[22,26],[14,24],[22,22]])c.lineTo(x,y);
  c.fill();
  const light=Texture.from(tile);
  const pool=Array.from({length:28},()=>{
    const star=new Sprite(light);star.anchor.set(.5);star.blendMode="add";
    app.stage.addChild(star);return star;
  });
  // Compile the sprite pipeline before the first requested play frame.
  app.render();
  let previous=-1;
  return {
    draw(sim:StitchSim,theme:Course["theme"],enabled:boolean){
      if(canvas.hidden===enabled)canvas.hidden=!enabled;
      if(!enabled||previous===sim.tick)return;
      previous=sim.tick;
      const {width:w,height:h,left,top}=view.canvas.getBoundingClientRect();
      if(app.screen.width!==w||app.screen.height!==h)app.renderer.resize(w,h);
      const tick=sim.tick;
      for(let i=0;i<24;i++){
        const star=pool[i],a=tick*.018+i*1.3;
        star.x=((i*.618+1+tick*.00025)%1)*w+12*Math.sin(a*.55);
        star.y=(.16+.52*((i*.373)%1))*h+15*Math.cos(a*.35);
        star.alpha=(.55+.45*Math.sin(a))*(theme==="night"?.84:.42);
        star.scale.set(.16+.08*(i%4));
      }
      for(let i=0;i<4;i++){
        const strand=sim.strands[i<2?"stitch":"circuit"],star=pool[24+i];
        star.visible=strand.phase==="latched"&&strand.points.length>1;
        if(!star.visible)continue;
        const pos=view.toClient(strand.points[Math.floor(((tick/50+i*.5)%1)*strand.points.length)]);
        star.position.set(pos.x-left,pos.y-top);
        star.scale.set(.38+strand.tension*.4);
      }
      app.render();
    },
    dispose(){canvas.remove();app.destroy(false,{children:true});light.destroy(true);}
  };
}
