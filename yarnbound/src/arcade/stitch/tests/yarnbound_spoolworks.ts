import { AdventureActions } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, COURSES } from "../levels/yarnbound";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { emptyInput, finish, ok, StitchSim } from "./harness";

// The first phone journey wedged Stitch under the far bank while Circuit
// repeatedly caught and released them. Count raw catches, without HUD debounce.
for (const [start, tap, jump] of [[7, 136, 148], [1, 0, 147], [1, 134, 149]]) {
  const seed = "yarnbound-2026", label = "Spoolworks jump " + jump;
  const sim = new StitchSim({
    level: COURSES[2].level, seed, movement: ADVENTURE_MOVEMENT, sliders: ADVENTURE_SLIDERS,
    aiPartner: true, startThreads: 5, checkpointRetries: true,
  });
  const brain = new AgentBrain({
    id: "circuit", seed, graph: buildPlatformGraph(sim.level, sim.movement), mc: sim.movement,
  });
  const controls = new AdventureActions();
  controls.contextual = true;
  let ai = emptyInput(1), catches = 0, latched = false, escaped = 0;
  for (let t = 1; t <= 400; t++) {
    controls.state.set("right", "left-thumb", t >= start);
    controls.state.set("yarn", "right-thumb", t === tap);
    controls.state.set("jump", "right-thumb", t >= jump && t < jump + 3);
    const stitch = controls.sample(sim, "stitch");
    for (const event of sim.step({ stitch, circuit: ai })) {
      if (event.type === "latched" && event.body === "stitch") latched = true;
      if (event.type === "buddyCaught" && event.body === "stitch" && event.by === "circuit") catches++;
      if (event.type === "loomTouched" && event.body === "stitch") escaped = t;
    }
    controls.state.consume();
    brain.notePartnerInput(stitch);
    ai = brain.decide(buildWorldView(sim, "circuit"));
  }
  ok(label + " follows the intended ring route", latched === !!tap);
  ok(label + " produces one catch and releases the line", catches === 1 && !sim.buddy.catcher);
  ok(label + " follows held movement past the bank without dying", escaped > 0 && escaped < 320 &&
    sim.bodies.stitch.pos.x > 44 * 16 && sim.checkpointSave()?.stats.deaths === 0, "loom tick " + escaped);
}
finish();
