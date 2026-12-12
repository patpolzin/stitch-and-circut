import { daily, variant } from "../client/yarnbound/runs";
import { auditLevel } from "../sim/world/authoring";
import { AdventureActions, autoTarget } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, COURSES, type Course } from "../levels/yarnbound";
import { bodyCenter } from "../sim/actor/knitbit";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { BODY_H, TILE, TICK_HZ } from "../sim/core/constants";
import { Tile } from "../sim/world/tiles";
import { waitForCycle } from "./_timedRoute";
import { emptyInput, finish, makeSim, ok, StitchSim } from "./harness";

// A fixed, separate replay protects neutral physics and seeded enemy motion
// even as the authored courses and the route driver's decisions evolve.
const idle = makeSim({
  id: "neutral", name: "Neutral", yarnbound: true, grid: [
    "........................................",
    "........................................",
    "....S.Z....................m............",
    ".................................c......",
    "########################################",
    "########################################",
  ],
}, { seed: "twisted-cotton", bodies: ["stitch", "circuit"] }, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS);
for (let tick = 1; tick <= 180; tick++) idle.step({ stitch: emptyInput(tick), circuit: emptyInput(tick) });
ok("neutral paired replay at tick 180", idle.hash() === 3232397769, String(idle.hash()));

type Hands = { move: number; jump: boolean; yarn: boolean };
type Frame = { hands: Hands; hash: number };

// Replay just the human's buttons. Both the input interpreter and Circuit
// must make the same decisions again, including the one-tick AI delay.
function play(course: Course, seed: string, replay?: Frame[]) {
  const sim = new StitchSim({
    level: course.level, movement: ADVENTURE_MOVEMENT, sliders: { ...ADVENTURE_SLIDERS },
    seed, aiPartner: true, checkpointRetries: true, startThreads: 5,
  });
  const brain = new AgentBrain({
    id: "circuit", seed, graph: buildPlatformGraph(sim.level, sim.movement), mc: sim.movement,
  });
  const controls = Object.assign(new AdventureActions(), { contextual: true });
  const gate = sim.level.terminals.find(t => t.circuitId === course.level.requiredCircuit);
  const finishX = sim.level.looms.find(l => l.finish)!.pos.x;
  const tape: Frame[] = [];
  let ai = emptyInput(1), jumpTicks = 0, latched = false, unravelled = false;

  function steer(): Hands {
    const k = sim.bodies.stitch, center = bodyCenter(k), snap = sim.snapshot();
    const target = gate && !snap.circuitsClosed.includes(gate.circuitId) ? gate.pos.x : finishX;
    const plan = emptyInput(sim.tick + 1);
    plan.axisX = Math.abs(center.x - target) < 4 ? 0 : Math.sign(target - center.x);
    if (k.grounded && plan.axisX) {
      const row = Math.floor((k.pos.y + BODY_H + 2) / TILE);
      for (let dx = 7; dx <= 28; dx += 7) {
        const col = Math.floor((center.x + dx * plan.axisX) / TILE);
        const floor = sim.level.map.at(col, row);
        if (![Tile.Solid, Tile.BeltL, Tile.BeltR].includes(floor) ||
            sim.level.map.at(col, row - 1) === Tile.Solid) jumpTicks = 32;
      }
      if (snap.crabs.some(c => c.alive && !c.flipped && Math.abs(c.pos.x - center.x) < 43)) jumpTicks = 32;
    }
    // Use the opening ring in Buttonwood, then switch the right thumb
    // directly to Jump to sling. All later gaps have a walking route.
    const yarn = course === COURSES[0] && !latched && !!autoTarget(sim, "stitch");
    if (latched && sim.strands.stitch.phase === "latched") jumpTicks = 32;
    plan.jumpHeld = !yarn && jumpTicks-- > 0;
    waitForCycle(sim, plan);
    return { move: plan.axisX, jump: plan.jumpHeld, yarn };
  }

  while (!sim.outcome && sim.tick < (replay?.length ?? 6000)) {
    const hands = replay ? replay[sim.tick].hands : steer();
    controls.state.set("left", "move", hands.move < 0);
    controls.state.set("right", "move", hands.move > 0);
    controls.state.set("jump", "action", hands.jump);
    controls.state.set("yarn", "action", hands.yarn);
    const human = controls.sample(sim, "stitch");
    for (const event of sim.step({ stitch: human, circuit: ai })) {
      if (event.type === "latched" && event.body === "stitch" && event.to === "pin") latched = true;
      if (event.type === "unraveled") unravelled = true;
    }
    brain.notePartnerInput(human);
    ai = brain.decide(buildWorldView(sim, "circuit"));
    controls.state.consume();
    tape.push({ hands, hash: sim.hash() });
  }
  return { sim, tape, latched, unravelled };
}

