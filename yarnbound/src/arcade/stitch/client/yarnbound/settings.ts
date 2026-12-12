import type { AdventureInput } from "./input";
import type { Preferences } from "./progress";
import { TOUCH_ACTIONS, ACTION_NAMES, PAD_NAMES, defaultBindings, defaultTouch, keyLabel, rebind, touchRect, type BindAction, type TouchAction } from "./comfort";

/** Settings operate on the actual controls, so preview and play cannot drift. */
export class AdventureSettings {
  private screen:"none"|"bindings"|"touch"="none";
  private player:0|1=0;
  private waiting:BindAction|null=null;
  private selected:TouchAction="jump";
  private drag:{id:number;action:TouchAction}|null=null;
  private cleanup:(()=>void)[]=[];
  constructor(private root:HTMLElement,private input:AdventureInput,private prefs:Preferences,private changed:()=>void,private back:()=>void){
    const click=(e:MouseEvent)=>{
      const target=(e.target as HTMLElement).closest<HTMLElement>("[data-setting],[data-bind]");
      if(!target)return;
      if(target.dataset.bind){this.waiting=target.dataset.bind as BindAction;this.showBindings();return;}
      switch(target.dataset.setting){
        case "bindings":this.showBindings();break;
        case "touch":this.showTouch();break;
        case "back":this.close();this.back();break;
        case "reset-bindings":this.prefs.comfort.bindings=defaultBindings();this.waiting=null;this.changed();this.showBindings();break;
        case "reset-touch":this.prefs.comfort.touch[this.orientation()]=defaultTouch(this.prefs.leftHanded);this.changed();this.showTouch();break;
        case "auto-touch":this.prefs.comfort.touch[this.orientation()]=null;this.close();this.changed();this.back();break;
      }
    };
    const change=(e:Event)=>{
      const el=e.target as HTMLInputElement|HTMLSelectElement;
      if(el.dataset.setting==="player"){this.player=Number(el.value) as 0|1;this.waiting=null;this.showBindings();}
      if(el.dataset.pad){rebind(this.prefs.comfort.bindings,this.player,"pad",el.dataset.pad as BindAction,Number(el.value));this.changed();this.showBindings();}
      if(el.dataset.setting==="touch-action"){this.selected=el.value as TouchAction;this.showTouch();}
    };
    const slide=(e:Event)=>{
      const el=e.target as HTMLInputElement,field=el.dataset.touch as "x"|"y"|"size"|"opacity"|undefined;
      if(!field)return;
      const layout=this.prefs.comfort.touch[this.orientation()];if(!layout)return;
      layout[this.selected][field]=Number(el.value);this.applyTouch();this.updateOutputs();this.changed();
    };
    const key=(e:KeyboardEvent)=>{
      if(this.screen==="none")return;
      if(this.waiting){
        e.preventDefault();e.stopImmediatePropagation();
        if(e.code==="Escape")this.waiting=null;
        else if(!e.repeat&&!e.metaKey&&!e.altKey&&rebind(this.prefs.comfort.bindings,this.player,"keys",this.waiting,e.code)){
          this.waiting=null;this.changed();
        }
        this.showBindings();
      }else if(e.code==="Escape"){e.preventDefault();e.stopImmediatePropagation();this.close();this.back();}
    };
    const down=(e:PointerEvent)=>{
      if(this.screen!=="touch")return;
      const el=(e.target as HTMLElement).closest<HTMLElement>("[data-action]");if(!el)return;
      e.preventDefault();e.stopImmediatePropagation();this.selected=el.dataset.action as TouchAction;
      this.drag={id:e.pointerId,action:this.selected};el.setPointerCapture(e.pointerId);this.showTouch();
    };
    const move=(e:PointerEvent)=>{
      if(!this.drag||this.drag.id!==e.pointerId)return;
      e.preventDefault();e.stopImmediatePropagation();
      const box=this.root.querySelector<HTMLElement>(".yb-control-row")!.getBoundingClientRect();
      const layout=this.prefs.comfort.touch[this.orientation()];if(!layout)return;
      layout[this.drag.action].x=Math.max(0,Math.min(100,(e.clientX-box.left)/box.width*100));
      layout[this.drag.action].y=Math.max(0,Math.min(100,(e.clientY-box.top)/box.height*100));
      this.applyTouch();this.updateOutputs();
    };
    const up=(e:PointerEvent)=>{if(this.drag?.id!==e.pointerId)return;this.drag=null;this.changed();};
    const listeners:[string,EventListener,boolean][]=[["click",click as EventListener,false],["change",change as EventListener,false],["input",slide as EventListener,false],["keydown",key as EventListener,true],
      ["pointerdown",down as EventListener,true],["pointermove",move as EventListener,true],["pointerup",up as EventListener,true],["pointercancel",up as EventListener,true],["lostpointercapture",up as EventListener,true]];
    for(const [name,fn,capture] of listeners){root.addEventListener(name,fn,capture);this.cleanup.push(()=>root.removeEventListener(name,fn,capture));}
  }
  private orientation():"portrait"|"landscape" {return this.root.clientWidth>this.root.clientHeight?"landscape":"portrait";}
  private panel(html:string){const overlay=this.root.querySelector<HTMLElement>(".yb-overlay")!;overlay.innerHTML=html;overlay.querySelector<HTMLElement>("button,select")?.focus({preventScroll:true});}
  close(){this.screen="none";this.waiting=null;this.drag=null;this.root.classList.remove("editing-touch");this.applyTouch();}
  showBindings(){
    this.screen="bindings";this.root.classList.remove("editing-touch");
    const b=this.prefs.comfort.bindings[this.player];
    this.panel(`<section class="yb-panel yb-options yb-binding-panel" role="dialog" aria-modal="true" aria-label="Remap controls"><div class="yb-kicker">EVERY BUTTON, YOUR WAY</div><h2>Controls</h2>
      <label>Player <select data-setting="player"><option value="0" ${!this.player?"selected":""}>Stitch · player 1</option><option value="1" ${this.player?"selected":""}>Circuit · player 2</option></select></label>
      <p class="yb-help">Choose a key to replace it. Conflicting bindings swap. Escape pauses play and cancels key capture. The left stick also moves.</p>
      <div class="yb-binding-row yb-binding-header"><span>Action</span><span>Keyboard</span><span>Controller</span></div>
      ${[...TOUCH_ACTIONS, "pause" as const].map(a=>`<div class="yb-binding-row"><span>${ACTION_NAMES[a]}</span><button data-bind="${a}" aria-label="Change ${ACTION_NAMES[a]} key">${this.waiting===a?"Press a key…":keyLabel(b.keys[a])}</button><select data-pad="${a}" aria-label="${ACTION_NAMES[a]} controller button">${PAD_NAMES.map((n,i)=>`<option value="${i}" ${b.pad[a]===i?"selected":""}>${n}</option>`).join("")}</select></div>`).join("")}
      <button class="yb-secondary" data-setting="reset-bindings">Restore both players’ defaults</button><button class="yb-primary" data-setting="back">Done <span>✓</span></button></section>`);
    if(this.waiting)this.root.querySelector<HTMLElement>(`[data-bind="${this.waiting}"]`)?.focus({preventScroll:true});
  }
  showTouch(){
    this.screen="touch";this.root.classList.add("editing-touch");this.input.clear();
    const orientation=this.orientation();
    this.prefs.comfort.touch[orientation]??=defaultTouch(this.prefs.leftHanded);
    const b=this.prefs.comfort.touch[orientation]![this.selected];
    this.panel(`<section class="yb-panel yb-options yb-touch-panel" role="dialog" aria-modal="true" aria-label="Adjust touch controls"><div class="yb-kicker">${orientation.toUpperCase()} LAYOUT</div><h2>Make room for your thumbs.</h2><p class="yb-help">Drag the buttons below, or use the sliders. Rotate to edit the other layout. Keep buttons apart so each has its own touch target.</p>
      <label>Button <select data-setting="touch-action">${TOUCH_ACTIONS.map(a=>`<option value="${a}" ${this.selected===a?"selected":""}>${ACTION_NAMES[a]}</option>`).join("")}</select></label>
      ${([["x","Across",0,100,1],["y","Down",0,100,1],["size","Size",44,96,1],["opacity","Opacity",.35,1,.05]] as const).map(([f,label,min,max,step])=>`<label>${label}<input type="range" data-touch="${f}" min="${min}" max="${max}" step="${step}" value="${b[f]}" aria-label="${label}"><output data-touch-output="${f}"></output></label>`).join("")}
      <p class="yb-help" data-touch-warning role="status"></p><button class="yb-text-button" data-setting="reset-touch">Reset this layout</button><button class="yb-text-button" data-setting="auto-touch">Use automatic layout</button><button class="yb-primary" data-setting="back">Save layout <span>✓</span></button></section>`);
    this.applyTouch();this.updateOutputs();
  }
  private updateOutputs(){
    const b=this.prefs.comfort.touch[this.orientation()]?.[this.selected];if(!b)return;
    for(const f of ["x","y","size","opacity"] as const){
      const range=this.root.querySelector<HTMLInputElement>(`[data-touch="${f}"]`),out=this.root.querySelector<HTMLOutputElement>(`[data-touch-output="${f}"]`);
      if(range)range.value=String(b[f]);if(out)out.value=f==="size"?`${b[f]} px`:`${Math.round(b[f]*(f==="opacity"?100:1))}%`;
    }
  }
  applyTouch(){
    const row=this.root.querySelector<HTMLElement>(".yb-control-row")!;
    let layout=this.prefs.comfort.touch[this.orientation()];
    if(this.screen==="touch"&&!layout){layout=defaultTouch(this.prefs.leftHanded);this.prefs.comfort.touch[this.orientation()]=layout;}
    row.classList.toggle("custom-layout",!!layout);
    // Re-evaluate after rotation. Preserve the saved positions for a wider
    // screen, but do not let overlapping buttons capture one another's touches.
    const width=row.clientWidth,height=row.clientHeight;
    const rects=layout?TOUCH_ACTIONS.map(a=>touchRect(layout![a],width,height)):[];
    const overlap=rects.some((a,i)=>rects.some((b,j)=>j>i&&
      Math.abs(a.x-b.x)<(a.size+b.size)/2+4&&Math.abs(a.y-b.y)<(a.size+b.size)/2+4));
    if(overlap&&this.screen!=="touch"){
      layout=null;
      row.classList.remove("custom-layout");
    }
    for(const [i,a] of TOUCH_ACTIONS.entries()){
      const el=this.root.querySelector<HTMLElement>(`[data-action="${a}"]`)!;
      if(!layout){el.removeAttribute("style");el.classList.remove("touch-selected");continue;}
      const r=rects[i];
      Object.assign(el.style,{position:"absolute",left:`${r.x}px`,top:`${r.y}px`,width:`${r.size}px`,height:`${r.size}px`,opacity:String(layout[a].opacity),transform:"translate(-50%, -50%)"});
      el.classList.toggle("touch-selected",this.screen==="touch"&&this.selected===a);
    }
    const warning=this.root.querySelector<HTMLElement>("[data-touch-warning]");
    if(warning)warning.textContent=overlap?"Buttons overlap. We’ll use the automatic layout until you separate them.":"All buttons have separate touch targets.";
    this.input.bindings=this.prefs.comfort.bindings;
  }
  resize(){if(this.screen==="touch"&&!this.drag)this.showTouch();else this.applyTouch();}
  dispose(){this.cleanup.forEach(f=>f());}
}
