import type { Vec2 } from '../../sim/core/math';
import type { CameraZone } from '../../sim/world/mechanisms';
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
/** Authored framing is a suggestion; the player's next landing owns the frame. */
export function frameZone(normal:Vec2,hero:Vec2,velocity:Vec2,view:Vec2,world:Vec2,zones:CameraZone[]):Vec2 {
 let x=normal.x,y=normal.y;
 const zone=zones.find(z=>hero.x>=z.area.x&&hero.x<=z.area.x+z.area.w&&hero.y>=z.area.y&&hero.y<=z.area.y+z.area.h);
 if(zone){
  const edge=Math.min(hero.x-zone.area.x,zone.area.x+zone.area.w-hero.x,hero.y-zone.area.y,zone.area.y+zone.area.h-hero.y);
  const blend=clamp(zone.weight??.45,0,.65)*clamp(edge/32,0,1);
  x+=(zone.focus.x-view.x/2-x)*blend;y+=(zone.focus.y-view.y*.55-y)*blend;
 }
 const ahead=Math.min(view.x*.4,zone?.lookAhead??96),behind=Math.min(48,view.x*.2);
 x=clamp(x,hero.x-view.x+(velocity.x>30?ahead:behind),hero.x-(velocity.x< -30?ahead:behind));
 y=clamp(y,hero.y-view.y*.78,hero.y-view.y*.25);
 return {x:clamp(x,0,Math.max(0,world.x-view.x)),y:clamp(y,0,Math.max(0,world.y-view.y))};
}
