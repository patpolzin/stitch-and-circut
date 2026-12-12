import { BODY_H, BODY_W, CROUCH_H } from "../core/constants";
import type { AABB, Vec2 } from "../core/math";
import type { BodyId } from "../types";

export type LifeState =
  | "alive"
  | "doomed"      // falling toward death — the save window is open
  | "unraveling"  // dissolve animation, uncontrollable
  | "ghost";      // out of threads, spectating

export interface KnitBitState {
  id: BodyId;
  pos: Vec2;             // top-left of the collision box
  vel: Vec2;
  facing: -1 | 1;
  grounded: boolean;
  crouching: boolean;
  dropTicks: number;     // pushing through a one-way (counts down)
  wallDir: -1 | 0 | 1;   // touching a wall this side while airborne
  coyoteTicks: number;
  bufferTicks: number;
  jumpHeldTicks: number;
  latchCooldown: number;
  life: LifeState;
  doomTicks: number;     // save-window countdown while doomed
  unravelTicks: number;
  stompGrace: number;    // just bounced — brief invulnerability
  bounceTicks: number;   // authored spring / sling launch is not cut by released jump
  slingTicks?: number;   // remaining jump window after a deliberate airborne release
  flowTicks?:number;
  catchTicks?:number;
  scrambleTicks?:number;
  trick?:import("./flow").Trick;
  trickTicks?:number;
  wallGraceTicks?:number;
  lastWallDir?:-1|0|1;
  supportId?:string;
}

export function makeKnitBit(id: BodyId, spawn: Vec2): KnitBitState {
  return {
    id,
    pos: { x: spawn.x - BODY_W / 2, y: spawn.y - BODY_H / 2 },
    vel: { x: 0, y: 0 },
    facing: 1,
    grounded: false,
    crouching: false,
    dropTicks: 0,
    wallDir: 0,
    coyoteTicks: 0,
    bufferTicks: 0,
    jumpHeldTicks: 0,
    latchCooldown: 0,
    life: "alive",
    doomTicks: 0,
    unravelTicks: 0,
    stompGrace: 0,
    bounceTicks: 0,
    slingTicks: 0,
    flowTicks: 0, catchTicks: 0, scrambleTicks: 0,
    trick: undefined, trickTicks: 0,
  };
}

export function bodyBox(k: KnitBitState): AABB {
  return { x: k.pos.x, y: k.pos.y, w: BODY_W, h: BODY_H };
}

/** Crouch shrinks the hurtbox from the top; collision stays 14×18. */
export function hurtbox(k: KnitBitState): AABB {
  const h = k.crouching ? CROUCH_H : BODY_H;
  return { x: k.pos.x, y: k.pos.y + (BODY_H - h), w: BODY_W, h };
}

export function bodyCenter(k: KnitBitState): Vec2 {
  return { x: k.pos.x + BODY_W / 2, y: k.pos.y + BODY_H / 2 };
}
