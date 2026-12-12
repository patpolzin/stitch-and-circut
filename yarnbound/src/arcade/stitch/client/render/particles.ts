import type { Sliders } from "../../sim/core/config";
import type { Vec2 } from "../../sim/core/math";
import { withAlpha } from "../../packs";
import type { PackManifest } from "../../packs/types";

/**
 * The juice budget (§7.4), pooled: latch snap, swing stretch, stomp
 * squash, unravel, loom bloom get particles; weather does not, because
 * weather hides pins.
 *
 * `Math.random` is allowed here (and in the audio noise buffer) because
 * particles are write-only decoration — they never feed back into the
 * sim, so two players watching the same seeded run see the same *game*
 * even though their lint lands differently. Nothing under `sim/` or
 * `levels/` may call it; those use the seeded Rng.
 */

export type ParticleKind = "fiber" | "lint" | "dust" | "copper" | "spark";

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rot: number;
  spin: number;
  color: string;
  gravity: number;
  drag: number;
}

const SPREAD: Record<ParticleKind, { count: number; speed: number; life: number }> = {
  // A pop must be loud and readable (§3.2.4) — fibres are the loudest.
  fiber: { count: 16, speed: 95, life: 34 },
  lint: { count: 14, speed: 34, life: 52 },
  dust: { count: 8, speed: 42, life: 22 },
  copper: { count: 18, speed: 62, life: 44 },
  spark: { count: 10, speed: 78, life: 20 },
};

function colorFor(kind: ParticleKind, pack: PackManifest): string {
  const p = pack.palette;
  switch (kind) {
    case "fiber":
      return p.yarnStitch;
    case "lint":
      return p.knit[p.knit.length - 1];
    case "dust":
      return p.knit[1];
    case "copper":
      return p.copper;
    case "spark":
      return p.loom;
  }
}

export class Particles {
  private pool: Particle[] = [];
  private cursor = 0;

  constructor(readonly max = 380) {}

  get live(): number {
    let n = 0;
    for (const p of this.pool) if (p.life > 0) n++;
    return n;
  }

  clear(): void {
    for (const p of this.pool) p.life = 0;
  }

  /**
   * One entry point for every effect. Colour comes from the pack, so a
   * live pack swap re-tints the next burst without touching this file.
   * `dir` biases the spray — a pop pushes away from the break, dust
   * spreads sideways along the ground.
   */
  emit(
    kind: ParticleKind,
    at: Vec2,
    pack: PackManifest,
    sliders: Sliders,
    dir?: Vec2,
    colorOverride?: string,
  ): void {
    const damp = sliders.reduceFlashing ? 0.45 : 1;
    const spec = SPREAD[kind];
    const count = Math.max(2, Math.round(spec.count * damp));
    const color = colorOverride ?? colorFor(kind, pack);
    const bias = dir && (dir.x !== 0 || dir.y !== 0) ? dir : null;
    const biasLen = bias ? Math.hypot(bias.x, bias.y) || 1 : 1;

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = spec.speed * (0.4 + Math.random() * 0.8);
      let vx = Math.cos(a) * sp;
      let vy = Math.sin(a) * sp;
      if (bias) {
        vx = vx * 0.45 + (bias.x / biasLen) * sp * 0.9;
        vy = vy * 0.45 + (bias.y / biasLen) * sp * 0.9;
      }
      if (kind === "dust") {
        vx *= 1.3;
        vy = -Math.abs(vy) * 0.35;
      }
      this.spawn({
        kind,
        x: at.x + (Math.random() - 0.5) * 3,
        y: at.y + (Math.random() - 0.5) * 3,
        vx,
        vy,
        life: spec.life * (0.6 + Math.random() * 0.7),
        maxLife: spec.life,
        size: kind === "lint" ? 1.6 + Math.random() * 2.2 : 0.9 + Math.random() * 1.6,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.4,
        color,
        gravity: kind === "lint" ? 14 : kind === "copper" ? 40 : 260,
        drag: kind === "lint" ? 0.9 : kind === "copper" ? 0.94 : 0.965,
      });
    }
  }

  private spawn(p: Particle): void {
    if (this.pool.length < this.max) {
      this.pool.push(p);
      return;
    }
    // Ring buffer: the oldest slot loses. A burst that arrives during a
    // storm of lint should still be visible, and a fixed pool means the
    // frame budget cannot be blown by a bad room.
    for (let i = 0; i < this.pool.length; i++) {
      const idx = (this.cursor + i) % this.pool.length;
      if (this.pool[idx].life <= 0) {
        this.pool[idx] = p;
        this.cursor = (idx + 1) % this.pool.length;
        return;
      }
    }
    this.pool[this.cursor] = p;
    this.cursor = (this.cursor + 1) % this.pool.length;
  }

  /** One sim tick's worth of motion. Called from the renderer when the
   *  tick advances, so particles never run fast on a fast display. */
  step(): void {
    const dt = 1 / 60;
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.vy += p.gravity * dt;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin;
      p.life--;
    }
  }

  /** Drawn in world space, above the strands. */
  draw(ctx: CanvasRenderingContext2D, sliders: Sliders): void {
    const damp = sliders.reduceFlashing ? 0.5 : 1;
    ctx.save();
    ctx.lineCap = "round";
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      const t = Math.max(0, Math.min(1, p.life / p.maxLife));
      const a = t * t * damp;
      switch (p.kind) {
        case "fiber": {
          // Torn fibres: short strokes that keep the yarn's direction.
          ctx.strokeStyle = withAlpha(p.color, a);
          ctx.lineWidth = p.size * 0.8;
          const len = 2 + p.size * 1.6;
          ctx.beginPath();
          ctx.moveTo(p.x - Math.cos(p.rot) * len, p.y - Math.sin(p.rot) * len);
          ctx.lineTo(p.x + Math.cos(p.rot) * len, p.y + Math.sin(p.rot) * len);
          ctx.stroke();
          break;
        }
        case "lint":
          ctx.fillStyle = withAlpha(p.color, a * 0.55);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.6 - t * 0.6), 0, Math.PI * 2);
          ctx.fill();
          break;
        case "dust":
          ctx.fillStyle = withAlpha(p.color, a * 0.5);
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 2, p.size * 0.9, 0, 0, Math.PI * 2);
          ctx.fill();
          break;
        case "copper":
          ctx.fillStyle = withAlpha(p.color, a);
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
          break;
        case "spark": {
          ctx.strokeStyle = withAlpha(p.color, a);
          ctx.lineWidth = 1;
          const r = p.size * 2.4 * t;
          ctx.beginPath();
          ctx.moveTo(p.x - r, p.y);
          ctx.lineTo(p.x + r, p.y);
          ctx.moveTo(p.x, p.y - r);
          ctx.lineTo(p.x, p.y + r);
          ctx.stroke();
          break;
        }
      }
    }
    ctx.restore();
  }
}
