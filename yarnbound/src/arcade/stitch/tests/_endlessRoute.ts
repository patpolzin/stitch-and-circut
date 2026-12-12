import { AdventureActions, autoTarget } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, type Course } from "../levels/yarnbound";
import { bodyCenter } from "../sim/actor/knitbit";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { BODY_H, TILE } from "../sim/core/constants";
import { emptyInput } from "../sim/input";
import { StitchSim } from "../sim/sim";
import { Tile } from "../sim/world/tiles";
import { waitForCycle } from "./_timedRoute";

type Goal = { x: number; floor: number; pad?: boolean };

// Walk the stair lips, hold a copper pad for Circuit, and cross the upper
// bridge on foot. No game state is changed outside the normal input loop.
function stairs(course: Course): Goal[] {
  const bridge = course.level.bridges![0];
  const goals: Goal[] = [];
  for (let col = course.chapter! + 3, row = 17; col < bridge.x / TILE - 8; col += 6, row -= 3) {
    goals.push({x: (col + 1) * TILE, floor: row * TILE}, {x: (col + 4.4) * TILE, floor: row * TILE});
  }
  // The split-level pair puts Stitch on the top pad and Circuit below.
  const row = course.level.grid[bridge.y / TILE - 1];
  const pad = row.includes("b") ? row.indexOf("b") : row.indexOf("B");
  goals.push({x: bridge.x - 7 * TILE, floor: bridge.y},
    {x: (pad + .5) * TILE, floor: bridge.y, pad: true},
    {x: bridge.x - .6 * TILE, floor: bridge.y},
    {x: bridge.x + 3 * TILE, floor: bridge.y});
  return goals;
}

export function traverse(course: Course, seed: string, high: boolean, useRing = false) {
  const sim = new StitchSim({
    seed, level: course.level, aiPartner: true, startThreads: 1, singleLife: true, checkpointRetries: false,
    movement: ADVENTURE_MOVEMENT, sliders: { ...ADVENTURE_SLIDERS },
  });
  const brain = new AgentBrain({ id: "circuit", seed,
    graph: buildPlatformGraph(sim.level, sim.movement), mc: sim.movement });
  const controls = new AdventureActions();
  controls.contextual = true;
  const goals = high ? stairs(course) : [];
  goals.push({x: sim.level.looms.find(l => l.finish)!.pos.x, floor: 20 * TILE});
  const bonus = course.level.spools![1];
  let ai = emptyInput(1), hold = 0, latched = false;
  const hashes: number[] = [];
  let previous: Goal | undefined;
  while (!sim.outcome && sim.tick < 2400) {
    const k = sim.bodies.stitch, at = bodyCenter(k), feet = k.pos.y + BODY_H;
    const goal = goals[0], dx = goal.x - at.x;
    const snap = sim.snapshot();
    if (goals.length > 1 && (goal.pad ? snap.circuitsClosed.includes("b") :
        k.grounded && Math.abs(dx) < 9 && feet < goal.floor + 2)) {
      previous = goals.shift();
      continue;
    }
    if (high && previous && k.grounded && goal.floor < feet - 4.5 * TILE) {
      goals.unshift(previous);
      previous = undefined;
      continue;
    }
    const plan = emptyInput(sim.tick + 1);
    plan.axisX = Math.abs(dx) < 5 ? (Math.abs(k.vel.x) < 20 ? 0 : -Math.sign(k.vel.x)) : Math.sign(dx);
    if (k.grounded && plan.axisX) {
      const row = Math.floor((feet + 2) / TILE);
      const bonusJump = high && bonus.x - at.x > 0 && bonus.x - at.x < 3 * TILE;
      let jump = bonusJump || (goal.floor < feet - 12 && Math.abs(dx) < 104);
      for (let d = 7; d <= Math.min(28, Math.abs(dx) - 4); d += 7) {
        const x = Math.floor((at.x + d * plan.axisX) / TILE);
        if (sim.level.map.at(x, row) === Tile.Empty || sim.level.map.at(x, row - 1) === Tile.Solid) jump = true;
      }
      if (snap.crabs.some(c => c.alive && !c.flipped && Math.abs(c.pos.x - at.x) < 43)) jump = true;
      if (jump) hold = controls.state.is("jump") ? 0 : 30;
    }
    // In the optional sling probe, tap the seam ring and transfer the
    // action thumb to Jump as soon as the strand latches.
    const aim = useRing && !latched ? autoTarget(sim, "stitch") : null;
    const fire = !!aim && aim.x > bonus.x && aim.x <= bonus.x + 3 * TILE;
    if (useRing && sim.strands.stitch.phase === "latched") {
      latched = true;
      hold = 30;
    }
    plan.jumpHeld = !fire && hold-- > 0;
    waitForCycle(sim, plan);
    controls.state.set("left", "move", plan.axisX < 0);
    controls.state.set("right", "move", plan.axisX > 0);
    controls.state.set("yarn", "action", fire);
    controls.state.set("jump", "action", plan.jumpHeld);
    const stitch = controls.sample(sim, "stitch");
    sim.step({ stitch, circuit: ai });
    controls.state.consume();
    brain.notePartnerInput(stitch);
    ai = brain.decide(buildWorldView(sim, "circuit"));
    hashes.push(sim.hash());
  }
  return { sim, hashes, latched };
}
