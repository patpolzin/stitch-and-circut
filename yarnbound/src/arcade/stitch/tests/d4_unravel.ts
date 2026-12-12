import { TILE, ticksFromMs } from "../sim/core/constants";
import { bodyCenter } from "../sim/actor/knitbit";
import { NEEDLE, SOFT, type MovementConfig } from "../sim/core/config";
import { dist } from "../sim/core/math";
import type { SimEvent } from "../sim/core/events";
import { emptyInput, type InputState } from "../sim/input";
import type { BodyId } from "../sim/types";
import type { LevelDef } from "../sim/world/level";
import { CLASSIC, finish, makeSim, ok } from "./harness";

/**
 * D4 exit test — unravel, loom checkpoint, save window (§3.2.4).
 *
 * The claim the doc cares about is that death is a *window*, not an
 * event: a needle opens it, a partner's strand can close it, and only
 * running out of window costs a life-thread. Everything here is timed
 * in ticks because the window is the signature verb (Table C.1).
 */

function input(over: Partial<InputState>, tick: number): InputState {
  return { ...emptyInput(tick), ...over };
}
const pair = { bodies: ["stitch", "circuit"] as BodyId[] };

// Stitch waits on solid knit; Circuit walks three tiles along it and off
// the lip into two tiles of needle. Both spawn clear of the needles —
// the doom has to be *walked into*, or this room would only prove that
// a body placed in a hazard is in a hazard. Close enough that a strand
// can still reach: the room exists to make the save physically possible,
// which is the whole point of a needle *pit* rather than a needle
// *floor*.
const needleLip: LevelDef = {
  id: "needle-lip",
  name: "needle lip",
  grid: [
    "........................................",
    "........................................",
    "........................................",
    ".......S.Z..............................",
    "############^^##########################",
    "############^^##########################",
    "########################################",
  ],
};

// ── 1. a needle dooms, it does not kill ──
{
  const sim = makeSim(needleLip, pair);
  ok("both bodies spawn clear of the needles", sim.bodies.circuit.life === "alive" && sim.bodies.stitch.life === "alive");
  const from = sim.bodies.circuit.pos.x;
  let doomAt = -1;
  let unravelDuringDoom = false;
  let walked = 0;
  for (let t = 0; t < 120 && doomAt < 0; t++) {
    const events = sim.step({ circuit: input({ axisX: 1 }, sim.tick + 1) });
    if (events.some((e) => e.type === "unraveled")) unravelDuringDoom = true;
    if (events.some((e) => e.type === "doomed" && e.body === "circuit")) {
      doomAt = sim.tick;
      walked = sim.bodies.circuit.pos.x - from;
    }
  }
  ok("needle contact emits doomed", doomAt > 0, `tick ${doomAt}`);
  ok("the doom is walked into, not spawned into", walked > TILE * 2, `${walked.toFixed(0)}px walked`);
  ok("needle contact sets life to doomed", sim.bodies.circuit.life === "doomed", sim.bodies.circuit.life);
  ok("needle contact does not kill on the spot", !unravelDuringDoom);
  ok(
    "the window opens at the preset's length",
    sim.bodies.circuit.doomTicks === ticksFromMs(CLASSIC.saveWindowMs),
    `${sim.bodies.circuit.doomTicks} of ${ticksFromMs(CLASSIC.saveWindowMs)}`,
  );
  ok("the doomed body keeps its life-threads for now", sim.snapshot().threads === 3);
}

// ── 2. the save (§3.2.4 "the signature save") ──
{
  const sim = makeSim(needleLip, pair);
  const threadsBefore = sim.snapshot().threads;
  let doomAt = -1;
  let savedAt = -1;
  let savior: BodyId | "self" | null = null;
  let threadsLost = false;
  for (let t = 0; t < 200 && savedAt < 0; t++) {
    const doomed = sim.bodies.circuit.life === "doomed";
    const s = bodyCenter(sim.bodies.stitch);
    const c = bodyCenter(sim.bodies.circuit);
    const d = dist(s, c) || 1;
    const events = sim.step({
      stitch: input(
        {
          // Aim at the falling partner the moment the window opens —
          // the agent's Save policy in miniature (§10.3).
          yarnPressed: doomed && sim.strands.stitch.phase === "idle",
          aimX: (c.x - s.x) / d,
          aimY: (c.y - s.y) / d,
        },
        sim.tick + 1,
      ),
      circuit: input({ axisX: doomAt < 0 ? 1 : 0 }, sim.tick + 1),
    });
    if (events.some((e) => e.type === "doomed")) doomAt = sim.tick;
    if (events.some((e) => e.type === "unraveled")) threadsLost = true;
    const saved = events.find((e) => e.type === "saved");
    if (saved && saved.type === "saved") {
      savedAt = sim.tick;
      savior = saved.by;
    }
  }
  const window = ticksFromMs(CLASSIC.saveWindowMs);
  ok("a partner's latch emits saved", savedAt > 0, `doomed ${doomAt} saved ${savedAt}`);
  ok("the save landed inside the window", savedAt - doomAt <= window, `${savedAt - doomAt} of ${window} ticks`);
  // The strand is a projectile with travel time (§3.2.2), so a real save
  // spends ticks crossing the gap. A save on the doom tick itself would
  // mean the bodies were touching and the window was never tested.
  ok(
    "the save cost a real strand flight, not a touch",
    savedAt - doomAt >= 3,
    `${savedAt - doomAt} ticks of flight`,
  );
  ok("Stitch gets the credit", savior === "stitch", String(savior));
  ok("the saved body is alive again", sim.bodies.circuit.life === "alive", sim.bodies.circuit.life);
  ok("a save costs no life-thread", !threadsLost && sim.snapshot().threads === threadsBefore);
  ok("the run counts the assist", sim.strands.stitch.attach.kind === "body");
}

