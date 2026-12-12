import { AdventureActions } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT as movement, ADVENTURE_SLIDERS as sliders, PLAYGROUND } from "../levels/yarnbound";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import type { SimEvent } from "../sim/core/events";
import type { BodyId } from "../sim/types";
import { emptyInput, finish, ok, StitchSim } from "./harness";

// Every duet starts at the Sewing Circle spawn. Buttons go through the
// contextual controls for both players. No position or strand is injected.
type Move=Extract<SimEvent,{type:"duo"}>["move"];
const moves=(events:SimEvent[],move:Move,body?:BodyId)=>
  events.filter(e=>e.type==="duo"&&e.move===move&&(!body||e.body===body)).length;
const jumps=(events:SimEvent[],body:BodyId)=>
  events.filter(e=>e.type==="jumped"&&e.body===body).length;
const keys={r:"right",l:"left",j:"jump",y:"yarn",d:"down"};
function practice(aiPartner=false){
  const seed="team-test";
  const sim=new StitchSim({level:PLAYGROUND.level,seed,movement,sliders,aiPartner,checkpointRetries:true});
  const actions=Object.assign(new AdventureActions(),{contextual:true});
  const brain=aiPartner?new AgentBrain({id:"circuit",seed,mc:movement,graph:buildPlatformGraph(sim.level,movement)}):null;
  let ai=emptyInput(1);
  function read(id:BodyId,buttons:string){
    const prefix=id==="stitch"?"":"p2";
    for(const [key,name] of Object.entries(keys))actions.state.set(prefix+name,prefix+name,buttons.includes(key));
    return actions.sample(sim,id);
  }
  function step(first="",second=""){
    const stitch=read("stitch",first),circuit=brain?ai:read("circuit",second);
    const events=sim.step({stitch,circuit});
    actions.state.consume();
    if(brain){
      brain.notePartnerInput(stitch);
      ai=brain.decide(buildWorldView(sim,"circuit"));
    }
    return events;
  }
  const hold=(ticks:number,first="",second="")=>Array.from({length:ticks},()=>step(first,second)).flat();
  hold(4);
  return {sim,actions,step,hold,...sim.bodies};
}

// Wind on the move. A longer charge should feel different without
// transferring the runner's launch to the other player's controls.
function sling(ticks:number){
  const {sim,step,hold,stitch,circuit}=practice(true);
  hold(ticks,"ry");
  const events=step("r");
  ok("running release at "+ticks+" ticks launches only Stitch",
    moves(events,"sling","stitch")===1&&!stitch.grounded&&stitch.vel.x>movement.runMax&&
    circuit.grounded&&sim.team.stitch.locked&&!sim.team.stitch.charge);
  return stitch.vel.x;
}
ok("a longer wind-up adds speed",sling(32)>sling(12));
for(const cancel of ["short","cancel","blur","jump"]){
  const {step,hold,stitch,actions,sim}=practice();
  hold(cancel==="short"?11:16,"ry");
  if(cancel==="cancel")actions.cancelAction("yarn");
  if(cancel==="blur")actions.resetActions();
  const events=step(cancel==="jump"?"rj":"r");
  ok(cancel+" cannot spend a running charge",!events.some(e=>e.type==="duo")&&
    !sim.team.stitch.charge&&(cancel==="jump"?jumps(events,"stitch")===1:stitch.grounded));
}

for(const seat of ["stitch","circuit"] as const){
  const {sim,hold,step}=practice();
  const partner=seat==="stitch"?"circuit":"stitch";
  hold(16,"y","y");
  const events=seat==="stitch"?step("","y"):step("y","");
  ok(seat+" can toss a consenting friend without retaining a charge",
    moves(events,"toss",seat)===1&&sim.bodies[seat].grounded&&
    sim.bodies[partner].vel.y< -movement.jumpVel&&!sim.team[partner].charge&&!sim.team[seat].charge);
}
for(const [reply,choice] of Object.entries({
  "":"staying idle",r:"running",j:"jumping",yj:"jumping while braced",ry:"steering away while braced"
})){
  const {hold,step,circuit}=practice();
  hold(16,"y",reply.includes("y")?"y":"");
  const events=step("",reply);
  ok("a friend can decline a toss by "+choice,!moves(events,"toss")&&
    (reply.includes("j")?jumps(events,"circuit")===1&&circuit.vel.y>= -movement.jumpVel:circuit.grounded));
}
{
  const {hold,step,circuit}=practice(true);
  hold(16,"y");
  ok("Circuit braces for a stationary toss in solo play",moves(step(),"toss")===1&&circuit.vel.y< -movement.jumpVel);
}

