import type { Vec2, AABB } from "../core/math";
import { overlaps, dist } from "../core/math";
import { bodyCenter, type KnitBitState } from "../actor/knitbit";
import type { BodyId } from "../types";
import type { InputState } from "../input";
import type { YarnStrand } from "../yarn/strand";
import type { SimEvent } from "../core/events";

export interface EncounterDef {
  id: "tanglekeeper" | "bobbin-baron" | "lantern-moth" | "unraveller";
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
  // Retry from the authored ribbon even if the last warning targeted just a half.
  const ribbon = "ribbon" in def ? (def as EncounterState).ribbon : def.sweep;
  return { ...def, pos: { ...def.pos }, pads: def.pads.map(p => ({ ...p })) as [Vec2, Vec2],
    ribbon: Object.freeze({ ...ribbon }), beat: 0, misses: 0,
    sweep: { ...ribbon }, hits, phase: hits === 3 ? "mended" : "sleeping", timer: 0,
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
  present: BodyId[], inputs: Record<BodyId, InputState>, events: SimEvent[],
  strands?: Record<BodyId, YarnStrand>): void {
  if (e.id !== "tanglekeeper") {
    stepGuardian(e, bodies, present, inputs, events, strands);
    return;
  }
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

/** Shared by the illustrated gauge, the floor stitches and the simulation.
 * All motion is a function of the replayed phase clock, never wall time. */
export function notch(e: EncounterState) {
  const center = [11, 31, 21][e.hits] ?? 21;
  const width = [9, 8, 7][e.hits] + Math.min(e.misses, 3);
  return {center, width, ready: Math.abs(e.charge - center) <= width};
}

export function lantern(e: EncounterState): Vec2 {
  // A triangular path keeps the actual pickup point and the light coincident
  // on every engine. Its height requires a proper leap off the ground.
  const period = [168, 144, 120][e.hits] ?? 168;
  const t = (e.timer % period) / period;
  const wave = 1 - 4 * Math.abs(.5 - t);
  return {x: e.pos.x + wave * (23 + 5 * e.hits), y: e.pos.y - 54 - 14 * (1 - Math.abs(wave))};
}

export function tears(e: EncounterState): readonly number[] {
  return [[0],[30,-30],[-38,38,0]][e.hits] ?? [];
}

/** New guardians share a safe two-person tension lesson. What the players do
 * with the stored energy is specific to each guardian. Beat is the count of
 * finished stitches, charge is the wheel pointer or the current stitch. */
function stepGuardian(e: EncounterState, bodies: Record<BodyId, KnitBitState>,
  present: BodyId[], inputs: Record<BodyId, InputState>, events: SimEvent[],
  strands?: Record<BodyId, YarnStrand>): void {
  const wasPulling = e.tugging;
  e.occupants = padOccupants(e, bodies, present);
  const together = duetReady(e.occupants);
  e.tugging = together && present.some(id => inputs[id].pullHeld);
  if (e.phase === "mended") return;
  const change = (phase: EncounterPhase, timer: number) => {
    e.phase = phase; e.timer = timer;
    events.push({type:"encounterPhase", phase, at:{...e.pos}});
  };
  const warn = () => {
    e.sweep = e.hits===0 ? {...e.ribbon} : e.hits===1 ?
      {...e.ribbon, y:e.ribbon.y-38} : {...e.ribbon, w:e.ribbon.w*.6, x:e.ribbon.x+(e.misses%2)*e.ribbon.w*.4};
    e.beat = e.charge = 0;
    change("warning", 180 - e.hits*18 + e.misses*24);
  };
  const mend = (id: BodyId, at: Vec2) => {
    e.hits++;
    events.push({type:"encounterHit", body:id, hits:e.hits, at:{...at}});
    e.beat = e.charge = e.misses = 0;
    e.tugging = false;
    change(e.hits===3 ? "mended" : "mending", 100);
  };
  if (e.phase === "sleeping") {
    if (!present.some(id => bodies[id].life==="alive" && dist(bodyCenter(bodies[id]),e.pos)<145)) return;
    warn();
  }
  if (e.phase === "warning" || e.phase === "rest") {
    e.charge = Math.max(0, e.charge + (e.tugging ? 1 : -2));
    if (e.charge >= TUG_TICKS) {
      e.charge = 0;
      change("open", 540 + e.misses * 90);
      return;
    }
  } else if (e.phase === "open") {
    if (e.id === "bobbin-baron") {
      // Turning the flywheel drives the guide back and forth. Use the
      // displayed position on release, even at an edge of the notch.
      if (e.tugging) {
        e.beat=inputs.stitch.pullHeld ? 0 : 1;
        const cycle = 4 * TUG_TICKS;
        const t = (540 + 90 * e.misses - e.timer) % cycle;
        e.charge = Math.round(TUG_TICKS - Math.abs(t / 2 - TUG_TICKS));
      } else if (together && wasPulling && inputs[e.beat===0?"stitch":"circuit"].teamReleased && notch(e).ready &&
        present.every(id => !inputs[id].axisX && !inputs[id].jumpPressed)) {
        mend(e.beat===0 ? "stitch" : "circuit", e.pos);
        return;
      }
    } else if (e.id === "lantern-moth") {
      const light = lantern(e);
      for (const id of present) {
        const k = bodies[id];
        if (k.life==="alive" && !k.grounded && dist(bodyCenter(k),light) <= 20) {
          mend(id, light);
          return;
        }
      }
    } else {
      // One partner keeps a handle pinned. The other must cast a real line
      // and trace the highlighted holes. A dropped cast retains sewn holes.
      const holes = tears(e), at = {x:e.pos.x + holes[e.beat], y:e.pos.y-9};
      const tailor = present.find(id => {
        const s = strands?.[id], k = bodies[id];
        return k.life==="alive" && e.occupants.some(other=>other && other!==id) &&
          s?.phase==="latched" && s.attach.kind==="pin" && dist(bodyCenter(k),at)<16;
      });
      e.charge = tailor ? Math.min(TUG_TICKS, e.charge+7) : 0;
      if (tailor && e.charge===TUG_TICKS) {
        e.charge=0;
        if (++e.beat===holes.length) {
          mend(tailor,at);
          return;
        }
        events.push({type:"ping",body:tailor,at});
      }
    }
  }
  if (--e.timer > 0) return;
  if (e.phase==="warning") change("sweep",23);
  else if (e.phase==="sweep") change("rest",130);
  else {
    if (e.phase==="rest" || e.phase==="open") e.misses=Math.min(3,e.misses+1);
    warn();
  }
}