for (const course of COURSES) for (const seed of ["yarnbound-2026", "warm-wool", "brass-thread"]) {
  const route = play(course, seed);
  const { sim, tape } = route, label = course.level.name + " / " + seed;
  ok(label + " clears with two thumbs", sim.outcome?.result === "complete", (sim.tick / TICK_HZ).toFixed(2) + "s");
  ok(label + " neither partner unravels", !route.unravelled && sim.outcome?.stats.deaths === 0);
  if (course === COURSES[0]) ok(label + " uses the highlighted ring", route.latched);
  const replay = play(course, seed, tape);
  ok(label + " raw buttons replay every tick with a fresh AI",
    tape.length === replay.tape.length && tape.every((frame, i) => frame.hash === replay.tape[i].hash) &&
    JSON.stringify(sim.snapshot()) === JSON.stringify(replay.sim.snapshot()));
}

// UTC boundaries must be independent of phone timezone and restart time.
const sunday = daily(new Date("2026-01-04T23:59:59.999Z"));
const monday = daily(new Date("2026-01-05T00:00:00.000Z"));
const evening = daily(new Date("2026-01-06T07:59:59.999+08:00"));
ok("Monday UTC rolls the weekly rule and seed", sunday.rule !== monday.rule && sunday.seed !== monday.seed);
ok("same UTC day shares the exact route", monday.day === "2026-01-05" && JSON.stringify(monday) === JSON.stringify(evening));
const days = Array.from({ length: 21 }, (_, i) => daily(new Date(Date.UTC(2026, 0, i + 5))));
ok("each weekly rule features all six courses", new Set(days.map(d => d.rule + d.index)).size === 18 &&
  days.every((d, i) => d.rule === days[i - i % 7].rule));

for (const course of COURSES) {
  const original = JSON.stringify(course);
  const seed = "remix-" + course.level.id;
  const remixed = variant(course, seed, "remix");
  const route = play(remixed, seed);
  ok(course.level.name + " remix adds two obstacles and tightens par",
    remixed.level.cycles!.length === (course.level.cycles?.length ?? 0) + 2 && remixed.par < course.par);
  ok(course.level.name + " remix has safe warnings and a complete two-thumb route",
    !auditLevel(remixed.level, ADVENTURE_MOVEMENT).findings.length &&
    route.sim.outcome?.result === "complete" && !route.unravelled, (route.sim.tick / TICK_HZ).toFixed(2) + "s");
  ok(course.level.name + " opt-in modifier keeps the original course intact",
    variant(course, seed, "remix", "gusts").level.cycles!.at(-2)?.kind === "wind" && JSON.stringify(course) === original);
}
for (const { day, seed, index } of days) {
  const course = variant(COURSES[index], seed, "daily");
  const route = play(course, seed);
  ok(day + " daily route is deterministic and clearable", JSON.stringify(course) === JSON.stringify(variant(COURSES[index], seed, "daily")) &&
    !auditLevel(course.level, ADVENTURE_MOVEMENT).findings.length && route.sim.outcome?.result === "complete");
}
finish();
