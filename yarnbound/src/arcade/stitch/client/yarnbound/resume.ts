import { COURSES } from "../../levels/yarnbound";
import { parseLevel } from "../../sim/world/level";
import { parseCheckpoint, type CheckpointSave } from "../../sim/checkpoint";
import { ROUTE_REVISION } from "./progress";

import { validBadge, type BadgeId } from "../../sim/equipment";

export type ResumeRun={revision:number;course:number;seed:string;coop:boolean;challenge:boolean;badge?:BadgeId;checkpoint:CheckpointSave};
export function parseResume(raw:string|null):ResumeRun|null {
  if(!raw||raw.length>50000)return null;
  try {
    const d=JSON.parse(raw);
    if(d.revision!==ROUTE_REVISION||!Number.isInteger(d.course)||!COURSES[d.course]||typeof d.seed!=="string"||d.seed.length>256||
      typeof d.coop!=="boolean"||typeof d.challenge!=="boolean"||(d.badge!==undefined&&!validBadge(d.badge)))return null;
    const course=COURSES[d.course],checkpoint=parseCheckpoint(d.checkpoint,parseLevel(course.level),course.level.spools?.length??0,course.level.id);
    return checkpoint?{revision:ROUTE_REVISION,course:d.course,seed:d.seed,coop:d.coop,challenge:d.challenge,badge:d.badge??"none",checkpoint}:null;
  }catch{return null;}
}
