import {drawWonders} from "./wondersArt";
import {drawTeam} from "./teamArt";
import {drawMotion} from "./motionArt";
import {duet} from "../../sim/world/duets";
import { other, type BodyId } from "../../sim/types";
import type { StitchSim } from "../../sim/sim";
import { bodyCenter } from "../../sim/actor/knitbit";
import { helmetReady } from "../../sim/actor/boost";
import { Tile } from "../../sim/world/tiles";
import type { Vec2 } from "../../sim/core/math";
import type { Course } from "../../levels/yarnbound";
import type { SimEvent } from "../../sim/core/events";
import { drawRobot, yarnHand, yarnSpool, KNITBIT_COLORS, PLAIN, type YarnPose } from "./knitbit";
import { trailAt, type TracePoint } from "./progress";
import { frameZone } from "./camera";
import { drawAuthoring } from "./authoring";
import { defaultComfort } from "./comfort";
import { drawEncounter } from "./encounterDraw";
import { Personality } from "./personality";
import { braid, knittedSoil, drawStrand, slingCue, helmetCue } from "./textile";
import { atlasFor } from "./atlas";
import { Scenery } from "./scenery";
import { drawResidents } from "./residents";
export { drawRobot } from "./knitbit";

const PALETTES = {
  meadow: { sky:"#f8dfb7", top:"#92b365", soil:"#496b4d", deep:"#294b40", stitch:"#c6d98a", accent:"#f3b644", haze:"#f9e9c9" },
  copper: { sky:"#eed5ad", top:"#b98758", soil:"#76513f", deep:"#3c4849", stitch:"#edc291", accent:"#8be1c5", haze:"#edcda2" },
  night: { sky:"#262d4c", top:"#7776a7", soil:"#454c76", deep:"#292d49", stitch:"#b0a3cd", accent:"#ffc86b", haze:"#51445e" },
};
const landColors:Record<string,typeof PALETTES.meadow>={
  "02":{...PALETTES.meadow,top:"#bd914b",stitch:"#ffe199",soil:"#37645c"},
  "05":{...PALETTES.copper,top:"#b25c70",stitch:"#ffd3ad",soil:"#713e54"},
  "06":{...PALETTES.night,top:"#8677b0",stitch:"#f7d9ac",soil:"#503d72"},
  "✦":{...PALETTES.copper,top:"#b85f54",stitch:"#f8aa6b",soil:"#523b46"}
};
type Particle = {x:number;y:number;vx:number;vy:number;life:number;max:number;color:string;r:number};
function rr(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string) {
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.stroke();}
}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,fill:string){
  c.beginPath();c.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,Math.PI*2);c.fillStyle=fill;c.fill();
}

