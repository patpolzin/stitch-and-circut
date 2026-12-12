import { TILE } from "../sim/core/constants";
import { bodyCenter } from "../sim/actor/knitbit";
import { dist } from "../sim/core/math";
import { emptyInput, type InputState } from "../sim/input";
import type { SimEvent } from "../sim/core/events";
import type { StitchSim } from "../sim/sim";
import type { BodyId } from "../sim/types";
import type { LevelDef } from "../sim/world/level";
import { finish, makeSim, ok } from "./harness";

/**
 * D7 exit test — the signature puzzle (Table 3.2 "circuit close"), plus
 * the two Island-1 nouns that share the room: scissor crabs and the
 * moving loom-belt (Table 6.1).
 *
 * The design claim is specific: a terminal pair is a *two-body* gate.
 * One KnitBit standing on one copper pad is a KnitBit standing on a
 * pad. Two, at once, are a circuit.
 */

function input(over: Partial<InputState>, tick: number): InputState {
  return { ...emptyInput(tick), ...over };
}
const pair = { bodies: ["stitch", "circuit"] as BodyId[] };

/** Walk toward a world x and stop on it — a scripted human, not a nudge. */
function driveTo(sim: StitchSim, id: BodyId, targetX: number): number {
  const dx = targetX - bodyCenter(sim.bodies[id]).x;
  if (Math.abs(dx) < 2) return 0;
  // Ease off well before the mark: at full run speed a KnitBit needs
  // about nine pixels of friction to stop.
  return Math.abs(dx) > 30 ? Math.sign(dx) : Math.sign(dx) * 0.2;
}

// ── the gate room ───────────────────────────────────────────────────
//
// Two copper pads on circuit "a", far to the left of both spawns; the
// finish loom far to the right. Walking to the loom never brushes a
// terminal, so any circuit that closes here was closed on purpose.
const gateRoom: LevelDef = {
  id: "gate",
  name: "circuit-close room",
  grid: [
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "....a...a.....S.Z.............L.........",
    "########################################",
    "########################################",
  ],
  requiredCircuit: "a",
};

const PADS = [4 * TILE + TILE / 2, 8 * TILE + TILE / 2];
const LOOM_X = 30 * TILE + TILE / 2;

/** Hold both bodies at the given marks for `ticks`, collecting events. */
function station(
  sim: StitchSim,
  marks: Partial<Record<BodyId, number>>,
  ticks: number,
): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; t < ticks; t++) {
    const inputs: Partial<Record<BodyId, InputState>> = {};
    for (const id of ["stitch", "circuit"] as BodyId[]) {
      const mark = marks[id];
      if (mark !== undefined) inputs[id] = input({ axisX: driveTo(sim, id, mark) }, sim.tick + 1);
    }
    out.push(...sim.step(inputs));
    if (sim.outcome) break;
  }
  return out;
}

// ── 1. the room is what the level says it is ──
{
  const sim = makeSim(gateRoom, pair);
  const pads = sim.level.terminals.filter((t) => t.circuitId === "a");
  ok("two terminals share circuit a", pads.length === 2, `${pads.length} pads`);
  ok("the pads are where the strip put them", pads.every((p, i) => Math.abs(p.pos.x - PADS[i]) < 1));
  ok("the room's loom is the finish", sim.level.looms[sim.level.looms.length - 1].finish);
}

// ── 2. one body cannot close a two-body gate (§4.1) ──
{
  const sim = makeSim(gateRoom, pair);
  // Stitch stands on the first pad and waits. Circuit stays home.
  const events = station(sim, { stitch: PADS[0], circuit: 16 * TILE + TILE / 2 }, 400);
  const covering = dist(bodyCenter(sim.bodies.stitch), { x: PADS[0], y: 4 * TILE + TILE / 2 });
  ok("the lone body is genuinely on its pad", covering < TILE * 0.9, `${covering.toFixed(1)}px`);
  ok(
    "one body alone never closes the circuit",
    !events.some((e) => e.type === "circuitClosed"),
  );
  ok("the snapshot agrees nothing closed", sim.snapshot().circuitsClosed.length === 0);
}

