import { Rng } from "../../../engine/rng";
import { BOSSES } from "../../levels/bosses";
import { chamber, roomIndex, tapestryCourse, WEEKLY, weekOf, ROOMS } from "../../levels/tapestry";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../../levels/yarnbound";
import { decodeSpec, encodeSpec, PATTERNS, patternTuning, type Spec } from "../../sim/world/patterns";
import type { RunStats } from "../../sim/sim";
import type { FlourishSummary } from "./flourish";
import { landscape } from "./patches";

export type Run = Spec & {
  score:number; boss:boolean; perfect:number; treasure:number; goals:number;
};
type Mark = {score:number; cleared:number};
export type Book = {
  best: Mark; weekly?:Mark & {week:number}; seen:number[];
  atHome?:boolean; saved?:Run; pending?:Run; tailored?:boolean;
  last?:{seed:string;week:number};
};

const nat=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const valid=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9]{1,16}$/.test(v);
const fmt=(n:number)=>n.toLocaleString("en-US");
const high=(a:Mark,b:Mark)=>a.score>b.score||a.score===b.score&&a.cleared>b.cleared;
const mark=(m?:Mark):Mark=>m&&nat(m.score)&&nat(m.cleared)?{score:m.score,cleared:m.cleared}:{score:0,cleared:0};
const bossAt=(leg:number)=>leg%4===0;
const opponent=(leg:number)=>BOSSES[(leg/4-1)%BOSSES.length];
const event=(s:Spec)=>s.week?WEEKLY[s.week%WEEKLY.length]:undefined;

export function begin(seed:string,week=0):Run{
  return {seed,week,leg:1,fork:0,patterns:[],score:0,boss:false,perfect:0,treasure:0,goals:0};
}

function restore(r?:Run):Run|undefined{
  if(!r||!valid(r.seed)||!nat(r.leg)||!nat(r.week)||!nat(r.fork)||!nat(r.score)||
    !nat(r.perfect)||!nat(r.treasure)||!nat(r.goals)||r.goals>=r.leg||
    !Array.isArray(r.patterns)||r.patterns.length>3||!r.patterns.every(p=>nat(p)&&p<8))return;
  const spec=decodeSpec(encodeSpec(r));
  if(spec)return {...spec,boss:bossAt(spec.leg),score:r.score,perfect:r.perfect,treasure:r.treasure,goals:r.goals};
}

export function readBook(raw:unknown):Book{
  const b:Book={best:mark(),seen:[]};
  if(!raw||typeof raw!=="object")return b;
  const from=raw as Partial<Book>;
  b.best=mark(from.best);
  if(from.weekly&&nat(from.weekly.week))b.weekly={...mark(from.weekly),week:from.weekly.week};
  if(Array.isArray(from.seen))b.seen=[...new Set(from.seen.filter(i=>nat(i)&&i<ROOMS.length))];
  if(valid(from.last?.seed)&&nat(from.last?.week)&&from.last.week<1e6)
    b.last={seed:from.last.seed,week:from.last.week};
  b.atHome=from.atHome===true;
  b.pending=restore(from.pending);
  if(!b.pending)b.saved=restore(from.saved);
  b.tailored=!!b.pending&&from.tailored===true;
  return b;
}

export function mergeBook(book:Book,other:Book,previous:Book){
  if(high(other.best,book.best))book.best=other.best;
  if(other.weekly&&(!book.weekly||other.weekly.week>book.weekly.week||
    other.weekly.week===book.weekly.week&&high(other.weekly,book.weekly)))book.weekly=other.weekly;
  book.seen=[...new Set([...book.seen,...other.seen])];
  if(!!book.atHome===!!previous.atHome)book.atHome=other.atHome;
  const signature=(b:Book)=>{
    const r=b.pending??b.saved;
    return JSON.stringify([!!b.pending,!!b.tailored,r&&encodeSpec(r),r?.score,r?.goals,r?.perfect,r?.treasure,b.last?.seed,b.last?.week]);
  };
  if(signature(book)===signature(previous)){
    book.pending=other.pending;book.saved=other.saved;book.tailored=other.tailored;book.last=other.last;
  }
}

