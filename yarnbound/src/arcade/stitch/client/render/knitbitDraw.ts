import { BODY_H, BODY_W, CROUCH_H } from "../../sim/core/constants";
import type { KnitBitState } from "../../sim/actor/knitbit";
import { withAlpha } from "../../packs";
import type { PackManifest } from "../../packs/types";

/**
 * A KnitBit, drawn programmatically (§7.1.1): visible stitches, button
 * eyes, a loose end that reacts to velocity, and an unravel that is a
 * short mesh dissolve rather than a blink-out.
 *
 * Everything is drawn in world pixels around the 14×18 collision box —
 * the display sprite the doc calls "32–48px" is this silhouette seen
 * through the camera's 2× zoom, not a second coordinate system.
 */

/**
 * The two things a single frame cannot know: whether this body just
 * landed (the sim zeroes vel.y on contact, so the impact is gone by the
 * time we draw) and where the loose end was trailing a moment ago.
 *
 * Keyed by the body object, which the sim mutates in place and never
 * replaces, and advanced only when the tick advances — so squash decays
 * at 60Hz whether the display runs at 30 or 144.
 */
interface Look {
  tick: number;
  velY: number;
  grounded: boolean;
  squash: number;
  tailX: number;
  tailY: number;
}
const LOOKS = new WeakMap<KnitBitState, Look>();

function look(k: KnitBitState, tick: number): Look {
  let l = LOOKS.get(k);
  if (!l) {
    l = { tick, velY: 0, grounded: k.grounded, squash: 0, tailX: 0, tailY: 0 };
    LOOKS.set(k, l);
  }
  const steps = Math.min(8, Math.max(0, tick - l.tick));
  for (let i = 0; i < steps; i++) {
    if (i === steps - 1) {
      // Landing is the transition, and its weight is the speed we were
      // carrying on the tick before contact.
      if (k.grounded && !l.grounded) {
        l.squash = Math.max(l.squash, Math.min(1, Math.abs(l.velY) / 420));
      }
      l.velY = k.vel.y;
      l.grounded = k.grounded;
    }
    l.squash *= 0.82;
    if (l.squash < 0.01) l.squash = 0;
    // The loose end lags: it chases the inverse of travel, softly.
    const tx = Math.max(-7, Math.min(7, -k.vel.x / 34));
    const ty = Math.max(-6, Math.min(6, -k.vel.y / 46));
    l.tailX += (tx - l.tailX) * 0.18;
    l.tailY += (ty - l.tailY) * 0.18;
  }
  l.tick = tick;
  return l;
}

function bodyPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/** Stitch rows inside the silhouette — the body is knitted from the same
 *  wool as the ground, at a finer gauge. */
function knitFill(
  ctx: CanvasRenderingContext2D,
  pack: PackManifest,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const { knit } = pack.palette;
  const cw = 3.4 * pack.knitParams.stitchScale;
  const ch = 3.4 * pack.knitParams.stitchScale;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let r = 0; r * ch < h + ch; r++) {
    const ry = y + r * ch;
    const stagger = (r % 2) * (cw / 2);
    for (let sx = x - cw + stagger; sx < x + w; sx += cw) {
      ctx.strokeStyle = withAlpha(knit[0], 0.32);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(sx, ry);
      ctx.lineTo(sx + cw / 2, ry + ch * 0.85);
      ctx.lineTo(sx + cw, ry);
      ctx.stroke();
      ctx.strokeStyle = withAlpha(knit[knit.length - 1], pack.knitParams.napAlpha * 2);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(sx, ry - 0.6);
      ctx.lineTo(sx + cw / 2, ry + ch * 0.85 - 0.6);
      ctx.lineTo(sx + cw, ry - 0.6);
      ctx.stroke();
    }
  }
}

/** A four-hole button, sewn on. Both KnitBits get the same eyes; only the
 *  head they sit in changes. */
