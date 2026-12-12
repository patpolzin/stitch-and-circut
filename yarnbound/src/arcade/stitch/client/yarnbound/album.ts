import {BOSSES,BOSS_STORIES} from "../../levels/bosses";
import {COURSES} from "../../levels/yarnbound";
import {wonderCourse} from "../../levels/wonders";
import {bossPortrait} from "./encounterDraw";
import {landscape} from "./patches";
import type {Progress} from "./progress";
import {reward} from "./wardrobe";
import type {StitchSim} from "../../sim/sim";
import type {SimEvent} from "../../sim/core/events";

const seconds=(n:number)=>(n/1000).toFixed(2)+" s";
const tab=(ui:string,label:string,kind="secondary")=>`<button data-ui="${ui}" class="yb-${kind}">${label}</button>`;

export function guardians(p:Progress){
  return `<section class="yb-panel guardians" role="dialog" aria-label="Mending Room">
    <div class="yb-kicker">${p.bosses.length} / 4 FRIENDS HOME</div><h2>Mending Room</h2>
    <p>Four tangled stories. Bring the guardians back to the village.</p>
    ${BOSS_STORIES.map((b,i)=>{
      const done=p.bosses.includes(BOSSES[i].level.id);
      return `<button class="guardian-card" data-ui="guardian-${i}">
        ${bossPortrait(i)}<span><b>${b.name}</b><small>${done?"✓ "+b.crest:["Jump on the cap","Time the wheel","Chase the lights","Swing through tears"][i]}</small></span>→</button>`;
    }).join("")}
    ${tab("rush","Boss rush · "+(p.rushBest?seconds(p.rushBest):"All four"),"primary")}
    <p class="yb-help">Race the clock across four rooms. Retries add five seconds.</p>
    <div class="seam-actions">${tab("map","Map")}${tab("village","Village")}</div>
  </section>`;
}

export function welcomeBoss(p:Progress,i:number){
  const key=BOSSES[i].level.id;
  if(!p.bosses.includes(key))p.bosses.push(key);
  if(i===0)p.tanglekeeper=true;
  reward(p.wardrobe,key+"-crest",6);
}

export function bossResult(p:Progress,i:number,rush:number|null,elapsed:number){
  const story=BOSS_STORIES[i],last=i===BOSSES.length-1;
  const best=rush!==null&&Number.isSafeInteger(rush)&&rush>0&&last&&(!p.rushBest||rush<p.rushBest);
  if(best)p.rushBest=rush!;
  return `<section class="yb-panel guardians" role="dialog" aria-label="Guardian mended">
    <div class="yb-kicker">${rush!==null?"BOSS RUSH · "+(i+1)+" / 4":"BACK IN THE CIRCLE"}</div>
    <div class="guardian-medal">${bossPortrait(i)}</div>
    <h2>${story.name}</h2><p>${story.after}</p>
    <div class="weave-bonus">${story.crest} · ${seconds(rush??elapsed)}${best?" · New record":""}</div>
    ${rush!==null&&!last?tab("rush-next","Next · "+BOSS_STORIES[i+1].name,"primary"):tab("village","Visit the village","primary")}
    ${tab("bosses","Mending Room")}
    ${tab("map","Patchwork map","text-button")}
  </section>`;
}

// A clean line spans three distinct landmarks. The number of button taps or
// time spent on the start screen can never count as a completed sequence.
export class RibbonRun {
  stamps=new Set<number>();
  broken=false;
  last=-1;
  perfects=0;
  track(sim:StitchSim,events:SimEvent[]){
    for(const e of events){
      if("body" in e&&e.body!=="stitch")continue;
      if(e.type==="trick"&&e.kind==="perfect")this.perfects++;
      if(e.type==="unraveled"||e.type==="doomed"||e.type==="popped")this.broken=true;
      if(e.type!=="trick"&&e.type!=="stomped"&&e.type!=="duo"&&e.type!=="springBounced"&&
         e.type!=="spoolTaken"&&!(e.type==="jumped"&&e.sling)&&
         !(e.type==="wonder"&&e.action==="mastery"))continue;
      const col=Math.floor(sim.bodies.stitch.pos.x/96);
      if(this.stamps.has(col)||sim.tick-this.last<18&&this.last>=0)continue;
      this.stamps.add(col);this.last=sim.tick;
    }
  }
  bank(p:Progress,sim:StitchSim,index:number,fresh:boolean){
    const w=sim.wonders;
    if(!w||index<0||sim.outcome?.result!=="complete")return [];
    const earned:string[]=[];
    const stamp=(type:string,label:string)=>{
      const id=type+"-"+(index+1);
      if(p.finds.includes(id))return;
      p.finds.push(id);reward(p.wardrobe,id,3);earned.push(label);
    };
    if(w.mastery)stamp("mastery",w.course.name);
    if(w.discovery)stamp("discovery",w.course.secret);
    if(fresh&&!this.broken&&this.stamps.size>=3&&this.perfects>0&&!sim.outcome.stats.deaths)
      stamp("perfect","Perfect weave");
    return earned;
  }
}
export function album(p:Progress){
  return `<section class="yb-panel guardians route-book" role="dialog" aria-label="Ribbon hunt">
    <div class="yb-kicker">${p.finds.length} / 18 RIBBONS</div><h2>Ribbon hunt</h2>
    <p>Park at a striped spindle with Circuit nearby. Hold Yarn to wind it. Take the high path or stop at the loose bow and pull.</p>
    <details><summary>How to earn a perfect weave</summary>
    <p>Land tricks in three different places, including one perfect release. Finish without snapping a line, falling into danger or retrying. A new ribbon pays three buttons.</p></details>
    ${COURSES.map((c,i)=>{
      const info=wonderCourse(c.level)!;
      const open=!i||!!p.courses[COURSES[i-1].level.id];
      const stamp=(id:string)=>p.finds.includes(id+"-"+(i+1))?"✓ ":"○ ";
      return `<button class="guardian-card" data-course="${i}" ${open?"":"disabled"}>${landscape(i)}<span><b>${c.level.name}</b>
        <small>${stamp("mastery")}${info.name}<br>${stamp("discovery")}${info.secret}<br>${stamp("perfect")}Perfect weave</small></span>${open?"→":""}</button>`;
    }).join("")}
    ${tab("map","Patchwork map")}</section>`;
}
