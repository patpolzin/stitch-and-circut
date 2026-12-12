import {AdventureActions} from "../client/yarnbound/input";
import {encounterRoute} from "./_encounterRoute";
import {ok,finish} from "./harness";

// Replay the recorded two-seat intentions through the new three controls.
for(const seed of ["night","day","rain"]){
  const {make,tape}=encounterRoute(seed,true);
  const sim=make(),controls=new AdventureActions();
  controls.contextual=true;
  for(const frame of tape){
    for(const seat of ["stitch","circuit"] as const){
      const key=seat==="stitch"?"":"p2",h=frame[seat];
      controls.state.set(key+"right","move",h.axisX>0);
      controls.state.set(key+"left","move",h.axisX<0);
      controls.state.set(key+"jump","jump",h.jumpHeld);
      controls.state.set(key+"yarn","yarn",!!h.pullHeld);
    }
    sim.step({stitch:controls.sample(sim,"stitch"),circuit:controls.sample(sim,"circuit")});
    controls.state.consume();
  }
  ok(seed+" both players can mend with the deck",sim.outcome?.result==="complete",String(sim.tick));
}
finish();
