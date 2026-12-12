import { COURSES } from "../levels/yarnbound";
import { parseLevel } from "../sim/world/level";
import { mergeRun, parseProgress, type TracePoint } from "../client/yarnbound/progress";
import { Pace, fragment, invitePage, library, readInvite, type Ghost } from "../client/yarnbound/racing";
import { ok, finish } from "./harness";

// A geometric trail in the existing save format, sampled each six ticks.
function fixture(index: number, ticks: number): Ghost {
  const route = parseLevel(COURSES[index].level);
  const x = route.spawns.stitch!.x - 7, finishX = route.looms.at(-1)!.pos.x - 7;
  const trail: TracePoint[] = [];
  for (let t=0; t<=ticks; t+=6) {
    trail.push([t, x + (finishX - x) * t / ticks, 303 - 40*Math.abs(Math.sin(t/40))]);
  }
  return {index, timeMs: Math.round(ticks * 1000/60), trail};
}
for (const [i,course] of COURSES.entries()) {
  const g = fixture(i, 1400+i);
  const encoded = fragment(g)!;
  const roundTrip = readInvite(encoded)!;
  ok(course.level.name + " shares exact trial ticks with subpixel quantization",
    encoded.length<1100 && roundTrip.timeMs===g.timeMs && roundTrip.index===i &&
    roundTrip.trail.length === g.trail.length && roundTrip.trail.every(([t,x,y],j)=>
      t===j*6 && Math.abs(x-g.trail[j][1])<=0.5 && Math.abs(y-g.trail[j][2])<=0.25));
  ok("route shown on the invite",invitePage(roundTrip).includes(course.level.name) &&
    invitePage(roundTrip).includes('data-ui="race-accept"'));
}
for (const ticks of [2256, 4506, 8754, 10799, 10800]) {
  const long = fixture(2,ticks);
  const code = fragment(long)!;
  const decoded = readInvite(code)!;
  const race = new Pace(2,parseProgress(null),decoded);
  for(const [tick,x] of long.trail) race.step(tick,x);
  ok("decimation preserves original splits at "+ticks, race.label().includes("Level") &&
    race.describe().splits.length===4);
  ok("bounded link restores regular 10 Hz sample spacing at "+ticks,
    code.length<1520 && decoded.trail.length===long.trail.length &&
    decoded.trail.every(([t,x,y],i)=>t===i*6 && Number.isFinite(x+y)) &&
    decoded.timeMs===long.timeMs && Math.abs(decoded.trail.at(-1)![1]-long.trail.at(-1)![1])<=.5);
}
const g = fixture(0,1200);
const code = fragment(g)!;
ok("corruption, other modes, truncation and excessive link lengths are discarded",
  ["", "#race=", code + "=", code.slice(0,-1), code.slice(0,12)+"!"+code.slice(13),
    code.slice(0,99)+(code[99]==="a"?"b":"a")+code.slice(100),"#duet=ABC123","#race="+"Q".repeat(2000)]
    .every(value=>readInvite(value)===null));
ok("invalid coordinate, time or course cannot become an invitation",
  fragment({...g,index:-1})===null && fragment({...g,timeMs:17})===null &&
  fragment({...g,trail:[[0,Number.NaN,0],...g.trail.slice(1)]})===null &&
  fragment({...g,trail:[...g.trail.slice(0,-1),[1200,0,0]]})===null &&
  fragment(fixture(2,10806))===null);

const progress=parseProgress(null);
const id=COURSES[0].level.id;
progress.courses[id]=mergeRun(undefined,{time:g.timeMs,trail:g.trail,spoolIds:[],retries:0,par:30});
const before=JSON.stringify(progress);
const race=new Pace(0,progress);
ok("personal ghost is automatic for time trials", race.describe().target==="best" &&
  library(progress).includes(code));
for (const [tick,x] of g.trail) race.step(tick,x);
race.step(1206,0);race.step(1212,g.trail.at(-1)![1]);
ok("revisiting a loom cannot double-count a split",race.describe().splits.length===4 &&
  race.label().includes("Level"));
const friend=fixture(0,1500), invited=new Pace(0,progress,friend);
ok("a friend takes the ghost slot for one course only",
  invited.friend===friend && invited.trail===friend.trail && invited.describe().personalMs===g.timeMs &&
  new Pace(1,progress,friend).friend===undefined);
for (const [tick,x] of g.trail) invited.step(tick,x);
const result=invited.result(g.timeMs,true,g.trail);
ok("race compares timing and shares the player's own trail",
  invited.label().includes("ahead") && result.includes("You beat the ghost") &&
  result.includes(code) && !result.includes(fragment(friend)!));
ok("incomplete or retried trials offer no share link",!invited.result(1000,false,g.trail).includes("race-copy") &&
  !invited.result(g.timeMs,true,g.trail,1).includes("race-copy"));
ok("race comparison leaves saved progress intact",before===JSON.stringify(progress));
finish();
