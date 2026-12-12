import { SAFE_H, SAFE_W, TILE } from "../../sim/core/constants";
import type { Sliders } from "../../sim/core/config";
import { clamp, type Vec2 } from "../../sim/core/math";
import type { SimSnapshot } from "../../sim/sim";
import { BODIES, type BodyId } from "../../sim/types";

/**
 * The co-op camera (§3.4). One frame, both bodies, for as long as that
 * is honest: inside the leash it holds the design zoom, past the leash it
 * pulls back to a cap, and past the cap it stops pretending — bars come
 * in and the pips take over.
 *
 * "Never lose a falling partner off-screen without a pip" is the hard
 * rule here, so `pipsFor` is not decoration; it is the safety net that
 * makes the leash cap survivable (M11.3's co-op camera sickness risk).
 */

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  /** 0–1 impulse, decayed every step. Scaled by the screenShake slider. */
  shake: number;
  /** 0–1. How far the frame has given up on keeping both bodies. */
  letterbox: number;
}

export interface CameraOpts {
  /** Which bodies are in play. SimSnapshot carries both records even in
   *  a solo room, so the caller passes StitchSim.present. */
  present?: readonly BodyId[];
  /** Level size in px, to keep the frame off the void. */
  bounds?: { w: number; h: number };
}

/** M06.4 — design on a 40×23 tile safe frame. */
const baseZoom = (view: { w: number; h: number }): number =>
  Math.min(view.w / (SAFE_W * TILE), view.h / (SAFE_H * TILE));

/** Table 5.2's camera leash, around the doc's ~18-tile default. */
const LEASH_FACTOR: Record<Sliders["cameraLeash"], number> = {
  tight: 0.7,
  medium: 1,
  wide: 1.35,
};

const SHAKE_FACTOR: Record<Sliders["screenShake"], number> = {
  off: 0,
  low: 0.45,
  full: 1,
};

/** Bars eat at most this share of the frame, top and bottom each. */
const LETTERBOX_MAX = 0.12;

function tracked(sim: SimSnapshot, opts?: CameraOpts): KnitBitLike[] {
  const present = opts?.present ?? BODIES;
  const out: KnitBitLike[] = [];
  for (const id of present) {
    const k = sim.bodies[id];
    if (!k || k.life === "ghost") continue;
    out.push({ id, x: k.pos.x + 7, y: k.pos.y + 9, vx: k.vel.x, vy: k.vel.y, k });
  }
  // A room where everyone is a ghost still needs a frame to draw in.
  if (out.length === 0) {
    const k = sim.bodies[present[0] ?? "stitch"];
    if (k) out.push({ id: present[0] ?? "stitch", x: k.pos.x + 7, y: k.pos.y + 9, vx: 0, vy: 0, k });
  }
  return out;
}

interface KnitBitLike {
  id: BodyId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  k: SimSnapshot["bodies"][BodyId];
}

function frame(
  sim: SimSnapshot,
  view: { w: number; h: number },
  sliders: Sliders,
  opts?: CameraOpts,
): { x: number; y: number; zoom: number; letterbox: number } {
  const base = baseZoom(view);
  const bodies = tracked(sim, opts);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let vx = 0;
  for (const b of bodies) {
    minX = Math.min(minX, b.x);
    maxX = Math.max(maxX, b.x);
    minY = Math.min(minY, b.y);
    maxY = Math.max(maxY, b.y);
    vx += b.vx;
  }
  vx /= bodies.length;

  const leash = 18 * TILE * LEASH_FACTOR[sliders.cameraLeash];
  const spanX = maxX - minX;
  const spanY = maxY - minY;

  // Margin keeps a body off the literal edge — framed means framed with
  // room to read what is about to hit it.
  const margin = 9 * TILE;
  const needed = Math.min(view.w / (spanX + margin), view.h / (spanY + margin));
  const minZoom = base * 0.55;
  const split = Math.hypot(spanX, spanY);

  // Inside the leash the frame holds its design zoom. Past it, pull back
  // in proportion to the overrun rather than waiting for the pair to
  // physically stop fitting — geometry alone only bites around 50 tiles,
  // which would make Table 5.2's leash slider a decoration.
  const overrun = split > leash ? leash / split : 1;
  const zoom = clamp(Math.min(base * overrun, needed, base), minZoom, base);
  // Past the cap the frame stops growing; bars say so and pips do the
  // rest of the work.
  const letterbox = needed < minZoom ? clamp(minZoom / needed - 1, 0, 1) : 0;

  // A little look-ahead in the direction of travel, so a run does not
  // spend its life against the leading edge.
  let x = (minX + maxX) / 2 + clamp(vx * 0.16, -34, 34);
  let y = (minY + maxY) / 2 - 6;

  const b = opts?.bounds;
  if (b) {
    const halfW = view.w / (2 * zoom);
    const halfH = view.h / (2 * zoom);
    x = b.w <= halfW * 2 ? b.w / 2 : clamp(x, halfW, b.w - halfW);
    y = b.h <= halfH * 2 ? b.h / 2 : clamp(y, halfH, b.h - halfH);
  }
  return { x, y, zoom, letterbox };
}

