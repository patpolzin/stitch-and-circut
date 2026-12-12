import { AdventureActions, approachingRing, autoTarget } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT as movement, ADVENTURE_SLIDERS as sliders, COURSES } from "../levels/yarnbound";
import { bodyCenter } from "../sim/actor/knitbit";
import { latchStrand } from "../sim/yarn/strand";
import { FLOW, sweetSpot } from "../sim/actor/flow";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { emptyInput, finish, ok, StitchSim } from "./harness";

const seed="yarnbound-2026";
function run(){
  const sim=new StitchSim({level:COURSES[0].level,seed,movement,sliders,aiPartner:true,checkpointRetries:true});
  const actions=Object.assign(new AdventureActions(),{contextual:true});
  const agent=new AgentBrain({id:"circuit",seed,mc:movement,graph:buildPlatformGraph(sim.level,movement)});
  let circuit=emptyInput(1);
  const step=(yarn=false,jump=false,dir=1)=>{
    actions.state.set("right","move",dir===1);
    actions.state.set("left","move",dir===-1);
    actions.state.set("yarn","thumb",yarn);
    actions.state.set("jump","thumb",jump);
    const stitch=actions.sample(sim,"stitch");
    const events=sim.step({stitch,circuit});
    actions.state.consume();
    agent.notePartnerInput(stitch);
    circuit=agent.decide(buildWorldView(sim,"circuit"));
    return {stitch,circuit,events};
  };
  return {sim,actions,step,k:sim.bodies.stitch};
}
{
  const {sim,step,k}=run();
  for(let t=1;t<=61;t++)step(t>=30);
  ok("first meadow ring shows the release cue",sweetSpot(k,sim.strands.stitch,movement));
  const release=step().events;
  ok("releasing on the cue banks speed without auto-jumping",k.vel.x>movement.runMax*1.5 &&
    release.some(e=>e.type==="trick"&&e.kind==="perfect"&&e.body==="stitch")&&
    !release.some(e=>e.type==="jumped"&&e.body==="stitch"));
  const landing=step().events;
  ok("soft landing preserves extra speed for the next jump",k.grounded&&k.vel.x>movement.runMax&&
    landing.some(e=>e.type==="trick"&&e.kind==="carry"&&e.body==="stitch"));
  step(false,false,-1);
  ok("turning around gives the player immediate control",!k.flowTicks);
}
{
  const {step,sim}=run();
  while(sim.tick<22&&!approachingRing(sim,"stitch"))step();
  ok("the approaching pin is still outside actual reach",!!approachingRing(sim,"stitch")&&!autoTarget(sim,"stitch"));
  const tap=step(true).stitch;
  const follow=Array.from({length:5},()=>step().stitch);
  ok("an early tap fires once on entering reach without starting a team action",
    !tap.yarnPressed&&!tap.teamHeld&&follow.filter(s=>s.yarnPressed).length===1&&
    follow.every(s=>!s.teamReleased&&!s.teamHeld));
}
for(const cancel of [false,true]){
  const {step,actions}=run();
  for(let i=0;i<4;i++)step(false,false,0);
  const start=step(true,false,0);
  ok("holding yarn out of range invites Circuit to brace",!!start.stitch.teamHeld&&!!start.circuit.teamHeld);
  if(cancel)actions.cancelAction("yarn");
  const lift=step(false,false,0).stitch;
  ok(cancel?"cancel does not launch":"only a deliberate up releases a charge",!!lift.teamReleased!==cancel&&!lift.yarnPressed);
}
{
  const {sim,step,k}=run();
  while(!k.catchTicks&&sim.tick<220)step(false,sim.tick>=64&&sim.tick<94);
  ok("the meadow catch offers a short optional rebound",k.catchTicks===FLOW.catchTicks);
  const rebound=step(false,true).events;
  ok("jumping during catch grace spends one jump and gains height",
    rebound.filter(e=>e.type==="jumped"&&e.body==="stitch").length===1&&
    rebound.some(e=>e.type==="trick"&&e.kind==="bank")&&k.vel.y< -movement.jumpVel&&!k.catchTicks);
  sim.step({stitch:{...emptyInput(sim.tick+1),retryPressed:true}});
  const fresh=sim.bodies.stitch;
  ok("retry clears the bank and all timing state",!fresh.flowTicks&&!fresh.catchTicks&&!fresh.trickTicks);
}
for(const aim of [0,1]){
  const grid=Array.from({length:25},(_,y)=>Array(40).fill(y>=20?"#":"."));
  grid[19][4]="S";grid[19][2]="Z";grid[19][35]="L";
  for(let y=10;y<=19;y++)grid[y][10]="#";
  const level={id:"climb",name:"Climb",grid:grid.map(r=>r.join("")),yarnbound:true};
  const sim=new StitchSim({level,seed,movement,sliders}),k=sim.bodies.stitch;
  while(sim.tick<60&&!k.wallDir){
    const tick=sim.tick+1;
    sim.step({stitch:{...emptyInput(tick),axisX:1,jumpPressed:tick===28,jumpHeld:tick>=28}});
  }
  const events=sim.step({stitch:{...emptyInput(sim.tick+1),axisX:aim,jumpPressed:true,jumpHeld:true}});
  ok(aim?"holding into the wall climbs straight up":"a neutral wall jump still kicks away",
    k.vel.y<0&&(aim?k.vel.x===0&&events.some(e=>e.type==="trick"&&e.kind==="scramble"):k.vel.x<0));
}
// Set up a pair in mid-swing on neighbouring pins. The next line still
// has to reach its target through the ordinary projectile solver.
for(const mode of ["none","tap","turn"]){
  const grid=Array.from({length:25},(_,y)=>Array(40).fill(y>=20?"#":"."));
  grid[19][4]="S";grid[19][2]="Z";grid[19][35]="L";grid[11][5]="P";grid[11][9]="P";
  const level={id:"relay",name:"Relay",grid:grid.map(r=>r.join("")),yarnbound:true};
  const sim=new StitchSim({level,seed,movement,sliders});
  const actions=Object.assign(new AdventureActions(),{contextual:true});
  for(const id of sim.present){
    const pin=sim.level.pins[id==="stitch"?0:1],body=sim.bodies[id];
    body.pos.y-=65;
    body.pos.x=id==="stitch"?76:119;
    body.vel.x=100;
    latchStrand(sim.strands[id],{kind:"pin",pinId:pin.id,pos:pin.pos},bodyCenter(body),pin.pos);
  }
  const events=Array.from({length:15},(_,t)=>{
    const turn=mode==="turn"&&t>=2;
    actions.state.set("right","move",!turn);
    actions.state.set("left","move",turn);
    actions.state.set("jump","thumb",t===0);
    actions.state.set("yarn","thumb",t===1&&mode!=="none");
    const frame=sim.step({stitch:actions.sample(sim,"stitch")});
    actions.state.consume();
    return frame;
  }).flat();
  const casts=events.filter(e=>e.type==="yarnFired");
  ok("a relay requires a deliberate forward recast ("+mode+")",
    mode==="tap"?casts.length===1&&events.some(e=>e.type==="duo"&&e.move==="relay"):!casts.length);
}
finish();
