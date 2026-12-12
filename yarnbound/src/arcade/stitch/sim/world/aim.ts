import type { Vec2 } from "../core/math";
import { dist } from "../core/math";
import { Tile, type Tilemap } from "./tiles";

/** Shared by human targeting and copied AI perception. No hidden aim rules. */
export function clearYarnShot(map:Tilemap,from:Vec2,to:Vec2):boolean {
  const steps=Math.max(1,Math.ceil(dist(from,to)/4));
  for(let n=1;n<steps;n++){
    const t=n/steps,box={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,w:.1,h:.1};
    if(map.touches(box,Tile.Solid)||map.touches(box,Tile.Water))return false;
  }
  return true;
}