function materialize(s:Spec){
  const boss=bossAt(s.leg);
  const course=boss?opponent(s.leg):tapestryCourse(s);
  return {seed:encodeSpec(s),leg:s.leg,course,boss,...patternTuning(s,ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS)};
}
export function prepare(run:Run){return materialize(run);}
export function fromSeed(code:string){
  const s=decodeSpec(code);
  return s?materialize(s):null;
}
export function view(run:Run){
  const ev=event(run),r=chamber(run),boss=bossAt(run.leg);
  return {...run,patterns:run.patterns.map(i=>PATTERNS[i][0]),event:ev?.name??null,
    name:boss?opponent(run.leg).level.name:r.name,
    goal:boss?"Mend the knot":run.fork?"Find two golden spools":"Make a perfect release",
    hint:boss?opponent(run.leg).subtitle:r.hint};
}
export const total=(run:Run,style:FlourishSummary,buttons:number,lightning=0)=>
  run.score+style.points+buttons*5+lightning;

// Draw from the unworn collection. The fourth pattern replaces the oldest,
// allowing a build to change mid-run without an unbounded stack of effects.
export function offerings(r:Run){
  return new Rng(`tailor:${r.seed}:${r.week}:${r.leg}`)
    .shuffle(PATTERNS.map((_,i)=>i).filter(i=>!r.patterns.includes(i))).slice(0,3);
}

export function choose(b:Book,action:string,date=new Date()):Run|null{
  b.atHome=action==="tp-home";
  let selected:Run|undefined;
  if(action==="tp-new"){
    const key=Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>"ABCDEFGHJKMNPQRSTVWXYZ23456789"[n%30]).join("");
    selected=begin(key);
  }else if(action==="tp-weekly"){
    const week=weekOf(date);
    selected=begin("W"+week,week);
  }else if(action==="tp-retry"&&b.last)selected=begin(b.last.seed,b.last.week);
  else if(action==="tp-continue"&&b.saved)selected=b.saved;
  else if(b.pending){
    const r=b.pending;
    if(!b.tailored&&/^tp-pattern-[012]$/.test(action)){
      const pick=offerings(r)[Number(action.at(-1))];
      b.pending={...r,patterns:[...r.patterns.slice(-2),pick]};
      b.tailored=true;
    }else if(!r.boss&&/^tp-fork-[01]$/.test(action)){
      selected={...r,fork:action==="tp-fork-0"?0:1};
    }else if(r.boss&&action==="tp-boss")selected=r;
  }
  if(!selected)return null;
  b.pending=undefined;b.tailored=false;
  b.saved=selected;b.last={seed:selected.seed,week:selected.week};
  return {...selected,patterns:[...selected.patterns]};
}

export function settle(b:Book,r:Run,won:boolean,stats:RunStats,style:FlourishSummary,catches:number,lightning=0,perfect=0){
  const spools=stats.spools??0;
  const bonus=won?(r.boss?1500:r.fork?spools>=2?950:0:perfect?750:0):0;
  const score=total(r,style,stats.buttons,lightning)+(won?500:0)+bonus;
  const record={score,cleared:r.leg-Number(!won)};
  const best=high(record,b.best);
  if(best)b.best=record;
  if(r.week&&(!b.weekly||r.week>b.weekly.week||r.week===b.weekly.week&&high(record,b.weekly)))
    b.weekly={...record,week:r.week};
  const key=roomIndex(r);
  const fresh=won&&!r.boss&&!b.seen.includes(key);
  if(fresh)b.seen.push(key);
  b.saved=undefined;b.tailored=false;b.atHome=false;
  b.last={seed:r.seed,week:r.week};
  b.pending=won?{...r,leg:r.leg+1,fork:0,boss:bossAt(r.leg+1),score,perfect:r.perfect+perfect,
    treasure:r.treasure+spools,goals:r.goals+Number(bonus>0)}:undefined;
  const award=[fresh?"+2 buttons":"",bonus?"+"+bonus+(r.boss?" boss":" bonus"):"",
    lightning?"+"+lightning+" lightning":"",catches?catches+" "+(catches===1?"catch":"catches"):""].filter(Boolean).join(" · ");
  const html=won?junction(b,award):endPage(r,score,best);
  return {html,score,buttons:fresh?2:0,rewardKey:"tapestry-"+key,bonus,won};
}

