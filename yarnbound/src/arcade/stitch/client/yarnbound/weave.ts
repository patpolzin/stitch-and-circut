import {quiltGift} from "./wardrobe";
import { hashSeed } from "../../../engine/rng";
import { endlessCourse } from "../../levels/endless";
import type { FlourishSummary } from "./flourish";
import { landscape } from "./patches";
import type { RunStats } from "../../sim/sim";

export type WeaveRun = {seed:string;leg:number;score:number;bestChain:number;stars:number;path:"blue"|"red"};
type RecordLine={seed:string;score:number;cleared:number};
export type WeaveBook = {records:RecordLine[]; patches:number[]; saved?:WeaveRun};
export const validSeed=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9]{1,16}$/.test(s);
export function freshSeed(){
  const letters="ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>letters[n%letters.length]).join("");
}
export const beginWeave=(seed:string):WeaveRun=>({seed,leg:1,score:0,bestChain:0,stars:0,path:"blue"});
const natural=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;

export function readBook(value:unknown):WeaveBook{
  const b:WeaveBook={records:[],patches:[]};
  if(!value||typeof value!=="object")return b;
  const v=value as Partial<WeaveBook>;
  if(Array.isArray(v.patches))b.patches=[...new Set(v.patches.filter(i=>natural(i)&&i<36))];
  if(Array.isArray(v.records))for(const r of v.records.slice(0,5)){
    if(validSeed(r?.seed)&&natural(r.score)&&natural(r.cleared))record(b,r);
  }
  const s=v.saved;
  if(s&&validSeed(s.seed)&&natural(s.leg)&&s.leg>1&&s.leg<Number.MAX_SAFE_INTEGER&&natural(s.score)&&
    natural(s.bestChain)&&natural(s.stars)&&s.stars<s.leg&&(s.path==="red"||s.path==="blue"))
    b.saved={seed:s.seed,leg:s.leg,score:s.score,bestChain:s.bestChain,stars:s.stars,path:s.path};
  return b;
}

function record(b:WeaveBook,r:RecordLine){
  const old=b.records.find(v=>v.seed===r.seed);
  if(old && (old.score>r.score||old.score===r.score&&old.cleared>=r.cleared))return;
  b.records=[...b.records.filter(v=>v.seed!==r.seed),{seed:r.seed,score:r.score,cleared:r.cleared}]
    .sort((a,b)=>b.score-a.score||b.cleared-a.cleared).slice(0,5);
}
export function mergeBook(b:WeaveBook,other:WeaveBook,previous:WeaveBook){
  b.patches=[...new Set([...b.patches,...other.patches])];
  for(const r of other.records)record(b,r);
  // Storage normalizes the order of fields. Compare values, including the
  // selected bonus, so another tab can clear a finished continuation.
  const a=b.saved,p=previous.saved;
  if(a===p||a&&p&&a.seed===p.seed&&a.leg===p.leg&&a.score===p.score&&
    a.bestChain===p.bestChain&&a.stars===p.stars&&a.path===p.path)b.saved=other.saved;
}

// Draw from two distinct families to keep a choice between speed and exploration.
export function task(run:WeaveRun):{id:"secret"|"thread"|"gold"|"chain"|"sling";text:string;bonus:number}{
  const roll=hashSeed(run.seed+"/"+run.leg);
  if(run.path==="red")return roll%3===0?{id:"secret",text:"Find the hidden room",bonus:850}:
    roll%3===1?{id:"thread",text:"Ride to the sky thread",bonus:1200}:
    {id:"gold",text:"Find two golden spools",bonus:950};
  if(run.leg===1)return {id:"chain",text:"Link three moves",bonus:400};
  return roll%2?{id:"sling",text:"Land a ring swing",bonus:500}:
    {id:"chain",text:"Link four moves",bonus:550};
}
export function goalMet(run:WeaveRun,flair:FlourishSummary,spools:number,sky:boolean,secret:boolean){
  switch(task(run).id){
    case "gold": return spools>=2;
    case "thread": return sky;
    case "secret": return secret;
    case "sling": return flair.swings>0;
    case "chain": return flair.best>=(run.leg===1?3:4);
  }
}
export function total(run:WeaveRun,flair:FlourishSummary,buttons:number){
  return run.score+flair.points+5*buttons;
}

/** One settlement per finished leg. Bonus, records and quilt are independent
 * of the campaign. Scoring the same seam again cannot mint a second gift. */
