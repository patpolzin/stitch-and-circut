import { BOSSES, BOSS_STORIES } from "../../levels/bosses";
import { neighbors, patternBook, sampler } from "./circle";
import {favorite} from "./memories";
import type { Progress } from "./progress";
import { colors, festival, festivals, flowers, homes, mendHome, ornaments, tend, celebrate } from "./villageState";
import { fabric, flowerIcon, guest, hamlet, welcome } from "./villageArt";

type Friend={
  name:string;
  arrived:boolean;
  hint:string;
  line:string;
  task:string;
  done:boolean;
  reply:string;
  destination:string;
};

const discovery=(p:Progress,key:string)=>p.finds.some(s=>s.startsWith(key+"-"));

/** Stable order doubles as the order of keepsake flags over the village. */
export function villagers(p:Progress):Friend[]{
  const v=p.village;
  const residents=neighbors(p).map(n=>({
    name:n.name,arrived:true,hint:"",line:n.before,task:n.task,done:n.done,reply:n.after,destination:"map"
  }));
  const guests:Friend[]=[
    {name:"Fern",arrived:v.seasons.length>0,hint:"Match the three flowers in the garden to invite a guest.",
      line:"Our seeds blew away. Will you look inside the little pockets along the road?",
      task:"Find a loose thread or a hidden pocket and finish the course.",
      done:discovery(p,"discovery")||Object.values(p.courses).some(c=>c.discoveries?.includes("pocket")),
      reply:"A seed! It’s no bigger than a knot. Let’s plant it beside our front steps.",destination:"map"},
    {name:"Wisp",arrived:p.weave.patches.length>=3||discovery(p,"mastery"),
      hint:"Earn three different Endless Weave patches or finish a mastery path.",
      line:"I make maps of the night. My pencil has run out of stars.",
      task:"Ride a machine together and bring home a sky thread.",done:Object.values(p.courses).some(c=>c.skyThread),
      reply:"I’ve drawn us a way home. See the tiny star at the end? That’s Circuit’s antenna.",destination:"map"}
  ];
  const errands:[string,boolean,string,string][]=[
    ["Mend Pip’s shop.",v.homes.includes(0),"I used to trip over every loose end. Now I tie them into bows.","home"],
    ["Collect six golden spools across any courses.",Object.values(p.courses).reduce((n,c)=>n+c.spools,0)>=6,
      "Six spools, six notes. Turn the handle and the mill plays our tune.","map"],
    ["Restore Luma’s lamp.",v.homes.includes(2),"The little moths like to gather here for bedtime stories.","home"],
    ["Earn the patterns from all six courses.",patternBook(p).every(b=>b.unlocked),
      "I tucked a scrap of every place we’ve been inside our quilt.","map"]
  ];
  const menders=BOSS_STORIES.map((s,i)=>{
    const [task,done,reply,destination]=errands[i];
    return {name:s.name,arrived:p.bosses.includes(BOSSES[i].level.id)||(i===0&&!!p.tanglekeeper),
      hint:s.intro,line:s.after,task,done,reply,destination};
  });
  return [...residents,...guests,...menders];
}

/** Practice uses the same invitations and story state as the village sheet. */
export const visitorColumns=[9,39,71,17,24,30,45,59,79];
export function visitors(p:Progress):ReturnType<typeof neighbors>{
  const original=neighbors(p);
  const extras=villagers(p).flatMap((n,i)=>i<3||!n.arrived?[]:[{
    name:n.name,col:visitorColumns[i],quest:n.task,task:n.task,
    before:n.task,done:n.done,after:n.reply
  }]);
  return [...original,...extras];
}

export function raiseFlag(p:Progress,i:number){
  const n=villagers(p)[i];
  if(!n?.arrived||!n.done||p.village.pennants.includes(i))return false;
  p.village.pennants.push(i);
  return true;
}

const sections=["Cottage","Garden","Friends","Quilt"];
const next=(text:string,destination:string)=>`<button class="sc-action" data-ui="${destination}">${text} →</button>`;
const visitorTag=(n:Friend,i:number)=>n.arrived?n.name:i<5?"Mystery visitor":n.name;

function cottagePage(p:Progress){
  const v=p.village;
  const count=patternBook(p).filter(b=>b.unlocked).length;
  return `<div class="sc-choices">
    ${(["roof","door","ornament"] as const).map((piece,i)=>{
      const j=v[piece];
      return `<button data-sc="${piece}" aria-label="Change ${piece}, now ${(i===2?ornaments:colors)[j]}">
        <small>${["Roof","Door","Trim"][i]}</small>
        <b>${i===2?"":`<i style="--swatch:${fabric[j]}"></i>`}${(i===2?ornaments:colors)[j]}</b>
      </button>`;
    }).join("")}
  </div>
  <div class="sc-stats"><h3>Restore the village</h3><b>${count} / 6 patterns</b></div>
  <div class="sc-houses">
    ${homes.map((house,i)=>{
      const fixed=v.homes.includes(i),ready=count>i;
      return `<button data-sc="mend-${i}" ${fixed||!ready?"disabled":""} class="${fixed?"sc-mended":""}">
        ${guest(i)}<b>${house}</b>
        <small>${fixed?"✓ Mended":ready?"Mend now":i===0?"1 pattern":(i+1)+" patterns"}</small>
      </button>`;
    }).join("")}
  </div>
  <p>${v.homes.length===3?"The shop is open, the post is running and Luma’s lamp is lit.":"Finish a course with a spool or secret to learn a pattern. You keep it when you mend."}</p>
  ${v.homes.length===3?next("Visit the playground","practice"):next("Find patterns","map")}`;
}