export class AdventureRenderer {
  village?:import("./progress").Progress;
  localSeat:BodyId="stitch";
  comfort=defaultComfort();
  outfit={...PLAIN};
  lowPower=false;
  private get particleLimit(){return this.lowPower?48:120;}
  authoring=false;
  readonly ctx:CanvasRenderingContext2D;
  private bg:HTMLImageElement;
  private particles:Particle[]=[];
  private land={stitch:0,circuit:0};
  private worldX=0; private worldY=0;
  private frameOnEntry=true;
  private marker:{x:number;y:number;width:number;height:number}|null=null;
  /** Test the last painted marker, even if the camera starts moving during a tap. */
  onPartnerMarker(point:Vec2):boolean {
    if(!this.marker)return false;
    const r=this.canvas.getBoundingClientRect();
    const {x,y,width,height}=this.marker;
    return Math.abs(point.x-r.left-x)<=width/2&&Math.abs(point.y-r.top-y)<=height/2;
  }
  private w=800;private h=450;private scale=2;private dpr=1;
  private lastTick=0; private texture:CanvasPattern|null=null;
  private particleSerial=0;
  private scenery=new Scenery();
  private textSize=10;
  private personality=new Personality();
  constructor(public canvas:HTMLCanvasElement, assetBase:string){
    const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw new Error("Canvas 2D is unavailable");this.ctx=ctx;
    this.bg=new Image();this.bg.src=assetBase+"world.webp";
    this.texture=knittedSoil(ctx);
  }
  // Pointer events use CSS pixels, independently of the canvas DPR.
  toClient(point:Vec2):Vec2 {
    const r=this.canvas.getBoundingClientRect();
    return {x:r.left+(point.x-this.worldX)*this.scale,y:r.top+(point.y-this.worldY)*this.scale};
  }
  toWorld(point:Vec2):Vec2 {
    const r=this.canvas.getBoundingClientRect();
    return {x:this.worldX+(point.x-r.left)/this.scale,y:this.worldY+(point.y-r.top)/this.scale};
  }
  prepare(course:Course){
    const scene=course.number;
    atlasFor(scene,landColors[scene]??PALETTES[course.theme]);
    this.scenery.prepare(scene);
  }
  resize(){
    const rect=this.canvas.getBoundingClientRect();
    if(this.w!==rect.width||this.h!==rect.height){this.frameOnEntry=true;this.marker=null;}
    this.w=Math.max(1,rect.width);this.h=Math.max(1,rect.height);
    this.dpr=Math.min(window.devicePixelRatio||1,2);
    const width=Math.round(this.w*this.dpr),height=Math.round(this.h*this.dpr);
    // Assigning even the current size clears the canvas and its drawing state.
    if(this.canvas.width!==width)this.canvas.width=width;
    if(this.canvas.height!==height)this.canvas.height=height;
    this.scale=Math.max(1.15,Math.min(3.8,this.h/236));
    if(this.w/this.scale<256)this.scale=this.w/256;
  }
  reset(sim:StitchSim){this.frameOnEntry=true;this.marker=null;this.worldX=Math.max(0,bodyCenter(sim.bodies[this.localSeat]).x-70);this.worldY=100;this.particles=[];this.lastTick=0;this.land={stitch:0,circuit:0};this.personality.reset();}
  effects(events:SimEvent[],sim:StitchSim,reduced:boolean){
    if(!events.length)return;
    this.personality.events(events,sim.snapshot());
    for(const e of events){
      if(e.type==="landed")this.land[e.body]=e.impact;
      if(reduced||!this.comfort.particles)continue;
      const at="at" in e?e.at:"body" in e?bodyCenter(sim.bodies[e.body]):bodyCenter(sim.bodies[this.localSeat]);
      if(["buttonTaken","spoolTaken","discovered","saved","buddyCaught","springBounced","stomped","loomTouched","finished","unraveled","popped","encounterHit"].includes(e.type)){
        const n=e.type==="finished"?65:e.type==="spoolTaken"?24:10;
        this.burst(at,n,e.type==="saved"?"#9bffcf":e.type==="unraveled"?"#efaa83":"#ffe2a2");
      }
      if(e.type==="jumped"&&e.sling)this.burst(at,10,"#fff1ab");
      if(e.type==="landed"&&e.impact>.6)this.burst({x:at.x,y:at.y+9},4,"#f5deb2");
    }
  }
  private burst(at:Vec2,n:number,color:string){
    if(this.lowPower)n=Math.ceil(n*.4);
    for(let i=0;i<n;i++){
      const a=(++this.particleSerial*2.399963),v=20+(i*13)%75;
      this.particles.push({x:at.x,y:at.y,vx:Math.cos(a)*v,vy:-20-Math.abs(Math.sin(a))*v,life:1,max:1,color,r:1+(i%3)*.5});
    }
    if(this.particles.length>this.particleLimit)this.particles.splice(0,this.particles.length-this.particleLimit);
  }
  draw(sim:StitchSim,course:Course,dt:number,target:Vec2|null,menu:boolean,reduced:boolean,trail?:TracePoint[],ghostLabel="Best"){
    // Endless numbers count legs. Their entrance identifies the art palette.
    const scene=/^endless-/.test(course.level.id)?"0"+course.level.id.split("-")[2]:course.number;
    const c=this.ctx,p=landColors[scene]??PALETTES[course.theme];
    c.setTransform(this.dpr,0,0,this.dpr,0,0);
    c.fillStyle=p.sky;c.fillRect(0,0,this.w,this.h);
    // Menus supply their own hero art and should never run the world painter.
    if(menu){
      this.marker=null;
      if(this.bg.complete&&this.bg.naturalWidth){
        const h=Math.max(this.h,this.w*this.bg.naturalHeight/this.bg.naturalWidth);
        c.drawImage(this.bg,0,(this.h-h)/2,h*this.bg.naturalWidth/this.bg.naturalHeight,h);
      }
      return;
    }
    this.textSize=this.canvas.closest(".large-text")?13:10;
    const s=sim.snapshot(),t=reduced?0:sim.tick;
    const atlas=atlasFor(scene,p);
    const seat=this.localSeat,friendSeat=other(seat),local=s.bodies[seat];
    const hero=bodyCenter(local),worldW=this.w/this.scale,worldH=this.h/this.scale;
    const look=this.comfort.cameraLead?Math.min(65,Math.max(-45,local.vel.x*.33)):0;
    let tx=Math.max(0,Math.min(sim.level.map.widthPx-worldW,hero.x-worldW*.38+look));
    if(s.buddy.connected){
      const friend=bodyCenter(s.bodies[friendSeat]),near=Math.min(hero.x,friend.x),far=Math.max(hero.x,friend.x);
      if(far-near<worldW-64)tx=Math.max(far-worldW+32,Math.min(near-32,tx));
      tx=Math.max(0,Math.min(sim.level.map.widthPx-worldW,tx));
    }
    // A trailing friend may use the edge indicator; the next landing must stay
    // visible even on a narrow phone. Never spend all look-ahead on the leash.
    if(local.vel.x>30)tx=Math.max(tx,hero.x-worldW+96);
    if(local.vel.x< -30)tx=Math.min(tx,hero.x-96);
    tx=Math.max(0,Math.min(sim.level.map.widthPx-worldW,tx));
    // A quiet vertical dead zone keeps small hops from bobbing the whole world.
    // High routes and descending landings still move into view before commitment.
    let ty=this.worldY;
    if(this.frameOnEntry||local.grounded)ty=hero.y-worldH*.72;
    else if(hero.y<this.worldY+worldH*.32)ty=hero.y-worldH*.32;
    else if(hero.y>this.worldY+worldH*.76)ty=hero.y-worldH*.76;
    const hook=s.strands[seat];
    if(hook.phase==="latched"&&"pos" in hook.attach)ty=Math.min(ty,hook.attach.pos.y-worldH*.18);
    ty=Math.max(0,Math.min(sim.level.map.heightPx-worldH,ty));
    {const framed=frameZone({x:tx,y:ty},hero,local.vel,{x:worldW,y:worldH},{x:sim.level.map.widthPx,y:sim.level.map.heightPx},course.level.cameraZones??[]);tx=framed.x;ty=framed.y;}
    // Extra portrait height belongs to the sky. Frame at the first draw
    // (including a paused or zero-delta draw), then ease only during play.
    ty=Math.min(ty,sim.level.map.heightPx-worldH);
    if(this.frameOnEntry){
      this.worldX=tx;this.worldY=ty;this.frameOnEntry=false;
    }else{
      this.worldX+=(tx-this.worldX)*(1-Math.exp(-dt*(reduced?6:9)));
      this.worldY+=(ty-this.worldY)*(1-Math.exp(-dt*(local.vel.y>120?13:6)));
    }
    const travel=reduced||!this.comfort.parallax?0:this.worldX*this.scale;
    if(this.bg.complete&&this.bg.naturalWidth){
      // A single uninterrupted valley: spend at most the cropped width as
      // the camera traverses the map. The painted panorama does not tile.
      const aspect=this.bg.naturalWidth/this.bg.naturalHeight;
      const imageW=Math.max(this.w*1.13,this.h*1.05*aspect);
      const imageH=Math.max(this.h*1.05,imageW/aspect);
      const shift=travel*Math.min(.08,(imageW-this.w)/Math.max(1,sim.level.map.widthPx*this.scale-this.w));
      c.drawImage(this.bg,-shift,(this.h-imageH)*.39,imageW,imageH);
    }
    this.scenery.draw(c,scene,this.w,this.h,travel);
    if(this.comfort.highContrast){
      c.fillStyle=course.theme==="night"?"#101b35df":"#fff5dfdf";
      c.fillRect(0,0,this.w,this.h);
    }
    c.save();c.scale(this.scale,this.scale);c.translate(-this.worldX,-this.worldY);
    const left=Math.max(0,Math.floor(this.worldX/16)-1),right=Math.min(sim.level.map.cols,Math.ceil((this.worldX+worldW)/16)+1);
    const visible=(x:number,margin=20)=>x>=this.worldX-margin&&x<=this.worldX+worldW+margin;
    // Visible row runs become continuous sewn pieces rather than separate boxes.
    for(let y=0;y<sim.level.map.rows;y++){
      for(let x=left;x<right;x++){
        const tile=sim.level.map.at(x,y);if(tile===Tile.Empty)continue;
        if(tile===Tile.Needle){
          c.fillStyle="#615c63";c.fillRect(x*16,y*16+12,16,4);
          for(let i=0;i<3;i++){c.beginPath();c.moveTo(x*16+i*5,y*16+14);c.lineTo(x*16+i*5+2.4,y*16+3);c.lineTo(x*16+i*5+5,y*16+14);c.fillStyle="#b5aca2";c.fill();}
          if(this.comfort.highContrast){c.strokeStyle="#fff";c.lineWidth=1;c.strokeRect(x*16+.5,y*16+1,15,14);c.fillStyle="#111";c.fillRect(x*16+6,y*16+4,3,6);}
          continue;
        }
        if(tile===Tile.SlopeUp||tile===Tile.SlopeDown){
          const xx=x*16,yy=y*16,up=tile===Tile.SlopeUp;
          c.beginPath();c.moveTo(xx,yy+16);c.lineTo(xx+(up?16:0),yy);c.lineTo(xx+16,yy+16);c.closePath();c.fillStyle=p.soil;c.fill();
          c.strokeStyle=this.comfort.highContrast?"#fff5c9":p.stitch;c.lineWidth=2;c.beginPath();c.moveTo(xx,yy+(up?16:0));c.lineTo(xx+16,yy+(up?0:16));c.stroke();
          c.setLineDash([2,2]);c.lineWidth=.8;c.strokeStyle=p.top;c.stroke();c.setLineDash([]);continue;
        }
        if(tile===Tile.Water){c.fillStyle="#4bbfca80";c.fillRect(x*16,y*16,16,16);continue;}
        let end=x+1;while(end<right&&sim.level.map.at(end,y)===tile)end++;
        const xx=x*16, yy=y*16,ww=(end-x)*16;
        if(tile===Tile.OneWay||tile===Tile.Latchable){
          rr(c,xx,yy+2,ww,8,3,"#55453a55");rr(c,xx,yy,ww,7,2.5,course.theme==="night"?"#bb8799":"#d59b70");
          c.strokeStyle="#f8ddb0";c.lineWidth=.9;c.setLineDash([2,2]);c.beginPath();c.moveTo(xx+2,yy+3);c.lineTo(xx+ww-2,yy+3);c.stroke();c.setLineDash([]);
          for(let e=xx+5;e<xx+ww;e+=13){c.strokeStyle="#985c475c";c.beginPath();c.moveTo(e,yy+7);c.lineTo(e+2+this.personality.ripple(e,yy,sim.tick,reduced),yy+15);c.stroke();}
        } else {
          c.fillStyle=p.soil;c.fillRect(xx,yy,ww,16.5);
          if(this.texture&&!this.comfort.highContrast){c.fillStyle=this.texture;c.fillRect(xx,yy,ww,16.5);}
          for(let a=x;a<end;a++){
            const exposed=sim.level.map.at(a,y-1)!==Tile.Solid;
            if(exposed){
              if(!this.comfort.highContrast&&tile===Tile.Solid&&(a%7===0||a%11===6)){
                atlas.draw(c,"bud",a*16+6,yy);
              }
              atlas.draw(c,"edge",a*16+8,yy);
              if(tile===Tile.BeltL||tile===Tile.BeltR){c.strokeStyle="#fff1bb";c.lineWidth=.7;const dir=tile===Tile.BeltR?1:-1;for(let e=0;e<2;e++){const bx=a*16+3+e*7+(t*.18%4)*dir;c.beginPath();c.moveTo(bx,yy+1);c.lineTo(bx+dir*2,yy+2.5);c.lineTo(bx,yy+4);c.stroke();}}
              else if(a%9===0&&a>7){
                const fx=a*16+5;
                let lean=this.personality.ripple(fx,yy,sim.tick,reduced);
                if(!reduced)for(const id of sim.present){const k=s.bodies[id],at=bodyCenter(k),d=Math.hypot(at.x-fx,at.y-yy+7);if(d<25)lean+=Math.max(-2,Math.min(2,k.vel.x/80))*(1-d/25);}
                this.flower(c,fx,yy,course.theme,t,lean);
              }
            }
          }
        }
        if(this.comfort.highContrast){c.strokeStyle=course.theme==="night"?"#fff5c9":"#182e27";c.lineWidth=1.2;c.beginPath();c.moveTo(xx,yy);c.lineTo(xx+ww,yy);c.stroke();}
        x=end-1;
      }
    }
    if(this.worldY+worldH>sim.level.map.heightPx){
      const floor=sim.level.map.heightPx,depth=this.worldY+worldH-floor;
      c.fillStyle=p.soil;c.fillRect(this.worldX,floor,worldW,depth);
      if(this.texture&&!this.comfort.highContrast){c.fillStyle=this.texture;c.fillRect(this.worldX,floor,worldW,depth);}
    }
    // Tops coincide with physics; rails and suspension cords are decorative.
    for(const platform of s.platforms){
      if(platform.id==="team-line"||platform.id.startsWith("wonder-"))continue;
      if(platform.x+platform.w<this.worldX||platform.x>this.worldX+worldW)continue;
      c.strokeStyle="#b78a5f88";c.lineWidth=1.5;c.setLineDash([3,3]);c.beginPath();c.moveTo(platform.from.x+platform.w/2,platform.from.y);c.lineTo(platform.to.x+platform.w/2,platform.to.y);c.stroke();c.setLineDash([]);
      if(platform.kind==="suspended")for(const side of [5,platform.w-5]){c.beginPath();c.moveTo(platform.x+side,platform.y);c.lineTo((platform.from.x+platform.to.x)/2+side,Math.min(platform.from.y,platform.to.y)-44);c.strokeStyle="#e7c9a5";c.stroke();}
      rr(c,platform.x,platform.y,platform.w,8,2,platform.kind==="lift"?"#ab8151":"#a97f94","#302d38");
      c.fillStyle="#fff0bd";c.fillRect(platform.x+1,platform.y,platform.w-2,2);
      c.font="bold 7px system-ui";c.textAlign="center";c.fillStyle="#292d40";c.fillText(platform.kind==="woven"?"✓  ✓":platform.kind==="lift"?"↕":"↔",platform.x+platform.w/2,platform.y+7);
    }
    const machine=duet(course.level);
    if(machine&&!sim.threadFound&&s.circuitsClosed.includes("b")){
      const {x,y}=machine.thread;
      c.save();c.translate(x,y);c.rotate(.18);
      c.beginPath();c.moveTo(-7,6);c.bezierCurveTo(12,-12,-12,-12,7,6);
      c.lineCap="round";c.strokeStyle="#392a47";c.lineWidth=5;c.stroke();
      c.strokeStyle="#fff398";c.lineWidth=2.5;c.stroke();c.restore();
    }
    for(const bridge of course.level.bridges??[]){
      if(s.circuitsClosed.includes(bridge.circuit))continue;
      c.strokeStyle=this.comfort.highContrast?"#fff2ce":"#b57d9b";c.lineWidth=1.5;c.setLineDash([3,4]);
      c.beginPath();c.moveTo(bridge.x,bridge.y+3);c.quadraticCurveTo(bridge.x+bridge.width/2,bridge.y+17,bridge.x+bridge.width,bridge.y+3);c.stroke();c.setLineDash([]);
      this.tag(c,"Two pads",bridge.x+bridge.width/2,bridge.y-10,"#fff0c9");
    }
    for(const cycle of s.cycles){
      const a=cycle.area;if(a.x+a.w<this.worldX||a.x>this.worldX+worldW)continue;
      const active=cycle.phase==="active",warning=cycle.phase==="warning",color=active?"#e67971":warning?"#ffd076":"#9edcb2";
      c.lineWidth=1;c.strokeStyle=color;c.setLineDash(active?[]:[3,3]);c.strokeRect(a.x,a.y,a.w,a.h);c.setLineDash([]);
      if(cycle.kind==="press"){
        // One solid silhouette appears only when its matching collider is active.
        rr(c,a.x,active?a.y:a.y-9,a.w,active?a.h:8,2,active?"#73515c":"#887463",color);
        c.strokeStyle="#f7dba8";for(let x=a.x+4;x<a.x+a.w;x+=8){c.beginPath();c.moveTo(x,active?a.y+3:a.y-7);c.lineTo(x-3,active?a.y+a.h-3:a.y-3);c.stroke();}
      }else if(cycle.kind==="current"){
        rr(c,a.x,a.y+a.h-3,a.w,3,1,"#c49668");
        if(active){c.fillStyle="#80536eaa";c.fillRect(a.x,a.y,a.w,a.h);c.strokeStyle="#fff2b4";c.beginPath();c.moveTo(a.x,a.y+a.h/2);for(let x=4;x<=a.w;x+=4)c.lineTo(a.x+x,a.y+(x%8?1:a.h-1));c.stroke();}
      }else{
        const dir=(cycle.force??100)>0?1:-1;
        c.strokeStyle=color;for(let y=a.y+12;y<a.y+a.h;y+=24){const x=a.x+a.w/2+(active&&!reduced?Math.sin(t*.05+y)*10:0);c.beginPath();c.moveTo(x-dir*12,y);c.lineTo(x+dir*12,y);c.lineTo(x+dir*7,y-4);c.moveTo(x+dir*12,y);c.lineTo(x+dir*7,y+4);c.stroke();}
      }
      rr(c,a.x+a.w/2-8,a.y-24,16,13,4,"#303b46",color);c.font="bold 10px system-ui";c.textAlign="center";c.fillStyle=color;c.fillText(active?(cycle.kind==="wind"?"→":"×"):warning?"!":"○",a.x+a.w/2,a.y-14);
      const duration=warning?cycle.warning:active?cycle.active:cycle.period-cycle.warning-cycle.active;
      c.fillStyle=color;c.fillRect(a.x,a.y-6,a.w*cycle.remaining/duration,2);
    }
    for(const spring of course.level.springs??[]){
      if(visible(spring.x))atlas.draw(c,"spring",spring.x,spring.y);
    }
    if(course.level.practice)drawResidents(c,left,right,t,reduced,this.village);
    const buttons=new Set(s.buttonsLeft);
    for(const b of sim.level.buttons){if(!buttons.has(b.id)||b.pos.x<this.worldX-20||b.pos.x>this.worldX+worldW+20)continue;
      const by=b.pos.y+Math.sin(t*.07+b.id)*1.45;
      atlas.draw(c,this.comfort.highContrast?"contrast":"button",b.pos.x,by);
      const shine=(t+b.id*21)%128;
      if(!reduced&&this.comfort.flashes&&!this.lowPower&&shine<20){
        c.save();c.translate(b.pos.x-4+shine*.22,by-4.1);
        const size=.95*Math.sin(shine*Math.PI/20);c.scale(size,size);
        atlas.draw(c,"sparkle",0,0);c.restore();
      }
    }
    for(const [i,b] of (course.level.spools??[]).entries()){
      if(!visible(b.x)||s.spoolsTaken.includes(i))continue;const by=b.y+Math.sin(t*.055+i)*2;
      if(this.comfort.flashes)ellipse(c,b.x,by,15,15,"#ffe0964d");
      c.save();c.translate(b.x,by);c.rotate(-.18+Math.sin(t*.054+i)*.13);
      c.beginPath();c.moveTo(-5,0);c.bezierCurveTo(-15,3,-8,13,-14,11+Math.sin(t*.08)*2);
      c.strokeStyle="#834428";c.lineWidth=2.7;c.stroke();c.strokeStyle="#fbc547";c.lineWidth=1.4;c.stroke();
      atlas.draw(c,"spool",0,0);c.restore();
      atlas.draw(c,"sparkle",b.x+8,by-9+Math.sin(t*.086+i)*1.7);
    }
    for(const pin of sim.level.pins){
      if(!visible(pin.pos.x))continue;
      const selected=target&&Math.hypot(target.x-pin.pos.x,target.y-pin.pos.y)<3;
      if(this.comfort.flashes)ellipse(c,pin.pos.x,pin.pos.y,selected?13:8,selected?13:8,selected?"#ffefab40":"#ffe29120");
      atlas.draw(c,"pin",pin.pos.x,pin.pos.y);
      if(selected){
        if(!reduced&&this.comfort.flashes){
          const age=t%64/64;
          c.beginPath();c.arc(pin.pos.x,pin.pos.y,11+age*7,0,Math.PI*2);
          c.globalAlpha=(1-age)*.8;c.strokeStyle="#fffbd5";c.lineWidth=1.4;c.stroke();c.globalAlpha=1;
        }
        // The active ring carries four bright, dark-edged stitches even in reduced motion.
        c.save();c.translate(pin.pos.x,pin.pos.y);c.lineCap="round";c.lineJoin="round";
        c.beginPath();
        for(let side=0;side<4;side++){
          c.moveTo(-3,-12);c.lineTo(0,-9);c.lineTo(3,-12);c.rotate(Math.PI/2);
        }
        c.strokeStyle="#203b3a";c.lineWidth=3.6;c.stroke();
        c.strokeStyle="#fff9d5";c.lineWidth=1.7;c.stroke();c.restore();
        if(hook.phase==="idle"){
          c.save();c.globalAlpha=.74;c.setLineDash([.7,6]);c.lineCap="round";
          c.beginPath();c.moveTo(hero.x,hero.y-10);c.lineTo(pin.pos.x,pin.pos.y);
          c.strokeStyle="#354236";c.lineWidth=2.4;c.stroke();
          c.strokeStyle="#fff6d1";c.lineWidth=1.35;c.stroke();c.restore();
        }
      }
    }
    for(const term of sim.level.terminals){
      if(!visible(term.pos.x))continue;
      const active=s.circuitsClosed.includes(term.circuitId)||sim.present.some(id=>Math.hypot(bodyCenter(sim.bodies[id]).x-term.pos.x,bodyCenter(sim.bodies[id]).y-term.pos.y)<15);
      rr(c,term.pos.x-9,term.pos.y+5,18,4,1,active?"#a5f8bc":"#dc965d","#735848");
      c.strokeStyle=active?"#a5f8bc":"#dc965d";c.lineWidth=1;c.beginPath();c.moveTo(term.pos.x,term.pos.y+9);c.lineTo(term.pos.x,term.pos.y+16);c.lineTo(term.pos.x+16,term.pos.y+16);c.stroke();
      c.font="bold 6px system-ui";c.textAlign="center";c.fillStyle=course.theme==="night"?"#fff0cd":"#2a3d40";c.fillText(active?"✓":term.circuitId.toUpperCase(),term.pos.x,term.pos.y+1);
    }
    for(const d of course.level.discoveries??[]){
      const found=s.discoveries.includes(d.id)||!!sim.patterns?.reveals(sim,d.clue),a=d.area;
      if(a.x+a.w<this.worldX-30||a.x>this.worldX+worldW+30)continue;
      if(d.kind==="room"){
        // Fabric conceals the pocket, but never the characters or its entrance.
        c.save();c.globalAlpha=found?.15:.94;
        rr(c,a.x-12,a.y-13,a.w+24,a.h+13,5,p.soil,p.stitch);
        c.strokeStyle=p.stitch;c.lineWidth=.6;c.setLineDash([2,4]);
        for(let x=a.x-6;x<a.x+a.w+12;x+=10){c.beginPath();c.moveTo(x,a.y-9);c.lineTo(x,a.y+a.h-2);c.stroke();}
        c.setLineDash([]);c.restore();
      }
      const x=d.clue.x,y=d.clue.y;
      if(d.kind==="exit"){
        rr(c,x-9,y-12,18,17,3,found?"#7ea88d":"#47575e","#ffdfad");
        c.save();c.translate(x,y-4);c.lineCap="round";c.lineJoin="round";
        c.strokeStyle="#fff0c9";c.lineWidth=1.5;c.beginPath();
        if(found){c.moveTo(-4,0);c.lineTo(-1,3);c.lineTo(4,-3);}
        else{c.moveTo(-4,4);c.lineTo(4,-4);c.lineTo(-2,-4);c.moveTo(4,-4);c.lineTo(4,2);}
        c.stroke();c.restore();
      }else{
        // Same three-loop pink/blue seam in every course, legible without glow.
        for(let i=0;i<3;i++){c.strokeStyle=this.comfort.highContrast?"#fff5cf":i%2?"#86d7e9":"#ef94af";c.lineWidth=2;c.beginPath();c.ellipse(x+i*4,y+i*3,4,6,.6,0,Math.PI*2);c.stroke();}
        c.beginPath();c.moveTo(x+8,y+9);c.quadraticCurveTo(x+19,y+24,x+5,y+29);c.stroke();
      }
    }
    for(const loom of sim.level.looms){
      if(!visible(loom.pos.x,40))continue;
      const isFinish=loom.finish,open=(!course.level.requiredCircuit||s.circuitsClosed.includes(course.level.requiredCircuit))&&(!s.encounter||s.encounter.phase==="mended");
      const lit=(isFinish?open:loom.id===sim.level.looms[s.checkpoint]?.id);
      const x=loom.pos.x,y=loom.pos.y+8,w=isFinish?25:15,h=isFinish?46:26;
      if(lit&&this.comfort.flashes)ellipse(c,x,y-h*.6,w,h*.7,"#b7efd321");
      rr(c,x-w/2,y-h,w,h,3,"#946b44","#5a5745");rr(c,x-w/2+3,y-h+4,w-6,h-6,2,lit?"#8ac6a0":"#676859");
      c.strokeStyle=lit?"#e3ffd5":"#a5a485";c.lineWidth=.6;
      for(let e=x-w/2+5;e<x+w/2-3;e+=3){c.beginPath();c.moveTo(e,y-h+5);c.lineTo(e,y-4);c.stroke();}
      rr(c,x-w/2-2,y-h-3,w+4,5,2,"#ddbd7e");rr(c,x-w/2-2,y-3,w+4,5,2,"#caa26c");
      ellipse(c,x,y-h-6,2.6,2.6,lit?"#bdf8bf":"#d3b976");
      this.tag(c,isFinish?(open?"Home":s.encounter?"Mend three knots":"Two pads"):(lit?"Saved":"Checkpoint"),x,y-h-15,"#fff0be");
    }
    if(s.encounter)drawEncounter(c,s.encounter,t,reduced,this.comfort.highContrast);
    // Animated scissor bugs and cloth-winged moths.
    for(const bug of s.crabs){if(!bug.alive||!visible(bug.pos.x))continue;c.save();c.translate(bug.pos.x,bug.pos.y);if(bug.flipped)c.scale(1,-1);
      for(let n=-1;n<=1;n++){c.strokeStyle="#75594c";c.lineWidth=1.2;c.beginPath();c.moveTo(n*4,-1);c.lineTo(n*5+Math.sin(t*.18+n)*2,6);c.stroke();}
      ellipse(c,0,-2,9,5,bug.flipped?"#b2bb89":bug.role==="sentry"?"#8a798e":"#c57658");rr(c,-4,-6,8,3,1,"#e5ad72");
      if(bug.role==="sentry")rr(c,-6,-9,12,3,1,"#eac47d","#554b40");
      for(const x of [-3,3])ellipse(c,x,-3,1,1,"#fff0be");
      c.strokeStyle="#dfdcd0";c.lineWidth=2;c.beginPath();c.moveTo(6*bug.dir,-2);c.lineTo(13*bug.dir,-6);c.moveTo(6*bug.dir,-5);c.lineTo(13*bug.dir,-1);c.stroke();c.restore();
      if(bug.role==="sentry"&&!bug.flipped){
        const cue=bug.intent==="warning"?"!":bug.intent==="dash"?(bug.dir>0?"→":"←"):bug.intent==="rest"?"…":"";
        if(cue){rr(c,bug.pos.x-7,bug.pos.y-26,14,12,3,"#3a3b46","#ffe3a6");c.fillStyle="#fff0ca";c.font="bold 9px system-ui";c.textAlign="center";c.fillText(cue,bug.pos.x,bug.pos.y-17);}
        if(bug.intent==="warning"){c.fillStyle="#ffe3a6";c.fillRect(bug.pos.x-9,bug.pos.y-12,18*(bug.timer??0)/45,2);}
      }
    }
    for(const m of s.moths){if(!m.alive||!visible(m.pos.x))continue;const flap=.55+Math.abs(Math.sin(t*.3+m.id))*.6;
      c.save();c.translate(m.pos.x,m.pos.y);c.rotate(Math.sin(t*.05)*.15);
      ellipse(c,-5,-1,6*flap,5,"#d7b5bc");ellipse(c,5,-1,6*flap,5,"#e2c3b5");ellipse(c,-4,-1,1.5,2,"#8d788a");ellipse(c,4,-1,1.5,2,"#8d788a");ellipse(c,0,0,2,4,"#636d72");c.restore();
      if((m.warning??0)>0){rr(c,m.pos.x-6,m.pos.y-24,12,12,3,"#593e50","#ffe7ba");c.fillStyle="#fff3cd";c.font="bold 9px system-ui";c.textAlign="center";c.fillText("!",m.pos.x,m.pos.y-15);c.fillRect(m.pos.x-7,m.pos.y-9,14*(m.warning??0)/36,1.5);}
    }
    drawWonders(c,sim,reduced);
    drawMotion(c,sim,reduced);
    drawTeam(c,sim,reduced);
    const yarnPoses:Record<"stitch"|"circuit",YarnPose>={stitch:null,circuit:null};
    for(const id of sim.present){
      this.land[id]*=Math.exp(-dt*15);
      const st=s.strands[id];
      if(st.phase!=="idle"&&st.points.length>1)yarnPoses[id]={target:st.points[st.points.length-1],tension:st.tension};
    }
    if(s.buddy.connected&&s.buddy.points.length>1){
      const points=s.buddy.points.map(p=>({...p}));
      points[0]=yarnSpool(s.bodies.stitch,t,this.land.stitch,yarnPoses.stitch);
      points[points.length-1]=yarnSpool(s.bodies.circuit,t,this.land.circuit,yarnPoses.circuit);
      const winch=s.buddy.puller==="stitch"?1:s.buddy.puller==="circuit"?-1:0;
      braid(c,points,s.buddy.tension,winch,t,reduced);
    }
    for(const id of sim.present){
      const st=s.strands[id];if(st.phase==="idle"||st.points.length<2)continue;
      const yarn=yarnPoses[id];
      const hand=yarnHand(s.bodies[id],t,this.land[id],yarn);
      const color=id==="stitch"&&this.outfit.yarn||KNITBIT_COLORS[id].yarn;
      drawStrand(c,st.points,hand,st.tension,st.restLen,color,KNITBIT_COLORS[id].knit,st.phase==="flying",reduced);
    }
    const onHelmet=s.bodies.stitch.supportId==="circuit-helmet";
    const braced=helmetReady(sim);
    const sling=!local.grounded&&local.life==="alive"&&!local.wallDir&&!local.dropTicks&&
      (local.slingTicks||hook.phase==="latched"&&hook.attach.kind!=="body");
    if(sling)slingCue(c,hero,local.vel.x,Math.min(local.vel.y,-sim.movement.jumpVel*.72),sim.movement.gravity);
    const ghost=trailAt(trail,sim.tick);
    if(ghost){
      c.save();c.globalAlpha=.23;
      drawRobot(c,{...s.bodies.stitch,pos:ghost,life:"alive",crouching:false},t,0,1,null);
      c.globalAlpha=.65;this.tag(c,ghostLabel,ghost.x+7,ghost.y-26,"#fff1ca");c.restore();
    }
    for(const id of [friendSeat,seat]){
      const k=s.bodies[id];if(k.life==="ghost")continue;
      const personality=this.personality.pose(id,s,reduced);
      const gesture=this.personality.together(id,s,reduced)??(id==="circuit"?this.personality.gesture(s,reduced,course.level.spools??[],!!sim.cfg.aiPartner):null);
      drawRobot(c,k,t,this.land[id],1,yarnPoses[id],!reduced&&this.comfort.flashes,personality.mood,personality.idle,gesture,this.outfit);
      const labelY=k.pos.y-(id==="stitch"?30:this.outfit.hat?27:23);
      if(id==="circuit"&&braced){
        helmetCue(c,k.pos.x+7,k.pos.y,t,onHelmet);
      }else{
        const near=Math.abs(local.pos.x-k.pos.x)*this.scale<this.textSize*3.65&&Math.abs(local.pos.y-k.pos.y)*this.scale<66;
        if(!(id===friendSeat&&near)&&!(id===seat&&sling)){
          this.tag(c,id===seat?"You":id==="circuit"?"Circuit":"Stitch",k.pos.x+7,labelY,id==="stitch"?"#ffdae0":"#bdefff");
        }
      }
      // Fixed shapes replace flashing invulnerability and color-only warnings.
      const symbol=k.life==="doomed"?"!":s.buddy.catcher===id?"↟":k.stompGrace>0?"◇":s.strands[id].tension>.78?"!":"";
      if(symbol){
        rr(c,k.pos.x+1,labelY-16,12,12,3,k.life==="doomed"?"#6b233a":"#173c46","#fff5cf");
        c.fillStyle="#fff5cf";c.font="bold 9px system-ui";c.fillText(symbol,k.pos.x+7,labelY-6);
      }
      if(s.chains[id]>1){c.font="bold 7px system-ui";c.fillStyle="#fff0ba";c.strokeStyle="#354946";c.lineWidth=2;c.strokeText(`×${s.chains[id]} CHAIN`,k.pos.x+7,labelY-21);c.fillText(`×${s.chains[id]} CHAIN`,k.pos.x+7,labelY-21);}
    }
    if(reduced||!this.comfort.particles)this.particles.length=0;
    if(this.particles.length>this.particleLimit)this.particles.length=this.particleLimit;
    let live=0;
    for(const pt of this.particles){pt.life-=dt*1.5;pt.x+=pt.vx*dt;pt.y+=pt.vy*dt;pt.vy+=90*dt;
      if(pt.life<=0)continue;
      this.particles[live++]=pt;
      c.globalAlpha=pt.life;ellipse(c,pt.x,pt.y,pt.r,pt.r*.6,pt.color);}
    c.globalAlpha=1;this.particles.length=live;
    if(this.authoring)drawAuthoring(c,sim,{x:this.worldX,y:this.worldY,w:worldW,h:worldH});
    c.restore();
    this.marker=null;
    {
      const name=friendSeat==="stitch"?"Stitch":"Circuit",companion=bodyCenter(s.bodies[friendSeat]);
      const sx=(companion.x-this.worldX)*this.scale,sy=(companion.y-this.worldY)*this.scale;
      const left=sx<8,right=sx>this.w-8,above=sy<8,below=sy>this.h-8;
      if(left||right||above||below){
        const x=left?50:right?this.w-50:this.w/2;
        let y=left||right?this.h*.55:above?Math.min(90,this.h*.3):this.h-42;
        const hx=(hero.x-this.worldX)*this.scale,hy=(hero.y-this.worldY)*this.scale;
        if(Math.abs(hx-x)<46+12*this.scale&&hy-y<24+30*this.scale&&y-hy<24+12*this.scale){
          y=hy>this.h*.56?Math.max(32,hy-33*this.scale-24):Math.min(this.h-26,hy+13*this.scale+28);
        }
        this.marker={x,y,width:84,height:44};
        rr(c,x-42,y-16,84,32,16,"#164d47f2","#fff6d8");
        c.fillStyle="#ecfffb";c.font="bold 12px system-ui";c.textAlign="center";
        c.fillText(left?`← ${name}`:right?`${name} →`:`${above?"↑":"↓"} ${name}`,x,y+4);
      }
    }
    this.lastTick=sim.tick;
  }
  /** World anchors with a physical text floor on small landscape displays. */
  private tag(c:CanvasRenderingContext2D,text:string,x:number,y:number,ink:string){
    const size=Math.max(this.textSize/this.scale,6);
    c.save();c.textAlign="center";c.font="800 "+size+"px Nunito,system-ui";
    const w=c.measureText(text).width+size*1.2,h=size*1.55;
    if(x>=this.worldX&&x<=this.worldX+this.w/this.scale){
      x=Math.min(this.worldX+this.w/this.scale-w/2-1,Math.max(this.worldX+w/2+1,x));
      c.lineWidth=.64;rr(c,x-w/2,y-h/2,w,h,h/2,"#173b3af0","#fff8d9");
      c.fillStyle=this.comfort.highContrast?"#fff":ink;c.fillText(text,x,y+size*.34);
    }
    c.restore();
  }
  private flower(c:CanvasRenderingContext2D,x:number,y:number,theme:string,t:number,lean=0){
    const tip=x+Math.sin(t*.018+x)*.5+lean;
    c.strokeStyle="#476847";c.lineWidth=1;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x-2+lean*.5,y-6,tip,y-10);c.stroke();
    for(let n=0;n<5;n++){const a=n*Math.PI*2/5;ellipse(c,tip+Math.cos(a)*2.2,y-10+Math.sin(a)*2.2,1.8,1.8,theme==="night"?"#e7b789":"#f8dbaf");}ellipse(c,tip,y-10,1.2,1.2,"#d69c42");
  }
}