function buttonEye(
  ctx: CanvasRenderingContext2D,
  pack: PackManifest,
  x: number,
  y: number,
  r: number,
): void {
  const { knit, outline } = pack.palette;
  ctx.fillStyle = knit[knit.length - 1];
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = withAlpha(outline, 0.8);
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.strokeStyle = withAlpha(outline, 0.85);
  ctx.lineWidth = 0.6;
  const t = r * 0.42;
  ctx.beginPath();
  ctx.moveTo(x - t, y - t);
  ctx.lineTo(x + t, y + t);
  ctx.moveTo(x + t, y - t);
  ctx.lineTo(x - t, y + t);
  ctx.stroke();
}

/** Deterministic per-cell noise for the dissolve — same death, same
 *  scatter, on every machine. */
function cellNoise(i: number, j: number): number {
  const s = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * §7.1.1's unravel: the mesh comes apart cell by cell and the pieces
 * fall as loose wool. It has to last long enough to read as a mistake.
 */
function drawDissolve(
  ctx: CanvasRenderingContext2D,
  pack: PackManifest,
  k: KnitBitState,
  yarn: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const p = 1 - Math.max(0, Math.min(1, k.unravelTicks / 45));
  const { knit, outline } = pack.palette;
  const cols = 5;
  const rows = 7;
  const cw = w / cols;
  const ch = h / rows;

  ctx.save();
  ctx.globalAlpha = 1 - p * 0.65;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const n = cellNoise(i, j);
      // Cells let go from the bottom up, which is how a dropped stitch
      // actually runs.
      const threshold = n * 0.55 + (1 - j / rows) * 0.45;
      if (p > threshold) continue;
      const fall = Math.max(0, p - threshold + 0.35) * 26 * (0.4 + n);
      const drift = (n - 0.5) * p * 20;
      ctx.save();
      ctx.translate(x + i * cw + cw / 2 + drift, y + j * ch + ch / 2 + fall);
      ctx.rotate((n - 0.5) * p * 3);
      ctx.fillStyle = knit[1 + (j % 2)];
      ctx.fillRect(-cw / 2, -ch / 2, cw * 0.94, ch * 0.94);
      ctx.restore();
    }
  }
  ctx.restore();

  // The thread that used to hold it together, spooling out.
  ctx.strokeStyle = withAlpha(yarn, 0.75 * (1 - p * 0.5));
  ctx.lineWidth = 1.1;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const n = cellNoise(i, 9);
    ctx.beginPath();
    ctx.moveTo(x + w * (0.2 + i * 0.3), y + h * 0.2);
    ctx.quadraticCurveTo(
      x + w * (0.2 + i * 0.3) + (n - 0.5) * 26 * p,
      y + h * 0.6 + p * 16,
      x + w * (0.2 + i * 0.3) + (n - 0.5) * 46 * p,
      y + h + p * 30 * (0.5 + n),
    );
    ctx.stroke();
  }
  ctx.strokeStyle = withAlpha(outline, 0.12);
  ctx.lineWidth = 0.6;
}

