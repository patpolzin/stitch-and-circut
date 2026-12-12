import { DT, TILE } from "../sim/core/constants";
import { bodyCenter } from "../sim/actor/knitbit";
import { dist } from "../sim/core/math";
import { emptyInput, type InputState } from "../sim/input";
import type { BodyId } from "../sim/types";
import type { LevelDef } from "../sim/world/level";
import { CLASSIC, finish, makeSim, ok } from "./harness";

/**
 * D3 exit test — the second body (Table 3.2: tow, shared pin, tether).
 *
 * The four claims under test are social, not kinematic: two bodies obey
 * two input streams, one can carry the other somewhere legs cannot go,
 * one pin can hold both, and the pull between them is shared and capped
 * so a tow can never become a shove (§3.2.2).
 */

function input(over: Partial<InputState>, tick: number): InputState {
  return { ...emptyInput(tick), ...over };
}

const pair = { bodies: ["stitch", "circuit"] as BodyId[], startThreads: 9 };

// ── the tow room ────────────────────────────────────────────────────
//
// Circuit's road ends at a six-tile-deep, ten-tile-wide pit. Stitch
// waits on a one-tile loom-belt shelf hard against a pillar: the belt
// walks it into the pillar every tick, so the world — not the test —
// holds it still while it takes half of every pull (§3.2.2 "shared").
// The ledge at the pit's right wall sits five tiles above the floor:
// out of jump range, inside strand range.
const PIT = "#####.........." + "#".repeat(25);
const towRoom: LevelDef = {
  id: "tow",
  name: "tow room",
  grid: [
    "........................................",
    "........................................",
    "........................................",
    ".............#..........................",
    "..Z..........#S.........................",
    "#####........#<." + "#".repeat(24),
    PIT,
    PIT,
    PIT,
    PIT,
    PIT,
    "#".repeat(40),
    "#".repeat(40),
  ],
};
const SHELF_X = 17 * TILE;
const onShelf = (k: { pos: { x: number; y: number }; grounded: boolean }): boolean =>
  k.grounded && k.pos.x > SHELF_X && k.pos.y < 5 * TILE;

// ── 1. the control: legs alone never leave the pit ──
{
  const sim = makeSim(towRoom, { bodies: ["circuit"] });
  let escaped = false;
  for (let t = 0; t < 1500; t++) {
    const k = sim.bodies.circuit;
    // Run right and jump on every frame it can — the most generous
    // input a human could give.
    sim.step({ circuit: input({ axisX: 1, jumpPressed: k.grounded, jumpHeld: true }, sim.tick + 1) });
    if (onShelf(k)) escaped = true;
  }
  const k = sim.bodies.circuit;
  ok("control: one body cannot cross the pit", !escaped, `ended ${k.pos.x.toFixed(0)},${k.pos.y.toFixed(0)}`);
  ok("control: the failure is a stall, not a death", k.life === "alive");
}

