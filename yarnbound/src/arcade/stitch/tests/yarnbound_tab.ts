import {finish,ok} from "./harness";
import {mergeRun,parseProgress,reconcile} from "../client/yarnbound/progress";
import {buyOrWear,reward} from "../client/yarnbound/wardrobe";
import {Journey} from "../client/yarnbound/journey";
import {COURSES, ADVENTURE_SLIDERS,ADVENTURE_MOVEMENT} from "../levels/yarnbound";
import {StitchSim} from "../sim/sim";

const older=parseProgress(null),active=parseProgress(null),id="yarnbound-1";
active.courses[id]=mergeRun(undefined,{time:22000,spoolIds:[1],par:28,retries:0});
active.attempts["2026-12-12"]=24100;
reward(active.wardrobe,id,10);
buyOrWear(active.wardrobe,"berry",0);
active.preferences.lowPower=true;
older.preferences.sound=false;
older.courses[id]=mergeRun(undefined,{time:23000,spoolIds:[0,2],par:28,retries:0});
older.attempts["2026-12-12"]=0;
reconcile(older,active,parseProgress(null));
ok("bank three spools, keep the faster time",older.courses[id].spools===3&&older.courses[id].time===22000);
ok("an old tab cannot reopen the daily",older.attempts["2026-12-12"]===24100);
ok("older local gesture does not discard a purchase",older.wardrobe.buttons===0&&older.wardrobe.wearing.yarn==="berry");
ok("both tabs keep unrelated preferences",older.preferences.lowPower&&!older.preferences.sound);

const j=new Journey(),sim=new StitchSim({seed:"hazard",level:COURSES[0].level,sliders:ADVENTURE_SLIDERS,movement:ADVENTURE_MOVEMENT});
const at=sim.bodies.stitch.pos.x;
j.record(sim,{type:"doomed",body:"stitch"});
sim.bodies.stitch.pos.x+=123;
j.record(sim,{type:"unraveled",body:"stitch",threadsLeft:2});
ok("death recorded at the hazard, not at respawn",j.losses[0].x===at);
for(let t=0;t<90;t++){
  sim.step({});
  j.record(sim,{type:"buddyCaught",body:"stitch",by:"circuit"});
}
ok("no duplicate catch without landing",j.catches.length===1);
finish();
