import { wonderHandle } from "../../sim/world/wonders";
import { emptyInput, type InputState } from "../../sim/input";
import type { StitchSim } from "../../sim/sim";
import { other, type BodyId } from "../../sim/types";
import { Tile } from "../../sim/world/tiles";
import { bodyBox, bodyCenter } from "../../sim/actor/knitbit";
import { dist, pointSegDist, type Vec2 } from "../../sim/core/math";
import { clearYarnShot } from "../../sim/world/aim";
import { buddyPath, needsBuddyCatch } from "../../sim/yarn/buddy";
import { padOccupants } from "../../sim/world/encounter";
import { defaultBindings, type Bindings } from "./comfort";

export type Action="left"|"right"|"down"|"jump"|"yarn"|"tow";
export class ButtonState {
  held=new Map<string,Set<string>>();pressed=new Set<string>();released=new Set<string>();
  set(action:string,source:string,on:boolean){
    const set=this.held.get(action)??new Set<string>();const before=set.size>0;
    if(on)set.add(source);else set.delete(source);this.held.set(action,set);
    if(!before&&set.size)this.pressed.add(action);if(before&&!set.size)this.released.add(action);
  }
  is(action:string){return !!this.held.get(action)?.size;}
  clear(){this.held.clear();this.pressed.clear();this.released.clear();}
  consume(){this.pressed.clear();this.released.clear();}
}

export function onHandle(sim: StitchSim, id: BodyId): boolean {
  const def = sim.cfg.level.encounter;
  if (!def || !padOccupants(def, sim.bodies, sim.present).includes(id)) return false;
  if (def.id === "unraveller" && sim.strands[id].phase === "latched") return false;
  const phase = sim.snapshot().encounter?.phase;
  return phase !== "mended" && (phase !== "open" || def.id === "bobbin-baron");
}

const canUseYarn=(sim:StitchSim,id:BodyId)=>{
  const life=sim.bodies[id].life;
  return life==="alive"||life==="doomed";
};

/** Only target visible, reachable pins; a highlighted ring is a real shot. */
export function autoTarget(sim:StitchSim,id:BodyId,tow=false):Vec2|null{
  const k=sim.bodies[id],from=bodyCenter(k),other=sim.bodies[id==="stitch"?"circuit":"stitch"];
  const reach=sim.movement.yarnMaxLenTiles*16;
  if(tow)return (other.life==="alive"||other.life==="doomed")&&buddyPath(from,bodyCenter(other),sim.level.map).length?bodyCenter(other):null;
  if (!canUseYarn(sim,id)||k.latchCooldown>0||sim.strands[id].phase!=="idle"||onHandle(sim,id)||wonderHandle(sim,id))return null;
  // Circuit can offer the next anchor while Stitch is airborne. Only a
  // fresh press uses it. It must be ahead, visible, and inside normal reach.
  const relay=sim.strands[id==="stitch"?"circuit":"stitch"];
  const armed=sim.team[id].relay;
  const ahead=k.grounded ? -1 : armed>=0 ? armed :
    relay.phase==="latched"&&relay.attach.kind==="pin" ? relay.attach.pinId : -1;
  let best:Vec2|null=null,score=Infinity;
  for(const p of sim.level.pins){
    const d=dist(from,p.pos);if(d>reach||p.pos.y>from.y+24||!clearYarnShot(sim.level.map,from,p.pos))continue;
    if(p.id===ahead&&(p.pos.x-from.x)*k.facing>12)return p.pos;
    const cost=d+((p.pos.x-from.x)*k.facing< -12?65:0);
    if(cost<score){score=cost;best=p.pos;}
  }
  return best;
}

// Up to five ticks of early intent. Predict only a ring on the current
// trajectory, and re-check actual line of sight and reach before firing.
const APPROACH_TICKS=5;
export function approachingRing(sim:StitchSim,id:BodyId):Vec2|null{
  const k=sim.bodies[id];
  if(!canUseYarn(sim,id)||k.life!=="alive"||sim.strands[id].phase!=="idle"||
     k.latchCooldown>APPROACH_TICKS||onHandle(sim,id)||wonderHandle(sim,id))return null;
  const here=bodyCenter(k),limit=sim.movement.yarnMaxLenTiles*16;
  const later={x:here.x+k.vel.x*APPROACH_TICKS/60,
    y:here.y+(k.grounded?0:k.vel.y*APPROACH_TICKS/60)};
  let best:Vec2|null=null, min=Infinity;
  for(const {pos} of sim.level.pins){
    const d=dist(later,pos);
    if(d>limit||d>=min||pos.y>here.y+24||d>=dist(here,pos)||
        (pos.x-here.x)*k.facing< -12||!clearYarnShot(sim.level.map,here,pos))continue;
    min=d;best=pos;
  }
  return best;
}

