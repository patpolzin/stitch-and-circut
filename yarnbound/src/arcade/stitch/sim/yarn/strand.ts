import { BODY_H, BODY_W, DT, MAX_ROPE_POINTS, TILE, ticksFromMs } from "../core/constants";
import type { MovementConfig } from "../core/config";
import { clamp, dist, type Vec2 } from "../core/math";
import type { SimEvent } from "../core/events";
import type { BodyId } from "../types";
import { bodyCenter, type KnitBitState } from "../actor/knitbit";

/**
 * The strand is the star (§7.1.2) — and an original implementation of a
 * cooperative hook (§3.2): no DDNet source, no DDNet map format, just
 * the idea that a rope can be help.
 *
 * Two layers, per Table 8.2: a *visual* verlet chain that sags and
 * thrums, and a *logical* constraint (max length, attachments) that is
 * the only part gameplay ever reads. `STITCH_ROPE = "simple"` drops the
 * chain for a straight line — the PinJoint first-playable fallback.
 */
export const STITCH_ROPE: "verlet" | "simple" = "verlet";

/** Converting a per-tick pixel cap into a velocity cap. */
const TICKS_PER_SEC = 60;

export type Attachment =
  | { kind: "none" }
  | { kind: "pin"; pinId: number; pos: Vec2 }
  | { kind: "body"; body: BodyId }
  | { kind: "fabric"; pos: Vec2; expiresTick: number };

export interface YarnStrand {
  owner: BodyId;
  phase: "idle" | "flying" | "latched" | "retracting";
  /** Yarn-fly projectile while flying. */
  fly: { pos: Vec2; vel: Vec2; ageTicks: number } | null;
  points: Vec2[];
  prev: Vec2[];
  restLen: number;
  attach: Attachment;
  tension: number;
  overstretchTicks: number;
  retractTicks: number;
}

export function makeStrand(owner: BodyId): YarnStrand {
  return {
    owner,
    phase: "idle",
    fly: null,
    points: [],
    prev: [],
    attach: { kind: "none" },
    restLen: 0,
    tension: 0,
    overstretchTicks: 0,
    retractTicks: 0,
  };
}

export function maxLen(mc: MovementConfig): number {
  return mc.yarnMaxLenTiles * TILE;
}

export function anchorPos(
  s: YarnStrand,
  bodies: Record<BodyId, KnitBitState>,
): Vec2 | null {
  switch (s.attach.kind) {
    case "pin":
    case "fabric":
      return s.attach.pos;
    case "body":
      return bodyCenter(bodies[s.attach.body]);
    default:
      return null;
  }
}

/** Rebuild the chain between two endpoints, preserving what exists. */
function seedChain(s: YarnStrand, a: Vec2, b: Vec2): void {
  const n = clamp(Math.ceil(dist(a, b) / TILE) + 2, 4, MAX_ROPE_POINTS);
  s.points = [];
  s.prev = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    s.points.push({ ...p });
    s.prev.push({ ...p });
  }
}

export function fireStrand(
  s: YarnStrand,
  from: Vec2,
  aim: Vec2,
  mc: MovementConfig,
): SimEvent[] {
  const len = Math.hypot(aim.x, aim.y) || 1;
  s.phase = "flying";
  s.fly = {
    pos: { ...from },
    vel: { x: (aim.x / len) * mc.yarnFlySpeed, y: (aim.y / len) * mc.yarnFlySpeed },
    ageTicks: 0,
  };
  s.attach = { kind: "none" };
  s.restLen = 0;
  seedChain(s, from, from);
  return [{ type: "yarnFired", body: s.owner }];
}

export function latchStrand(
  s: YarnStrand,
  attach: Attachment,
  ownerPos: Vec2,
  anchor: Vec2,
): void {
  s.phase = "latched";
  s.fly = null;
  s.attach = attach;
  s.restLen = Math.max(TILE, dist(ownerPos, anchor));
  s.overstretchTicks = 0;
  seedChain(s, ownerPos, anchor);
}

