import { ok, finish, emptyInput, StitchSim } from "./harness";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
import type { LevelDef } from "../sim/world/level";
import { stepMovement } from "../sim/actor/movement";
import { AdventureActions, AdventureInput } from "../client/yarnbound/input";
import { mergeRun, parseProgress, ROUTE_REVISION, trailAt } from "../client/yarnbound/progress";

const make=(change?:(grid:string[][])=>void,challenge=false)=>{
  const grid=Array.from({length:17},(_,y)=>Array(40).fill(y>=14?"#":"."));
  grid[13][4]="S";grid[13][2]="Z";grid[13][12]="L";grid[13][35]="L";change?.(grid);
  const level:LevelDef={id:"polish",name:"Polish",grid:grid.map(r=>r.join("")),yarnbound:true};
  return new StitchSim({level,movement:ADVENTURE_MOVEMENT,sliders:ADVENTURE_SLIDERS,seed:"polish",checkpointRetries:!challenge,startThreads:5});
};
const settle=(sim:StitchSim)=>{for(let t=0;t<12;t++)sim.step({});};

const solid=make();settle(solid);
const downJump=solid.step({stitch:{...emptyInput(1),crouch:true,jumpPressed:true,jumpHeld:true}});
ok("down+jump on solid cloth jumps immediately, never six ticks late",downJump.some(e=>e.type==="jumped"&&e.body==="stitch")&&solid.bodies.stitch.vel.y<0);

const oneWay=make(g=>{for(let x=1;x<9;x++)g[12][x]="-";g[13][4]=".";g[10][4]="S";});settle(oneWay);
let dropJumps=0;
for(let t=0;t<25;t++)dropJumps+=oneWay.step({stitch:{...emptyInput(t),crouch:t===0,jumpPressed:t===0,jumpHeld:t===0}}).filter(e=>e.type==="jumped"&&e.body==="stitch").length;
ok("dropping through stitches consumes the jump buffer",dropJumps===0&&oneWay.bodies.stitch.grounded&&oneWay.bodies.stitch.pos.y>200);

function ceiling(x:number,modern:boolean){
  const sim=make(g=>g[9][6]="#"),k=sim.bodies.stitch;k.pos={x,y:161};k.vel={x:0,y:-180};
  stepMovement(k,{...emptyInput(1),jumpHeld:true},sim.movement,sim.level.map,{swinging:false,wallJump:false,preserveMomentum:modern});
  return k;
}
const graze=ceiling(84,true),center=ceiling(97,true),legacy=ceiling(84,false);
ok("a two-pixel helmet graze clears the ceiling corner",graze.pos.x<84&&graze.pos.y<160&&graze.vel.y<0);
ok("centered ceiling contact still blocks ascent",center.vel.y===0&&center.pos.y>=160);
ok("legacy workshop keeps its original corner collision",legacy.pos.x===84&&legacy.vel.y===0);

const belt=make(g=>{for(let x=1;x<10;x++)g[14][x]=">";});settle(belt);
belt.bodies.stitch.vel.x=168;
belt.step({stitch:{...emptyInput(1),axisX:1,jumpPressed:true,jumpHeld:true}});
ok("belt momentum survives the takeoff frame",belt.bodies.stitch.vel.x>200&&!belt.bodies.stitch.grounded);

const stomp=make(g=>g[13][8]="c"),crab=stomp.snapshot().crabs[0],hero=stomp.bodies.stitch;
hero.pos={x:crab.pos.x-7,y:crab.pos.y-23};hero.vel={x:0,y:160};
const stompEvents=stomp.step({});const launchY=hero.pos.y;
for(let t=0;t<8;t++)stomp.step({});
ok("a released jump does not cancel the stomp rebound",stompEvents.some(e=>e.type==="stomped")&&hero.pos.y<launchY-15);