// Miniatures follow the authored obstacles, pickups and high road. The two
// inks also have different stitch shapes so a choice never depends on hue.
function patch(s:Spec){
  const card=chamber(s),ink=s.fork?"#762f52":"#154d56",back=s.fork?"#fac497":"#b3e7df";
  const dot=(x:number,y:number,r:number,fill:string,stroke="none")=>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.4"/>`;
  const rect=(x:number,y:number,w:number,h:number,fill:string)=>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill}"/>`;
  const pin=(x:number,y:number)=>dot(x,y,4.5,"#ffcd4e",ink)+dot(x,y,1.8,ink);
  const [x,y]=card.prize;
  return `<svg class="tp-diagram" width="180" height="82" viewBox="0 0 180 82" aria-hidden="true">
    ${rect(0,0,180,82,back)}
    ${dot(s.fork?35:135,24,17,"#ffe2a2")}
    <path d="M0 53Q30 28 67 49T139 38Q160 31 180 50V82H0Z" fill="${ink}" opacity=".13"/>
    <path d="M0 60Q40 44 84 57T180 59V82H0Z" fill="${ink}" opacity=".21"/>
    ${rect(0,70,180,12,ink)}
    <path d="M2 76H178" stroke="#fff1bb" stroke-width="2" stroke-dasharray="3 3"/>
    ${card.ledges.map(([x,y,w])=>rect(x*5,y*4-10,w*5,5,ink)+rect(x*5,y*4-10,w*5,1.7,"#ffefc2")).join("")}
    ${card.rings.map(([x,y])=>pin(x*5,y*4-10)).join("")}
    ${(card.rides??[]).map(([x,y,a,b,w])=>`<path d="M${(x+w/2)*5} ${y*4-10}L${(a+w/2)*5} ${b*4-10}" stroke="${ink}" stroke-dasharray="2 3" stroke-width="1.6"/>`+rect(x*5,y*4-10,w*5,4,"#ae5744")).join("")}
    ${card.weave?card.weave.slice(0,2).map(([x,y])=>dot(x*5,y*4-10,3.8,"#f57643",ink)).join(""):""}
    ${card.gap?rect(card.gap[0]*5,70,card.gap[1]*5,12,back):""}
    ${(card.bounce??[]).map(([x,y])=>rect(x*5-4,y*4-14,10,5,"#bd3f57")).join("")}
    <g transform="translate(${x*5} ${y*4-12}) rotate(17)" fill="#ffba30" stroke="#863e23" stroke-width="1.4">
      <path d="M-4-5H4V5H-4Z M-6-7H6V-4H-6Z M-6 4H6V7H-6Z"/><path d="M-3 1L3-1" stroke="#ffefb0"/>
    </g></svg>`;
}

const wrap=(content:string,label="Infinite Tapestry")=>
  `<section class="yb-panel tp-sheet" role="dialog" aria-label="${label}">${content}</section>`;
const button=(id:string,label:string,primary=false)=>
  `<button class="yb-${primary?"primary":"secondary"}" data-ui="tp-${id}">${label}<span aria-hidden="true">→</span></button>`;
const back=`<button class="yb-text-button" data-ui="title">Back to title</button>`;