export function releaseStrand(s: YarnStrand): SimEvent[] {
  const was = s.phase;
  s.phase = "retracting";
  s.retractTicks = 8;
  s.fly = null;
  s.attach = { kind: "none" };
  s.tension = 0;
  return was === "latched" ? [{ type: "released", body: s.owner }] : [];
}

export function popStrand(
  s: YarnStrand,
  reason: "overstretch" | "scissors" | "moth" | "water",
  at: Vec2,
  bodies: Record<BodyId, KnitBitState>,
): SimEvent[] {
  // Both attached bodies take a small knockback away from the break
  // (§3.2.4) — pop must be loud and readable.
  const kick = 2.5 * TILE;
  const owner = bodies[s.owner];
  const oc = bodyCenter(owner);
  const dx = oc.x - at.x;
  const push = Math.sign(dx || (Math.sign(owner.vel.x) || 1));
  owner.vel.x += push * kick * 0.6;
  owner.vel.y -= kick * 0.35;
  if (s.attach.kind === "body") {
    const partner = bodies[s.attach.body];
    partner.vel.x -= push * kick * 0.6;
    partner.vel.y -= kick * 0.35;
  }
  const events: SimEvent[] = [{ type: "popped", body: s.owner, reason, at: { ...at } }];
  releaseStrand(s);
  return events;
}

/**
 * Advance the strand one tick: the fly, the verlet chain, the logical
 * constraint on bodies. Runs AFTER movement so endpoints pin to where
 * bodies actually are (§8.3's ordering).
 */
