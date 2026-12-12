import {COURSES} from "../../levels/yarnbound";
import {daily,MODIFIERS} from "./runs";
import type {Progress} from "./progress";

export type Attempts=Record<string,number>;
export function readAttempts(value:unknown){
  const clean:Attempts={};
  if(value&&typeof value==="object")for(const [key,result] of Object.entries(value)){
    if(/^(\d{4}-\d\d-\d\d|remix-[0-5])$/.test(key)&&Number.isSafeInteger(result)&&result>=0)clean[key]=result;
  }
  return clean;
}
// Reserve before the first tick. A lost tab counts as an attempt.
export function reserve(attempts:Attempts,day:string){
  if(Object.hasOwn(attempts,day))return false;
  attempts[day]=0;
  return true;
}
const seconds=(ms:number)=>(ms/1000).toFixed(2)+" s";
export function challengePage(p:Progress,date:Date){
  const d=daily(date),record=p.attempts[d.day];
  return `<section class="yb-panel" role="dialog" aria-label="Thread runs">
    <div class="yb-kicker">DAILY THREAD · ${d.day} UTC</div><h2>${COURSES[d.index].level.name}</h2>
    <p>${d.rule}</p>
    <p>${record===undefined?"First start counts on this device, even if you leave. One life.":record?"First run · "+seconds(record):"First attempt used."} Solo with Circuit.</p>
    <button data-ui="daily" class="yb-primary">${record===undefined?"Start daily":"Practice daily"} ↗</button>
    <h3>Time trials & harder remixes</h3>
    <p>Race your best clean ghost or tackle extra obstacles. Finish the original to open its remix.</p>
    <label>Remix variation <select data-rule><option value="">Course default</option>
    ${Object.entries(MODIFIERS).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
    ${COURSES.map((c,i)=>{
      const r=p.courses[c.level.id],best=p.attempts["remix-"+i];
      if(i&&!p.courses[COURSES[i-1].level.id])return "";
      return `<button class="yb-secondary" data-ui="trial" data-index="${i}">${c.level.name} <span>${r?.trailTime?seconds(r.trailTime):"Trial"}</span></button>
      ${r?`<button class="yb-text-button" data-ui="remix" data-index="${i}">Remix ${c.number} · ${best?seconds(best):"Play"}</button>`:""}`;
    }).join("")}
    <button data-ui="map" class="yb-secondary">Map</button></section>`;
}
