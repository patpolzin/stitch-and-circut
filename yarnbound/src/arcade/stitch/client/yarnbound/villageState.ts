import { patternBook } from "./circle";
import type { Progress } from "./progress";

/** Homes, festival lights and pennants are permanent. Paint and planting
 * choices are reversible. Every garden can be finished on the first visit. */
export type Village = {
  homes:number[];
  pennants:number[];
  seasons:number[];
  week:number;
  roof:number;
  door:number;
  ornament:number;
  beds:number[];
};

const clean = (v:unknown, max:number, fallback=0) =>
  typeof v==="number" && Number.isSafeInteger(v) && v>=0 && v<=max ? v : fallback;
const unique = (v:unknown,max:number) => Array.isArray(v)
  ? [...new Set(v.map(i=>clean(i,max,-1)).filter(i=>i>=0))].sort((a,b)=>a-b) : [];

export function readVillage(raw:unknown):Village {
  const v:Partial<Village>=raw && typeof raw==="object" ? raw : {};
  return {homes:unique(v.homes,2),pennants:unique(v.pennants,8),seasons:unique(v.seasons,3),
    week:clean(v.week,100000,-1),roof:clean(v.roof,3),door:clean(v.door,3),ornament:clean(v.ornament,3),
    beds:[0,1,2].map(i=>clean(Array.isArray(v.beds)?v.beds[i]:0,5))};
}

export function mergeVillage(v:Village,newer:Village,previous:Village) {
  v.homes=unique([...v.homes,...newer.homes],2);
  v.pennants=unique([...v.pennants,...newer.pennants],8);
  v.seasons=unique([...v.seasons,...newer.seasons],3);
  v.week=Math.max(v.week,newer.week);
  for(const key of ["roof","door","ornament"] as const)
    if(v[key]===previous[key])v[key]=newer[key];
  for(let i=0;i<3;i++)if(v.beds[i]===previous.beds[i])v.beds[i]=newer.beds[i];
}

export const flowers = ["Star","Heart","Daisy","Moon"];
export const festivals = ["Snowlight","First Bud","Sun Parade","Amber Harvest"];
export const homes = ["Pip’s shop","Nettle’s post","Luma’s lamp"];
export const colors = ["Rose","Pine","Honey","Iris"];
export const ornaments = ["Button","Star","Heart","Bell"];

/** A new three-flower invitation each Monday. The season determines the
 * palette, lantern and first bloom. The pattern stays stable across reloads. */
export function festival(date:Date) {
  const season=Math.floor(((date.getUTCMonth()+1)%12)/3);
  const week=Math.floor((date.getTime()-Date.UTC(1970,0,5))/604800000);
  const order=[season,(season+1+week%3)%4,(season+2+Math.floor(week/3)%2)%4];
  return {name:festivals[season],season,week,goal:order.map(n=>n+2)};
}

export function mendHome(p:Progress,index:number) {
  if(!Number.isInteger(index)||index<0||index>=homes.length||p.village.homes.includes(index))return false;
  if(patternBook(p).filter(s=>s.unlocked).length<=index)return false;
  p.village.homes.push(index);
  return true;
}

export function tend(v:Village,bed:number,date:Date) {
  if(!Number.isInteger(bed)||bed<0||bed>=3)return false;
  // Sow, water, then graft a different flower. Never erase a garden on a
  // season change. The same arrangement can win again in a later week.
  const current=v.beds[bed];
  v.beds[bed]=current===5?2:current+1;
  return celebrate(v,date);
}

export function celebrate(v:Village,date:Date) {
  const f=festival(date);
  if(v.week===f.week||!f.goal.every((n,i)=>n===v.beds[i]))return false;
  if(!v.seasons.includes(f.season))v.seasons.push(f.season);
  v.week=f.week;
  return true;
}
