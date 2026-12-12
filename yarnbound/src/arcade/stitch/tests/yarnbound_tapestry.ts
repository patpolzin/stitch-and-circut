import { finish,ok } from "./harness";
import { traverse } from "./_endlessRoute";
import { auditLevel } from "../sim/world/authoring";
import { duet } from "../sim/world/duets";
import { ROOMS, WEEKLY, roomIndex, weekOf } from "../levels/tapestry";
import { encodeSpec } from "../sim/world/patterns";
import * as TP from "../client/yarnbound/tapestry";
import { Flourish } from "../client/yarnbound/flourish";
import { BOSSES } from "../levels/bosses";
import { COURSES } from "../levels/yarnbound";

const before=JSON.stringify(COURSES);
const used=new Set<number>(),strips=new Set<string>();
const r=TP.begin("PEARL");
for(let leg=1;leg<=16;leg++){
  if(leg%4===0){
    const boss=TP.prepare({...r,leg,boss:true});
    ok("checkpoint "+leg+" requests a guardian",boss.boss&&boss.course===BOSSES[leg/4-1]);
    continue;
  }
  for(const fork of [0,1] as const){
    const run={...r,leg,fork};
    const p=TP.prepare(run),l=p.course.level;
    used.add(roomIndex(run));
    strips.add(l.grid.map(row=>row.slice(p.course.chapter!-36,p.course.chapter)).join(""));
    const audit=auditLevel(l,p.movement);
    ok(l.name+" can be audited and keeps its duet",audit.findings.length===0&&!!duet(l)&&l.spools?.length===3);
    const sim=traverse(p.course,p.seed,false).sim;
    ok(l.name+" low road clears on one life with Circuit",sim.outcome?.result==="complete"&&!sim.outcome.stats.deaths);
    const again=TP.fromSeed(p.seed);
    ok(l.name+" recorded seed rebuilds identical course",JSON.stringify(again)===JSON.stringify(p));
  }
}
ok("two independent authored decks",used.size===24&&ROOMS.length===24&&strips.size===24);
ok("generation leaves the campaign unchanged",JSON.stringify(COURSES)===before);
for(let i=0;i<WEEKLY.length;i++){
  const spec={...r,leg:107,week:i+4};
  const p=TP.prepare(spec);
  ok(WEEKLY[i].name+" remains playable at the difficulty cap",TP.view(spec).event===WEEKLY[i].name&&
    !auditLevel(p.course.level,p.movement).findings.length&&traverse(p.course,p.seed,false).sim.outcome?.result==="complete");
}
const book=TP.readBook(null);
const date=new Date("2026-12-07T00:00:00Z"),sunday=new Date(date.getTime()-1);
ok("weekly events rotate on Monday UTC",weekOf(sunday)+1===weekOf(date));
const first=TP.choose(book,"tp-weekly",date)!;
const flair=new Flourish().summary(),stats={timeMs:13000,buttons:5,deaths:0,saves:0,assists:0,spools:2,interactionsUsed:[]};
const initial=TP.settle(book,first,true,stats,flair,0,0,1);
ok("perfect challenge, awarded once",initial.bonus===750&&initial.buttons===2&&initial.score===1275);
ok("tailor and both previews",initial.html.includes("tp-pattern-2")&&initial.html.includes("tp-fork-1")&&initial.html.includes("tp-fork-0"));
ok("one reward per room",!TP.settle(book,first,true,stats,flair,0,0,1).buttons);
const picks=TP.offerings(book.pending!);
TP.choose(book,"tp-pattern-1",date);
TP.choose(book,"tp-pattern-2",date);
const next=TP.readBook(JSON.parse(JSON.stringify(book)));
const selected=TP.choose(next,"tp-fork-1",date)!;
ok("tailor can sew only once between rooms",selected.patterns.length===1&&selected.patterns[0]===picks[1]);
ok("branch choice changes actual scenery",TP.prepare({...selected,fork:0}).course.level.name!==TP.prepare(selected).course.level.name);
const stored=TP.readBook(next);
ok("reload preserves seed, pattern and fork",encodeSpec(TP.choose(stored,"tp-continue",date)!)===encodeSpec(selected));
const treasure=TP.settle(next,selected,true,stats,flair,2,200,0);
ok("treasure bonus stacks with lightning",treasure.bonus===950&&treasure.score===selected.score+1675);
const third=TP.choose(next,"tp-fork-0",date)!;
TP.settle(next,third,true,stats,flair,0);
ok("guardian checkpoints cannot be skipped via a fork",TP.choose(next,"tp-fork-1",date)===null&&TP.choose(next,"tp-boss",date)!.boss);
const loss=TP.settle(next,next.saved!,false,stats,flair,0);
ok("thread loss closes the run",!next.saved&&!next.pending&&!loss.buttons&&!loss.bonus);
const replay=TP.choose(next,"tp-retry",date)!;
ok("fresh replay has no temporary powers",replay.seed===first.seed&&replay.leg===1&&replay.score===0&&replay.patterns.length===0);
const other=TP.readBook(book);
const previous=TP.readBook(other);
TP.mergeBook(other,next,previous);
ok("cross-tab continuation and history",other.saved?.leg===1&&other.best.score===next.best.score&&other.seen.length===next.seen.length);
const hostile=TP.readBook({last:{seed:"<input>",week:0},pending:{...first,patterns:[-1]},saved:{...third,leg:1.5},seen:[1,2,11,11,30,-1]});
ok("malformed saves and links rejected",!hostile.last&&!hostile.saved&&!hostile.pending&&hostile.seen.length===3&&!TP.fromSeed("tapestry:v1:OK:01:1:0:123"));
finish();