function gardenPage(p:Progress,date:Date){
  const v=p.village,f=festival(date),won=f.week===v.week;
  return `<div class="sc-stats"><h3>${f.name} garden</h3><b>${v.seasons.length} / 4 lights</b></div>
    <p>${won?"The festival lantern is lit! Grow a new bouquet or visit Fern.":"Tap a pot to plant, water, then change the bloom. Match this week’s bouquet to light a lantern."}</p>
    <div class="sc-bouquet">${f.goal.map((n,i)=>`<div>
      <b>${flowerIcon(n)} ${flowers[n-2]}</b>
      <button data-sc="bed-${i}" ${n===v.beds[i]?'class="sc-mended"':""} aria-label="Pot ${i+1}. ${potName(v.beds[i])}. Goal is ${flowers[n-2]}.">
        ${n===v.beds[i]?"✓ ":""}${potName(v.beds[i])}
      </button></div>`).join("")}</div>
    ${won?'<button class="sc-action" data-sc="guest-3">Visit Fern →</button>':
      '<small>A fresh bouquet every Monday. Your flowers stay.</small>'}`;
}
const potName=(n:number)=>n===0?"Plant":n===1?"Water":flowers[n-2];

function friendsPage(p:Progress,selected:number){
  const friends=villagers(p),n=friends[selected],claimed=p.village.pennants.includes(selected);
  const destination=n.arrived?n.destination:selected===3?"garden":selected===4?"endless":"bosses";
  const target=destination==="home"?'<button class="sc-action" data-sc="section-0">Go to cottage →</button>':
    destination==="garden"?'<button class="sc-action" data-sc="section-1">Visit garden →</button>':
    next(destination==="map"?"Open map":destination==="bosses"?"Meet the menders":"Play Endless Weave",destination);
  return `<div class="sc-stats"><h3>Our neighbors</h3><b>${p.village.pennants.length} / 9 flags</b></div>
    <div class="sc-visitors">
      ${friends.map((m,i)=>`<button data-sc="guest-${i}" aria-label="${visitorTag(m,i)}${!m.arrived?" · away":m.done&&!p.village.pennants.includes(i)?" · flag ready":""}" aria-pressed="${i===selected}" class="${m.arrived?"":"sc-away"}">
        ${guest(i)}${!m.arrived?"<span>?</span>":p.village.pennants.includes(i)?"<span>✓</span>":m.done?"<span>!</span>":""}
      </button>`).join("")}
    </div>
    <h4>${visitorTag(n,selected)}</h4>
    <p>${!n.arrived?n.hint:claimed?"“"+n.reply+"”":n.line}</p>
    ${n.arrived&&!claimed&&!n.done?`<b>${n.task}</b>`:""}
    ${claimed?'<small>✓ A friendship flag flies over the village.</small>':n.arrived&&n.done?
      `<button class="sc-action" data-sc="claim-${selected}">Raise a friendship flag</button>`:target}`;
}

function quiltPage(p:Progress){
  const runs=Object.values(p.courses);
  const medals=runs.reduce((n,r)=>n+r.medals,0),gold=runs.reduce((n,r)=>n+r.spools,0);
  const faces=villagers(p);
  return `<div class="sc-stats"><h3>Our trophy quilt</h3><b>${medals} / 18 medals</b></div>
    ${sampler(p)}
    <div class="sc-stats sc-totals"><b>${gold} / 18 spools</b><b>${p.weave.patches.length} / 36 patches</b></div>
    <div class="sc-crests">${BOSS_STORIES.map((s,i)=>`<button data-sc="guest-${5+i}" class="${faces[5+i].arrived?"":"sc-away"}">
      ${guest(5+i)}<b>${s.crest}</b>
    </button>`).join("")}</div>
    <p>${p.village.seasons.length?"Festival lights · "+p.village.seasons.map(s=>festivals[s]).join(" · "):"Grow the festival bouquet for your first light."}</p>
    ${next("Read the pattern stories","circle")}`;
}

