import { ok, finish, StitchSim } from "./harness";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, COURSES } from "../levels/yarnbound";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { bodyCenter } from "../sim/actor/knitbit";

const seed="hand-wave";
const sim=new StitchSim({level:COURSES[0].level,seed,movement:ADVENTURE_MOVEMENT,sliders:ADVENTURE_SLIDERS});
const brain=new AgentBrain({id:"circuit",seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
function advance(ticks:number){
  for(let t=0;t<ticks;t++)sim.step({circuit:brain.decide(buildWorldView(sim,"circuit"))});
  return bodyCenter(sim.bodies.circuit);
}
advance(30);
const goal={x:171,y:319};
brain.sendTo(goal);
goal.x=900;
const sent=advance(75);
ok("swipe sends Circuit to the requested shelf via normal inputs",Math.abs(sent.x-171)<12 && sim.bodies.circuit.grounded);
const view=buildWorldView(sim,"circuit");
view.partner.falling=true;
ok("rescue takes priority over a destination",!!brain.decide(view).pullHeld);
brain.sendTo(null);
ok("accept a recall immediately",advance(45).x<110);
brain.sendTo({x:170,y:1});
ok("ignore an unsupported goal in the sky",advance(90).x<110);
brain.sendTo({x:180,y:310});
ok("Circuit comes home after waiting",advance(390).x<110);
finish();