// ── 3. both pads, either order ──
for (const first of ["stitch", "circuit"] as BodyId[]) {
  const sim = makeSim(gateRoom, pair);
  const mark: Record<BodyId, number> = { stitch: PADS[0], circuit: PADS[1] };
  // The first body settles alone; only when the second arrives is the
  // pair simultaneous.
  const early = station(sim, { [first]: mark[first] }, 260);
  ok(
    `${first} first: nothing closes while it stands alone`,
    !early.some((e) => e.type === "circuitClosed"),
  );
  const late = station(sim, mark, 260);
  const closes = late.filter((e) => e.type === "circuitClosed");
  ok(`${first} first: the circuit closes`, closes.length === 1, `${closes.length} events`);
  ok(
    `${first} first: it is circuit a`,
    closes[0]?.type === "circuitClosed" && closes[0].circuitId === "a",
  );

  // Step off, step back, wait: the event is a latch, not a level.
  const after = station(sim, { stitch: 20 * TILE, circuit: 22 * TILE }, 200);
  const again = station(sim, mark, 300);
  ok(
    `${first} first: circuitClosed fires exactly once`,
    [...after, ...again].every((e) => e.type !== "circuitClosed"),
  );
  ok(`${first} first: the circuit stays closed`, sim.snapshot().circuitsClosed.includes("a"));
}

// ── 4. the loom refuses an open circuit, then accepts (§3.5) ──
{
  const sim = makeSim(gateRoom, pair);
  const atLoom = { stitch: LOOM_X - 8, circuit: LOOM_X + 8 };
  const waiting = station(sim, atLoom, 500);
  const loom = sim.level.looms[sim.level.looms.length - 1];
  const bothArrived =
    dist(bodyCenter(sim.bodies.stitch), loom.pos) < TILE * 1.2 &&
    dist(bodyCenter(sim.bodies.circuit), loom.pos) < TILE * 1.2;
  ok("both bodies reached the finish loom", bothArrived);
  ok("the loom refuses while circuit a is open", !waiting.some((e) => e.type === "finished"));
  ok("no outcome while the gate is open", sim.outcome === null);

  const closing = station(sim, { stitch: PADS[0], circuit: PADS[1] }, 500);
  ok("the pair closes the circuit", closing.some((e) => e.type === "circuitClosed"));

  const returning = station(sim, atLoom, 500);
  ok("the loom accepts once the circuit is closed", returning.some((e) => e.type === "finished"));
  ok("the run completes", sim.outcome?.result === "complete", String(sim.outcome?.result));
  ok(
    "the run records the interaction",
    sim.outcome?.stats.interactionsUsed.includes("circuit-close") === true,
    (sim.outcome?.stats.interactionsUsed ?? []).join(","),
  );
}

// ── 5. scissor crabs cut what they walk through (§2.4, §3.2.4) ──
{
  // The crab patrols right into the pillar, turns, and walks back along
  // the line of a strand already stretched to the pin.
  const crabRoom: LevelDef = {
    id: "crab",
    name: "scissor lane",
    grid: [
      "........................................",
      "........................................",
      ".............#..........................",
      "...S......P.c#..........................",
      "########################################",
      "########################################",
    ],
  };
  const sim = makeSim(crabRoom, { bodies: ["stitch"] });
  let latchedAt = -1;
  let pop: Extract<SimEvent, { type: "popped" }> | null = null;
  let crabTravel = 0;
  const crabStart = sim.snapshot().crabs[0].pos.x;
  for (let t = 0; t < 400 && !pop; t++) {
    const events = sim.step({
      stitch: input(
        {
          yarnPressed: latchedAt < 0 && sim.strands.stitch.phase === "idle",
          aimX: 1,
          aimY: 0,
        },
        sim.tick + 1,
      ),
    });
    for (const e of events) {
      if (e.type === "latched") latchedAt = sim.tick;
      if (e.type === "popped") pop = e;
    }
    crabTravel = Math.abs(sim.snapshot().crabs[0].pos.x - crabStart);
  }
  ok("the strand reaches the pin", latchedAt > 0, `tick ${latchedAt}`);
  ok("the crab pops the strand", pop !== null);
  ok("the reason is scissors", pop?.reason === "scissors", String(pop?.reason));
  ok("the crab walked into the line", crabTravel > 4, `${crabTravel.toFixed(1)}px`);
  ok("the strand is no longer latched", sim.strands.stitch.phase !== "latched");
  ok(
    "the pop happened where the crab is",
    pop !== null && Math.abs(pop.at.x - sim.snapshot().crabs[0].pos.x) < TILE,
  );
}

