import { makeKnitBit } from "../../sim/actor/knitbit";
import { drawRobot } from "./knitbit";

// No runtime switch, provider, credential or checkout UI. Enabling payments
// requires separate owner approval and a new implementation.
export const REAL_MONEY_ENABLED = false as const;
export const checkout = () => ({enabled: REAL_MONEY_ENABLED, status:"unavailable"} as const);

type Slot="yarn"|"paint"|"hat"|"pattern";
type Item={
  id:string; slot:Slot; name:string; value:string;
  price?:number; earned?:number; patterns?:number; patches?:number;
};
const items:Item[]=[
  {id:"spruce",slot:"yarn",name:"Spruce tip",value:"#218875",earned:0},
  {id:"berry",slot:"yarn",name:"Bramble jam",value:"#bb326e",price:10},
  {id:"honey",slot:"yarn",name:"Honeycomb",value:"#f6bc44",price:15},
  {id:"mint",slot:"paint",name:"Mint enamel",value:"#55d3ac",price:15},
  {id:"lilac",slot:"paint",name:"Lilac glaze",value:"#bf9cf7",price:20},
  {id:"stripe",slot:"pattern",name:"Ribbon stripe",value:"stripe",patterns:1},
  {id:"check",slot:"pattern",name:"Picnic check",value:"check",patterns:3},
  {id:"cap",slot:"hat",name:"Bobble hat",value:"beanie",earned:10},
  {id:"sunset",slot:"yarn",name:"Last light",value:"#ff754b",earned:30},
  {id:"peach",slot:"paint",name:"Peach fizz",value:"#ff9b75",earned:45},
  {id:"crest",slot:"hat",name:"Solstice crown",value:"crown",earned:60},
  {id:"sky",slot:"paint",name:"Polar night",value:"#4165a9",earned:90},
  {id:"iris",slot:"yarn",name:"Wild iris",value:"#7850bd",patches:6},
  {id:"azure",slot:"paint",name:"Bluebird",value:"#17b1e5",patches:18},
  {id:"quilt",slot:"pattern",name:"All together",value:"quilt",patches:36},
];
const labels={yarn:"Yarn",paint:"Paint",hat:"Hats",pattern:"Scarves"};
const slots:Slot[]=["yarn","paint","hat","pattern"];
export type Wardrobe={
  buttons:number;
  earned:number;
  rewards:Record<string,number>;
  owned:string[];
  wearing:Partial<Record<Slot,string>>;
};

const validKey=(key:string)=>/^[\w.:/-]{1,96}$/.test(key)&&!Object.hasOwn(Object.prototype,key);
export function reward(w:Wardrobe,key:string,amount:number):void {
  if(!validKey(key)||Object.hasOwn(w.rewards,key)||!Number.isSafeInteger(amount)||amount<=0||
     !Number.isSafeInteger(w.earned+amount))return;
  w.rewards[key]=amount;
  w.earned+=amount;
  w.buttons+=amount;
}

export function quiltGift(count:number){
  const gifts=items.filter(i=>i.patches);
  const at=gifts.find(i=>i.patches===count);
  const next=gifts.find(i=>i.patches!>count);
  return {now:at?.name,next:next?next.name+" at "+next.patches+" patches":"All gifts unlocked"};
}

function unlocked(w:Wardrobe,item:Item,patterns:number):boolean {
  if(item.price)return w.owned.includes(item.id);
  if(item.patches){
    const count=Array.from({length:36},(_,n)=>w.rewards["quilt-"+n]).filter(Boolean).length;
    return count>=item.patches;
  }
  if(item.patterns)return patterns>=item.patterns;
  return w.earned>=(item.earned??0);
}

export function buyOrWear(w:Wardrobe,id:string,patterns:number):void {
  const item=items.find(i=>i.id===id);
  if(!item)return;
  if(!unlocked(w,item,patterns)){
    if(!item.price||w.buttons<item.price)return;
    w.buttons-=item.price;
    w.owned.push(id);
  }
  if(w.wearing[item.slot]===id)delete w.wearing[item.slot];
  else w.wearing[item.slot]=id;
}

