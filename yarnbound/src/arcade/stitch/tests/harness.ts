import { CLASSIC, DEFAULT_SLIDERS, type MovementConfig, type Sliders } from "../sim/core/config";
import type { SimEvent } from "../sim/core/events";
import { emptyInput, type InputState } from "../sim/input";
import { StitchSim, type SimConfig } from "../sim/sim";
import type { BodyId } from "../sim/types";
import type { LevelDef } from "../sim/world/level";

/**
 * The headless test harness (Table 9.1). Runs the same sim the cabinet
 * runs — there is no test build, only the game without a canvas.
 */

let fails = 0;
export function ok(name: string, cond: boolean, extra = ""): void {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
}
export function finish(): never {
  console.log(fails === 0 ? "\nALL CHECKS PASS" : `\n${fails} FAILED`);
  process.exit(fails === 0 ? 0 : 1);
}

export function makeSim(
  level: LevelDef,
  over: Partial<SimConfig> = {},
  mc: MovementConfig = CLASSIC,
  sliders: Sliders = DEFAULT_SLIDERS,
): StitchSim {
  return new StitchSim({
    level,
    movement: mc,
    sliders,
    seed: "harness",
    bodies: ["stitch"],
    ...over,
  });
}

export interface ScriptStep {
  /** Run this input until (exclusive) this tick. */
  until: number;
  input: Partial<InputState>;
  body?: BodyId;
}

/** Drive a scripted input track; collect every event. */
export function runScript(
  sim: StitchSim,
  script: ScriptStep[],
  maxTicks: number,
  perTick?: (sim: StitchSim, events: SimEvent[]) => void,
): SimEvent[] {
  const all: SimEvent[] = [];
  const prev: Partial<Record<BodyId, InputState>> = {};
  for (let t = 0; t < maxTicks; t++) {
    const tick = sim.tick + 1;
    const inputs: Partial<Record<BodyId, InputState>> = {};
    for (const body of ["stitch", "circuit"] as BodyId[]) {
      const step = script.find((s) => (s.body ?? "stitch") === body && tick < s.until);
      if (step) {
        const base = emptyInput(tick);
        const inp = { ...base, ...step.input, tick };
        // Edge-derive pressed flags from held ones for script brevity.
        const p = prev[body];
        if (step.input.jumpHeld && !step.input.jumpPressed) {
          inp.jumpPressed = !p?.jumpHeld;
        }
        if (step.input.yarnHeld && !step.input.yarnPressed) {
          inp.yarnPressed = !p?.yarnHeld;
        }
        inputs[body] = inp;
        prev[body] = inp;
      } else {
        prev[body] = undefined as never;
      }
    }
    const events = sim.step(inputs);
    all.push(...events);
    perTick?.(sim, events);
    if (sim.outcome) break;
  }
  return all;
}

export { CLASSIC, DEFAULT_SLIDERS, emptyInput, StitchSim };
export type { InputState };
