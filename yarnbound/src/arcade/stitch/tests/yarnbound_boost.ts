import { ok, finish, StitchSim, emptyInput } from "./harness";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { BODY_H } from "../sim/core/constants";
import type { SimEvent } from "../sim/core/events";

function play(aiPartner:boolean,hold:boolean){
  const seed="ready-set-knit";
  const grid=Array.from({length:25},(_,y)=>Array(40).fill(y>=20?"#":"."));
  grid[19][4]="S";grid[19][7]="Z";grid[19][35]="L";
  const sim=new StitchSim({
    seed,aiPartner,movement:ADVENTURE_MOVEMENT,
    sliders:{...ADVENTURE_SLIDERS,agentMode:hold?"hold":"follow"},
    level:{id:"boost",name:"Spring stitch",yarnbound:true,grid:grid.map(r=>r.join(""))},
  });
  const brain=new AgentBrain({id:"circuit",seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
  let circuit=emptyInput(1);
  const all:SimEvent[]=[];
  let first=Infinity,second=Infinity,stood=false;
  for(let t=0;t<110;t++){
    const stitch=emptyInput(sim.tick+1);
    stitch.axisX=t>=10&&t<27?1:0;
    stitch.jumpPressed=t===35||t===82;
    stitch.jumpHeld=t>=35&&t<66||t>=82;
    all.push(...sim.step({stitch,circuit}));
    const rider=sim.bodies.stitch;
    if(t<82)first=Math.min(first,rider.pos.y);
    else second=Math.min(second,rider.pos.y);
    if(t===81)stood=rider.grounded&&rider.supportId==="circuit-helmet"&&
      Math.abs(rider.pos.y+BODY_H-sim.bodies.circuit.pos.y)<.1;
    if(aiPartner)circuit=brain.decide(buildWorldView(sim,"circuit"));
    else circuit=emptyInput(sim.tick+1);
  }
  return {stood,first,second,throws:all.filter(e=>e.type==="springBounced"&&e.body==="stitch").length};
}
for(const human of [true,false]){
  const result=play(!human,!human);
  const who=human?"waiting human":"braced AI";
  ok(who+" supports a landing until the rider presses jump",result.stood);
  ok(who+" throws the rider higher on command",result.throws===1&&result.second+BODY_H+12<result.first);
}
const following=play(true,false);
ok("ordinary follow never forces a launch",!following.stood&&following.throws===0);
finish();