// ── 2b. the window has a far edge, and it is exactly the preset's ──
//
// Nobody fires. The countdown is the whole mechanism, so measure it: the
// doomed state must last precisely saveWindowMs and then hand over to
// the unravel — one tick early and the save is a lie, one tick late and
// the number in MovementConfig means nothing.
{
  const sim = makeSim(needleLip, pair);
  const window = ticksFromMs(CLASSIC.saveWindowMs);
  const threadsBefore = sim.snapshot().threads;
  let doomAt = -1;
  let unravelStart = -1;
  let unraveledAt = -1;
  let saves = 0;
  let doomedTicks = 0;
  let prev = sim.bodies.circuit.life;
  for (let t = 0; t < 400 && unraveledAt < 0; t++) {
    const events = sim.step({ circuit: input({ axisX: doomAt < 0 ? 1 : 0 }, sim.tick + 1) });
    if (events.some((e) => e.type === "doomed")) doomAt = sim.tick;
    saves += events.filter((e) => e.type === "saved").length;
    const now = sim.bodies.circuit.life;
    if (now === "doomed") doomedTicks++;
    if (prev === "doomed" && now === "unraveling") unravelStart = sim.tick;
    prev = now;
    if (events.some((e) => e.type === "unraveled")) unraveledAt = sim.tick;
  }
  ok("an unlatched body is doomed for exactly the window", unravelStart - doomAt === window, `${unravelStart - doomAt} of ${window} ticks`);
  ok("…and it spent every one of those ticks doomed", doomedTicks === window, `${doomedTicks} of ${window} ticks`);
  ok("nothing was saved without a strand", saves === 0, `${saves} saves`);
  ok("the unravel arrives after the window, not with it", unraveledAt > unravelStart, `unravel ${unravelStart}, lint ${unraveledAt}`);
  ok("only a closed window costs a life-thread", sim.snapshot().threads === threadsBefore - 1, `${sim.snapshot().threads} left`);
}

// ── 2c. a body can close its own window on a pin ──
//
// §10.3's Save policy is the partner's job, but the sim also honours a
// doomed body that finds a pin on the way down. The credit line has to
// be right either way: no partner strand, no partner credit.
{
  const pinLip: LevelDef = {
    id: "pin-lip",
    name: "a pin over the needles",
    grid: [
      "........................................",
      "............P...........................",
      "........................................",
      ".......S.Z..............................",
      "############^^##########################",
      "############^^##########################",
      "########################################",
    ],
  };
  const sim = makeSim(pinLip, pair);
  const threadsBefore = sim.snapshot().threads;
  let doomAt = -1;
  let savedAt = -1;
  let saved: Extract<SimEvent, { type: "saved" }> | null = null;
  for (let t = 0; t < 300 && !saved; t++) {
    const doomed = sim.bodies.circuit.life === "doomed";
    const events = sim.step({
      circuit: input(
        {
          axisX: doomAt < 0 ? 1 : 0,
          yarnPressed: doomed && sim.strands.circuit.phase === "idle",
          aimX: 0,
          aimY: -1,
        },
        sim.tick + 1,
      ),
    });
    if (events.some((e) => e.type === "doomed")) doomAt = sim.tick;
    for (const e of events) {
      if (e.type === "saved") {
        saved = e;
        savedAt = sim.tick;
      }
    }
  }
  ok("a doomed body may still fire", sim.strands.circuit.attach.kind === "pin");
  ok("finding a pin closes the window", saved !== null, `doomed ${doomAt} saved ${savedAt}`);
  ok("the credit goes to nobody but itself", saved?.by === "self", String(saved?.by));
  ok("Stitch, who did nothing, is not credited", sim.strands.stitch.phase === "idle");
  ok(
    "the self-save is inside the window",
    savedAt > doomAt && savedAt - doomAt <= ticksFromMs(CLASSIC.saveWindowMs),
    `${savedAt - doomAt} of ${ticksFromMs(CLASSIC.saveWindowMs)} ticks`,
  );
  ok("a self-save costs no life-thread", sim.snapshot().threads === threadsBefore);
  ok("the saved body is alive", sim.bodies.circuit.life === "alive", sim.bodies.circuit.life);
}