export function home(b:Book,date=new Date()){
  if(b.pending&&!b.atHome)return junction(b);
  const w=weekOf(date),week=WEEKLY[w%4],record=b.weekly?.week===w?b.weekly.score:0;
  const saved=b.pending??b.saved,first=begin("W"+w,w);
  return wrap(`
    <div class="yb-kicker">ONE THREAD · TWO FRIENDS</div>
    <h2>Infinite Tapestry</h2>
    <div class="tp-banner">${patch(first)}${patch({...first,fork:1})}</div>
    <p>Choose a new route at every loom. Stitch in temporary patterns and meet a guardian every fourth stretch.</p>
    ${saved?button(b.pending?"pending":"continue","Continue · "+saved.leg+" · "+fmt(saved.score)+" pts",true):""}
    ${button("new",saved?"Start over":"Start weaving",!saved)}
    <button data-ui="tp-weekly" class="tp-week">
      ${landscape([1,0,4,3][w%4])}
      <span><small>THIS WEEK · UTC</small><b>${week.name}</b>${week.hint}
      ${record?`<strong>Best · ${fmt(record)} pts</strong>`:""}</span>
    </button>
    <div class="tp-line"><b>${b.seen.length} / 24 rooms</b><b>Best · ${fmt(b.best.score)}</b></div>
    <div class="tp-foot">${b.last?button("retry","Replay "+b.last.seed):""}${back}</div>
  `);
}

function junction(b:Book,award=""){
  const r=b.pending!;
  const outfit=r.patterns.map(i=>PATTERNS[i][0]);
  return wrap(`
    <div class="yb-kicker">${r.seed} · STRETCH ${r.leg-1} COMPLETE</div>
    <h2>${fmt(r.score)} points</h2>
    ${award?`<div class="tp-bonus">${award}</div>`:""}
    <div class="tp-line"><span>${r.goals} bonuses</span><span>${r.perfect} perfect</span><span>${r.treasure} spools</span></div>
    <div class="tp-junction"><div>
      <h3>${r.boss?"Guardian ahead":"Choose a path"}</h3>
      ${r.boss?`<button class="tp-guard" data-ui="tp-boss">
        ${landscape([2,4,3,5][(r.leg/4-1)%4])}<span>${opponent(r.leg).level.name}</span>
        <small>Clear together · +1,500</small></button>`:
      `<div class="tp-paths">${([0,1] as const).map(fork=>{
        const route={...r,fork};
        return `<button data-ui="tp-fork-${fork}" class="tp-path ${fork?"tp-gold":""}">
          ${patch(route)}<b>${chamber(route).name}</b>
          <span>${fork?"Find 2 spools":"Perfect release"}</span>
          <strong>${fork?"+950":"+750"}</strong></button>`;
      }).join("")}</div>`}
      <p class="tp-sub">${r.boss?"Take the handles together.":"Goals are optional. Pick a path to set off."}</p>
    </div><div>
      <h3>${b.tailored?"Wearing":"The tailor"}</h3>
      ${outfit.length?`<div class="tp-worn">${outfit.join(" · ")}</div>`:""}
      ${b.tailored?`<p>A new stitch for this run. Ready to go!</p>`:
      `<p class="tp-sub">${outfit.length===3?"Swap "+outfit[0]+" or keep your set.":"Choose one free pattern for this run."}</p>
      <div class="tp-picks">${offerings(r).map((p,i)=>`<button data-ui="tp-pattern-${i}">
        <i style="--wool:${["#c0e9dc","#f7bb5c","#fa9781","#fdcf5f","#fd9a9e","#8180bc","#b9d772","#bbe1f4"][p]}" aria-hidden="true"></i>
        <span><b>${PATTERNS[p][0]}</b>${PATTERNS[p][1]}</span></button>`).join("")}</div>`}
    </div></div>
    <button data-ui="tp-home" class="yb-text-button">Save & leave</button>
  `,"Next stretch");
}

function endPage(r:Run,score:number,best:boolean){
  return wrap(`<div class="yb-kicker">${best?"NEW BEST":"INFINITE TAPESTRY"} · ${r.seed}</div>
    <h2>${fmt(score)} points</h2>
    <p>Thread slipped at ${view(r).name}.<br>Stretch ${r.leg} · ${r.goals} bonuses banked</p>
    ${button("retry","Replay from the start",true)}
    ${button("home","Other routes")}
    ${back}`);
}