type Intent={kind:"team"}|{kind:"approach"|"relay";point:Vec2;expires:number;facing:number};
type YarnGesture = { kind: "handle" | "ring" | "unhook"; ticks: number; attachedAtPress: boolean };
const REEL_DELAY = 12;

/** Same action interpreter for touch, keys, gamepads and headless input checks. */
export class AdventureActions {
  state=new ButtonState();
  contextual=false;
  toggleYarn=false;
  togglePull=false;
  private intent:Partial<Record<BodyId,Intent>>={};
  private gestureBySeat: Partial<Record<BodyId, YarnGesture>> = {};
  private pullToggled={stitch:false,circuit:false};
  private yarnTicks={stitch:0,circuit:0};
  private startedLatched={stitch:false,circuit:false};
  private activeYarn={stitch:false,circuit:false};
  pullRequested(id:BodyId){const a=(id==="circuit"?"p2":"")+"tow";return this.gestureBySeat[id]?.kind==="handle"||(this.togglePull?this.pullToggled[id]:this.state.is(a)||this.state.pressed.has(a));}
  cancelAction(action:Action){
    if(action==="tow")this.pullToggled.stitch=false;
    if(action==="yarn"){this.activeYarn.stitch=false;delete this.gestureBySeat.stitch;delete this.intent.stitch;}
  }
  resetActions(){
    this.state.clear();this.yarnTicks={stitch:0,circuit:0};
    this.gestureBySeat={};this.intent={};
    this.pullToggled={stitch:false,circuit:false};
    this.startedLatched={stitch:false,circuit:false};this.activeYarn={stitch:false,circuit:false};
  }
  // A gesture keeps its original target. Crossing a handle with a held
  // grapple, or walking away from a handle, must never redirect the line.
  private sampleContext(sim: StitchSim, id: BodyId, input: InputState, key: string) {
    const phase = sim.strands[id].phase;
    const down = this.state.pressed.has(key);
    const up = this.state.released.has(key);
    const onPad = onHandle(sim, id)||wonderHandle(sim,id);
    const winch=sim.cfg.level.encounter?.id==="bobbin-baron"&&onPad;
    const body = sim.bodies[id];
    const friend = other(id);
    // The buddy solver checks path and reach again after movement. Never
    // request a pull against a jump, ordinary descent or intentional latch.
    if (!onPad && body.life === "alive" && body.grounded && !input.jumpPressed &&
        sim.buddy.connected && needsBuddyCatch(sim.bodies[friend], body, sim.strands[friend], sim.level.map)) {
      input.pullHeld = true;
    }
    if(down)delete this.intent[id];
    const pending=this.intent[id];
    if(pending){
      const held=this.state.is(key);
      const waiting=pending.kind==="relay"&&phase==="retracting";
      if(onPad||(!waiting&&phase!=="idle")||body.life!=="alive"||
         (pending.kind==="relay"&&(body.grounded||sim.team[id].relay<0))){
        delete this.intent[id];
      }else if(pending.kind==="team"){
        if(up){input.teamReleased=true;delete this.intent[id];}
        else if(held)input.teamHeld=true;
        else delete this.intent[id];
      }else if(sim.tick>pending.expires||body.facing!==pending.facing||
        input.axisX*pending.facing<0||!clearYarnShot(sim.level.map,bodyCenter(body),pending.point)){
        delete this.intent[id];
      }else if(autoTarget(sim,id)===pending.point){
        delete this.intent[id];
        const from=bodyCenter(body);
        input.yarnPressed=true;
        input.aimX=pending.point.x-from.x;input.aimY=pending.point.y-from.y;
        if(held||this.toggleYarn){
          input.yarnHeld=true;
          this.gestureBySeat[id]={kind:"ring",ticks:1,attachedAtPress:false};
        }
      }
      return;
    }
    let gesture = this.gestureBySeat[id];
    if (gesture && (!canUseYarn(sim,id) ||
        (gesture.kind === "handle" ? !onPad : phase === "idle" || phase === "retracting"))) {
      delete this.gestureBySeat[id];
      gesture = undefined;
    }
    // A quick second tap may arrive before a distant ring catches the
    // projectile. The simulation can only unhook once it's latched.
    if (gesture?.kind === "unhook") {
      if (phase === "latched") {
        input.yarnPressed = true;
        delete this.gestureBySeat[id];
      }
      return;
    }
    if (down) {
      if (this.toggleYarn && gesture) {
        if(winch&&gesture.kind==="handle")input.teamReleased=true;
        input.yarnPressed = gesture.kind === "ring" && phase === "latched";
        if (phase === "flying") gesture.kind = "unhook";
        else delete this.gestureBySeat[id];
        return;
      }
      if (!canUseYarn(sim,id)) return;
      // A deliberate second press may arrive while the old line is
      // retracting. Queue only that specific partner pin, stopping on
      // a turn, obstruction or landing. Letting go alone never recasts.
      if (!onPad && phase==="retracting" && sim.team[id].relay>=0) {
        const relay=sim.level.pins.find(p=>p.id===sim.team[id].relay);
        if(relay)this.intent[id]={kind:"relay",point:relay.pos,facing:body.facing,
          expires:sim.tick+sim.strands[id].retractTicks};
        return;
      }
      if (!onPad && phase === "idle") {
        const target = autoTarget(sim, id);
        if (!target){
          const point=approachingRing(sim,id);
          if(point){
            this.intent[id]={kind:"approach",point,expires:sim.tick+APPROACH_TICKS,facing:body.facing};
          }else if(body.life==="alive"&&this.state.is(key)){
            this.intent[id]={kind:"team"};
            input.teamHeld=true;
          }
          return;
        }
        const from = bodyCenter(body);
        input.yarnPressed = true;
        input.aimX = target.x - from.x;
        input.aimY = target.y - from.y;
      } else if (!onPad && phase !== "latched") return;
      gesture = {kind: onPad ? "handle" : "ring", ticks: 0, attachedAtPress: phase === "latched"};
      this.gestureBySeat[id] = gesture;
    }
    if (!gesture) return;
    if (!this.toggleYarn && up) {
      if(winch&&gesture.kind==="handle")input.teamReleased=true;
      // A brief first tap parks the latch. Lifting after reeling or
      // tapping a parked latch lets go. A canceled pointer never comes here.
      if (gesture.kind === "ring" && phase === "latched" &&
          (gesture.attachedAtPress || gesture.ticks >= REEL_DELAY)) input.yarnPressed = true;
      delete this.gestureBySeat[id];
      return;
    }
    if (gesture.kind === "handle") {
      if (!input.jumpPressed && !input.axisX) input.pullHeld = true;
      return;
    }
    input.yarnHeld = true;
    if (++gesture.ticks >= REEL_DELAY && phase === "latched") {
      // The Unraveller lifts a parked line. A toggle user needs that
      // length to ride the ascent without another sustained hold.
      if(this.toggleYarn && sim.cfg.level.encounter?.id==="unraveller" && sim.snapshot().encounter?.phase==="open")return;
      input.reel = 1;
    }
  }
  sample(sim:StitchSim,id:BodyId):InputState{
    const pre=id==="circuit"?"p2":"",b=this.state,inp=emptyInput(sim.tick+1),st=sim.strands[id];
    const held=(a:string)=>b.is(pre+a),pressed=(a:string)=>b.pressed.has(pre+a),released=(a:string)=>b.released.has(pre+a);
    inp.axisX=Number(held("right"))-Number(held("left"));inp.jumpPressed=pressed("jump");inp.jumpHeld=held("jump");inp.crouch=held("down");
    // Legacy bindings and recorded controls keep an independent winch.
    if(this.togglePull&&pressed("tow"))this.pullToggled[id]=!this.pullToggled[id];
    inp.pullHeld=this.togglePull?this.pullToggled[id]:held("tow")||pressed("tow");
    if (this.contextual) {
      this.sampleContext(sim, id, inp, pre+"yarn");
      return inp;
    }
    if(pressed("yarn")){this.startedLatched[id]=st.phase==="latched";this.yarnTicks[id]=0;this.activeYarn[id]=true;}
    if(this.activeYarn[id]&&held("yarn"))this.yarnTicks[id]++;
    const aiming=autoTarget(sim,id);
    if(aiming){const from=bodyCenter(sim.bodies[id]);inp.aimX=aiming.x-from.x;inp.aimY=aiming.y-from.y;}
    inp.yarnPressed=(!!aiming&&pressed("yarn")&&!this.startedLatched[id])||
      (released("yarn")&&this.startedLatched[id]&&this.yarnTicks[id]<12);
    inp.yarnHeld=held("yarn");
    if(held("yarn")&&this.yarnTicks[id]>=12&&st.phase==="latched")inp.reel=1;
    if(released("yarn"))this.activeYarn[id]=false;
    return inp;
  }
}

