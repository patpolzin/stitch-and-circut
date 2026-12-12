import { AdventureActions } from "../client/yarnbound/input";
import { verifyReplay } from "../client/yarnbound/replayWorker";
import { ROUTE_REVISION } from "../client/yarnbound/progress";
import { ADVENTURE_MOVEMENT as movement, ADVENTURE_SLIDERS as sliders, COURSES } from "../levels/yarnbound";
import { helmetReady } from "../sim/actor/boost";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { popStrand } from "../sim/yarn/strand";
import { emptyInput, finish, makeSim, ok, StitchSim } from "./harness";

const level=COURSES[0].level, seed="yarnbound-2026";
const make=()=>new StitchSim({level,seed,movement,sliders,aiPartner:true,startThreads:5,checkpointRetries:true});
const isJump=(e:{type:string;body?:string})=>e.type==="jumped" && e.body==="stitch";

// Use the real first ring and record plain inputs. The replay worker has
// neither the thumb gesture nor the brain that produced those inputs.
function approach(start=30,end=85) {
  const sim=make();
  const controls=Object.assign(new AdventureActions(),{contextual:true});
  const step=(yarn:boolean,jump=false,dir=1)=>{
    controls.state.set("right","left-thumb",dir===1);
    controls.state.set("left","left-thumb",dir===-1);
    controls.state.set("yarn","right-thumb",yarn);
    controls.state.set("jump","right-thumb",jump);
    const stitch=controls.sample(sim,"stitch"),circuit=emptyInput(sim.tick+1);
    const events=sim.step({stitch,circuit});
    controls.state.consume();
    return {stitch,circuit,events,hash:sim.hash()};
  };
  const frames=Array.from({length:end},(_,t)=>step(t>=start));
  return {sim,frames,step};
}

for(let delay=0;delay<=7;delay++){
  const {sim,step,frames}=approach();
  for(let t=0;t<delay;t++)frames.push(step(false));
  const press=step(false,true);
  frames.push(press);
  const launched=press.events.filter(e=>e.type==="jumped"&&e.body==="stitch"&&e.sling);
  ok("release to Jump at +" +delay+" ticks respects six-tick window",launched.length===(delay<=6?1:0));
  if(delay>6)continue;
  ok("one press is fully spent at +" +delay,press.events.filter(isJump).length===1 &&
    sim.bodies.stitch.bufferTicks===0 && !sim.bodies.stitch.slingTicks && sim.bodies.stitch.vel.y < -300);
  if(delay===6){
    const matchId="sling";
    const data={revision:ROUTE_REVISION,gameId:"stitch_circuit",seed,course:level.id,coop:false,settings:{}};
    const verify=verifyReplay(matchId,[
      {matchId,seq:0,type:"arcade.match.started",data},
      {matchId,seq:1,type:"arcade.match.frames",data:{tick:sim.tick,frames}},
      {matchId,seq:2,type:"arcade.match.ended",data:{tick:sim.tick,reason:"title"}},
    ]);
    ok("the worker replays the entire armed window and launch",verify.ok,verify.error);
  }
}
{
  const {sim,step}=approach(18,30);
  const result=step(false,true);
  ok("an ordinary jump from a parked ring releases once and jumps once",
    result.events.filter(isJump).length===1 && result.events.filter(e=>e.type==="released").length===1 &&
    !result.events.some(e=>e.type==="jumped"&&e.sling) && !sim.bodies.stitch.slingTicks);
}
{
  const {sim,step}=approach();
  const events=Array.from({length:10},()=>step(false).events).flat();
  ok("letting go without pressing Jump never launches",!events.some(isJump)&&!sim.bodies.stitch.slingTicks);
}
{
  const {sim,step}=approach();
  step(false);
  const armed=sim.bodies.stitch.slingTicks===6;
  step(false,false,-1);
  ok("turning back cancels grace even when immediately returning forward",
    armed&&!sim.bodies.stitch.slingTicks&&!step(false,true).events.some(isJump));
}
{
  const {sim,step}=approach();
  const events=step(false,true,-1).events;
  ok("turning back on the release tick also cancels the sling",
    !sim.bodies.stitch.slingTicks&&!events.some(isJump));
}
{
  const {sim,step}=approach();
  popStrand(sim.strands.stitch,"scissors",{x:200,y:160},sim.bodies);
  step(false);
  ok("a cut line has no launch window",!sim.bodies.stitch.slingTicks&&!step(false,true).events.some(isJump));
}
{
  const {sim,step}=approach();
  step(false);
  sim.step({stitch:{...emptyInput(sim.tick+1),retryPressed:true}});
  ok("checkpoint restart clears a pending transfer",!sim.bodies.stitch.slingTicks);
}
{
  const {sim,step}=approach();
  step(false);
  const events=sim.step({stitch:{...emptyInput(sim.tick+1),jumpPressed:true,crouch:true}});
  ok("downward intent cannot launch",!events.some(isJump)&&!sim.bodies.stitch.slingTicks);
}
{
  const sim=make();
  const brain=new AgentBrain({id:"circuit",seed,graph:buildPlatformGraph(sim.level,movement),mc:sim.movement});
  const tick=()=>sim.step({circuit:brain.decide(buildWorldView(sim,"circuit"))});
  for(let t=0;t<30;t++)tick();
  brain.sendTo({x:171,y:319});
  for(let t=0;t<75;t++)tick();
  ok("a completed swipe offers the helmet without an extra command",helmetReady(sim));
  const view=buildWorldView(sim,"circuit");
  view.hazards.push({x:view.self.pos.x-4,y:view.self.pos.y-19,w:8,h:8});
  ok("danger at rider height cancels the brace",!brain.decide(view).crouch);
  brain.sendTo(null);
  tick();
  ok("recall stands Circuit up immediately",!helmetReady(sim));
}

// Only the explicit endless flag changes the tenth button's effect.
for(const singleLife of [true,false,undefined]){
  const row={id:"spare",name:"Button row",yarnbound:true,grid:[
    "........................................",
    "........................................",
    "..S.....................................",
    ".....oooooooooo.........................",
    "########################################",
    "########################################",
  ]};
  const sim=makeSim(row,{startThreads:1,singleLife},movement,sliders);
  let refills=0;
  for(let tick=1;tick<=100;tick++){
    const events=sim.step({stitch:{...emptyInput(tick),axisX:1}});
    refills+=events.filter(e=>e.type==="threadRefilled").length;
  }
  const snapshot=sim.snapshot();
  ok("ten buttons count and respect singleLife="+singleLife,
    snapshot.buttons===10&&snapshot.threads===(singleLife?1:2)&&refills===(singleLife?0:1));
}
finish();
