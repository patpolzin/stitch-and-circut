import {beginWeave, mergeBook, readBook, settle, task, validSeed} from "../client/yarnbound/weave";
import {parseProgress} from "../client/yarnbound/progress";
import {Flourish} from "../client/yarnbound/flourish";
import {endlessCourse} from "../levels/endless";
import {finish,ok} from "./harness";

const run=beginWeave("PEARL");
const id=endlessCourse(run.seed,run.leg).level.id;
const stats={deaths:0,buttons:7,saves:0,assists:0,timeMs:11700,interactionsUsed:[]};
const style={...new Flourish().summary(),best:3,points:570};
const book=readBook(null);
const first=settle(book,run,id,true,stats,style,false,false);
ok("only a finish pays a goal and 500 clear bonus",first.hit&&first.stars===1&&first.score===1505);
ok("first pairing grants one patch",first.gift&&book.patches.length===1);
const lower=settle(book,run,id,true,stats,{...style,best:1,points:100},false,false);
ok("same pairing cannot farm rewards",!lower.hit&&!lower.gift&&book.patches.length===1);
ok("a weaker run has its own summary",lower.score===635&&book.records[0].score===1505);
const red={...first.next,path:"red" as const};
ok("a harder task pays more",task(red).id==="gold"&&task(first.next).bonus<task(red).bonus);
book.saved=red;
const restored=parseProgress(JSON.stringify({weave:book})).weave;
ok("continue keeps the chosen route",restored.saved?.path==="red"&&restored.saved.seed==="PEARL"&&restored.saved.score===1505);
const miss=settle(restored,red,endlessCourse(run.seed,2).level.id,false,{...stats,spools:2},style,true,true);
ok("miss ends a continued run without a bonus",!restored.saved&&!miss.hit&&!miss.gift&&miss.stars===1&&miss.score===2110);
const previous=readBook(book);
mergeBook(book,restored,previous);
ok("another tab can finish the active run",!book.saved&&book.records[0].score===2110);
for(let i=1;i<=10;i++){
  const r=beginWeave("SEED"+i);
  settle(book,r,endlessCourse(r.seed,1).level.id,false,stats,{...style,points:400*i},false,false);
}
ok("five best routes sorted by points",book.records.length===5&&book.records[0].seed==="SEED10"&&book.records[4].seed==="SEED6");
ok("route codes are short plain text",!["","A B","<img>","A".repeat(17),{},1,null].some(validSeed)&&validSeed("a2B"));
const invalid=readBook({saved:{...red,stars:2},records:[{},null,{seed:"a",score:Infinity,cleared:2}],patches:[0,0,1,35,1.2,-1,"9",36]});
ok("invalid saved fields stay out",!invalid.saved&&!invalid.records.length&&invalid.patches.join()==="0,1,35");
finish();