// ── 6. the loom-belt carries a standing body (Table 6.1) ──
{
  const beltRoom: LevelDef = {
    id: "belt",
    name: "loom-belt",
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      ".......S............Z...................",
      "#####>>>>>>#############################",
      "########################################",
    ],
  };
  const sim = makeSim(beltRoom, pair);
  // Settle both, then hold zero input for a second of game time.
  for (let t = 0; t < 10; t++) sim.step({});
  const start = { belt: sim.bodies.stitch.pos.x, floor: sim.bodies.circuit.pos.x };
  for (let t = 0; t < 60; t++) sim.step({});
  const drift = {
    belt: sim.bodies.stitch.pos.x - start.belt,
    floor: sim.bodies.circuit.pos.x - start.floor,
  };
  ok("the belt carries a body that is not walking", drift.belt > TILE * 2, `${drift.belt.toFixed(1)}px/s`);
  ok("plain knit carries nobody", Math.abs(drift.floor) < 0.01, `${drift.floor.toFixed(3)}px`);
  ok("the belt does not lift the body off the ground", sim.bodies.stitch.grounded);
  ok(
    "the belt stops where the belt stops",
    sim.bodies.stitch.pos.x < 11 * TILE,
    sim.bodies.stitch.pos.x.toFixed(1),
  );

  // Direction is a property of the tile, not of the belt code: the same
  // room mirrored has to carry the same body the other way, or "the way
  // the tile points" is only ever the one way it was written.
  const mirrored: LevelDef = {
    id: "belt-left",
    name: "loom-belt, mirrored",
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "..........S.............................",
      "##<<<<<<<<<<<<<#########################",
      "########################################",
    ],
  };
  const back = makeSim(mirrored, { bodies: ["stitch"] });
  for (let t = 0; t < 10; t++) back.step({});
  const from = back.bodies.stitch.pos.x;
  for (let t = 0; t < 60; t++) back.step({});
  const leftDrift = back.bodies.stitch.pos.x - from;
  ok("the belt runs the way the tile points", leftDrift < -TILE * 2, `${leftDrift.toFixed(1)}px/s`);
  ok(
    "…and the two directions are mirror images",
    Math.abs(leftDrift + drift.belt) < 1,
    `${drift.belt.toFixed(1)} right vs ${leftDrift.toFixed(1)} left`,
  );
}

// ── 7. water shorts a strand strung across it (Table 6.1, I1 optional) ──
//
// The last Island-1 noun. Water is not solid — a body walks over the
// channel and the yarn-fly passes straight through — so the only thing
// that can notice it is the strand, and the only way it may notice is by
// popping (§3.2.4 "shorted by water").
{
  const pool: LevelDef = {
    id: "pool",
    name: "water short",
    grid: [
      "........................................",
      "........................................",
      "..........P.............................",
      "......~~................................",
      "...S....................................",
      "########################################",
      "########################################",
    ],
  };
  const sim = makeSim(pool, { bodies: ["stitch"] });
  const pin = sim.level.pins[0];
  let latchedAt = -1;
  let pop: Extract<SimEvent, { type: "popped" }> | null = null;
  for (let t = 0; t < 300 && !pop; t++) {
    const c = bodyCenter(sim.bodies.stitch);
    const d = dist(pin.pos, c) || 1;
    const events = sim.step({
      stitch: input(
        {
          yarnPressed: latchedAt < 0 && sim.strands.stitch.phase === "idle",
          aimX: (pin.pos.x - c.x) / d,
          aimY: (pin.pos.y - c.y) / d,
        },
        sim.tick + 1,
      ),
    });
    for (const e of events) {
      if (e.type === "latched") latchedAt = sim.tick;
      if (e.type === "popped") pop = e;
    }
  }
  ok("the fly passes through water and reaches the pin", latchedAt > 0, `tick ${latchedAt}`);
  ok("the line across the water pops", pop !== null);
  ok("the reason is the short", pop?.reason === "water", String(pop?.reason));
  ok(
    "the short is located in the channel",
    pop !== null && pop.at.x >= 6 * TILE && pop.at.x < 8 * TILE && pop.at.y >= 3 * TILE && pop.at.y < 4 * TILE,
    pop ? `${pop.at.x.toFixed(0)},${pop.at.y.toFixed(0)}` : "—",
  );
  ok("the strand is gone", sim.strands.stitch.phase !== "latched", sim.strands.stitch.phase);
  ok("water shorts the yarn, it does not drown the KnitBit", sim.bodies.stitch.life === "alive");
}

finish();