{
  const {hold,step,sim,stitch}=practice();
  hold(21,"ry","y");
  hold(8,"y","y");
  ok("two simultaneous releases weave just one bridge",moves(step(),"bridge")===1&&!!sim.team.bridge);
  const bounce=step("j");
  ok("the very next Jump uses that bridge",moves(bounce,"bounce","stitch")===1&&
    jumps(bounce,"stitch")===1&&stitch.vel.y< -movement.jumpVel*1.25);
}
{
  // Circuit clears the practice dip. Stitch holds Yarn before reaching
  // the first ring, then waits on the left bank while the line charges.
  const {sim,step,hold,stitch}=practice();
  hold(64,"r","r");
  hold(78,"ry","r");
  hold(15,"y","r");
  hold(30,"y","rj");
  hold(14,"y","r");
  hold(16,"y");
  ok("holding through ring range still weaves the intended crossing",moves(step(),"bridge")===1);
  hold(30,"r");
  hold(250);
  ok("a rider can stay over the practice dip past the expiry timer",
    stitch.pos.x>32*16&&stitch.pos.x<35*16&&stitch.grounded&&stitch.supportId==="team-line");
  const height=stitch.pos.y;
  const drop=step("dj");
  hold(6);
  ok("drop through a team line declines the trampoline",
    !moves(drop,"bounce")&&!jumps(drop,"stitch")&&stitch.pos.y>height+8);
  sim.step({stitch:{...emptyInput(sim.tick+1),retryPressed:true}});
  ok("retry removes the old line and its occupants",!sim.team.bridge&&
    sim.present.every(id=>sim.bodies[id].supportId!=="team-line"));
}
{
  const {step,hold,sim}=practice();
  hold(21,"ry");
  hold(8,"y");
  step();
  hold(50,"r","r");
  hold(240);
  ok("empty lines unwind when both players leave",!sim.team.bridge);
}
{
  const {hold,step,sim,stitch}=practice(),free=practice();
  hold(16,"j");
  free.hold(16,"j");
  const events=hold(12,"y");
  free.hold(12);
  ok("a parasol slows the descent only for the player holding Yarn",
    moves(events,"glide")===1&&sim.team.stitch.gliding&&!sim.team.circuit.gliding&&
    stitch.pos.y<free.stitch.pos.y-10&&stitch.vel.y<=68);
  step();
  ok("lifting Yarn closes the parasol immediately",!sim.team.stitch.gliding&&stitch.vel.y>68);
}
{
  // Let Circuit run ahead. Jump from the low shelf, take different
  // overhead rings, then jump out of the first swing and tap again.
  const {sim,hold,step,stitch}=practice();
  hold(38,"","r");
  hold(102,"r","r");
  hold(14,"rj","r");
  step("ry","y");
  hold(19,"ry");
  const first=sim.strands.stitch.attach,next=sim.strands.circuit.attach;
  ok("two reachable practice anchors accept separate casts",first.kind==="pin"&&next.kind==="pin"&&first.pinId!==next.pinId);
  step("rj");
  step("ry");
  const events=hold(12,"r");
  const last=sim.strands.stitch.attach;
  ok("the second tap relays to Circuit's pin before landing",moves(events,"relay","stitch")===1&&
    next.kind==="pin"&&last.kind==="pin"&&last.pinId===next.pinId&&!stitch.grounded&&stitch.vel.x>movement.runMax);
}
finish();
