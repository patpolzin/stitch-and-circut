export interface Vec2 {
  x: number;
  y: number;
}

export interface AABB {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const v2 = (x: number, y: number): Vec2 => ({ x, y });
export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

export function overlaps(a: AABB, b: AABB): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function aabbCenter(a: AABB): Vec2 {
  return { x: a.x + a.w / 2, y: a.y + a.h / 2 };
}

/** Segment/AABB intersection — the agent's grief guard lives on this. */
export function segmentIntersectsAABB(p0: Vec2, p1: Vec2, box: AABB): boolean {
  // Slab method on the parametric segment.
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  let tmin = 0;
  let tmax = 1;
  for (const [p, d, lo, hi] of [
    [p0.x, dx, box.x, box.x + box.w],
    [p0.y, dy, box.y, box.y + box.h],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return false;
    } else {
      let t1 = (lo - p) / d;
      let t2 = (hi - p) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return true;
}

/** FNV-1a over a number stream — the determinism hash. */
export class Fnv {
  private h = 2166136261 >>> 0;
  add(n: number): void {
    // Quantize so float noise below a milli-pixel cannot flip the hash.
    const q = Math.round(n * 1000) | 0;
    for (let i = 0; i < 4; i++) {
      this.h ^= (q >>> (i * 8)) & 0xff;
      this.h = Math.imul(this.h, 16777619) >>> 0;
    }
  }
  value(): number {
    return this.h >>> 0;
  }
}

/** Distance from a point to the segment [a, b]. */
export function pointSegDist(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  const t = len2 === 0 ? 0 : clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / len2, 0, 1);
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}