export function stepStrand(
  s: YarnStrand,
  bodies: Record<BodyId, KnitBitState>,
  mc: MovementConfig,
  reelInput: -1 | 0 | 1,
  tick: number,
): SimEvent[] {
  const events: SimEvent[] = [];
  const owner = bodies[s.owner];
  const from = bodyCenter(owner);
  const cap = maxLen(mc);

  if (s.phase === "retracting") {
    s.retractTicks--;
    if (s.retractTicks <= 0) {
      s.phase = "idle";
      s.points = [];
      s.prev = [];
    }
    return events;
  }

  if (s.phase === "flying" && s.fly) {
    s.fly.pos.x += s.fly.vel.x * DT;
    s.fly.pos.y += s.fly.vel.y * DT;
    s.fly.ageTicks++;
    // Out of yarn: the miss rewinds visibly (§3.2.2).
    if (dist(from, s.fly.pos) > cap) {
      s.phase = "retracting";
      s.retractTicks = 10;
      s.fly = null;
      return events;
    }
    seedChain(s, from, s.fly.pos);
    return events;
  }

  if (s.phase !== "latched") return events;

  const anchor = anchorPos(s, bodies);
  if (!anchor) {
    // Desync guard (§10.6): latched to nothing — clear.
    releaseStrand(s);
    return events;
  }

  // Fabric latches are temporary (§3.2.2).
  if (s.attach.kind === "fabric" && tick >= s.attach.expiresTick) {
    return popStrand(s, "overstretch", anchor, bodies);
  }

  // Reel: either end may shorten or lengthen the working length.
  s.restLen = clamp(s.restLen - reelInput * mc.reelRate * DT, TILE, cap);

  const d = dist(from, anchor);
  s.tension = clamp((d - 0.9 * s.restLen) / (0.25 * s.restLen), 0, 1);

  // ── the logical constraint ──
  if (s.attach.kind === "body") {
    // Tether (§3.2.2). Yarn does not stretch: the position correction is
    // resolved in full, or a tow could never hold a falling partner —
    // the rope would just pay out and pop, which is the opposite of the
    // rescue the strand exists for.
    //
    // What is *shared and capped* is the yank. The correction is split
    // by how braced each body is — someone standing takes almost none of
    // it, someone in the air takes almost all — and the velocity handed
    // across the strand is capped so a tow pulls rather than snaps.
    const partner = bodies[s.attach.body];
    if (d > s.restLen) {
      const pc = bodyCenter(partner);
      const nx = (pc.x - from.x) / (d || 1);
      const ny = (pc.y - from.y) / (d || 1);
      const excess = d - s.restLen;
      // Bracing is absolute: a body with its feet down anchors, and the
      // one in the air takes the whole correction. Otherwise a rescuer
      // is slowly walked off their own ledge by the partner they are
      // trying to save, which inverts the verb.
      const bothSame = owner.grounded === partner.grounded;
      const wo = bothSame ? 0.5 : owner.grounded ? 0 : 1;
      const wp = bothSame ? 0.5 : partner.grounded ? 0 : 1;
      const sum = wo + wp;
      owner.pos.x += nx * excess * (wo / sum);
      owner.pos.y += ny * excess * (wo / sum);
      partner.pos.x -= nx * excess * (wp / sum);
      partner.pos.y -= ny * excess * (wp / sum);
      // Kill the separating velocity so the pair moves as one body along
      // the strand, capped so the transfer reads as a pull.
      const sep = (owner.vel.x - partner.vel.x) * -nx + (owner.vel.y - partner.vel.y) * -ny;
      if (sep > 0) {
        const dv = Math.min(sep, mc.tetherPullCap * TICKS_PER_SEC) / 2;
        owner.vel.x += nx * dv * (wo / sum) * 2;
        owner.vel.y += ny * dv * (wo / sum) * 2;
        partner.vel.x -= nx * dv * (wp / sum) * 2;
        partner.vel.y -= ny * dv * (wp / sum) * 2;
      }
    }
  } else if (d > s.restLen) {
    // Pendulum: correct to the radius, keep only tangential velocity —
    // which is exactly why release conserves it (Table 3.1).
    const nx = (from.x - anchor.x) / (d || 1);
    const ny = (from.y - anchor.y) / (d || 1);
    owner.pos.x = anchor.x + nx * s.restLen - BODY_W / 2;
    owner.pos.y = anchor.y + ny * s.restLen - BODY_H / 2;
    const radial = owner.vel.x * nx + owner.vel.y * ny;
    if (radial > 0) {
      owner.vel.x -= radial * nx;
      owner.vel.y -= radial * ny;
    }
  }

  // Overstretch pops after a grace run of ticks (§3.2.4).
  if (d > 1.25 * s.restLen && d > s.restLen + TILE) {
    if (++s.overstretchTicks > 6) return popStrand(s, "overstretch", anchor, bodies);
  } else {
    s.overstretchTicks = 0;
  }

  // ── the visual chain ──
  if (STITCH_ROPE === "verlet") {
    const n = s.points.length;
    if (n < 4) seedChain(s, from, anchor);
    const grav = 0.35 * mc.gravity * DT * DT;
    for (let sub = 0; sub < 2; sub++) {
      for (let i = 1; i < n - 1; i++) {
        const p = s.points[i];
        const pv = s.prev[i];
        const vx = (p.x - pv.x) * 0.995;
        const vy = (p.y - pv.y) * 0.995;
        pv.x = p.x;
        pv.y = p.y;
        p.x += vx;
        p.y += vy + grav;
      }
      const seg = s.restLen / (n - 1);
      for (let iter = 0; iter < 6; iter++) {
        s.points[0].x = from.x;
        s.points[0].y = from.y;
        s.points[n - 1].x = anchor.x;
        s.points[n - 1].y = anchor.y;
        for (let i = 0; i < n - 1; i++) {
          const a = s.points[i];
          const b = s.points[i + 1];
          const dd = dist(a, b) || 1e-6;
          const diff = (dd - seg) / dd / 2;
          const ox = (b.x - a.x) * diff;
          const oy = (b.y - a.y) * diff;
          if (i > 0) {
            a.x += ox;
            a.y += oy;
          }
          if (i < n - 2) {
            b.x -= ox;
            b.y -= oy;
          }
        }
      }
    }
  } else {
    seedChain(s, from, anchor);
  }

  return events;
}

export function fabricLatchTicks(mc: MovementConfig): number {
  return ticksFromMs(mc.fabricLatchLifeMs);
}
