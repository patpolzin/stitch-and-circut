import { DT_MS } from "../sim/core/constants";
import { stepAccumulator } from "../client/loopMath";
import { finish, ok } from "./harness";

/**
 * The framerate-independence proof (§11.4: "unravel + save window works at
 * 30 and 60 fps").
 *
 * Runs no sim — that is the point. If the accumulator hands out the same
 * number of ticks per second at any display rate, then every duration in
 * the game, the save window included, is the same length on every
 * machine, and the sim tests already cover what happens inside a tick.
 */

/** Total sim ticks a run of `frames` frames at `frameMs` each would owe. */
function totalSteps(frameMs: number, frames: number): number {
  let acc = 0;
  let steps = 0;
  for (let i = 0; i < frames; i++) {
    const r = stepAccumulator(acc, frameMs, DT_MS);
    acc = r.acc;
    steps += r.steps;
  }
  return steps;
}

const SPAN_MS = 10_000;
const at60 = totalSteps(1000 / 60, Math.round(SPAN_MS / (1000 / 60)));
const at30 = totalSteps(1000 / 30, Math.round(SPAN_MS / (1000 / 30)));
const at144 = totalSteps(1000 / 144, Math.round(SPAN_MS / (1000 / 144)));

ok(
  "60fps over 10s runs one tick per DT",
  Math.abs(at60 - SPAN_MS / DT_MS) <= 1,
  `${at60} vs ${SPAN_MS / DT_MS}`,
);
ok("30fps matches 60fps over the same span (±1)", Math.abs(at30 - at60) <= 1, `${at30} vs ${at60}`);
ok("144fps matches 60fps over the same span (±1)", Math.abs(at144 - at60) <= 1, `${at144} vs ${at60}`);

// A 30fps frame owes two ticks, not one big one — the tap that a jump
// buffer has to catch happens between them.
const half = stepAccumulator(0, 1000 / 30, DT_MS);
ok("a 30fps frame owes 2 ticks", half.steps === 2, `steps=${half.steps}`);

// The spiral-of-death guard: an alt-tabbed second must not become a
// second of catch-up inside one frame.
const stalled = stepAccumulator(0, 5000, DT_MS);
const cap = Math.floor(250 / DT_MS);
ok("a 5s stall clamps to the frame cap", stalled.steps <= cap, `steps=${stalled.steps} cap=${cap}`);
ok("the stall drops the excess rather than carrying it", stalled.acc < DT_MS, `acc=${stalled.acc}`);

// Alpha is the render's only reason to exist between ticks.
const partial = stepAccumulator(0, DT_MS * 1.5, DT_MS);
ok("alpha reports the leftover fraction", Math.abs(partial.alpha - 0.5) < 1e-9, `alpha=${partial.alpha}`);
ok("alpha stays inside [0,1)", partial.alpha >= 0 && partial.alpha < 1);

// Clocks move sideways: a paused tab, a wall-clock correction, a
// first-frame delta computed against an unset timestamp.
const backwards = stepAccumulator(4, -20, DT_MS);
ok("a negative delta owes nothing and keeps the carry", backwards.steps === 0 && backwards.acc === 4);
const nan = stepAccumulator(0, Number.NaN, DT_MS);
ok("a NaN delta owes nothing", nan.steps === 0 && nan.acc === 0);

// The carry is what makes rates that do not divide DT come out even.
let acc = 0;
let drift = 0;
for (let i = 0; i < 600; i++) {
  const r = stepAccumulator(acc, 1000 / 75, DT_MS);
  acc = r.acc;
  drift += r.steps;
}
ok("75fps carries its remainder instead of losing it", Math.abs(drift - 480) <= 1, `${drift} vs 480`);

finish();