export function drawKnitBit(
  ctx: CanvasRenderingContext2D,
  k: KnitBitState,
  pack: PackManifest,
  opts: { isStitch: boolean; tick: number; colorblind?: boolean },
): void {
  const { knit, outline, copper } = pack.palette;
  // Identity is passed in, never read off k.id: a skin may swap which
  // creature is which, but the contract Stitch-warm / Circuit-cool holds
  // (§2.5, Table 2.1). Under §5.4 the same two roles move onto the
  // blue–yellow axis — the roles are the contract, not the hues.
  const ident = opts.colorblind ? pack.palette.colorblind : pack.palette;
  const yarn = opts.isStitch ? ident.yarnStitch : ident.yarnCircuit;
  const l = look(k, opts.tick);

  const cx = k.pos.x + BODY_W / 2;
  const feet = k.pos.y + BODY_H;

  if (k.life === "unraveling") {
    drawDissolve(ctx, pack, k, yarn, cx - 8, feet - 20, 16, 20);
    return;
  }

  // Squash on land, stretch on the way up and on the way down.
  const rise = Math.max(0, Math.min(0.16, -k.vel.y / 900));
  const fall = Math.max(0, Math.min(0.12, k.vel.y / 1100));
  let sy = 1 + rise + fall - 0.3 * l.squash;
  if (k.crouching) sy *= CROUCH_H / BODY_H + 0.12;
  const sx = 1 / sy;

  const baseW = 16;
  const baseH = 20;
  const w = baseW * sx;
  const h = baseH * sy;
  const x = cx - w / 2;
  const y = feet - h;

  ctx.save();
  if (k.life === "ghost") ctx.globalAlpha = 0.28;

  // Stitch carries a yarn halo; Circuit carries a copper trace glow.
  // Both exist so a body is findable against its own ground colour.
  const glow = ctx.createRadialGradient(cx, y + h * 0.5, 2, cx, y + h * 0.5, 20);
  glow.addColorStop(0, withAlpha(opts.isStitch ? yarn : copper, opts.isStitch ? 0.3 : 0.24));
  glow.addColorStop(1, withAlpha(opts.isStitch ? yarn : copper, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 22, y + h * 0.5 - 22, 44, 44);

  // The save window is open: pulse so the partner can see what to aim at.
  if (k.life === "doomed") {
    const pulse = 0.35 + 0.3 * Math.sin(opts.tick * 0.35);
    ctx.strokeStyle = withAlpha(pack.palette.hazard, pulse);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, y + h / 2, 15 + Math.sin(opts.tick * 0.35) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  const radius = opts.isStitch ? w * 0.44 : w * 0.17;
  bodyPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = knit[2] ?? knit[knit.length - 1];
  ctx.fill();

  ctx.save();
  ctx.clip();
  knitFill(ctx, pack, x, y, w, h);
  if (!opts.isStitch) {
    // Circuit's traces: copper runs on the torso, with pads where they
    // turn. This is the "angular patch, trace glow" half of Table 2.1.
    ctx.strokeStyle = withAlpha(copper, 0.85);
    ctx.lineWidth = 1;
    ctx.lineJoin = "miter";
    ctx.beginPath();
    ctx.moveTo(x + w * 0.18, y + h * 0.58);
    ctx.lineTo(x + w * 0.18, y + h * 0.76);
    ctx.lineTo(x + w * 0.62, y + h * 0.76);
    ctx.lineTo(x + w * 0.62, y + h * 0.62);
    ctx.moveTo(x + w * 0.82, y + h * 0.52);
    ctx.lineTo(x + w * 0.82, y + h * 0.7);
    ctx.stroke();
    ctx.fillStyle = copper;
    for (const [px, py] of [
      [0.18, 0.58],
      [0.62, 0.62],
      [0.82, 0.52],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x + w * px, y + h * py, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Underside shadow, so the body sits on the ground rather than over it.
  ctx.fillStyle = withAlpha(outline, 0.18);
  ctx.fillRect(x, y + h - 3, w, 3);
  ctx.restore();

  bodyPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1;
  ctx.stroke();

  // ── the loose end ──
  // A short trailing curve off the crown whose lag is the body's
  // velocity: standing still it hangs, running it streams.
  const rootX = cx - k.facing * w * 0.24;
  const rootY = y + 1.5;
  ctx.strokeStyle = yarn;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(rootX, rootY);
  ctx.quadraticCurveTo(
    rootX + l.tailX * 0.6,
    rootY - 4 + l.tailY * 0.5,
    rootX + l.tailX,
    rootY - 6 + l.tailY,
  );
  ctx.stroke();
  ctx.fillStyle = yarn;
  ctx.beginPath();
  ctx.arc(rootX + l.tailX, rootY - 6 + l.tailY, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // ── button eyes ──
  if (k.life !== "ghost") {
    const eyeY = y + h * 0.3;
    const spread = w * 0.2;
    const lean = k.facing * w * 0.08;
    buttonEye(ctx, pack, cx - spread + lean, eyeY, 2.4);
    buttonEye(ctx, pack, cx + spread + lean, eyeY, 2.4);
  }

  ctx.restore();
}
