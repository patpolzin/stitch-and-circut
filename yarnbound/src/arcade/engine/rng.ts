/**
 * Deterministic seeded RNG.
 *
 * Same-seed race modes and the daily challenge both require that two
 * players get byte-identical games, so nothing in an adapter may call
 * `Math.random` — it all goes through here.
 */

export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export class Rng {
  private s: number;

  constructor(seed: string | number) {
    this.s = typeof seed === "number" ? seed >>> 0 : hashSeed(seed);
    // Avoid the degenerate zero state.
    if (this.s === 0) this.s = 0x9e3779b9;
  }

  /** mulberry32 — small, fast, good enough for game seeds. */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  /** Integer in [min, max]. */
  range(min: number, max: number): number {
    return min + this.int(max - min + 1);
  }

  pick<T>(arr: readonly T[]): T {
    return arr[this.int(arr.length)];
  }

  shuffle<T>(arr: T[]): T[] {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  chance(p: number): boolean {
    return this.next() < p;
  }
}

/** Today's shared challenge seed — the whole workspace gets the same one. */
export function dailySeed(gameId: string, now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${gameId}-daily-${y}${m}${d}`;
}

export function randomSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Resolve the `seed` setting (random | daily | custom) into a concrete
 * seed string for the adapter.
 */
export function resolveSeed(
  gameId: string,
  seedMode: unknown,
  customCode: unknown,
): string {
  if (seedMode === "daily") return dailySeed(gameId);
  if (seedMode === "custom") {
    const code = String(customCode ?? "").trim();
    return code.length > 0 ? code : randomSeed();
  }
  return randomSeed();
}
