import type {LevelDef} from "./level";
import type {MovingPlatformDef} from "./mechanisms";

/** Close the two upper pads, then ride over the pocket instead of entering
 * it. The permanent low bridge is always available for the return trip. */
export function duet(level:LevelDef){
  const bridge=level.bridges?.find(b=>b.id==="friendship-weave");
  if(!bridge)return null;
  const i=Number(level.id.split("-")[1])-1;
  const name=["Daisy wheel","Bell swing","Brass bobbin","Moon ferry","Twin needles","Sky loom"][i];
  if(!name)return null;
  const x=bridge.x-160,y=bridge.y;
  const travel=[36,68,0,56,24,48][i],rise=Math.min(y-32,[48,52,80,64,72,64][i]);
  const from={x,y:y-16},to={x:x-travel,y:y-rise};
  const platform:MovingPlatformDef={id:"duet",kind:travel===0?"lift":i%2?"suspended":"shuttle",
    from,to,width:44,dwell:55,period:[340,380,300,400,320,360][i]};
  return {name,platform,thread:{x:to.x+22,y:to.y-14}};
}
