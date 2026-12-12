import { Rng } from "../../../engine/rng";
import { COURSES, type Course } from "../../levels/yarnbound";
import { TILE } from "../../sim/core/constants";
import type { CycleDef } from "../../sim/world/mechanisms";

export const MODIFIERS = {
  gusts: "Headwinds",
  sparks: "Copper sparks",
  press: "Loom press",
} as const;
export type Modifier = keyof typeof MODIFIERS;
const rotation: Modifier[] = ["gusts", "sparks", "press"];
const monday = Date.UTC(2026, 0, 5);
const wrap = (n: number, size: number) => ((n % size) + size) % size;

// Rotate the six courses independently of the seven-day rule, so every
// course comes up at least once per rule. The seed pins the rule on replay.
export function daily(date: Date) {
  const day = date.toISOString().slice(0, 10);
  const elapsed = Math.floor((date.getTime() - monday) / 86_400_000);
  const modifier = rotation[wrap(Math.floor(elapsed / 7), rotation.length)];
  return {
    day, seed: `stitch_circuit-${day}-${modifier}`,
    index: wrap(elapsed, COURSES.length), rule: MODIFIERS[modifier],
  };
}

// Use the existing warning, collision and companion rules. Keep the
// obstacle footprint away from looms, springs and partnership handles.
function obstacle(modifier: Modifier, col: number, rng: Rng): CycleDef {
  const id = "thread-run-" + col;
  const x = col * TILE;
  if (modifier === "gusts") return {
    id, kind: "wind", area: { x, y: 15 * TILE, w: 7 * TILE, h: 5 * TILE },
    period: 210, warning: 45, active: 84, force: -120, offset: rng.int(210),
  };
  if (modifier === "sparks") return {
    id, kind: "current", area: { x, y: 20 * TILE - 8, w: 3 * TILE, h: 8 },
    period: 180, warning: 42, active: 42, offset: rng.int(180),
  };
  return {
    id, kind: "press", area: { x, y: 17 * TILE, w: 2 * TILE, h: 3 * TILE },
    period: 192, warning: 45, active: 60, offset: rng.int(192),
  };
}

export function variant(course: Course, seed: string, kind: "daily" | "remix", modifier?: Modifier): Course {
  if (course.chapter === undefined) throw new Error("Thread runs require a campaign course");
  const rng = new Rng(seed + "/" + course.level.id);
  const hard = kind === "remix";
  const first = modifier ?? (hard ? "sparks" : rotation.find(m => seed.endsWith("-" + m)) ?? "gusts");
  const cycles = [...course.level.cycles ?? [], obstacle(first, course.chapter + 9, rng)];
  if (hard) cycles.push(obstacle(first === "press" ? "sparks" : "press", course.chapter + 53, rng));
  return {
    ...course,
    subtitle: hard ? "Remix · " + MODIFIERS[first] + " and a final crossing" : "Daily · " + MODIFIERS[first],
    par: hard ? course.par - 3 : course.par,
    level: { ...course.level, cycles },
  };
}