export function settle(book:WeaveBook,run:WeaveRun,courseId:string,won:boolean,stats:RunStats,
                       flair:FlourishSummary,sky:boolean,secret:boolean){
  const target=task(run);
  const hit=won&&goalMet(run,flair,stats.spools??0,sky,secret);
  const score=total(run,flair,stats.buttons)+(won?500:0)+(hit?target.bonus:0);
  const bestChain=Math.max(run.bestChain,flair.best),stars=run.stars+Number(hit);
  const best=score>(book.records[0]?.score??0);
  record(book,{seed:run.seed,score,cleared:won?run.leg:run.leg-1});
  const [,end,start]=courseId.split("-");
  const patch=(Number(end)-1)*6+Number(start)-1;
  const gift=won&&Number.isInteger(patch)&&patch>=0&&patch<36&&!book.patches.includes(patch);
  if(gift)book.patches.push(patch);
  const next:WeaveRun={seed:run.seed,leg:run.leg+1,path:"blue",score,bestChain,stars};
  if(won)book.saved=next;
  else if(book.saved?.seed===run.seed&&book.saved.leg===run.leg)book.saved=undefined;
  return {score,best,bestChain,stars,patch,gift,hit,target,next,unlocked:gift?quiltGift(book.patches.length).now:undefined};
}

const fmt=(n:number)=>n.toLocaleString("en-US");
const button=(ui:string,label:string,main=false)=>`<button data-ui="${ui}" class="yb-${main?"primary":"secondary"}">${label}<span aria-hidden="true">→</span></button>`;
const back=`<button class="yb-text-button" data-ui="title">Back to title</button>`;
const dyes=["#35a18d","#dfa23b","#c85850","#565baa","#cd778b","#2c8399"];
function quilt(book:WeaveBook){
  return `<div class="weave-quilt" role="img" aria-label="${book.patches.length} of 36 patches">${Array.from({length:36},(_,i)=>
    `<i style="--dye:${book.patches.includes(i)?dyes[Math.floor(i/6)]:"transparent"}">${book.patches.includes(i)?"×":""}</i>`).join("")}</div>`;
}
function art(seed:string,leg:number){
  const c=endlessCourse(seed,leg);
  return `<div class="weave-preview">${landscape(Number(c.level.id.split("-")[2])-1)}<div><small>Stretch ${leg}</small><b>${c.level.name}</b></div></div>`;
}
export function weavePage(book:WeaveBook,seed:string,invite:boolean){
  return `<section class="yb-panel weave-page" role="dialog" aria-label="Endless Weave">
  <div class="yb-kicker">${invite?"FRIEND’S ROUTE":"STITCH & CIRCUIT"}</div><h2>Endless Weave</h2>
  <p>How far can two friends go on one thread? Each loom brings a new stretch. Circuit can still catch you.</p>
  ${book.saved&&!invite?button("weave-continue","Continue stretch "+book.saved.leg+" · "+fmt(book.saved.score),true):""}
  ${art(seed,1)}
  ${button("weave-start",invite?"Play route "+seed:"Start a new weave",!book.saved||invite)}
  <div class="weave-seed"><button data-ui="weave-link">Copy route link · ${seed}</button><button data-ui="weave-shuffle">Shuffle</button></div>
  <div class="weave-book">${quilt(book)}<div><b>${book.patches.length} / 36 patches</b><br>Each new pair earns two buttons.<br>${quiltGift(book.patches.length).next}.</div></div>
  <p class="yb-help">Land swings, stomp or team up. Link moves within six seconds for up to ×5. The first real fall ends the run.</p>
  ${book.records.length?`<h3>Best runs</h3>${book.records.map(r=>`<button data-route="${r.seed}" data-ui="weave-record" class="yb-secondary">${r.seed} · ${r.cleared} cleared <b>${fmt(r.score)} pts</b></button>`).join("")}`:""}
  ${back}</section>`;
}
export function legPage(run:WeaveRun,out:ReturnType<typeof settle>,won:boolean,points:number){
  return `<section class="yb-panel weave-page" role="dialog" aria-label="Endless result">
    <div class="yb-kicker">${out.best?"NEW PERSONAL BEST":"ENDLESS WEAVE"} · ${run.seed}</div>
    <h2>${fmt(out.score)} points</h2>
    <p><b>${won?"Stretch "+run.leg+" complete":"Thread slipped on stretch "+run.leg}</b><br>Best chain ${out.bestChain} · ${out.stars} ${out.stars===1?"goal":"goals"} · ${points} style pts</p>
    ${out.hit?`<div class="weave-bonus">${out.target.text} · +${out.target.bonus}</div>`:""}
    ${out.gift?'<div class="weave-bonus">New patch · +2 buttons</div>':""}
    ${out.unlocked?`<div class="weave-bonus">${out.unlocked} unlocked in Wardrobe!</div>`:""}
    ${won?`${art(run.seed,run.leg+1)}
      <p class="yb-help">Pick a bonus for the next stretch. Missing it won’t break the thread.</p>
      ${(["blue","red"] as const).map(path=>{
        const t=task({...out.next,path});
        return button(path==="blue"?"weave-next":"weave-scenic",t.text+" · +"+t.bonus,path==="blue");
      }).join("")}`:button("retry","Replay this route",true)+button("endless","New weave")}
    <div class="weave-seed"><button data-ui="weave-link">Copy route link</button>${back}</div>
  </section>`;
}