// ── 3. no latch: unravel, thread spent, respawn at the last loom ──
//
// Three looms. The body walks past the middle one, then walks into the
// needles: the respawn must be the loom it touched, not the level's
// mouth (§3.2.4 "a fast respawn at the last loom").
const loomRun: LevelDef = {
  id: "loom-run",
  name: "loom run",
  grid: [
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "..S...L.........L.........^^..........L.",
    "##########################^^############",
    "########################################",
  ],
};

{
  const sim = makeSim(loomRun, { bodies: ["stitch"] });
  const start = { ...sim.bodies.stitch.pos };
  const mid = sim.level.looms[1];
  let checkpoint = -1;
  let unravelAt = -1;
  let threadsLeft = -1;
  let respawned = false;
  for (let t = 0; t < 600 && !respawned; t++) {
    const events = sim.step({ stitch: input({ axisX: 1 }, sim.tick + 1) });
    for (const e of events) {
      if (e.type === "loomTouched") checkpoint = e.checkpoint;
      if (e.type === "unraveled") {
        unravelAt = sim.tick;
        threadsLeft = e.threadsLeft;
      }
      if (e.type === "respawned") respawned = true;
    }
  }
  ok("the middle loom becomes the checkpoint", checkpoint === 1, `checkpoint ${checkpoint}`);
  ok("an unclosed window unravels the body", unravelAt > 0, `tick ${unravelAt}`);
  ok("an unravel spends one life-thread", threadsLeft === 2, `${threadsLeft} left`);
  const back = bodyCenter(sim.bodies.stitch);
  ok(
    "respawn is at the loom it touched",
    dist(back, mid.pos) < TILE * 2,
    `${dist(back, mid.pos).toFixed(1)}px from the loom`,
  );
  ok(
    "respawn is not the level's mouth",
    Math.abs(back.x - start.x) > TILE * 8,
    `${Math.abs(back.x - start.x).toFixed(0)}px from the start`,
  );
  ok("the respawned body is alive", sim.bodies.stitch.life === "alive");
}

// ── 4. threads to zero ends the run (§3.5 "lose: life-threads at zero") ──
{
  const sim = makeSim(loomRun, { bodies: ["stitch"], startThreads: 1 });
  let failed = false;
  for (let t = 0; t < 900 && !failed; t++) {
    const events = sim.step({ stitch: input({ axisX: 1 }, sim.tick + 1) });
    failed = events.some((e) => e.type === "failed");
  }
  ok("the last thread emits failed", failed);
  ok("the outcome is a loss", sim.outcome?.result === "failed", String(sim.outcome?.result));
  ok("the dead body becomes a ghost", sim.bodies.stitch.life === "ghost", sim.bodies.stitch.life);
  ok("the run records the death", sim.outcome?.stats.deaths === 1, String(sim.outcome?.stats.deaths));
}

// ── 5. ten buttons refill a thread (§2.4) ──
{
  const buttonRow: LevelDef = {
    id: "buttons",
    name: "button row",
    grid: [
      "........................................",
      "........................................",
      "..S.....................................",
      ".....oooooooooo.........................",
      "########################################",
      "########################################",
    ],
  };
  const sim = makeSim(buttonRow, { bodies: ["stitch"] });
  ok("the row holds exactly ten buttons", sim.level.buttons.length === 10, String(sim.level.buttons.length));
  let taken = 0;
  let refills = 0;
  let threadsAfter = -1;
  for (let t = 0; t < 300; t++) {
    const events = sim.step({ stitch: input({ axisX: 1 }, sim.tick + 1) });
    for (const e of events) {
      if (e.type === "buttonTaken") taken = e.count;
      if (e.type === "threadRefilled") {
        refills++;
        threadsAfter = e.threads;
      }
    }
  }
  ok("all ten buttons are collected", taken === 10, `${taken} taken`);
  ok("the tenth button emits threadRefilled once", refills === 1, `${refills} refills`);
  ok("threads went from three to four", threadsAfter === 4, `${threadsAfter} threads`);
  ok("the snapshot agrees", sim.snapshot().threads === 4);
}

// ── 6. the window is a preset dial, not a constant (§3.1.2) ──
{
  function windowUnder(mc: MovementConfig): number {
    const sim = makeSim(needleLip, pair, mc);
    for (let t = 0; t < 200; t++) {
      const events = sim.step({ circuit: input({ axisX: 1 }, sim.tick + 1) });
      if (events.some((e) => e.type === "doomed")) return sim.bodies.circuit.doomTicks;
    }
    return -1;
  }
  const soft = windowUnder(SOFT);
  const needle = windowUnder(NEEDLE);
  ok("Soft opens the documented window", soft === ticksFromMs(SOFT.saveWindowMs), `${soft} ticks`);
  ok("Needle opens the documented window", needle === ticksFromMs(NEEDLE.saveWindowMs), `${needle} ticks`);
  ok("Soft is more forgiving than Needle", soft > needle, `${soft} vs ${needle} ticks`);
}

finish();
