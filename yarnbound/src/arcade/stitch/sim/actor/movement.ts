import { FLOW, trick } from "./flow";
import { DT, ticksFromMs } from "../core/constants";
import type { MovementConfig } from "../core/config";
import { clamp } from "../core/math";
import type { SimEvent } from "../core/events";
import type { InputState } from "../input";
import { Tile, type Tilemap } from "../world/tiles";
import { bodyBox, type KnitBitState } from "./knitbit";

/** Belts push grounded feet sideways (Table 6.1 "moving loom-belt"). */
const BELT_SPEED = 46;

/**
 * One tick of Mario-dialect locomotion (M03.1). Pure: reads input and
 * config, mutates only the body it is given, reports what happened.
 *
 * Yarn forces are applied elsewhere (the strand constraint runs after
 * movement); `externalVel` carries anything the rope did last tick.
 */
export function stepMovement(
  k: KnitBitState,
  input: InputState,
  mc: MovementConfig,
  map: Tilemap,
  opts: { swinging: boolean; wallJump: boolean; preserveMomentum?: boolean; supportVelocity?:{x:number;y:number}; wind?:number },
): SimEvent[] {
  const events: SimEvent[] = [];
  if (k.life !== "alive") return events;

  const coyote = ticksFromMs(mc.coyoteMs);
  const buffer = ticksFromMs(mc.bufferMs);

  // ── intent ──
  k.crouching = k.grounded && input.crouch;
  const feet = { ...bodyBox(k), y: k.pos.y + 17, h: 3 };
  const onOneWay = (map.touches(feet, Tile.OneWay)||!!map.platformUnder(bodyBox(k))) && !map.touches(feet, Tile.Solid);
  const dropping = input.crouch && input.jumpPressed && k.grounded && (!opts.preserveMomentum || onOneWay);
  const launchBelt = k.grounded ? (map.touches(feet, Tile.BeltR) ? BELT_SPEED : map.touches(feet, Tile.BeltL) ? -BELT_SPEED : 0) : 0;
  if (dropping) {
    // Down+jump means through, not up: the drop persists long enough to
    // clear the platform and eats the buffered jump so it cannot refire.
    k.dropTicks = 6;
    k.bufferTicks = 0;
  } else if (k.dropTicks > 0) {
    k.dropTicks--;
  }
  if (input.axisX !== 0) k.facing = input.axisX > 0 ? 1 : -1;

  // ── horizontal ──
  const accel = k.grounded ? mc.runAccelGround : mc.runAccelAir*(Math.abs(k.vel.y)<90?(mc.apexControlMult??1):1);
  const target = k.crouching ? 0 : input.axisX * mc.runMax;
  if(k.trickTicks)k.trickTicks--;
  if(k.scrambleTicks)k.scrambleTicks--;
  if(k.flowTicks){
    if(k.crouching || input.axisX*k.vel.x<=0 || Math.abs(k.vel.x)<=mc.runMax)k.flowTicks=0;
    else if(k.grounded){
      // A landing is a brief opportunity to chain another jump. Only
      // continuing to run preserves the speed. Reversal brakes normally.
      k.flowTicks--;
      k.vel.x=Math.sign(k.vel.x)*Math.max(mc.runMax,Math.abs(k.vel.x)-FLOW.carryDecay);
    }
  }
  const coast = opts.preserveMomentum && !k.grounded && Math.abs(k.vel.x) > mc.runMax &&
    (input.axisX === 0 || Math.sign(input.axisX) === Math.sign(k.vel.x));
  if (opts.swinging || coast || k.flowTicks) {
    // A pendulum is allowed to be faster than legs — that is the entire
    // point of the strand. Steering on the arc nudges, it never brakes:
    // above run speed the stick has no authority, so momentum earned by
    // swinging survives to the release (Table 3.2 "cut and run").
    if (input.axisX !== 0 && Math.abs(k.vel.x) < mc.runMax) {
      k.vel.x += Math.sign(input.axisX) * mc.runAccelAir * 0.6 * DT;
    }
  } else if (input.axisX !== 0 && !k.crouching) {
    if (k.vel.x < target) k.vel.x = Math.min(target, k.vel.x + accel * DT);
    else if (k.vel.x > target) k.vel.x = Math.max(target, k.vel.x - accel * DT);
  } else if (k.grounded) {
    const f = mc.groundFriction * DT;
    if (Math.abs(k.vel.x) <= f) k.vel.x = 0;
    else k.vel.x -= Math.sign(k.vel.x) * f;
  }

  // ── jump bookkeeping ──
  // Refill on the ground; the airborne decrement happens AFTER the jump
  // check below, so "80ms of coyote" really is ~5 usable ticks and not 4.
  if (k.grounded) k.coyoteTicks = coyote;
  k.bufferTicks = dropping ? 0 : input.jumpPressed ? buffer : Math.max(0, k.bufferTicks - 1);

  const wantsJump = k.bufferTicks > 0;
  if(opts.preserveMomentum){
    if(k.grounded){k.wallGraceTicks=0;k.lastWallDir=0;}
    else if(k.wallDir){k.wallGraceTicks=ticksFromMs(mc.wallGraceMs??0);k.lastWallDir=k.wallDir;}
    else k.wallGraceTicks=Math.max(0,(k.wallGraceTicks??0)-1);
  }
  const wall=k.wallDir||(input.jumpPressed&&opts.preserveMomentum&&(k.wallGraceTicks??0)>0?k.lastWallDir??0:0);
  if (wantsJump && k.dropTicks === 0) {
    if (k.coyoteTicks > 0) {
      k.vel.y = -mc.jumpVel;
      k.coyoteTicks = 0;
      k.bufferTicks = 0;
      k.grounded = false;
      if (opts.preserveMomentum) { k.vel.x += launchBelt+(opts.supportVelocity?.x??0);k.vel.y+=Math.min(0,opts.supportVelocity?.y??0); }
      k.supportId=undefined;
      events.push({ type: "jumped", body: k.id });
    } else if (opts.wallJump && wall !== 0 && !(input.axisX===wall&&k.scrambleTicks)) {
      const scramble=opts.preserveMomentum&&k.wallDir===wall&&input.axisX===wall&&!opts.swinging;
      k.vel.y = -mc.wallJumpVel.y;
      if(scramble){
        // Press into cloth to climb it. Release the direction or turn
        // away to use the familiar kick away from the wall.
        k.vel.x=0;
        k.scrambleTicks=FLOW.scrambleTicks;
        trick(k,"scramble",events);
      }else{
        k.vel.x = -wall * mc.wallJumpVel.x;
        k.facing = wall === 1 ? -1 : 1;
      }
      k.wallGraceTicks=0;k.lastWallDir=0;
      k.bufferTicks = 0;
      events.push({ type: "jumped", body: k.id });
    }
  }
  if (!k.grounded) k.coyoteTicks = Math.max(0, k.coyoteTicks - 1);
  // Variable height: cut the rise when the button lets go.
  if (k.bounceTicks > 0) k.bounceTicks--;
  if (!input.jumpHeld && k.vel.y < 0 && k.bounceTicks <= 0) k.vel.y = opts.preserveMomentum ? Math.max(k.vel.y, -mc.jumpVel * .75) : k.vel.y * mc.jumpCutMult;

  // ── gravity ──
  if (!opts.swinging || k.grounded) {
    const g = k.vel.y < 0 ? mc.gravity : mc.gravity * mc.fallGravityMult;
    k.vel.y = Math.min(mc.maxFall, k.vel.y + g * DT);
    // Wall slide: pressing into a wall while falling slows the drop.
    if (!k.grounded && k.wallDir !== 0 && input.axisX === k.wallDir && k.vel.y > 0) {
      k.vel.y = Math.min(k.vel.y, mc.wallSlideMaxFall);
    }
  } else {
    // Swinging on a strand: gravity still applies, but softer damping on
    // the constraint side keeps the pendulum alive; no wall slide.
    k.vel.y = Math.min(mc.maxFall * 1.15, k.vel.y + mc.gravity * DT);
  }

  // ── move against the grid ──
  const box = bodyBox(k);
  if(opts.wind)k.vel.x=clamp(k.vel.x+opts.wind*DT,-mc.runMax*1.8,mc.runMax*1.8);
  const belt =
    k.grounded && map.touches({ ...box, y: box.y + 2 }, Tile.BeltL)
      ? -BELT_SPEED
      : k.grounded && map.touches({ ...box, y: box.y + 2 }, Tile.BeltR)
        ? BELT_SPEED
        : 0;
  const wasAirborne = !k.grounded;
  const prevBottom = box.y + box.h;
  let res = map.move(box, (k.vel.x + belt) * DT, k.vel.y * DT, {
    drop: k.dropTicks > 0,
    prevBottom,
    groundSnap:map.hasSlopes&&opts.preserveMomentum&&k.grounded&&k.vel.y>=0&&k.dropTicks===0?mc.groundSnapPx??0:0,
  });
  // A grazing helmet corner may slide at most 3 px out of the way. A centered
  // ceiling hit still stops the jump; neither the start nor end may enter cloth.
  if (opts.preserveMomentum && res.hitY && k.vel.y < 0 && !res.hitX) {
    const direction = k.vel.x < 0 ? -1 : 1;
    correction: for (let n = 1; n <= 3; n++) for (const side of [direction, -direction]) {
      const shifted = { ...box, x: box.x + n * side };
      if (map.touches(shifted, Tile.Solid)) continue;
      const attempt = map.move(shifted, k.vel.x * DT, k.vel.y * DT, { drop: false, prevBottom });
      if (!attempt.hitY && !attempt.hitX && !map.touches({ ...box, x: attempt.x, y: attempt.y }, Tile.Solid)) {
        res = attempt; break correction;
      }
    }
  }
  k.pos.x = res.x;
  k.pos.y = res.y;
  if (res.hitX) k.vel.x = 0;
  if (res.hitY) {
    if (k.vel.y > 0 && wasAirborne) {
      if(k.flowTicks && input.axisX*k.vel.x>mc.runMax)trick(k,"carry",events);
      events.push({ type: "landed", body: k.id, impact: clamp(k.vel.y / mc.maxFall, 0, 1) });
    }
    k.vel.y = 0;
  }
  k.grounded = res.grounded && k.vel.y >= 0;
  if(opts.preserveMomentum){
    k.supportId=k.grounded&&k.dropTicks===0?map.platformUnder(bodyBox(k))?.id:undefined;
    if(!k.grounded&&!events.some(e=>e.type==="jumped")&&opts.supportVelocity){k.vel.x+=opts.supportVelocity.x;k.vel.y+=opts.supportVelocity.y;}
  }
  k.wallDir = !k.grounded && res.hitX ? res.wallDir : 0;
  if (k.stompGrace > 0) k.stompGrace--;
  if (k.latchCooldown > 0) k.latchCooldown--;

  return events;
}