// ── 2. the tow ──
{
  const sim = makeSim(towRoom, pair);
  let latchedAt = -1;
  let hauled = false;
  let crossedAt = -1;
  let pops = 0;
  // Let both bodies settle onto their tiles first: Stitch spawns a pixel
  // off its belt and the belt seats it, which is world, not tow.
  for (let t = 0; t < 5; t++) sim.step({});
  const anchorHome = { ...sim.bodies.stitch.pos };
  let anchorDrift = 0;
  let anchorAirborneTicks = 0;
  for (let t = 0; t < 500 && crossedAt < 0; t++) {
    const c = sim.bodies.circuit;
    const strand = sim.strands.circuit;
    const braced =
      c.pos.y > 9 * TILE && c.grounded && c.pos.x > 14 * TILE - 4 && Math.abs(c.vel.x) < 40;
    const fire = strand.phase === "idle" && latchedAt < 0 && braced;
    if (latchedAt >= 0 && c.grounded && c.pos.y < 7 * TILE) hauled = true;

    const events = sim.step({
      stitch: input({}, sim.tick + 1),
      circuit: input(
        {
          axisX: 1,
          yarnPressed: fire,
          aimX: 0,
          aimY: -1,
          // Reel in to climb; once on the ledge pay the strand back out
          // so the last hop onto the shelf is Circuit's own.
          reel: hauled ? -1 : latchedAt >= 0 ? 1 : 0,
          jumpHeld: hauled,
          jumpPressed: hauled && c.grounded,
        },
        sim.tick + 1,
      ),
    });
    if (events.some((e) => e.type === "latched" && e.to === "partner")) latchedAt = sim.tick;
    pops += events.filter((e) => e.type === "popped").length;
    // The anchor is the load-bearing claim of a tow: measure it every
    // tick, on both axes, not just where it happened to end up.
    anchorDrift = Math.max(anchorDrift, dist(sim.bodies.stitch.pos, anchorHome));
    if (!sim.bodies.stitch.grounded) anchorAirborneTicks++;
    if (onShelf(c)) crossedAt = sim.tick;
  }
  ok("tow: Stitch latches Circuit's body", latchedAt > 0, `tick ${latchedAt}`);
  ok("tow: Circuit ends past the pit", crossedAt > 0, `tick ${crossedAt}`);
  ok("tow: Circuit ends alive", sim.bodies.circuit.life === "alive");
  // The anchor is not immovable — while both bodies are grounded the
  // constraint splits the correction 50/50 and Stitch is tugged. What
  // the belt buys is that the tug is undone every tick: the anchor
  // wobbles inside a fifth of a tile and ends where it began, instead of
  // being walked off its ledge by the partner it is rescuing.
  ok(
    "tow: the belt re-seats the anchor every tick — it wobbles, it never walks",
    anchorDrift < TILE / 5 && anchorAirborneTicks === 0,
    `worst wobble ${anchorDrift.toFixed(2)}px, ${anchorAirborneTicks} airborne ticks`,
  );
  ok(
    "tow: the anchor ends on the same pixel it started",
    dist(sim.bodies.stitch.pos, anchorHome) < 0.05,
    `${dist(sim.bodies.stitch.pos, anchorHome).toFixed(3)}px from home`,
  );
  ok(
    "tow: the anchor is still on the shelf above the pit",
    sim.bodies.stitch.grounded && sim.bodies.stitch.pos.y < 5 * TILE && sim.bodies.stitch.pos.x < 15 * TILE,
    `${sim.bodies.stitch.pos.x.toFixed(0)},${sim.bodies.stitch.pos.y.toFixed(0)}`,
  );
  // The capped pull is what makes a haul survivable: a tow that reeled
  // harder than the cap would overstretch and snap (§3.2.4).
  ok("tow: the strand never popped during the haul", pops === 0, `${pops} pops`);
}

// ── 3. shared pin: one eyelet, two strands (Table 3.2) ──
//
// Two pins are in the room precisely so "the same eyelet" is a claim
// and not an accident of there being only one.
{
  const sharedPin: LevelDef = {
    id: "sharedpin",
    name: "shared pin",
    grid: [
      "........................................",
      "...............P.....P..................",
      "........................................",
      "........................................",
      ".............S.Z........................",
      "########################################",
      "########################################",
    ],
  };
  const sim = makeSim(sharedPin, pair);
  ok("shared pin: the room offers a choice of two", sim.level.pins.length === 2);
  const pin = sim.level.pins[0];
  const spare = sim.level.pins[1];
  let both = -1;
  for (let t = 0; t < 90 && both < 0; t++) {
    const inputs: Partial<Record<BodyId, InputState>> = {};
    for (const id of ["stitch", "circuit"] as BodyId[]) {
      const k = sim.bodies[id];
      const c = bodyCenter(k);
      const d = dist(pin.pos, c) || 1;
      inputs[id] = input(
        {
          yarnPressed: sim.strands[id].phase === "idle" && k.latchCooldown === 0,
          aimX: (pin.pos.x - c.x) / d,
          aimY: (pin.pos.y - c.y) / d,
        },
        sim.tick + 1,
      );
    }
    sim.step(inputs);
    if (sim.strands.stitch.attach.kind === "pin" && sim.strands.circuit.attach.kind === "pin") {
      both = sim.tick;
    }
  }
  const a = sim.strands.stitch.attach;
  const b = sim.strands.circuit.attach;
  ok("shared pin: both strands are on a pin at once", both > 0, `tick ${both}`);
  ok(
    "shared pin: it is the same eyelet, and it is the one they aimed at",
    a.kind === "pin" && b.kind === "pin" && a.pinId === b.pinId && a.pinId === pin.id,
    a.kind === "pin" && b.kind === "pin" ? `pin ${a.pinId} / ${b.pinId}` : `${a.kind} / ${b.kind}`,
  );
  ok(
    "shared pin: an occupied eyelet did not push the second strand onto the spare",
    a.kind === "pin" && a.pinId !== spare.id && b.kind === "pin" && b.pinId !== spare.id,
  );
}