/** A camera already sitting on the pair — no opening lurch. */
export function makeCamera(
  sim: SimSnapshot,
  view: { w: number; h: number },
  sliders: Sliders,
  opts?: CameraOpts,
): CameraState {
  const f = frame(sim, view, sliders, opts);
  return { x: f.x, y: f.y, zoom: f.zoom, shake: 0, letterbox: f.letterbox };
}

/**
 * One camera step. Pure: takes the old state, returns a new one, so the
 * cabinet can keep it in a ref and nothing else can nudge the frame.
 */
export function stepCamera(
  cam: CameraState,
  sim: SimSnapshot,
  view: { w: number; h: number },
  sliders: Sliders,
  opts?: CameraOpts,
): CameraState {
  const f = frame(sim, view, sliders, opts);
  // Position chases faster than zoom: a zoom that snaps is nausea, a
  // position that lags is a lost partner.
  return {
    x: cam.x + (f.x - cam.x) * 0.14,
    y: cam.y + (f.y - cam.y) * 0.12,
    zoom: cam.zoom + (f.zoom - cam.zoom) * 0.08,
    letterbox: cam.letterbox + (f.letterbox - cam.letterbox) * 0.1,
    shake: Math.max(0, cam.shake * 0.86 - 0.004),
  };
}

/** Add an impulse — pops, stomps, unravels. Scaled by the slider here so
 *  callers never have to remember that "off" means off. */
export function addShake(cam: CameraState, amount: number, sliders: Sliders): CameraState {
  const scaled = amount * SHAKE_FACTOR[sliders.screenShake];
  return { ...cam, shake: Math.min(1, cam.shake + scaled) };
}

/** Screen-space wobble for the current shake. Sine pairs rather than
 *  noise: the frame shivers, it does not strobe. */
export function shakeOffset(cam: CameraState, timeMs: number): Vec2 {
  if (cam.shake <= 0) return { x: 0, y: 0 };
  const a = cam.shake * 7;
  return {
    x: Math.sin(timeMs * 0.061) * a + Math.sin(timeMs * 0.143) * a * 0.4,
    y: Math.cos(timeMs * 0.077) * a * 0.7 + Math.sin(timeMs * 0.111) * a * 0.3,
  };
}

export function worldToScreen(
  cam: CameraState,
  view: { w: number; h: number },
  p: Vec2,
): Vec2 {
  return {
    x: (p.x - cam.x) * cam.zoom + view.w / 2,
    y: (p.y - cam.y) * cam.zoom + view.h / 2,
  };
}

/** Height of one letterbox bar in screen px. */
export function letterboxBar(cam: CameraState, view: { w: number; h: number }): number {
  return cam.letterbox * view.h * LETTERBOX_MAX;
}

/**
 * Edge markers for anyone the frame lost. §3.4's rule is absolute, so
 * this returns a pip for every off-frame body and flags the ones whose
 * position is about to become a death — the pip a partner must react to.
 */
export function pipsFor(
  cam: CameraState,
  sim: SimSnapshot,
  view: { w: number; h: number },
  opts?: CameraOpts,
): { x: number; y: number; body: BodyId; falling: boolean }[] {
  const bar = letterboxBar(cam, view);
  const inset = 16;
  const out: { x: number; y: number; body: BodyId; falling: boolean }[] = [];
  for (const b of tracked(sim, opts)) {
    const s = worldToScreen(cam, view, { x: b.x, y: b.y });
    const offscreen =
      s.x < inset || s.x > view.w - inset || s.y < bar + inset || s.y > view.h - bar - inset;
    if (!offscreen) continue;
    out.push({
      x: clamp(s.x, inset, view.w - inset),
      y: clamp(s.y, bar + inset, view.h - bar - inset),
      body: b.id,
      falling: b.k.life === "doomed" || (!b.k.grounded && b.vy > 140),
    });
  }
  return out;
}