function content(p:Progress,section:number,selected:number,line:string,cheer:boolean,date:Date){
  const f=festival(date);
  const waiting=villagers(p).some((n,i)=>n.arrived&&n.done&&!p.village.pennants.includes(i));
  return `<header class="patch-head"><button data-ui="circle">← Letters</button><h2>Our village</h2><button data-ui="map">Map →</button></header>
    <div class="sc-split">
      <div>
        <div class="sc-scene">
          ${hamlet(p,f.season)}
          <canvas width="720" height="416" aria-hidden="true" class="${cheer?"sc-cheer":""}"></canvas>
          <button data-ui="wardrobe" aria-label="Dress Stitch and Circuit" class="sc-stitch"></button>
          <button data-sc="circuit" aria-label="Talk to Circuit" class="sc-buddy"></button>
          <div class="sc-pots">${p.village.beds.map((n,i)=>`<button data-sc="pot-${i}" aria-label="Garden pot ${i+1}. ${potName(n)}."></button>`).join("")}</div>
          <button data-sc="cottage" aria-label="Redecorate the cottage" class="sc-cottage"></button>
        </div>
        <div class="sc-bubble" role="status"><b>Circuit</b> ${line}</div>
      </div>
      <div class="sc-content">
        <nav aria-label="Village activities">${sections.map((s,i)=>`<button data-sc="section-${i}" aria-pressed="${i===section}">${s}${i===2&&waiting?" •":""}</button>`).join("")}</nav>
        <div class="sc-panel">${section===0?cottagePage(p):section===1?gardenPage(p,date):section===2?friendsPage(p,selected):quiltPage(p)}</div>
      </div>
    </div>`;
}

const quips=[
  "I counted the stars twice. One was my antenna.",
  "Pip gave me a biscuit. I saved it for you.",
  "The shortest way home is holding hands.",
  "I’m a very good watering can. Mostly.",
  "I hid a button under the porch. For emergencies."
];
const tips=[
  "Tap the roof, door or trim to try a new look.",
  "I’ll water the sprouts. You pick the colors.",
  "A flag for every friend. Who’s at the door?",
  "Each square is a place we’ve been together."
];

export function mountVillage(overlay:HTMLElement,p:Progress,save:()=>void){
  overlay.innerHTML='<section class="patch-page sc-village" role="dialog" aria-modal="true" aria-label="Our village"></section>';
  const page=overlay.querySelector<HTMLElement>(".sc-village")!;
  let section=0,selected=0,chat=0;
  const conversation=[
    favorite(p.memory),
    p.finds.includes("discovery-1")?"I borrowed a seed from the library. Do we return a tree?":"",
    p.memory.catches?"Remember when I caught you? My elbows still squeak.":"",
    p.bosses.length===4?"I’m setting four extra places for supper.":"",
    ...quips
  ].filter(Boolean);
  function show(line:string,cheer=false,focus?:string){
    const date=new Date();
    const award=celebrate(p.village,date);
    if(award)save();
    page.innerHTML=content(p,section,selected,award?"The festival lights are on!":line,cheer||award,date);
    welcome(page.querySelector<HTMLCanvasElement>("canvas")!,p,cheer||award);
    if(focus)page.querySelector<HTMLButtonElement>(`[data-sc="${focus}"]:enabled`)?.focus({preventScroll:true});
  }
  show("We’re home! Tap our house to paint it, or tap me to chat.");
  page.addEventListener("click",event=>{
    const button=(event.target as Element).closest<HTMLButtonElement>("[data-sc]");
    if(!button||button.disabled)return;
    const action=button.dataset.sc!;
    const [key,item]=action.split("-");
    const i=Number(item);
    let line="",changed=false,cheer=false;
    const v=p.village;
    switch(key){
      case "section":section=i;break;
      case "cottage":
        if(section===0){v.roof=(v.roof+1)%4;changed=true;line="A fresh coat of "+colors[v.roof]+" paint.";}
        section=0;break;
      case "guest":section=2;selected=i;break;
      case "claim":
        if(raiseFlag(p,i)){
          changed=cheer=true;
          line=v.pennants.length===9?"A full string of flags! We saved the last stitch for you.":"I tied a double knot. That flag will stay.";
        }
        break;
      case "circuit":line=conversation[chat++%conversation.length];cheer=true;break;
      case "roof":case "door":case "ornament":
        v[key]=(v[key]+1)%4;
        changed=true;
        line=["You picked my favorite.","Our house looks so happy!","I can see it from the canopy."][["roof","door","ornament"].indexOf(key)];
        break;
      case "mend":
        changed=cheer=mendHome(p,i);
        line=changed?homes[i]+" is back! Look at the windows.":"Find another pattern on the map.";
        break;
      // Tapping either the illustrated pot or its labeled control tends it.
      case "pot":case "bed":{
        if(section!==1){section=1;break;}
        const bright=tend(v,i,new Date());
        changed=true;
        cheer=bright;
        line=bright?"The lantern is lit! Fern’s at the gate.":v.beds[i]===1?"A sprout! Pass me the watering can.":potName(v.beds[i])+" in pot "+(i+1)+".";
        break;
      }
      default:return;
    }
    if(changed)save();
    const target=key==="guest"?"guest-"+i:key==="claim"?"guest-"+i:key==="mend"?"section-0":action;
    show(line||tips[section],cheer,target);
  });
}