// ── 4. shared pull, measured exactly ──
//
// Both bodies stand still on flat ground, tethered, and Stitch reels.
// Nothing else can move them: axisX is zero so friction holds velocity
// at zero, and the floor absorbs gravity. Every pixel of movement in
// this room is the tether constraint, so the sample is exact rather
// than bounded.
//
// This bench proves "shared". It cannot prove "capped": a reel closes
// the gap at reelRate·DT, an order below tetherPullCap, so the cap is
// never consulted here. Section 4b is where it binds.
{
  const flatTether: LevelDef = {
    id: "tether",
    name: "tether bench",
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "......S.......Z.........................",
      "########################################",
      "########################################",
    ],
  };
  const sim = makeSim(flatTether, pair);
  // Settle, then fire flat at the partner.
  for (let t = 0; t < 10; t++) sim.step({});
  let latched = false;
  for (let t = 0; t < 40 && !latched; t++) {
    const events = sim.step({
      stitch: input({ yarnPressed: sim.strands.stitch.phase === "idle", aimX: 1, aimY: 0 }, sim.tick + 1),
    });
    latched = events.some((e) => e.type === "latched" && e.to === "partner");
  }
  ok("shared pull: tether attached", latched && sim.strands.stitch.attach.kind === "body");

  let worst = 0;
  let sharedError = 0;
  let tautTicks = 0;
  for (let t = 0; t < 400; t++) {
    const before = {
      stitch: sim.bodies.stitch.pos.x,
      circuit: sim.bodies.circuit.pos.x,
    };
    const dy = Math.abs(sim.bodies.stitch.pos.y - sim.bodies.circuit.pos.y);
    sim.step({ stitch: input({ reel: 1 }, sim.tick + 1) });
    const ds = {
      stitch: sim.bodies.stitch.pos.x - before.stitch,
      circuit: sim.bodies.circuit.pos.x - before.circuit,
    };
    // Any movement at all in this room is the constraint; the two
    // bodies sit at the same height, so the pull is purely horizontal.
    if (sim.strands.stitch.phase === "latched" && dy === 0 && ds.stitch !== 0) {
      tautTicks++;
      worst = Math.max(worst, Math.abs(ds.stitch), Math.abs(ds.circuit));
      sharedError = Math.max(sharedError, Math.abs(ds.stitch + ds.circuit));
    }
  }
  ok("shared pull: the tether pulled on many ticks", tautTicks > 40, `${tautTicks} ticks`);
  ok(
    "shared pull: the correction is shared equally and oppositely",
    sharedError < 1e-6,
    `worst residual ${sharedError.toExponential(1)}px`,
  );
  // Exactly half the reel each, every tick: the reel is the only thing
  // moving either body, and neither end gets more than its share of it.
  ok(
    "shared pull: each body takes exactly half of the tick's reel",
    Math.abs(worst - (CLASSIC.reelRate * DT) / 2) < 1e-6,
    `${worst.toFixed(4)}px vs reelRate·DT/2 = ${((CLASSIC.reelRate * DT) / 2).toFixed(4)}px`,
  );
  ok(
    "shared pull: reeling actually closed the gap",
    dist(bodyCenter(sim.bodies.stitch), bodyCenter(sim.bodies.circuit)) < 24,
    dist(bodyCenter(sim.bodies.stitch), bodyCenter(sim.bodies.circuit)).toFixed(1),
  );
}

