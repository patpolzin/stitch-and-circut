import {COURSES} from "../../levels/yarnbound";
import {ROUTE_REVISION,type Progress} from "./progress";
import {landscape} from "./patches";

const time=(n:number)=>Math.floor(n/60000)+":"+String(Math.floor(n/1000)%60).padStart(2,"0");
const trail=(name:string,d:string)=>`<svg class="patch-trail ${name}" aria-hidden="true" viewBox="0 0 600 600" preserveAspectRatio="none">
  <path d="${d}" fill="none" vector-effect="non-scaling-stroke" stroke="#c06652" stroke-width="3"
    stroke-linecap="round" stroke-dasharray="4 7"/></svg>`;
const lock=`<svg class="patch-lock" aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
  <path d="M5 10V7a5 5 0 0 1 10 0v3" stroke="currentColor" stroke-width="2.4" fill="none"/>
  <rect x="3" y="8" width="14" height="11" rx="3"/><path stroke="#fff2ce" stroke-width="2" d="M10 12v4"/></svg>`;

export function mapPage(progress:Progress,fromPause:boolean):string {
  const medals=Object.values(progress.courses).reduce((n,r)=>n+r.medals,0);
  const next=COURSES.findIndex(c=>!progress.courses[c.level.id]);
  return `<section class="yb-map patch-page" role="dialog" aria-modal="true" aria-label="Course map">
    <header class="patch-head">
      <button data-ui="map-back">← ${fromPause?"Pause":"Title"}</button>
      <h2>Patchwork map</h2>
      <span aria-label="${medals} of 18 medals"><b>✦</b> ${medals}/18</span>
    </header>
    <div class="patch-nav">
      <button data-ui="runs">Daily & trials</button>
      <button data-ui="endless">Endless</button>
      <button data-ui="wardrobe">Wardrobe <span class="patch-currency" aria-label="${progress.wardrobe.buttons} buttons">${progress.wardrobe.buttons}</span></button>
    </div>
    <div class="patch-route">
      ${trail("portrait-route","M150 70Q300 3 450 70C642 70 646 272 450 270Q317 200 150 270C-43 266 -42 466 150 470Q300 410 450 470")}
      ${trail("wide-route","M100 100Q203 22 300 100T500 100C623 95 610 425 500 400Q397 310 300 400T100 400")}
      ${COURSES.map(({level,number,subtitle},i)=>{
        const run=progress.courses[level.id];
        const open=i===0||!!progress.courses[COURSES[i-1].level.id];
        const current=i===next&&open;
        const stats=run?`${run.revision===ROUTE_REVISION&&run.timeEligible!==false?time(run.time)+" · ":""}${run.spools}/3 spools · ${run.discoveries?.length??0}/2 secrets`:"";
        return `<button class="patch-stop${run?" completed":""}" data-course="${i}" ${open?"":"disabled"} ${current?'aria-current="step"':""} title="${open?subtitle:"Finish "+COURSES[i-1].level.name+" to open this course."}">
          <span class="patch-scene">${landscape(i)}
            <span class="patch-number" aria-label="Course ${number}${open?"":", locked"}">${open?number:lock}</span>
            ${current?'<span class="patch-pin">Play <svg viewBox="0 0 10 12" aria-hidden="true"><path fill="currentColor" d="M0 0L10 6 0 12Z"/></svg></span>':""}
            ${run?`<span class="patch-earned" aria-label="${run.medals} of 3 medals">${"✦".repeat(run.medals)}${"◇".repeat(3-run.medals)}</span>`:""}
          </span>
          <strong>${level.name}</strong>
          ${run?`<small>${stats}</small>`:""}
        </button>`;
      }).join("")}
    </div>
    <div class="patch-places">
      <button data-ui="village">Village <small>Homes & garden</small></button>
      <button data-ui="bosses">Mending Room <small>${progress.bosses.length}/4 · Boss rush</small></button>
      <button data-ui="album">Ribbon hunt <small>${progress.finds.length}/18 · Secret paths</small></button>
      <button data-ui="tapestry">Infinite Tapestry <small>Patterns & forks</small></button>
    </div>
    <details><summary>How to explore · Best stomp chain ${progress.bestChain??0}</summary>
      <button data-ui="circle" class="yb-text-button">Sewing Circle letters</button>
      Finish a course to open the next and keep your spools. Look for loose pink and blue threads to find hidden rooms and ribbon exits. The Mending Room keeps your adventure checkpoint and gives you unlimited retries.
    </details>
  </section>`;
}