/** Restore from the grant ledger. Spendable balance and season totals are derived. */
export function parseWardrobe(raw:unknown):Wardrobe {
  const w:Wardrobe={buttons:0,earned:0,rewards:{},owned:[],wearing:{}};
  if(!raw||typeof raw!=="object")return w;
  const saved=raw as Partial<Wardrobe>;
  if(saved.rewards&&typeof saved.rewards==="object"&&!Array.isArray(saved.rewards)){
    for(const [key,amount] of Object.entries(saved.rewards))reward(w,key,amount);
  }
  for(const item of items){
    if(item.price&&Array.isArray(saved.owned)&&saved.owned.includes(item.id)&&w.buttons>=item.price){
      w.owned.push(item.id);
      w.buttons-=item.price;
    }
    // Pattern unlocks live in the course book, never spend currency.
    if(saved.wearing?.[item.slot]===item.id&&unlocked(w,item,6))w.wearing[item.slot]=item.id;
  }
  return w;
}

export function appearance(w:Wardrobe){
  const value=(slot:Slot)=>items.find(i=>i.id===w.wearing[slot]&&i.slot===slot)?.value??"";
  return {yarn:value("yarn"),paint:value("paint"),hat:value("hat"),pattern:value("pattern")};
}

/** A temporary outfit, including locked pieces. Never mutate the save on selection. */
export function tryOn(w:Wardrobe,id:string){
  const item=items.find(i=>i.id===id);
  return appearance(item?{...w,wearing:{...w.wearing,[item.slot]:id}}:w);
}

function terms(w:Wardrobe,item:Item,patterns:number) {
  if(w.wearing[item.slot]===item.id)return "Wearing";
  if(unlocked(w,item,patterns))return item.price?"Owned":item.earned===0?"Free":"Unlocked";
  if(item.price)return item.price+" buttons";
  if(item.patches)return item.patches+" patches";
  if(item.patterns)return item.patterns===1?"1 pattern":item.patterns+" patterns";
  return item.earned+" earned";
}

function swatch(item:Item) {
  if(item.value.startsWith("#"))return `<i style="--dye:${item.value}" class="pip-dye" aria-hidden="true"></i>`;
  if(item.slot==="pattern")return `<i class="pip-${item.value}" aria-hidden="true"></i>`;
  const icon=item.id==="cap"?
    '<circle cx="12" cy="4" r="3" fill="#ffe4a2"/><path d="M4 17 Q5 6 12 6 T20 17Z" fill="#ee9189"/><path d="M10 7L8 15M14 7L16 15"/><rect x="2" y="15" width="20" height="6" rx="2.5" fill="#ffc4ac"/>':
    '<path d="M2 6L8 12 12 4 16 12 22 6 20 20H4Z" fill="#ffcd54"/><circle cx="12" cy="15" r="2" fill="#d96245"/>';
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#754f38" stroke-linejoin="round" stroke-width="1.3">${icon}</svg>`;
}

function claim(w:Wardrobe,item:Item,patterns:number){
  const wearing=w.wearing[item.slot]===item.id;
  if(unlocked(w,item,patterns))return {label:wearing?"Take off":"Wear now",enabled:true};
  if(item.price){
    const needed=item.price-w.buttons;
    return needed<=0?{label:"Buy & wear · "+item.price+" buttons",enabled:true}:
      {label:"Need "+needed+(needed===1?" more button":" more buttons"),enabled:false};
  }
  return {label:"Unlock at "+terms(w,item,patterns),enabled:false};
}

// Compare the operation the player saw with the latest save under the shared lock.
// A second tab's purchase cannot turn a pending buy into a take-off or a double debit.
export function confirmWardrobe(w:Wardrobe,id:string,patterns:number,shown:string){
  const item=items.find(i=>i.id===id);
  if(!item||terms(w,item,patterns)!==shown||!claim(w,item,patterns).enabled)return false;
  buyOrWear(w,id,patterns);
  return true;
}

