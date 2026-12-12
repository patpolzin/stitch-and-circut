// Input-only regressions for companion climbing and safe-route navigation.
import { ok, finish } from "./harness";
import { StitchSim } from "../sim/sim";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
import { emptyInput, type InputState } from "../sim/input";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { bodyCenter } from "../sim/actor/knitbit";
import { AdventureActions } from "../client/yarnbound/input";
import type { LevelDef } from "../sim/world/level";

function companionRun(level: LevelDef) {
  const make = () => new StitchSim({ level, movement: ADVENTURE_MOVEMENT,
    sliders: { ...ADVENTURE_SLIDERS }, seed: "companion-route", checkpointRetries: true });
  const sim = make();
  const brain = new AgentBrain({ id: "circuit", seed: "companion-route",
    graph: buildPlatformGraph(sim.level, sim.movement), mc: sim.movement });
  let ai = emptyInput(1);
  const tape: { stitch: InputState; circuit: InputState }[] = [];
  const step = (human: InputState) => {
    const input = { stitch: { ...human }, circuit: { ...ai } };
    tape.push(input);
    const events = sim.step(input);
    brain.notePartnerInput(human);
    ai = brain.decide(buildWorldView(sim, "circuit"));
    return events;
  };
  const replayMatches = () => {
    const replay = make();
    for (const input of tape) replay.step(input);
    return JSON.stringify(replay.snapshot()) === JSON.stringify(sim.snapshot());
  };
  return { sim, step, replayMatches };
}

// A continuous safe bridge must hide the sharp tiles below it from foot probes.
// Both actors start above the deck and enter it by ordinary falling physics.
const bridgeGrid = Array.from({ length: 25 }, (_, y) => Array<string>(50).fill(y >= 20 ? "#" : "."));
for (let x = 8; x < 30; x++) for (let y = 20; y < 24; y++) bridgeGrid[y][x] = y === 23 ? "^" : ".";
for (let x = 1; x < 45; x++) bridgeGrid[16][x] = "-";
bridgeGrid[14][5] = "S"; bridgeGrid[14][3] = "Z"; bridgeGrid[14][40] = "L";
const bridge = companionRun({ id: "bridge-route", name: "Safe bridge", yarnbound: true,
  grid: bridgeGrid.map(row => row.join("")) });
let bridgeDangers = 0;
for (let n = 0; n < 420; n++) {
  const human = emptyInput(bridge.sim.tick + 1);
  human.axisX = n > 10 && bodyCenter(bridge.sim.bodies.stitch).x < 600 ? 1 : 0;
  bridgeDangers += bridge.step(human).filter(e => e.type === "doomed" || e.type === "buddyCaught").length;
}
ok("Circuit crosses an uninterrupted bridge above a wide needle pit",
  bodyCenter(bridge.sim.bodies.circuit).x > 550 && bridge.sim.bodies.circuit.grounded);
ok("a safe bridge requires no rescue or hazard contact", bridgeDangers === 0);
ok("bridge-following inputs reproduce the complete simulation", bridge.replayMatches());

// Real sampled YARN: share a ring, climb, then use JUMP to sling onto a shelf.
// No actor repositioning, forced latches, PULL command, or AI state shortcuts.
const ringGrid = Array.from({ length: 25 }, (_, y) => Array<string>(40).fill(y >= 20 ? "#" : "."));
ringGrid[18][8] = "S"; ringGrid[18][6] = "Z";
ringGrid[11][9] = "P"; ringGrid[19][37] = "L";
for (let x = 11; x < 17; x++) ringGrid[14][x] = "-";
const ring = companionRun({ id: "ring-route", name: "Shared climb", yarnbound: true,
  grid: ringGrid.map(row => row.join("")) });
const actions = new AdventureActions();
let ringDangers = 0;
for (let n = 0; n < 420; n++) {
  if (n === 10) actions.state.set("yarn", "finger:yarn", true);
  if (n === 220) {
    actions.state.set("jump", "finger:jump", true);
    actions.state.set("right", "finger:direction", true);
  }
  if (n === 248) {
    actions.state.set("jump", "finger:jump", false);
    actions.state.set("right", "finger:direction", false);
  }
  ringDangers += ring.step(actions.sample(ring.sim, "stitch"))
    .filter(e => e.type === "doomed" || e.type === "unraveled").length;
  actions.state.consume();
  if (n === 219) {
    ok("Circuit shares and climbs the ring without a manual buddy haul",
      ring.sim.strands.stitch.phase === "latched" && ring.sim.strands.circuit.phase === "latched" &&
      ring.sim.strands.stitch.restLen <= 20 && ring.sim.strands.circuit.restLen <= 40);
    ok("the climbing companion stays within one body-height of Stitch",
      Math.abs(bodyCenter(ring.sim.bodies.circuit).y - bodyCenter(ring.sim.bodies.stitch).y) < 24);
  }
}
ok("both friends leave the ring and land on the upper shelf",
  ring.sim.bodies.stitch.grounded && ring.sim.bodies.circuit.grounded &&
  Math.abs(bodyCenter(ring.sim.bodies.stitch).y - 215) < 1 &&
  Math.abs(bodyCenter(ring.sim.bodies.circuit).y - 215) < 1 &&
  ring.sim.strands.circuit.phase === "idle");
ok("the shared climb and sling need no death or respawn", ringDangers === 0);
ok("shared-ring climb and exit replay through ordinary inputs", ring.replayMatches());
finish();
