import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, COURSES } from "../levels/yarnbound";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { AdventureActions } from "../client/yarnbound/input";
import { emptyInput, finish, ok, StitchSim } from "./harness";

function run(seed: string, jump: number, clearDip = false) {
  const sim = new StitchSim({
    level: COURSES[0].level, movement: ADVENTURE_MOVEMENT, sliders: ADVENTURE_SLIDERS,
    seed, aiPartner: true, checkpointRetries: true, startThreads: 5,
  });
  const brain = new AgentBrain({
    id: "circuit", seed, graph: buildPlatformGraph(sim.level, sim.movement), mc: sim.movement,
  });
  const controls = Object.assign(new AdventureActions(), { contextual: true });
  controls.state.set("right", "move", true);
  let ai = emptyInput(1);
  let caught = 0, landed = 0;
  let braced = false;
  for (let t = 1; t <= 240; t++) {
    controls.state.set("jump", "action", (t >= jump && t < jump + 32) || (clearDip && t >= 158 && t < 190));
    const human = controls.sample(sim, "stitch");
    const events = sim.step({ stitch: human, circuit: ai });
    brain.notePartnerInput(human);
    ai = brain.decide(buildWorldView(sim, "circuit"));
    controls.state.consume();
    for (const e of events) {
      if (e.type === "buddyCaught" && e.body === "stitch") {
        caught++;
        braced = e.by === "circuit" && sim.bodies.circuit.grounded && sim.buddy.connected &&
          sim.bodies.stitch.vel.y < 0 && sim.bodies.stitch.vel.x > 0;
        console.log(seed, "catch at tick", t);
      }
      if (e.type === "landed" && e.body === "stitch" && sim.bodies.stitch.pos.x > 34 * 16) landed = t;
    }
  }
  const save = sim.checkpointSave();
  ok(seed + " arrives safely at the first loom", landed > 0 && save?.checkpoint === 0 && save.stats.deaths === 0);
  if (clearDip) {
    ok("a clean jump gets no unsolicited lift", caught === 0);
  } else {
    ok(seed + " receives exactly one catch moving forward", caught === 1 && braced && !sim.buddy.catcher);
  }
}

run("yarnbound-2026", 60);
run("linen", 64);
run("suede", 67);
run("sailcloth", 60, true);
finish();
