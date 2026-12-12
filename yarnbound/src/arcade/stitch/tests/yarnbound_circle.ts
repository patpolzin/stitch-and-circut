import {ok,finish} from "./harness";
import {neighbors,patternBook,circlePage} from "../client/yarnbound/circle";
import {parseProgress,mergeRun} from "../client/yarnbound/progress";
import {COURSES} from "../levels/yarnbound";
const p=parseProgress(null);
ok("letters arrive before the first clear",neighbors(p).every(n=>!n.done)&&circlePage(p).includes("Pip"));
for(const [i,c] of COURSES.entries()){
  p.courses[c.level.id]=mergeRun(undefined,{time:34000,retries:0,par:c.par,spoolIds:[],skyThread:i===0,discoveries:i>0?["pocket"]:[]});
  ok("one new pattern per recovered piece",patternBook(p).filter(b=>b.unlocked).length===i+1);
}
const saved=parseProgress(JSON.stringify(p));
ok("all three requests survive reload",neighbors(saved).every(n=>n.done)&&saved.courses["yarnbound-1"].skyThread===true);
finish();
