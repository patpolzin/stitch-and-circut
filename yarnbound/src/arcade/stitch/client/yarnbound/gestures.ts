import { bodyCenter } from "../../sim/actor/knitbit";
import { dist, type Vec2 } from "../../sim/core/math";
import type { StitchSim } from "../../sim/sim";
import type { AdventureRenderer } from "./render";

/** Only a pointer that started over Circuit or its edge marker can give an order. */
export class PartnerGestures {
  private sim: StitchSim | null = null;
  private press: { id:number; at:Vec2; marker:boolean } | null = null;

  constructor(private canvas:HTMLCanvasElement, private renderer:AdventureRenderer,
              private command:(target:Vec2|null,recall:boolean)=>void) {
    canvas.addEventListener("pointerdown",this.start);
    window.addEventListener("pointerup",this.finish);
    window.addEventListener("pointercancel",this.cancel);
    canvas.addEventListener("lostpointercapture",this.cancel);
    window.addEventListener("resize",this.clear);
    window.addEventListener("blur",this.clear);
  }

  update(sim:StitchSim,enabled:boolean){
    if(!enabled || sim!==this.sim)this.clear();
    this.sim=enabled?sim:null;
  }

  private start=(e:PointerEvent)=>{
    if(!this.sim || this.press || e.button!==0)return;
    const friend=this.sim.bodies.circuit;
    if(friend.life!=="alive")return;
    const center=bodyCenter(friend);
    const at={x:e.clientX,y:e.clientY};
    const marker=this.renderer.onPartnerMarker(at);
    const p=this.renderer.toClient(center);
    const head=this.renderer.toClient({x:center.x,y:center.y-14});
    if(!marker&&(Math.abs(at.x-p.x)>24 || at.y<head.y-16 || at.y>p.y+22))return;
    e.preventDefault();
    this.press={id:e.pointerId,at,marker};
    try{this.canvas.setPointerCapture(e.pointerId);}catch{/* Window listener remains active. */}
  };

  private finish=(e:PointerEvent)=>{
    if(!this.sim||this.press?.id!==e.pointerId)return;
    const {at,marker}=this.press;
    this.clear();
    const end={x:e.clientX,y:e.clientY};
    const r=this.canvas.getBoundingClientRect();
    if(end.x<r.left||end.x>r.right||end.y<r.top||end.y>r.bottom)return;
    if(marker){
      if(dist(at,end)<18)this.command(null,true);
      return;
    }
    this.command(dist(at,end)<18?null:this.renderer.toWorld(end),false);
  };
  private cancel=(e:PointerEvent)=>{if(this.press?.id===e.pointerId)this.clear();};
  private clear=()=>{
    const id=this.press?.id;
    this.press=null;
    if(id!==undefined&&this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id);
  };
  dispose(){
    this.clear();this.sim=null;
    this.canvas.removeEventListener("pointerdown",this.start);
    window.removeEventListener("pointerup",this.finish);
    window.removeEventListener("pointercancel",this.cancel);
    this.canvas.removeEventListener("lostpointercapture",this.cancel);
    window.removeEventListener("resize",this.clear);
    window.removeEventListener("blur",this.clear);
  }
}