function season(w:Wardrobe){
  const gifts=items.filter(i=>!!i.earned).sort((a,b)=>a.earned!-b.earned!);
  const next=gifts.find(i=>i.earned!>w.earned);
  const target=(next??gifts[gifts.length-1]).earned!;
  return `<footer class="pip-season">
    <div><strong>Solstice</strong><span>${next?"Next · "+next.name:"All gifts unlocked"}</span>
    <b>${w.earned} / ${target}</b></div>
    <progress aria-label="Button earnings toward the next gift" value="${Math.min(target,w.earned)}" max="${target}"></progress>
    <small>Earn 10 buttons per new course. Spending keeps your place.</small>
  </footer>`;
}

function content(w:Wardrobe,patterns:number,slot:Slot,id:string,message:string) {
  const item=items.find(i=>i.id===id);
  const action=item?claim(w,item,patterns):null;
  const owner=slot==="yarn"||slot==="pattern"?"Stitch":"Circuit";
  const label=item?owner+" · "+item.name:"Choose a piece to try on";
  const balance=`<svg aria-hidden="true" viewBox="0 0 24 24" fill="#f1af42" stroke="#815525"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="7.4" fill="#ffd979"/><path stroke-width="2.5" stroke-linecap="round" d="M10 10h.1M14 10h.1M10 14h.1M14 14h.1"/></svg>`;
  return `<header class="pip-heading">
    <button type="button" data-ui="map" aria-label="Back to map">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 5L3 12 10 19M3 12H21"/></svg>
    </button>
    <h2>Wardrobe</h2>
    <strong aria-label="${w.buttons} buttons to spend">${balance}${w.buttons}</strong>
  </header>
  <div class="pip-stage">
    <canvas width="660" height="256" role="img" aria-label="${item?"Trying on "+item.name+" for "+owner:"Stitch and Circuit in their current outfits"}"></canvas>
    <div role="status">${message||label}</div>
  </div>
  <div class="pip-palette">
    <div class="pip-slots" role="group" aria-label="Choose a category">
      ${slots.map(s=>`<button type="button" data-slot="${s}" aria-pressed="${s===slot}">${labels[s]}</button>`).join("")}
    </div>
    ${slots.map(s=>`<div class="pip-swatches" ${s===slot?"":"hidden"} role="group" aria-label="${labels[s]}">
      ${items.filter(i=>i.slot===s).map(i=>`<button type="button" data-item="${i.id}" aria-pressed="${i.id===id}">
        ${swatch(i)}<span><strong>${i.name}</strong><small>${terms(w,i,patterns)}</small></span>
      </button>`).join("")}
    </div>`).join("")}
    ${slot==="pattern"?`<small>Patterns · ${patterns} / 6. Finish with a spool, sky thread or secret.</small>`:""}
    <button class="pip-confirm" type="button" data-confirm ${action?.enabled?"":"disabled"}>${action?.label??"Select an item"}</button>
  </div>
  ${season(w)}`;
}

export function wardrobePage(w:Wardrobe,patterns:number):string {
  return `<section class="yb-wardrobe" role="dialog" aria-modal="true" aria-label="Pip’s wardrobe">
    ${content(w,patterns,"yarn","","")}</section>`;
}

