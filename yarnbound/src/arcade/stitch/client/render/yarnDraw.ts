import type { Vec2 } from "../../sim/core/math";
import type { YarnStrand } from "../../sim/yarn/strand";
import { withAlpha } from "../../packs";
import type { PackManifest } from "../../packs/types";

/**
 * The strand is the star (§7.1.2). Sag comes from the sim's verlet
 * points; this file only has to make sure the line is never lost:
 * always outlined, always on top, thicker the harder it is working.
 *
 * The one thing the sim does not carry is a display clock, so the copper
 * specks read their phase from wall time. Visual only — nothing here can
 * reach the sim, and a dropped frame changes nothing but the sparkle.
 */

const clock = (): number => (typeof performance !== "undefined" ? performance.now() : 0);

/** Endpoints come from the renderer (interpolated), the middle from the
 *  sim — so the strand stays welded to the body between ticks. */
function chain(s: YarnStrand, from: Vec2, to: Vec2): Vec2[] {
  if (s.points.length < 3) return [from, to];
  const pts = s.points.map((p) => ({ x: p.x, y: p.y }));
  pts[0] = { x: from.x, y: from.y };
  pts[pts.length - 1] = { x: to.x, y: to.y };
  return pts;
}

/** A rewinding miss shows less rope each tick (§3.2.2). */
function trimForRetract(pts: Vec2[], s: YarnStrand): Vec2[] {
  if (s.phase !== "retracting") return pts;
  const keep = Math.max(2, Math.round(pts.length * Math.min(1, s.retractTicks / 10)));
  return pts.slice(0, keep);
}

function strandPath(ctx: CanvasRenderingContext2D, pts: Vec2[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  // Quadratics through the midpoints: the verlet chain is only ~24
  // points and a polyline of that length shows its corners.
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
}

/** Walk the chain at a fixed spacing — used to run specks along it. */
function sampleAlong(pts: Vec2[], spacing: number, phase: number): Vec2[] {
  const out: Vec2[] = [];
  let carried = phase % spacing;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let d = spacing - carried;
    while (d < len) {
      const t = d / len;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      d += spacing;
    }
    carried = (carried + len) % spacing;
  }
  return out;
}

export function drawStrand(
  ctx: CanvasRenderingContext2D,
  s: YarnStrand,
  from: Vec2,
  to: Vec2,
  pack: PackManifest,
  opts: { colorblind: boolean; energized: boolean },
): void {
  if (s.phase === "idle") return;
  const pal = pack.palette;
  const cb = opts.colorblind ? pal.colorblind : pal;
  const yarn = s.owner === "stitch" ? cb.yarnStitch : cb.yarnCircuit;

  const pts = trimForRetract(chain(s, from, to), s);
  if (pts.length < 2) return;

  const tension = Math.max(0, Math.min(1, s.tension));
  const core = 1.5 + 1.7 * tension;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // §3.4 — the contrast pass first, always. On a tan tile or an indigo
  // one, the same strand has to be the most legible thing on screen.
  strandPath(ctx, pts);
  ctx.strokeStyle = withAlpha(pal.outline, 0.9);
  ctx.lineWidth = core + 2;
  ctx.stroke();

  // Core. Under load the thread both thickens and brightens, which is
  // the tension read the player learns before they learn the HUD pip.
  strandPath(ctx, pts);
  ctx.strokeStyle = yarn;
  ctx.lineWidth = core;
  ctx.stroke();

  if (tension > 0.35) {
    strandPath(ctx, pts);
    ctx.strokeStyle = withAlpha("#ffffff", (tension - 0.35) * 0.5);
    ctx.lineWidth = core * 0.4;
    ctx.stroke();
  }

  // Twist: two short highlights offset along the line so the strand
  // reads as spun fibre rather than a wire.
  const twist = sampleAlong(pts, 7, clock() * 0.006 * (1 + tension));
  ctx.fillStyle = withAlpha(pal.knit[pal.knit.length - 1], 0.35);
  for (const p of twist) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, core * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Copper specks run the length when a circuit is closed (§7.1.2) —
  // the only signal that says the current is actually flowing.
  if (opts.energized) {
    const specks = sampleAlong(pts, 11, clock() * 0.05);
    for (const p of specks) {
      ctx.fillStyle = withAlpha(pal.copper, 0.95);
      ctx.beginPath();
      ctx.arc(p.x, p.y, core * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = withAlpha("#ffffff", 0.55);
      ctx.beginPath();
      ctx.arc(p.x - 0.3, p.y - 0.3, core * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The flying head: travel time is a fairness promise, so it needs to
  // be visibly in transit rather than already arrived.
  if (s.phase === "flying") {
    const tip = pts[pts.length - 1];
    const prev = pts[Math.max(0, pts.length - 2)];
    const a = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(a);
    ctx.fillStyle = withAlpha(pal.outline, 0.9);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.2, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = yarn;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.2, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha(pal.knit[pal.knit.length - 1], 0.6);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-2.4, -0.8);
    ctx.quadraticCurveTo(0, 1.2, 2.4, -0.8);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
