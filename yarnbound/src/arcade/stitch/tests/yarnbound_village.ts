import {BOSSES} from "../levels/bosses";
import {COURSES} from "../levels/yarnbound";
import {parseProgress, mergeRun, reconcile} from "../client/yarnbound/progress";
import {readVillage, festival, mendHome, tend, celebrate} from "../client/yarnbound/villageState";
import {raiseFlag,villagers,visitors} from "../client/yarnbound/village";
import {finish,ok} from "./harness";

const p=parseProgress(null);
ok("three neighbors start in the Circle",villagers(p).filter(n=>n.arrived).length===3);
ok("an unfinished quilt cannot restore houses or flags",!mendHome(p,0)&&!raiseFlag(p,0));
ok("bad village data is bounded and safe",
 JSON.stringify(readVillage({homes:[-1,2,2,3],pennants:["x",9,1,2],week:Infinity,beds:[9,5,-2],roof:"red",door:2.3}))===
 JSON.stringify({...readVillage(null),homes:[2],pennants:[1,2],beds:[0,5,0]}));
ok("unknown controls have no effect",!mendHome(p,9)&&!tend(p.village,3,new Date(0))&&p.village.beds.length===3);
const winter=new Date("2026-12-12T12:00:00Z");
const f=festival(winter);
ok("the weekly bouquet changes on Monday UTC",
  festival(new Date("2026-12-13T23:59:59Z")).week===f.week&&festival(new Date("2026-12-14T00:00:00Z")).week===f.week+1);
for(const month of [1,4,7,10]){
  const day=new Date(Date.UTC(2026,month,12)),goal=festival(day).goal;
  let wins=Number(celebrate(p.village,day));
  goal.forEach((n,i)=>{
    for(let k=0;k<6&&p.village.beds[i]!==n;k++)wins+=Number(tend(p.village,i,day));
  });
  ok("a fresh weekly bouquet is reachable and credited once, month "+(month+1),
    wins===1&&!celebrate(p.village,day)&&p.village.beds.join()===goal.join());
}
ok("four seasons of lights survive the change of week",p.village.seasons.length===4);
ok("Fern comes to help with the garden",villagers(p)[3].arrived&&!raiseFlag(p,3));
p.finds=["mastery-2","discovery-1"];
ok("Wisp follows the mastery route home",villagers(p)[4].arrived);
p.bosses=BOSSES.map(b=>b.level.id);
ok("mended bosses become visitors",villagers(p).filter(n=>n.arrived).length===9);
for(let i=0;i<COURSES.length;i++){
  p.courses[COURSES[i].level.id]=mergeRun(undefined,{time:30000,retries:0,par:29,spoolIds:[0],discoveries:["pocket"],skyThread:i===4});
  if(i<3)ok("a pattern mends one house without being spent "+i,mendHome(p,i)&&!mendHome(p,i)&&!mendHome(p,i+1));
}
for(let i=0;i<9;i++)ok("friendship flag can only be raised once "+i,raiseFlag(p,i)&&!raiseFlag(p,i));
ok("restorations and flags never debit a wardrobe",p.wardrobe.buttons===0&&p.wardrobe.earned===0);
p.village.roof=2;p.village.ornament=1;
const other=parseProgress(JSON.stringify(p));
ok("homes, plants, paint, pennants and visitors persist",other.village.homes.length===3&&other.village.pennants.length===9&&other.village.beds.join()===p.village.beds.join()&&other.village.roof===2&&other.village.ornament===1&&villagers(other).every(n=>n.arrived));
const fresh=parseProgress(null);
fresh.village.door=3;fresh.village.beds[1]=1;
reconcile(fresh,other,parseProgress(null));
ok("tab merge keeps independent edits and unlocks",fresh.village.door===3&&fresh.village.roof===2&&fresh.village.beds[1]===1&&fresh.village.beds[0]===other.village.beds[0]&&fresh.village.pennants.length===9&&fresh.village.seasons.length===4);
const recalled=visitors(other);
ok("all nine visitors meet players individually in practice",recalled.length===9&&new Set(recalled.map(n=>n.col)).size===9);
finish();