const retry=make();settle(retry);
retry.bodies.stitch.pos={x:12*16+1,y:205.99};retry.step({});
const checkpoint=retry.snapshot().checkpoint,tick=retry.tick;
Object.assign(retry.bodies.stitch,{life:"doomed",grounded:true,crouching:true,dropTicks:6,wallDir:1,coyoteTicks:8,bufferTicks:8,latchCooldown:30});
const recovered=retry.step({stitch:{...emptyInput(1),retryPressed:true}});
const fresh=retry.bodies.stitch;
ok("checkpoint retry restores both partners at the reached loom",recovered.filter(e=>e.type==="respawned").length===2&&retry.snapshot().checkpoint===checkpoint&&Math.abs(fresh.pos.x-192)<20);
ok("retry clears stale movement, yarn and buddy state",fresh.life==="alive"&&!fresh.grounded&&!fresh.crouching&&fresh.dropTicks===0&&fresh.wallDir===0&&fresh.coyoteTicks===0&&fresh.bufferTicks===0&&fresh.latchCooldown===0&&retry.strands.stitch.phase==="idle"&&!retry.buddy.connected);
ok("checkpoint retry keeps elapsed time and charges one shared retry",retry.tick===tick+1&&recovered.filter(e=>e.type==="unraveled").length===1&&retry.snapshot().threads===4);
retry.bodies.stitch.pos={x:35*16+1,y:205.99};retry.bodies.circuit.pos={x:35*16-15,y:205.99};retry.step({});
ok("manual checkpoint retry cannot earn a clean-run achievement",retry.outcome?.stats.deaths===1);
const challenge=make(undefined,true);
for(let t=0;t<5;t++)challenge.step({stitch:{...emptyInput(t),retryPressed:true}});
ok("manual retries respect Challenge life-threads",challenge.outcome?.result==="failed"&&challenge.outcome.stats.deaths===5);

const actions=new AdventureActions();actions.togglePull=true;
actions.state.set("tow","finger",true);ok("accessible pull toggles on with one tap",actions.sample(make(),"stitch").pullHeld===true);
actions.state.consume();actions.state.set("tow","finger",false);
ok("toggle pull continues after lifting the finger",actions.sample(make(),"stitch").pullHeld===true);
actions.state.consume();actions.state.set("tow","finger",true);
ok("second pull tap releases the independent winch",actions.sample(make(),"stitch").pullHeld===false);
actions.state.consume();actions.state.set("tow","finger",false);actions.state.consume();actions.state.set("tow","finger",true);actions.sample(make(),"stitch");
actions.state.consume();actions.cancelAction("tow");
ok("pointer cancellation stops a toggled pull without cancelling movement",actions.sample(make(),"stitch").pullHeld===false);
actions.resetActions();ok("pause clears even a toggled pull",actions.sample(make(),"stitch").pullHeld===false);

// Exercise the actual DOM adapter's gamepad path; callback intentionally clears
// gameplay input just as pause/resume does in the cabinet.
Object.defineProperty(globalThis,"window",{value:new EventTarget(),configurable:true});
let start=false,pauses=0;
Object.defineProperty(globalThis,"navigator",{value:{getGamepads:()=>[{axes:[0],buttons:Array.from({length:16},(_,i)=>({pressed:i===9&&start}))}]},configurable:true});
const root=Object.assign(new EventTarget(),{querySelectorAll:()=>[]}) as unknown as HTMLElement;
const pad=new AdventureInput(root,()=>{pauses++;pad.clear();},()=>{});
start=true;for(let i=0;i<10;i++)pad.gamepads(false);
ok("holding gamepad Start pauses only once despite input clear",pauses===1);
start=false;pad.gamepads(false);start=true;pad.gamepads(false);
ok("releasing then pressing Start produces one new pause edge",pauses===2);pad.dispose();

const first=mergeRun(undefined,{time:24000,retries:2,spoolIds:[0,1],par:22});
const second=mergeRun(first,{time:26000,retries:3,spoolIds:[2],par:22});
ok("different exploration runs bank distinct golden spools",second.spools===3&&second.medals===2&&second.time===24000);
const swift=mergeRun(second,{time:19000,retries:0,spoolIds:[],par:22,trail:[[0,1,2],[6,7,8]]});
ok("clean speed goal is independent from collecting spools",swift.medals===3&&swift.time===19000&&swift.trailTime===19000);
const parsed=parseProgress(JSON.stringify({courses:{"yarnbound-1":swift}}));
ok("new exploration and best-trail saves survive a roundtrip",parsed.courses["yarnbound-1"].spoolIds?.length===3&&parsed.courses["yarnbound-1"].trail?.length===2);
const invalid=parseProgress(JSON.stringify({courses:{"yarnbound-1":{...swift,trail:[[0,0,0],[5,Infinity,0]]}}}));
ok("corrupt ghost data is discarded without losing progression",invalid.courses["yarnbound-1"].medals===3&&!invalid.courses["yarnbound-1"].trail);
const historical=mergeRun({...first,revision:0,time:1000},{time:20000,retries:0,spoolIds:[],par:22});
ok("old-layout times do not block new-route personal bests",historical.time===20000&&historical.revision===ROUTE_REVISION&&historical.spools===2);
const at=trailAt([[0,0,10],[6,12,22]],3);
ok("best trail interpolates only within its recorded duration",at?.x===6&&at.y===16&&trailAt([[0,0,0],[6,1,1]],7)===null);
finish();
