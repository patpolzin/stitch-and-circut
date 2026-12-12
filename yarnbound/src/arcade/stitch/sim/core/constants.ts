/**
 * The numbers the whole game is built on (M06.4).
 *
 * 16px tiles, a 60Hz simulation, and a 40×23-tile safe frame. Rope
 * stability comes from substeps inside the tick, not a faster tick.
 */
export const TILE = 16;
export const TICK_HZ = 60;
export const DT = 1 / TICK_HZ;
export const DT_MS = 1000 / TICK_HZ;
export const MAX_ROPE_POINTS = 24;
export const SAFE_W = 40;
export const SAFE_H = 23;

/** KnitBit collision box (M06.4: ~14×18). */
export const BODY_W = 14;
export const BODY_H = 18;
export const CROUCH_H = 12;

export const ticksFromMs = (ms: number): number =>
  Math.max(0, Math.round(ms / DT_MS));
