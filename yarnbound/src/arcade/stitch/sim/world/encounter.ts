import type { Vec2, AABB } from "../core/math";
import { overlaps, dist } from "../core/math";
import { bodyCenter, type KnitBitState } from "../actor/knitbit";
import type { BodyId } from "../types";
import type { InputState } from "../input";
import type { SimEvent } from "../core/events";

export interface EncounterDef {
  id: "tanglekeeper";
  pos: Vec2;
  pads: [Vec2, Vec2];
  /** The warning and active ribbon share exactly this collision area. */
  sweep: AABB;
}
export type EncounterPhase = "sleeping" | "warning" | "sweep" | "rest" | "open" | "mending" | "mended";
export interface EncounterState extends EncounterDef {
  /** Fixed authored area, independent of the current telegraphed segment. */
  readonly ribbon: Readonly<AABB>;
  beat: number;
  misses: number;
  phase: EncounterPhase; timer: number; hits: number; charge: number;
  occupants: [BodyId | null, BodyId | null]; tugging: boolean;
}
export const TUG_TICKS = 42;
export function makeEncounter(def: EncounterDef, hits = 0): EncounterState {
  return { ...def, pos: { ...def.pos }, pads: def.pads.map(p => ({ ...p })) as [Vec2, Vec2],
    ribbon: Object.freeze({ ...def.sweep }), beat: 0, misses: 0,
    sweep: { ...def.sweep }, hits, phase: hits === 3 ? "mended" : "sleeping", timer: 0,
    charge: 0, occupants: [null, null], tugging: false };
}
export function padOccupants(e: EncounterDef, bodies: Record<BodyId, KnitBitState>, present: BodyId[]): [BodyId | null, BodyId | null] {
  return e.pads.map(p => present.find(id => bodies[id].life === "alive" && bodies[id].grounded &&
    dist(bodyCenter(bodies[id]), p) < 13) ?? null) as [BodyId | null, BodyId | null];
}
export function duetReady(occupants: [BodyId | null, BodyId | null]): boolean {
  return !!occupants[0] && !!occupants[1] && occupants[0] !== occupants[1];
}
export function shellBox(e: EncounterDef): AABB {
  return { x: e.pos.x - 22, y: e.pos.y - 29, w: 44, h: 29 };
}

/** The entire pattern is committed before each warning. No player tracking. */
function winding(e: EncounterState): AABB {
  const { x, y, w, h } = e.ribbon;
  if (e.hits === 1) return { x: x + e.beat * w / 2, y, w: w / 2, h };
  if (e.hits === 2 && e.beat === 0) return { x, y: y - 32, w, h };
  return { ...e.ribbon };
}

export function ribbonName(e: EncounterState): string {
  if (e.hits === 1) return e.beat === 0 ? "Left sweep" : "Right sweep";
  if (e.hits === 2) return e.beat === 0 ? "High loop" : "Low loop";
  return "Ribbon sweep";
}

/** Deterministic encounter; players and Circuit have the same pad/PULL/stomp rules. */
export function stepEncounter(e: EncounterState, bodies: Record<BodyId, KnitBitState>,
  present: BodyId[], inputs: Record<BodyId, InputState>, events: SimEvent[]): void {
  e.occupants = padOccupants(e, bodies, present);
  e.tugging = duetReady(e.occupants) && present.some(id => inputs[id].pullHeld);
  if (e.phase === "mended") return;
  const change = (phase: EncounterPhase, timer: number) => {
    e.phase = phase; e.timer = timer;
    events.push({ type: "encounterPhase", phase, at: { ...e.pos } });
  };
  const warn = (beat: number) => {
    e.beat = beat;
    e.sweep = winding(e);
    change("warning", (e.hits === 0 ? 90 : e.hits === 1 ? 60 : 52) + 12 * e.misses);
  };
  const open = () => change("open", 360 + 60 * e.misses);
  if (e.phase === "sleeping") {
    if (present.some(id => bodies[id].life === "alive" && dist(bodyCenter(bodies[id]), e.pos) < 145)) warn(0);
    else return;
  }
  if (e.phase !== "open" && e.phase !== "mending") {
    e.charge = Math.max(0, Math.min(TUG_TICKS, e.charge + (e.tugging ? 1 : -2)));
    // The teaching knot yields immediately. Later knots require bracing
    // through two beats. Both handles stay clear of every ribbon.
    if (e.charge === TUG_TICKS && (!e.hits || e.phase === "rest")) { open(); return; }
  }
  if (e.phase === "open") {
    const shell = shellBox(e);
    for (const id of present) {
      const k = bodies[id], feet = { x: k.pos.x, y: k.pos.y + 14, w: 14, h: 6 };
      if (k.life === "alive" && k.vel.y > 40 && overlaps(feet, { ...shell, h: 10 })) {
        e.hits++; e.charge = 0; e.misses = 0; e.beat = 0; k.vel.y = -320; k.bounceTicks = 12; k.stompGrace = 60;
        events.push({ type: "encounterHit", body: id, hits: e.hits, at: { ...e.pos } });
        change(e.hits === 3 ? "mended" : "mending", 90);
        return; // Two simultaneous feet earn one knot, never two.
      }
    }
  }
  if (--e.timer > 0) return;
  if (e.phase === "warning") change("sweep", e.hits === 0 ? 32 : 20);
  else if (e.phase === "sweep") {
    if (e.hits > 0 && e.beat === 0) warn(1);
    else if (e.charge === TUG_TICKS) open();
    else change("rest", 120 + 30 * e.misses);
  } else {
    // Relief follows an unanswered cycle or a missed landing. It only
    // extends future windows and never moves a target or awards a hit.
    if (e.phase === "rest" || e.phase === "open") e.misses = Math.min(3, e.misses + 1);
    e.charge = 0;
    warn(0);
  }
}
