import { TILE } from "./constants";

/**
 * Every locomotion number lives here, never in a script constant
 * (§3.1.2). Ship three presets; playtesters argue about numbers, they
 * should not require a rebuild.
 *
 * Units: px, px/s, px/s², ms. The sim converts ms to ticks on entry.
 */
export interface MovementConfig {
  wallGraceMs?:number;
  groundSnapPx?:number;
  apexControlMult?:number;
  runAccelGround: number;
  runAccelAir: number;
  runMax: number;
  groundFriction: number;
  jumpVel: number;
  /** Multiplier applied to upward velocity when jump is released early. */
  jumpCutMult: number;
  gravity: number;
  /** Falling is faster than rising — the modern-Mario asymmetry. */
  fallGravityMult: number;
  maxFall: number;
  coyoteMs: number;
  bufferMs: number;
  stompBounceVel: number;
  wallSlideMaxFall: number;
  wallJumpVel: { x: number; y: number };
  yarnMaxLenTiles: number;
  yarnFlySpeed: number;
  reelRate: number;
  latchCooldownMs: number;
  tetherPullCap: number;
  fabricLatchLifeMs: number;
  saveWindowMs: number;
}

/** apex = jumpVel² / (2·gravity); Classic tunes for ~4.5 tiles. */
const jumpFor = (gravity: number, apexTiles: number) =>
  Math.sqrt(2 * gravity * apexTiles * TILE);

export const CLASSIC: MovementConfig = {
  runAccelGround: 1100,
  runAccelAir: 560,
  runMax: 160,
  groundFriction: 1400,
  gravity: 1500,
  jumpVel: jumpFor(1500, 4.6),
  jumpCutMult: 0.4,
  fallGravityMult: 1.6,
  maxFall: 430,
  coyoteMs: 80,
  bufferMs: 100,
  stompBounceVel: 320,
  wallSlideMaxFall: 110,
  wallJumpVel: { x: 190, y: jumpFor(1500, 3.6) },
  yarnMaxLenTiles: 9,
  yarnFlySpeed: 640,
  reelRate: 130,
  latchCooldownMs: 350,
  tetherPullCap: 5.5,
  fabricLatchLifeMs: 2600,
  saveWindowMs: 620,
};

export const SOFT: MovementConfig = {
  ...CLASSIC,
  gravity: 1150,
  jumpVel: jumpFor(1150, 4.9),
  fallGravityMult: 1.35,
  maxFall: 360,
  runMax: 148,
  coyoteMs: 120,
  bufferMs: 140,
  saveWindowMs: 800,
};

export const NEEDLE: MovementConfig = {
  ...CLASSIC,
  gravity: 1750,
  jumpVel: jumpFor(1750, 4.2),
  fallGravityMult: 1.75,
  runMax: 176,
  runAccelGround: 1500,
  coyoteMs: 50,
  bufferMs: 70,
  saveWindowMs: 450,
};

export const PRESETS: Record<string, MovementConfig> = {
  classic: CLASSIC,
  soft: SOFT,
  needle: NEEDLE,
};

/** Table 5.2 + §5.4 — the player-facing dials, also agent context. */
export interface Sliders {
  coyoteMs: number;
  bufferMs: number;
  yarnLenMult: number;
  autoLatchRadiusPx: number;
  saveAggression: "low" | "medium" | "high";
  cameraLeash: "tight" | "medium" | "wide";
  screenShake: "off" | "low" | "full";
  holdToLatch: boolean;
  colorblind: boolean;
  reduceFlashing: boolean;
  agentSaveOnly: boolean;
  wallJump: boolean;
  agentMode: "follow" | "lead" | "hold" | "save" | "mimic";
}

export const DEFAULT_SLIDERS: Sliders = {
  coyoteMs: 80,
  bufferMs: 100,
  yarnLenMult: 1,
  autoLatchRadiusPx: 8,
  saveAggression: "medium",
  cameraLeash: "medium",
  screenShake: "low",
  holdToLatch: false,
  colorblind: false,
  reduceFlashing: false,
  agentSaveOnly: false,
  wallJump: false,
  agentMode: "follow",
}

/** Sliders override the preset where they overlap. */
export function applySliders(mc: MovementConfig, s: Sliders): MovementConfig {
  return {
    ...mc,
    coyoteMs: s.coyoteMs,
    bufferMs: s.bufferMs,
    yarnMaxLenTiles: mc.yarnMaxLenTiles * s.yarnLenMult,
  };
}
