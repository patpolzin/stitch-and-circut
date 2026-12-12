import {BOSSES} from "../../levels/bosses";
import {readVillage,mergeVillage,type Village} from "./villageState";
import * as TP from "./tapestry";
import {readBook,mergeBook,type WeaveBook} from "./weave";
import {parseWardrobe,type Wardrobe} from "./wardrobe";
import {readAttempts,type Attempts} from "./challenge";
import {readMemories,type Memories} from "./memories";
import { COURSES } from "../../levels/yarnbound";
import { defaultComfort, parseComfort, type Comfort } from "./comfort";

import { validBadge, type BadgeId } from "../../sim/equipment";

export const ROUTE_REVISION = 5;
export type TracePoint = [number, number, number]; // tick, x, y; presentation only
export type RecordRun = {
  skyThread?:boolean;
  bestChain?: number;
  discoveries?:string[]; time:number; medals:number; spools:number; retries:number; swift?:boolean;
  spoolIds?:number[]; revision?:number; trail?:TracePoint[]; trailTime?:number; timeEligible?:boolean;
};
export type Preferences = {
  sound:boolean; reduced:boolean; coop:boolean; challenge:boolean;
  lowPower:boolean; waitAtStart:boolean; toggleYarn:boolean; largeText:boolean; leftHanded:boolean; togglePull:boolean; trail:boolean; timer:boolean;
  comfort:Comfort; badge:BadgeId;
};
export type Progress = {
  village:Village;bosses:string[];finds:string[];rushBest?:number;tapestry:TP.Book;
  weave:WeaveBook;wardrobe:Wardrobe;attempts:Attempts;memory:Memories;courses:Record<string,RecordRun>;preferences:Preferences; tanglekeeper?:boolean; bestChain?:number};

export function parseProgress(raw:string|null):Progress {
  const result:Progress={
    village:readVillage(null),bosses:[],finds:[],tapestry:TP.readBook(null),
    weave:readBook(null),wardrobe:parseWardrobe(null),attempts:{},memory:readMemories(),courses:{},preferences:{sound:true,reduced:false,coop:false,challenge:false,
    lowPower:false,waitAtStart:false,toggleYarn:false,largeText:false,leftHanded:false,togglePull:false,trail:false,timer:true,badge:"none",comfort:defaultComfort()}};
  try {
    const d=JSON.parse(raw??"null");if(!d||typeof d!=="object")return result;
    result.wardrobe=parseWardrobe(d.wardrobe);result.attempts=readAttempts(d.attempts);
    result.weave=readBook(d.weave);
    result.village=readVillage(d.village);
    result.tapestry=TP.readBook(d.tapestry);
    result.bosses=BOSSES.filter((b,i)=>i===0&&d.tanglekeeper===true||
      Array.isArray(d.bosses)&&d.bosses.includes(b.level.id)).map(b=>b.level.id);
    if(Array.isArray(d.finds))result.finds=[...new Set<string>(d.finds.filter((v:unknown)=>
      typeof v==="string"&&/^(mastery|discovery|perfect)-[1-6]$/.test(v)))];
    if(Number.isSafeInteger(d.rushBest)&&d.rushBest>0)result.rushBest=d.rushBest;
    result.memory=readMemories(d.memory);
    result.tanglekeeper=d.tanglekeeper===true;
    result.bestChain=Number.isInteger(d.bestChain)?Math.max(0,Math.min(9,d.bestChain)):0;
    for(const course of COURSES){
      const r=d.courses?.[course.level.id];
      if(!r||!Number.isFinite(r.time)||r.time<0||!Number.isInteger(r.medals)||r.medals<1||r.medals>3||
        !Number.isInteger(r.spools)||r.spools<0||r.spools>3)continue;
      const spoolIds=Array.isArray(r.spoolIds)?[...new Set<number>(r.spoolIds.filter((n:unknown)=>Number.isInteger(n)&&Number(n)>=0&&Number(n)<3))]:r.spools===3?[0,1,2]:[];
      const spools=Math.max(r.spools,spoolIds.length),swift=r.swift===true||r.medals===3;
      const discoveries=Array.isArray(r.discoveries)?[...new Set<string>(r.discoveries.filter((id:unknown)=>course.level.discoveries?.some(d=>d.id===id)))]:[];
      const record:RecordRun={skyThread:r.skyThread===true,bestChain:Number.isInteger(r.bestChain)?Math.max(0,Math.min(9,r.bestChain)):0,discoveries,time:r.time,spools,spoolIds,swift,medals:1+Number(spools===3)+Number(swift),
        retries:Number.isFinite(r.retries)?Math.max(0,r.retries):0,revision:r.revision===ROUTE_REVISION?ROUTE_REVISION:0,timeEligible:r.timeEligible!==false};
      // Bound both size and coordinates. A device save cannot inject unbounded
      // render work, NaNs, or old-route ghosts into the new courses.
      if(record.revision===ROUTE_REVISION&&Array.isArray(r.trail)&&r.trail.length>=2&&r.trail.length<=1801&&
        Number.isFinite(r.trailTime)&&r.trailTime>0&&r.trailTime<=180000&&
        r.trail.every((p:unknown,i:number)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&
          p[0]===i*6&&p[1]>=-16&&p[1]<=course.level.grid[0].length*16&&p[2]>=-256&&p[2]<=course.level.grid.length*16)) {
        record.trail=r.trail;record.trailTime=r.trailTime;
      }
      result.courses[course.level.id]=record;
    }
    result.preferences.comfort=parseComfort(d.preferences?.comfort);
    result.preferences.badge=validBadge(d.preferences?.badge)?d.preferences.badge:"none";
    for(const key of Object.keys(result.preferences).filter(k=>k!=="comfort"&&k!=="badge") as Exclude<keyof Preferences,"comfort"|"badge">[])
      if(typeof d.preferences?.[key]==="boolean")result.preferences[key]=d.preferences[key];
  }catch{/* Corrupt or unavailable saves never block the adventure. */}
  return result;
}

