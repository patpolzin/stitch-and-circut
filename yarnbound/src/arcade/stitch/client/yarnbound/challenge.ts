import * as Race from "./racing";
import {landscape} from "./patches";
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
  return `<section class="yb-panel weave-page run-sheet" role="dialog" aria-label="Thread runs">
    <div class="yb-kicker">DAILY THREAD · ${d.day} UTC</div>
    <div class="weave-preview">${landscape(d.index)}<div><small>${d.rule}</small><b>${COURSES[d.index].level.name}</b></div></div>
    <p>${record===undefined?"Start with one thread and Circuit. Your first start counts on this device, even if you leave.":record?"First run · "+seconds(record):"First attempt used. Practice as often as you like."}</p>
    <button data-ui="daily" class="yb-primary">${record===undefined?"Start daily":"Practice daily"} <span>→</span></button>
    <h3>Time trials & remixes</h3>
    <p>Race your best clean ghost. Finish a course to open a harder remix.</p>
    ${Object.keys(p.courses).length?`<label>Remix <select data-rule><option value="">Course default</option>
    ${Object.entries(MODIFIERS).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>`:'<input type="hidden" data-rule value="">'}
    ${COURSES.map((c,i)=>{
      const r=p.courses[c.level.id],best=p.attempts["remix-"+i];
      if(i&&!p.courses[COURSES[i-1].level.id])return "";
      return `<div class="run-pair"><button class="yb-secondary" data-ui="trial" data-index="${i}">${c.level.name} <span>${r?.trailTime?seconds(r.trailTime):"Trial"}</span></button>
      ${r?`<button class="yb-text-button" data-ui="remix" data-index="${i}">Remix ${c.number}${best?" · "+seconds(best):""}</button>`:""}</div>`;
    }).join("")}
    ${Race.library(p)}
    <button data-ui="map" class="yb-text-button">Back to map</button></section>`;
}
