import { NIGHT_MARKET } from "./nightmarket";
import { STOCKINETTE } from "./stockinette";
import { TRACEWORK } from "./tracework";
import type { PackManifest } from "./types";

/**
 * The launch packs (Table 5.1). Community packs arrive by adding a
 * manifest here — same shape, no compiled scripts (§5.2).
 */
export const PACKS: Record<string, PackManifest> = {
  stockinette: STOCKINETTE,
  tracework: TRACEWORK,
  nightmarket: NIGHT_MARKET,
};

/** The pack a fresh save and every test start on. */
export const DEFAULT_PACK_ID = "stockinette";

/** The kiosk's display order in the hub (§6.2's Sewing Circle). */
export const PACK_ORDER: readonly string[] = ["stockinette", "tracework", "nightmarket"];

/**
 * Resolve a pack by id. A stale save slot or a removed community pack
 * should land the player in warm wool, not in a crash — the surface is
 * the replaceable part, so it can never be the fatal one.
 */
export function packById(id: string): PackManifest {
  return PACKS[id] ?? STOCKINETTE;
}

/**
 * Read a palette entry at partial alpha. Palettes are stored as plain
 * hex so a pack author can type them; every shadow, nap and glow in the
 * renderer is that same hex at some fraction, and none of them are worth
 * a second colour in the manifest.
 */
export function withAlpha(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const n = Number.parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export { NIGHT_MARKET, STOCKINETTE, TRACEWORK };
export type { PackManifest };
