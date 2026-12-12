import type { ParsedLevel } from "./world/level";

/** A safe loom resume, not an arbitrary serialization of a live physics frame. */
export interface CheckpointSave {
  version:1; level:string; tick:number; checkpoint:number; threads:number;
  buttons:number[]; spools:number[]; circuits:string[]; discoveries?:string[];
  encounterHits?: number;
  stats:{deaths:number;saves:number;assists:number;bestChain?:number}; interactions:string[];
}
export function parseCheckpoint(value:unknown,level:ParsedLevel,spoolCount:number,levelId:string):CheckpointSave|null {
  if(!value||typeof value!=="object")return null;
  const d=value as CheckpointSave;
  const int=(n:unknown,max:number,min=0)=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
  const ids=(v:unknown,valid:Set<number>)=>Array.isArray(v)&&v.length<=valid.size&&new Set(v).size===v.length&&v.every(n=>valid.has(n));
  const discoveries=d.discoveries??[];
  if (d.encounterHits !== undefined && (!level.encounter || !int(d.encounterHits, 3))) return null;
  if (d.stats?.bestChain !== undefined && !int(d.stats.bestChain, 9)) return null;
  if(!Array.isArray(discoveries)||discoveries.length>level.discoveries.length||new Set(discoveries).size!==discoveries.length||
    !discoveries.every(id=>level.discoveries.some(f=>f.id===id&&(!f.requires||discoveries.includes(f.requires)))))return null;
  if(d.version!==1||d.level!==levelId||!int(d.tick,60*60*24*60)||!int(d.checkpoint,level.looms.length-1,-1)||
    (d.checkpoint>=0&&level.looms[d.checkpoint].finish)||!int(d.threads,100000,1)||
    !ids(d.buttons,new Set(level.buttons.map(b=>b.id)))||!ids(d.spools,new Set(Array.from({length:spoolCount},(_,i)=>i)))||
    !Array.isArray(d.circuits)||d.circuits.length>level.terminals.length||!d.circuits.every(s=>level.terminals.some(t=>t.circuitId===s))||
    !d.stats||![d.stats.deaths,d.stats.saves,d.stats.assists].every(n=>int(n,100000))||
    !Array.isArray(d.interactions)||d.interactions.length>64||!d.interactions.every(s=>typeof s==="string"&&s.length<=64))return null;
  return {version:1,level:d.level,tick:d.tick,checkpoint:d.checkpoint,threads:d.threads,buttons:[...d.buttons],spools:[...d.spools],
    circuits:[...new Set(d.circuits)],discoveries:[...discoveries],encounterHits:d.encounterHits,
    stats:{deaths:d.stats.deaths,saves:d.stats.saves,assists:d.stats.assists,bestChain:d.stats.bestChain??0},interactions:[...new Set(d.interactions)]};
}