// ── 4b. the cap, in the one room where it binds ──
//
// tetherPullCap is a velocity limit, not a position one: strand.ts
// spends at most `min(sep, tetherPullCap·60)` px/s of the closing speed
// per tick, where `sep` is how fast the pair is coming apart along the
// line. A reel never gets near it. A catch does.
//
// Stitch stands braced on a pillar; Circuit drops through a one-way
// stitch beside it and free-falls the strand's whole length before the
// line comes taut. That is the tow's worst case, and the number the
// cap exists to bound.
{
  const catchShaft: LevelDef = {
    id: "catch",
    name: "catch shaft",
    grid: [
      "........................................",
      "..SZ....................................",
      "###.....................................",
      "###-....................................",
      ...Array.from({ length: 21 }, () => "###....................................."),
      "########################################",
    ],
  };
  const CAP = CLASSIC.tetherPullCap * 60; // px/tick → px/s, as strand.ts spends it
  const sim = makeSim(catchShaft, pair);
  for (let t = 0; t < 6; t++) sim.step({});

  let latched = false;
  for (let t = 0; t < 40 && !latched; t++) {
    const events = sim.step({
      stitch: input({ yarnPressed: sim.strands.stitch.phase === "idle", aimX: 1, aimY: 0 }, sim.tick + 1),
    });
    latched = events.some((e) => e.type === "latched" && e.to === "partner");
  }
  ok("hard catch: tethered on the lip", latched && sim.strands.stitch.attach.kind === "body");

  // Pay the line all the way out, so the fall that follows is a free one.
  for (let t = 0; t < 80; t++) sim.step({ stitch: input({ reel: -1 }, sim.tick + 1) });
  ok(
    "hard catch: the strand is paid out to its full length",
    Math.abs(sim.strands.stitch.restLen - CLASSIC.yarnMaxLenTiles * TILE) < 1e-6,
    `${sim.strands.stitch.restLen.toFixed(1)}px`,
  );

  /** How fast the pair is separating along the line, in px/s. */
  const separation = (): number => {
    const s = sim.bodies.stitch;
    const c = sim.bodies.circuit;
    const sc = bodyCenter(s);
    const cc = bodyCenter(c);
    const d = dist(sc, cc) || 1;
    return ((c.vel.x - s.vel.x) * (cc.x - sc.x) + (c.vel.y - s.vel.y) * (cc.y - sc.y)) / d;
  };

  const anchorHome = { ...sim.bodies.stitch.pos };
  let anchorDrift = 0;
  let bite = 0; // biggest single-tick reduction in closing speed
  let approach = 0; // what the fall was doing on that tick
  let residual = 0; // what survived it
  for (let t = 0; t < 45; t++) {
    const before = separation();
    // Down + jump is "through, not up" (Table 3.1) — the one-way drops
    // Circuit straight down with no horizontal velocity of its own.
    sim.step({ circuit: input({ crouch: true, jumpPressed: t === 0 }, sim.tick + 1) });
    const after = separation();
    if (before - after > bite) {
      bite = before - after;
      approach = before;
      residual = after;
    }
    anchorDrift = Math.max(anchorDrift, dist(sim.bodies.stitch.pos, anchorHome));
  }

  ok(
    "hard catch: the fall arrived faster than the cap allows to be spent",
    approach > CAP,
    `${approach.toFixed(1)} px/s closing vs cap ${CAP} px/s`,
  );
  ok(
    "hard catch: no tick spends more than tetherPullCap·60 px/s",
    bite <= CAP + 1,
    `biggest bite ${bite.toFixed(1)} px/s vs cap ${CAP} px/s`,
  );
  ok(
    "hard catch: the cap is what bound, not the fall",
    Math.abs(bite - CAP) < 1.5,
    `bite ${bite.toFixed(1)} of an available ${approach.toFixed(1)} px/s`,
  );
  ok(
    "hard catch: speed survives the tick — a tow pulls, it does not snap",
    residual > 50 && Math.abs(residual - (approach - bite)) < 1e-6,
    `${residual.toFixed(1)} px/s still closing`,
  );
  ok(
    "hard catch: a braced anchor pays none of it",
    anchorDrift < 1e-6 && sim.bodies.stitch.grounded,
    `anchor moved ${anchorDrift.toExponential(1)}px`,
  );
  ok("hard catch: the strand held", sim.strands.stitch.phase === "latched");
}

// ── 5. two input streams, one tick (§4.2 local co-op) ──
{
  const bench: LevelDef = {
    id: "bench",
    name: "input bench",
    grid: [
      "........................................",
      "........................................",
      "..........S...Z.........................",
      "########################################",
      "########################################",
    ],
  };
  const sim = makeSim(bench, pair);
  const startS = sim.bodies.stitch.pos.x;
  const startC = sim.bodies.circuit.pos.x;
  let opposedTicks = 0;
  for (let t = 0; t < 60; t++) {
    const before = { s: sim.bodies.stitch.pos.x, c: sim.bodies.circuit.pos.x };
    sim.step({
      stitch: input({ axisX: 1 }, sim.tick + 1),
      circuit: input({ axisX: -1 }, sim.tick + 1),
    });
    if (sim.bodies.stitch.pos.x > before.s && sim.bodies.circuit.pos.x < before.c) opposedTicks++;
  }
  ok(
    "independent input: the pair moves apart on the same tick",
    opposedTicks > 50,
    `${opposedTicks}/60 ticks`,
  );
  ok(
    "independent input: Stitch went right, Circuit went left",
    sim.bodies.stitch.pos.x - startS > TILE * 4 && startC - sim.bodies.circuit.pos.x > TILE * 4,
    `${(sim.bodies.stitch.pos.x - startS).toFixed(0)} / ${(startC - sim.bodies.circuit.pos.x).toFixed(0)}`,
  );

  // …and the assignment is not baked in: swap the streams, swap the result.
  const back = makeSim(bench, pair);
  for (let t = 0; t < 60; t++) {
    back.step({
      stitch: input({ axisX: -1 }, back.tick + 1),
      circuit: input({ axisX: 1 }, back.tick + 1),
    });
  }
  ok(
    "independent input: swapping the streams swaps the bodies",
    back.bodies.stitch.pos.x < startS - TILE * 4 && back.bodies.circuit.pos.x > startC + TILE * 4,
  );
}

finish();
