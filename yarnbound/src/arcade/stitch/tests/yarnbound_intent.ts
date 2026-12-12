import { ok, finish } from "./harness";
import { StitchSim } from "../sim/sim";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
import { emptyInput, type InputState } from "../sim/input";
import { bodyCenter } from "../sim/actor/knitbit";

// Walk/stop, harmless jumping, a real obstacle, and changing direction. Run
// through ordinary inputs in both directions; no position or velocity edits.
for (const seed of ["intent-probe", "warm-wool", "brass-thread"]) {
  for (const dir of [1, -1]) {
    for (const scenario of ["walk-stop", "human-hops", "wall", "turn-back"]) {
      const grid = Array.from({ length: 25 }, (_, y) => Array<string>(100).fill(y >= 20 ? "#" : "."));
      grid[18][5] = "S"; grid[18][2] = "Z"; grid[19][97] = "L";
      if (scenario === "wall") for (let x = 11; x < 14; x++) grid[19][x] = "#";
      const level = { id: "intent", name: "Deliberate companion", yarnbound: true,
        grid: grid.map(row => (dir < 0 ? [...row].reverse() : row).join("")) };
      const make = () => new StitchSim({ level, movement: ADVENTURE_MOVEMENT,
        sliders: { ...ADVENTURE_SLIDERS }, seed, checkpointRetries: true });
      const sim = make();
      const brain = new AgentBrain({ id: "circuit", seed,
        graph: buildPlatformGraph(sim.level, sim.movement), mc: sim.movement });
      const tape: { stitch: InputState; circuit: InputState }[] = [];
      let ai = emptyInput(1), jumps = 0, turns = 0, lastDir = 0, shots = 0, lateMovement = 0, deaths = 0;
      for (let t = 0; t < 900; t++) {
        const h = emptyInput(sim.tick + 1);
        if (scenario === "walk-stop") h.axisX = t > 20 && t < 700 && t % 120 < 60 ? dir : 0;
        if (scenario === "human-hops") {
          h.jumpPressed = t > 60 && t % 120 === 0;
          h.jumpHeld = t > 60 && t % 120 < 18;
        }
        if (scenario === "wall") {
          h.axisX = t > 20 && t < 170 ? dir : 0;
          h.jumpPressed = t === 43; h.jumpHeld = t >= 43 && t < 65;
        }
        if (scenario === "turn-back") h.axisX = t > 20 && t < 140 ? dir : t >= 140 && t < 240 ? -dir : 0;
        const input = { stitch: { ...h }, circuit: { ...ai } };
        tape.push(input);
        const events = sim.step(input);
        jumps += events.filter(e => e.type === "jumped" && e.body === "circuit").length;
        deaths += events.filter(e => e.type === "unraveled").length;
        brain.notePartnerInput(h);
        ai = brain.decide(buildWorldView(sim, "circuit"));
        if (ai.axisX && lastDir && Math.sign(ai.axisX) !== lastDir) turns++;
        if (ai.axisX) lastDir = Math.sign(ai.axisX);
        if (ai.yarnPressed) shots++;
        if (t > 780 && ai.axisX) lateMovement++;
      }
      const label = `${scenario}, ${seed}, ${dir > 0 ? "right" : "left"}`;
      const gap = Math.abs(bodyCenter(sim.bodies.stitch).x - bodyCenter(sim.bodies.circuit).x);
      ok(`${label}: follows, settles and only jumps for the obstacle`,
        gap < 32 && sim.bodies.circuit.grounded && deaths === 0 &&
        jumps === (scenario === "wall" ? 1 : 0) && shots === 0 && lateMovement === 0 &&
        turns === (scenario === "turn-back" ? 1 : 0),
        `gap=${gap.toFixed(1)}, jumps=${jumps}, turns=${turns}, late movement=${lateMovement}`);
      if (scenario === "turn-back") {
        const replay = make();
        for (const input of tape) replay.step(input);
        ok(`${label}: memory-driven decisions replay with ordinary inputs`,
          JSON.stringify(replay.snapshot()) === JSON.stringify(sim.snapshot()));
      }
    }
  }
}

// Perception-only priority check: settling must never delay a rescue or PULL.
const grid = Array.from({ length: 25 }, (_, y) => Array<string>(30).fill(y >= 20 ? "#" : "."));
grid[18][5] = "S"; grid[18][2] = "Z"; grid[19][27] = "L";
const sim = new StitchSim({ level: { id: "priority", name: "Priority", yarnbound: true,
  grid: grid.map(row => row.join("")) }, movement: ADVENTURE_MOVEMENT,
  sliders: { ...ADVENTURE_SLIDERS }, seed: "intent-priority" });
const brain = new AgentBrain({ id: "circuit", seed: "intent-priority",
  graph: buildPlatformGraph(sim.level, sim.movement), mc: sim.movement });
for (let t = 0; t < 90; t++) {
  sim.step({ circuit: brain.decide(buildWorldView(sim, "circuit")) });
}
const view = buildWorldView(sim, "circuit");
const save = brain.decide({ ...view, partner: { ...view.partner, falling: true },
  buddy: { connected: true, beingPulled: false } });
ok("settling yields immediately to a falling friend's rescue", !!save.pullHeld && save.axisX === 0);
const pull = brain.decide({ ...view, partner: { ...view.partner,
  pos: { x: view.self.pos.x + 80, y: view.self.pos.y - 40 } },
  buddy: { connected: true, beingPulled: true } });
ok("manual PULL immediately asks Circuit to approach and climb", pull.axisX === 1 && pull.jumpPressed);

finish();