function drawStand(canvas:HTMLCanvasElement,w:Wardrobe,id:string,celebrate:boolean) {
  const c=canvas.getContext("2d");
  if(!c)return;
  c.setTransform(2,0,0,2,0,0);
  const clothes=tryOn(w,id);
  const stitch=makeKnitBit("stitch",{x:116,y:107});
  const circuit=makeKnitBit("circuit",{x:215,y:107});
  stitch.grounded=circuit.grounded=true;
  circuit.facing=-1;
  // A low garland and a pair of round, stitched cushions frame the actual outfits.
  for(const x of [116,215]){
    c.beginPath();
    c.ellipse(x,115,44,9,0,0,2*Math.PI);
    c.fillStyle=x===116?"#f9ad95":"#99d6d5";
    c.fill();
    c.strokeStyle="#476458";
    c.lineWidth=1.4;
    c.stroke();
    c.setLineDash([3,3]);
    c.beginPath();
    c.ellipse(x,114,39,6,0,0,2*Math.PI);
    c.strokeStyle="#fff6da";
    c.stroke();
    c.setLineDash([]);
  }
  for(const flip of [false,true]){
    c.save();
    if(flip){c.translate(330,0);c.scale(-1,1);}
    c.strokeStyle="#4c7569";
    c.lineWidth=1.4;
    c.beginPath();c.moveTo(0,21);c.quadraticCurveTo(55,28,113,-8);c.stroke();
    for(const [i,color] of ["#d86855","#fac450","#367d72","#cf6190"].entries()){
      const t=(i+.7)/5;
      const x=110*t+3*t*t,y=21+14*t-43*t*t;
      c.beginPath();c.moveTo(x-7,y+1);c.lineTo(x+3,y+14);c.lineTo(x+7,y-2);c.closePath();
      c.fillStyle=color;c.fill();
    }
    c.restore();
  }
  drawRobot(c,stitch,8,0,2.72,null,false,celebrate?"happy":"neutral",0,null,clothes);
  drawRobot(c,circuit,19,0,2.72,null,false,celebrate?"happy":"curious",0,null,clothes);
  if(!celebrate)return;

  // Cheer once on a committed outfit. Static hearts also mark success in calmer mode.
  const calm=canvas.closest(".calmer-effects")||window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  for(const x of [55,165,275]){
    const heart=document.createElement("i");
    heart.className="pip-heart";
    heart.setAttribute("aria-hidden","true");
    heart.style.left=(x/3.3)+"%";
    heart.style.top=x===165?"26%":"43%";
    canvas.after(heart);
    if(!calm&&heart.animate)heart.animate(
      [{transform:"translate(-50%,10px) scale(.4) rotate(45deg)",opacity:0},
        {transform:"translate(-50%,-6px) scale(1.15) rotate(45deg)",opacity:1,offset:.6},
        {transform:"translate(-50%,0) rotate(45deg)"}],
      {duration:410,delay:x===165?0:90,easing:"ease-out",fill:"backwards"});
  }
}

type Stock = {w:Wardrobe;patterns:number};
export function mountWardrobe(overlay:HTMLElement,read:()=>Stock,save:()=>void){
  let slot:Slot="yarn",id="",pending=false;
  let {w,patterns}=read();
  overlay.innerHTML=wardrobePage(w,patterns);
  overlay.scrollTop=0;
  const panel=overlay.querySelector<HTMLElement>(".yb-wardrobe")!;
  const show=(focus:string,message="",happy=false)=>{
    panel.innerHTML=content(w,patterns,slot,id,message);
    drawStand(panel.querySelector("canvas")!,w,id,happy);
    panel.querySelector<HTMLButtonElement>(focus)?.focus({preventScroll:true});
  };
  drawStand(panel.querySelector("canvas")!,w,id,false);
  panel.querySelector<HTMLButtonElement>("[data-ui=map]")!.focus({preventScroll:true});
  panel.addEventListener("click",event=>{
    const button=(event.target as Element).closest<HTMLButtonElement>("[data-slot],[data-item],[data-confirm]");
    if(!button)return;
    event.stopPropagation();
    if(pending)return;
    if(button.dataset.slot){
      slot=button.dataset.slot as Slot;
      id="";
      show(`[data-slot="${slot}"]`);
    }else if(button.dataset.item){
      id=button.dataset.item;
      show(`[data-item="${id}"]`);
    }else{
      const item=items.find(i=>i.id===id);
      if(!item)return;
      const shown=terms(w,item,patterns);
      pending=true;
      button.disabled=true;
      const commit=()=>{
        if(!panel.isConnected)return;
        ({w,patterns}=read());
        const ok=confirmWardrobe(w,id,patterns,shown);
        if(ok)save();
        const focus=`[data-item="${id}"]`;
        const action=shown==="Wearing"?"Removed":"Wearing";
        id="";
        pending=false;
        show(focus,ok?`${action} · ${item.name}`:"Your wardrobe changed. Try again.",ok);
      };
      if(navigator.locks){
        void navigator.locks.request("yarnbound-wardrobe",commit).catch(()=>{
          pending=false;
          if(panel.isConnected)show(`[data-item="${id}"]`,"Couldn’t change this outfit.");
        });
      }else commit();
    }
  });
}