export class AdventureInput extends AdventureActions {
  bindings:[Bindings,Bindings]=defaultBindings();
  private cleanup:(()=>void)[]=[];
  private pointers=new Map<number,{action:Action|null;home:Action;source:string;el:HTMLElement;type:string;
    sling?:{seat:BodyId;tick:number}}>();
  // Pause owns its debounce: clear() is called by the pause callback itself.
  private pauseHeld=[false,false];
  private active=false;
  private jumpTouch:{id:number;x:number;y:number;start?:number;down:boolean}|null=null;
  // Give a stationary thumb four ticks to swipe through a stitched shelf.
  // Running jumps, airborne buffers, keys and taps never wait for this window.
  override sample(sim:StitchSim,id:BodyId):InputState{
    const input=super.sample(sim,id);
    return id==="stitch"?this.sampleJump(sim,id,input):input;
  }
  sampleJump(sim:StitchSim,id:BodyId,input:InputState):InputState{
    if(this.contextual&&input.jumpHeld)this.sampleSlide(sim,id,input);
    const touch=this.jumpTouch;
    if(!touch)return input;
    const body=sim.bodies[id],map=sim.level.map,box=bodyBox(body);
    const feet={...box,y:box.y+box.h-1,h:3};
    const eligible=this.contextual && !input.axisX && !input.crouch && Math.abs(body.vel.x)<1 &&
      body.life==="alive" && body.grounded && sim.strands[id].phase==="idle" &&
      !map.touches(feet,Tile.Solid) && (map.touches(feet,Tile.OneWay)||!!map.platformUnder(box));
    const waiting=touch.start!==undefined;
    if(eligible && (input.jumpPressed||waiting)){
      touch.start??=sim.tick;
      if(!touch.down&&input.jumpHeld&&sim.tick-touch.start<4){
        input.jumpPressed=false;
        return input;
      }
      input.crouch=touch.down;
      input.jumpPressed=true;
      if(touch.down)input.jumpHeld=false;
    }else if(waiting)input.jumpPressed=true;
    this.jumpTouch=null;
    return input;
  }
  // A flying line catches after the jump check. Keep the slide on its
  // original pointer so lifting, canceling or losing capture discards it.
  // The movement buffer owns the deadline and any jump already spent.
  private sampleSlide(sim:StitchSim,id:BodyId,input:InputState){
    const body=sim.bodies[id],strand=sim.strands[id];
    for(const p of this.pointers.values()){
      if(p.home!=="yarn"||p.action!=="jump")continue;
      if(body.life!=="alive"||body.grounded||body.dropTicks||body.wallDir||
        input.crouch||input.axisX*body.facing<0){
        delete p.sling;
      }else if(input.jumpPressed){
        if(strand.phase==="flying"&&this.state.released.has("yarn"))p.sling={seat:id,tick:sim.tick};
      }else if(p.sling&&sim.tick>p.sling.tick){
        // Movement decrements the buffer before testing it this step.
        const active=p.sling.seat===id&&body.bufferTicks>1;
        if(active&&strand.phase==="flying")continue;
        delete p.sling;
        if(active&&strand.phase==="latched"&&strand.attach.kind==="pin")input.jumpPressed=true;
      }
    }
  }
  get enabled(){return this.active;}
  set enabled(value:boolean){this.active=value;if(!value)this.clear();}
  onInput:((time:number)=>void)|null=null;
  get activePointers(){return this.pointers.size;}
  constructor(private root:HTMLElement,private pause:()=>void,private gesture:()=>void){
    super();
    const key=(e:KeyboardEvent,on:boolean)=>{
      if(on)root.classList.remove("pointer-controls");
      if((e.target as HTMLElement)?.closest("input,select,textarea,[contenteditable=true]"))return;
      if(e.defaultPrevented||e.metaKey||e.altKey)return;
      let action:string|undefined;
      for(const p of [0,1] as const) for(const [name,code] of Object.entries(this.bindings[p].keys))
        if(code===e.code)action=name==="pause"?"pause":(p?"p2":"")+name;
      if(on&&(e.code==="Escape"||action==="pause")){e.preventDefault();if(!e.repeat)this.pause();return;}
      if(!action||action==="pause"||!this.enabled)return;
      e.preventDefault();if(on){this.gesture();if(!e.repeat)this.onInput?.(e.timeStamp);root.classList.remove("pointer-controls");}this.state.set(action,"key:"+e.code,on);
    };
    const kd=(e:KeyboardEvent)=>key(e,true),ku=(e:KeyboardEvent)=>key(e,false);
    window.addEventListener("keydown",kd);window.addEventListener("keyup",ku);
    this.cleanup.push(()=>window.removeEventListener("keydown",kd),()=>window.removeEventListener("keyup",ku));
    const pd=(e:PointerEvent)=>{
      const el=(e.target as HTMLElement).closest<HTMLElement>("[data-action]");if(!el||!this.enabled)return;
      if(e.pointerType==="mouse"&&e.button!==0)return;
      e.preventDefault();this.gesture();const action=el.dataset.action as Action,source="pointer:"+e.pointerId;
      this.endPointer(e.pointerId,true);
      if(this.contextual&&e.pointerType==="touch"&&action==="jump"&&!this.state.is("jump"))
        this.jumpTouch={id:e.pointerId,x:e.clientX,y:e.clientY,down:false};
      this.pointers.set(e.pointerId,{action,home:action,source,el,type:e.pointerType});
      this.state.set(action,source,true);root.classList.add("pointer-controls");this.paintPressed();this.onInput?.(e.timeStamp);
      // Some interrupted iOS gestures reject capture. Window-level release is
      // still installed, and registration happens before attempting capture.
      try{el.setPointerCapture(e.pointerId);}catch{/* release fallback below */}
    };
    const pu=(e:PointerEvent)=>{
      if(!this.pointers.has(e.pointerId))return;if(e.cancelable)e.preventDefault();
      this.endPointer(e.pointerId,e.type!=="pointerup");
    };
    const pm=(e:PointerEvent)=>{
      const p=this.pointers.get(e.pointerId);if(!p)return;
      if(e.pointerType==="mouse"&&e.buttons===0){this.endPointer(e.pointerId,true);return;}
      if(e.cancelable)e.preventDefault();
      const inside=(el:HTMLElement,margin:number)=>{const r=el.getBoundingClientRect();return e.clientX>=r.left-margin&&e.clientX<=r.right+margin&&e.clientY>=r.top-margin&&e.clientY<=r.bottom+margin;};
      const touch=this.jumpTouch;
      if(touch?.id===e.pointerId){
        const dy=e.clientY-touch.y;
        if(dy>=22&&dy>Math.abs(e.clientX-touch.x)*1.5)touch.down=true;
        if(touch.down)return;
      }
      if(p.home!=="left"&&p.home!=="right"){
        // Keep pointer capture on Yarn. Moving this thumb directly onto
        // Jump transfers its ownership once, in the same simulation sample.
        if(this.contextual && p.type==="touch" && p.home==="yarn"){
          const jump=root.querySelector<HTMLElement>('[data-action="jump"]');
          if(jump && p.action==="jump"){
            if(!inside(jump,18))this.endPointer(e.pointerId,true);
            return;
          }
          if(jump && !this.state.is("jump") && this.state.held.get("yarn")?.size===1){
            if(inside(jump,0)){
              this.state.set("yarn",p.source,false);
              this.state.set("jump",p.source,true);
              p.action="jump";
              this.paintPressed();
              this.onInput?.(e.timeStamp);
              return;
            }
            // Permit the gap between staggered buttons, including mirrored
            // layouts. Leaving this path still cancels without releasing.
            const center=(el:HTMLElement)=>{
              const r=el.getBoundingClientRect();
              return {x:(r.left+r.right)/2,y:(r.top+r.bottom)/2};
            };
            if(pointSegDist({x:e.clientX,y:e.clientY},center(p.el),center(jump))<=22)return;
          }
        }
        // A small thumb allowance avoids accidental releases. A deliberate
        // slide away cancels, without synthesizing a yarn tap or another jump.
        if(!inside(p.el,18))this.endPointer(e.pointerId,true);
        return;
      }
      const left=root.querySelector<HTMLElement>('[data-action="left"]')!;
      const right=root.querySelector<HTMLElement>('[data-action="right"]')!;
      const action:Action|null=inside(left,0)?"left":inside(right,0)?"right":
        p.action==="left"&&inside(left,12)?"left":p.action==="right"&&inside(right,12)?"right":null;
      // Unlike nearest-button steering, leaving the pad creates a real neutral
      // zone. A direction finger may return; it can never become an action tap.
      if(action!==p.action){if(p.action)this.state.set(p.action,p.source,false);p.action=action;if(action)this.state.set(action,p.source,true);this.paintPressed();}
    };
    const finishTouches=(e:TouchEvent)=>{if(e.touches.length===0)for(const [id,p] of this.pointers)if(p.type==="touch")this.endPointer(id,e.type!=="touchend");};
    const clear=()=>this.clear(),hidden=()=>{if(document.hidden)this.clear();};
    const nativeMenu=(e:Event)=>{if((e.target as HTMLElement)?.closest("[data-action],.yb-canvas"))e.preventDefault();};
    const listen=(target:EventTarget,type:string,fn:EventListener,options?:AddEventListenerOptions)=>{target.addEventListener(type,fn,options);this.cleanup.push(()=>target.removeEventListener(type,fn,options));};
    listen(root,"pointerdown",pd as EventListener,{passive:false});
    listen(root,"lostpointercapture",pu as EventListener);
    listen(root,"contextmenu",nativeMenu);listen(root,"dragstart",nativeMenu);listen(root,"selectstart",nativeMenu);
    listen(window,"pointerup",pu as EventListener,{capture:true,passive:false});
    listen(window,"pointercancel",pu as EventListener,{capture:true});
    listen(window,"pointermove",pm as EventListener,{capture:true,passive:false});
    listen(window,"touchend",finishTouches as EventListener,{passive:true});listen(window,"touchcancel",finishTouches as EventListener,{passive:true});
    for(const event of ["blur","pagehide","orientationchange","resize"])listen(window,event,clear);
    if(typeof document!=="undefined")listen(document,"visibilitychange",hidden);
  }
  private paintPressed(){this.root.querySelectorAll<HTMLElement>("[data-action]").forEach(el=>el.classList.toggle("pressed",this.state.is(el.dataset.action!)));}
  private endPointer(id:number,cancel:boolean){
    const p=this.pointers.get(id);if(!p)return;this.pointers.delete(id);
    if(cancel&&this.jumpTouch?.id===id)this.jumpTouch=null;
    if(cancel && p.home==="yarn" && p.action==="jump" &&
       this.state.released.has("yarn") && !this.state.is("yarn")){
      this.state.pressed.delete("yarn");
      this.state.released.delete("yarn");
      this.cancelAction("yarn");
    }
    if(p.action){
      this.state.set(p.action,p.source,false);
      if(cancel&&!this.state.is(p.action)){this.state.pressed.delete(p.action);this.state.released.delete(p.action);this.cancelAction(p.action);}
    }
    try{if(p.el.hasPointerCapture(id))p.el.releasePointerCapture(id);}catch{/* Already released by browser. */}
    this.paintPressed();
  }
  clear(){
    for(const id of [...this.pointers.keys()])this.endPointer(id,true);
    this.jumpTouch=null;this.resetActions();this.paintPressed();
  }
  gamepads(coop:boolean){
    const pads=Array.from(navigator.getGamepads?.()??[]).filter((p):p is Gamepad=>!!p);
    let pauseRequested=false;
    for(let i=0;i<2;i++){
      const p=pads[i],prefix=i===1?"p2":"",source="pad:"+i;
      const button=(n:number)=>!!p?.buttons[n]?.pressed;
      const b=this.bindings[i].pad;
      for(const [action,on] of Object.entries({left:!!p&&((p.axes[0]??0)<-.25||button(b.left)),right:!!p&&((p.axes[0]??0)>.25||button(b.right)),down:button(b.down),jump:button(b.jump),yarn:button(b.yarn),tow:button(b.tow)}))this.state.set(prefix+action,source,this.enabled&&(i===0||coop)&&on);
      const start=button(b.pause),wasHeld=this.pauseHeld[i];this.pauseHeld[i]=start;
      if(start&&!wasHeld&&(i===0||coop))pauseRequested=true;
    }
    if(pauseRequested)this.pause();
  }
  dispose(){this.clear();this.cleanup.forEach(f=>f());}
}