/** Exploration is banked per spool across finishes; speed is a separate goal. */
export function mergeRun(old:RecordRun|undefined,run:{skyThread?:boolean;time:number;retries:number;spoolIds:number[];discoveries?:string[];par:number;trail?:TracePoint[];eligible?:boolean;bestChain?:number}):RecordRun {
  const spoolIds=[...new Set([...(old?.spoolIds??[]),...run.spoolIds])].sort();
  const spools=Math.max(old?.spools??0,spoolIds.length);
  const eligible=run.eligible!==false;
  const swift=!!old?.swift||(eligible&&run.time<=run.par*1000&&run.retries===0);
  const current=old?.revision===ROUTE_REVISION&&old.timeEligible!==false;
  const betterTrail=eligible&&run.retries===0&&run.trail&&run.time<=180000&&(!current||!old?.trailTime||run.time<old.trailTime);
  return {skyThread:old?.skyThread||run.skyThread===true,bestChain:Math.max(old?.bestChain??0,run.bestChain??0),discoveries:[...new Set([...(old?.discoveries??[]),...(run.discoveries??[])])],time:current?Math.min(old.time,eligible?run.time:Infinity):run.time,timeEligible:current||eligible,spools,spoolIds,swift,
    medals:1+Number(spools===3)+Number(swift),retries:Math.min(old?.retries??Infinity,run.retries),revision:ROUTE_REVISION,
    trail:betterTrail?run.trail:current?old?.trail:undefined,
    trailTime:betterTrail?run.time:current?old?.trailTime:undefined};
}

export function trailAt(trail:TracePoint[]|undefined,tick:number):{x:number;y:number}|null {
  if(!trail?.length||tick<0||tick>trail[trail.length-1][0])return null;
  const i=Math.min(trail.length-1,Math.floor(tick/6)),a=trail[i],b=trail[Math.min(i+1,trail.length-1)];
  const t=(tick-a[0])/6;
  return {x:a[1]+(b[1]-a[1])*t,y:a[2]+(b[2]-a[2])*t};
}

/** Reconcile earned progress when another tab saved since the last read.
 * Never replace the preferences object held by the touch editor. */
export function reconcile(p:Progress,newer:Progress,previous:Progress){
  mergeBook(p.weave,newer.weave,previous.weave);
  TP.mergeBook(p.tapestry,newer.tapestry,previous.tapestry);
  mergeVillage(p.village,newer.village,previous.village);
  p.bosses=[...new Set([...p.bosses,...newer.bosses])];
  p.finds=[...new Set([...p.finds,...newer.finds])];
  if(newer.rushBest)p.rushBest=Math.min(newer.rushBest,p.rushBest??Infinity);
  p.tanglekeeper ||= newer.tanglekeeper;
  p.bestChain=Math.max(p.bestChain??0,newer.bestChain??0);
  for(const [key,n] of Object.entries(newer.attempts)){
    const local=p.attempts[key];
    if(!local||n&&n<local)p.attempts[key]=n;
  }
  for(const [id,r] of Object.entries(newer.courses)){
    const old=p.courses[id];
    if(!old){p.courses[id]=r;continue;}
    const eligible=(a:RecordRun)=>a.timeEligible!==false&&a.revision===ROUTE_REVISION;
    const best=eligible(r)&&(!eligible(old)||r.time<old.time)?r:old;
    const ghost=r.trail&&(r.trailTime??Infinity)<(old.trailTime??Infinity)?r:old;
    const spoolIds=[...new Set([...(old.spoolIds??[]),...(r.spoolIds??[])])].sort();
    const spools=Math.max(old.spools,r.spools,spoolIds.length),swift=!!old.swift||!!r.swift;
    p.courses[id]={...best,swift,spools,spoolIds,medals:1+Number(spools===3)+Number(swift),
      bestChain:Math.max(old.bestChain??0,r.bestChain??0),retries:Math.min(old.retries,r.retries),
      discoveries:[...new Set([...(old.discoveries??[]),...(r.discoveries??[])])],
      skyThread:r.skyThread||old.skyThread,trail:ghost.trail,trailTime:ghost.trailTime};
  }
  const w=p.wardrobe,other=newer.wardrobe;
  p.wardrobe=parseWardrobe({owned:[...new Set([...other.owned,...w.owned])],rewards:{...other.rewards,...w.rewards},
    wearing:JSON.stringify(previous.wardrobe.wearing)===JSON.stringify(w.wearing)?other.wearing:w.wearing});
  for(const key of ["hops","swings","catches"] as const)
    p.memory[key]=newer.memory[key]+Math.max(0,p.memory[key]-previous.memory[key]);
  for(const key of Object.keys(p.memory.team) as (keyof typeof p.memory.team)[])
    p.memory.team[key]=Math.min(999999,newer.memory.team[key]+Math.max(0,p.memory.team[key]-previous.memory.team[key]));
  p.memory.secrets=[...new Set([...p.memory.secrets,...newer.memory.secrets])];
  for(const [k,v] of Object.entries(newer.memory.falls))p.memory.falls[k]=Math.max(v,p.memory.falls[k]??0);
  for(const key of Object.keys(p.preferences) as (keyof Preferences)[]){
    if(JSON.stringify(p.preferences[key])===JSON.stringify(previous.preferences[key]))
      Object.assign(p.preferences,{[key]:newer.preferences[key]});
  }
}
