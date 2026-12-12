import type { LevelDef } from "../sim/world/level";
import { BOX } from "./box";
import { HUB } from "./hub";
import { ISLAND0 } from "./island0";
import { ISLAND1 } from "./island1";

/**
 * The catalog. Islands are data, so the cabinet, the tests and any future
 * level browser all read the same table (§8.5's IslandDef, flattened into
 * the LevelDef we actually parse).
 */
export const LEVELS: Record<string, LevelDef> = {
  island0: ISLAND0,
  island1: ISLAND1,
  hub: HUB,
  box: BOX,
};

/** The play order the hub's loom-doors follow. `box` is a gym, not a stop. */
export const ISLAND_ORDER: readonly string[] = ["island0", "island1"];

/**
 * Resolve a level by id, falling back to the hub — a bad save slot or a
 * stale deep link should drop the player somewhere warm, not crash.
 */
export function levelById(id: string): LevelDef {
  return LEVELS[id] ?? HUB;
}

export { BOX, HUB, ISLAND0, ISLAND1 };
