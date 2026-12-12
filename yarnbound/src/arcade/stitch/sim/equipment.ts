import type { MovementConfig } from "./core/config";
export const BADGES={
  none:{name:"Original stitch",description:"Standard movement · clean-time medals available."},
  feather:{name:"Feather stitch",description:"25% more steering near the jump apex."},
  spool:{name:"Long spool",description:"Two extra tiles of ring-yarn reach. The buddy line is unchanged."},
  footing:{name:"Assist mode · Sure footing",description:"50 ms extra ledge grace and jump buffering."},
} as const;
export type BadgeId=keyof typeof BADGES;
export const validBadge=(id:unknown):id is BadgeId=>typeof id==="string"&&Object.hasOwn(BADGES,id);
export function equip(mc:MovementConfig,badge:BadgeId="none"):MovementConfig {
  if(badge==="feather")return {...mc,apexControlMult:(mc.apexControlMult??1)*1.25};
  if(badge==="spool")return {...mc,yarnMaxLenTiles:mc.yarnMaxLenTiles+2};
  if(badge==="footing")return {...mc,coyoteMs:mc.coyoteMs+50,bufferMs:mc.bufferMs+50};
  return {...mc};
}
