/**
 * The fixed-timestep bookkeeping, extracted from the RAF loop so it can
 * be tested without a browser.
 *
 * §11.4's QA line — "unravel + save window works at 30 and 60 fps" — is a
 * statement about this function and nothing else. The sim only ever
 * advances in whole DT_MS ticks; the display rate decides how many of
 * them a frame owes, never how big one is. Get that wrong and the save
 * window is a different length on a 144Hz monitor, which is the one bug
 * a player would read as the game cheating.
 */

export interface Accumulator {
  acc: number;
  alpha: number;
}

export interface AccumulatorStep {
  /** Whole sim ticks this frame owes. */
  steps: number;
  /** Leftover milliseconds, carried into the next frame. */
  acc: number;
  /** 0–1 through the next tick, for render interpolation. */
  alpha: number;
}

/**
 * Advance the accumulator by one display frame.
 *
 * `maxFrameMs` is the spiral-of-death guard: a tab that was backgrounded
 * for five seconds hands back a five-second delta, and simulating five
 * seconds inside one frame would just make the next delta worse. We drop
 * that time on the floor instead — the world skips, which is honest, and
 * the alternative is a hang.
 */
export function stepAccumulator(
  acc: number,
  frameMs: number,
  dtMs: number,
  maxFrameMs = 250,
): AccumulatorStep {
  // A negative or NaN delta means the clock moved sideways; treat it as
  // a frame that owed nothing rather than as a rewind.
  const frame = Number.isFinite(frameMs) ? Math.min(Math.max(frameMs, 0), maxFrameMs) : 0;
  const total = Math.max(0, acc) + frame;
  const steps = Math.floor(total / dtMs);
  const rest = total - steps * dtMs;
  return { steps, acc: rest, alpha: dtMs > 0 ? rest / dtMs : 0 };
}

/** A fresh accumulator. Starting mid-tick would bias the first frame. */
export function newAccumulator(): Accumulator {
  return { acc: 0, alpha: 0 };
}
