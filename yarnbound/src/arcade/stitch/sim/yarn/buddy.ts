import { BODY_H, BODY_W, DT, TILE } from "../core/constants";
import type { MovementConfig } from "../core/config";
import { clamp, dist, type AABB, type Vec2 } from "../core/math";
import type { InputState } from "../input";
import { BODIES, other, type BodyId } from "../types";
import { bodyCenter, type KnitBitState } from "../actor/knitbit";
import { Tile, type Tilemap } from "../world/tiles";
import type { YarnStrand } from "./strand";

export const BUDDY_REACH = 192;
const CLOSE = 30;

/** An independent, shared safety line. It never occupies either grapple. */
export interface BuddyLine {
  connected: boolean;
  points: Vec2[];
  puller: BodyId | null;
  catcher: BodyId | null;
  restLen: number;
  tension: number;
}
export const makeBuddyLine = (): BuddyLine => ({ connected: false, points: [], puller: null, catcher: null, restLen: BUDDY_REACH, tension: 0 });

function clear(a: Vec2, b: Vec2, map: Tilemap): boolean {
  const n = Math.max(1, Math.ceil(dist(a, b) / 4));
  for (let i = 0; i <= n; i++) {
    const box = { x: a.x + (b.x - a.x) * i / n - BODY_W / 2,
      y: a.y + (b.y - a.y) * i / n - BODY_H / 2, w: BODY_W, h: BODY_H };
    if (map.touches(box, Tile.Solid) || map.touches(box, Tile.Water)) return false;
  }
  return true;
}

/** Lift around a ledge before hauling sideways; never pull through solid cloth. */
export function buddyPath(a: Vec2, b: Vec2, map: Tilemap): Vec2[] {
  if (dist(a, b) > BUDDY_REACH) return [];
  if (clear(a, b, map)) return [{ ...a }, { ...b }];
  for (const rise of [TILE, TILE * 2, TILE * 3]) {
    const y = Math.min(a.y, b.y) - rise;
    const left = { x: a.x, y }, right = { x: b.x, y };
    if (clear(a, left, map) && clear(left, right, map) && clear(right, b, map)) {
      const path = [{ ...a }, left, right, { ...b }];
      if (pathLength(path) <= BUDDY_REACH) return path;
    }
  }
  return [];
}
function pathLength(points: Vec2[]): number {
  return points.reduce((sum, p, i) => sum + (i ? dist(points[i - 1], p) : 0), 0);
}
export function sceneryLatch(strand: YarnStrand): boolean {
  return strand.phase === "latched" && strand.attach.kind !== "body";
}

/** A descent below safe footing, not the rising half of an ordinary jump. */
export function needsBuddyCatch(k: KnitBitState, support: KnitBitState, strand: YarnStrand, map: Tilemap): boolean {
  if (sceneryLatch(strand)) return false;
  if (k.life === "doomed") return true;
  if (k.life !== "alive" || k.grounded || k.vel.y <= 50) return false;
  const feet = k.pos.y + BODY_H, cx = Math.floor(bodyCenter(k).x / TILE);
  const supports = (t: Tile) => t === Tile.Solid || t === Tile.BeltL || t === Tile.BeltR || t === Tile.OneWay || t===Tile.SlopeUp || t===Tile.SlopeDown;
  if(map.platforms.some(p=>cx*TILE+TILE>p.x&&cx*TILE<p.x+p.w&&p.y>=feet&&p.y<feet+TILE*4))return false;
  let hazardRow = -1;
  for (let cy = Math.floor(feet / TILE); cy < map.rows; cy++) {
    const tile = map.at(cx, cy);
    if (supports(tile)) return false; // an ordinary descent has a floor to land on
    if (tile === Tile.Needle || tile === Tile.Water) { hazardRow = cy; break; }
  }
  if (hazardRow < 0) return k.pos.y > support.pos.y + TILE * 3;
  let lip = -Infinity;
  for (let cy = Math.max(0, hazardRow - 6); cy <= hazardRow; cy++) {
    for (const offset of [-4, -3, -2, -1, 1, 2, 3, 4]) {
      if (supports(map.at(cx + offset, cy)) && !supports(map.at(cx + offset, cy - 1))) lip = Math.max(lip, cy * TILE);
    }
  }
  return feet > (Number.isFinite(lip) ? lip + 12 : support.pos.y + BODY_H + 24);
}

/** Returns the rescued body only on the first tick of an automatic catch. */
export function stepBuddyLine(line: BuddyLine, bodies: Record<BodyId, KnitBitState>,
  strands: Record<BodyId, YarnStrand>, inputs: Record<BodyId, InputState>,
  present: BodyId[], map: Tilemap, mc: MovementConfig, catchZone?: AABB): BodyId | null {
  const alive = (id: BodyId) => present.includes(id) && (bodies[id].life === "alive" || bodies[id].life === "doomed");
  const oldPuller = line.puller;
  line.points = alive("stitch") && alive("circuit")
    ? buddyPath(bodyCenter(bodies.stitch), bodyCenter(bodies.circuit), map) : [];
  line.connected = line.points.length > 1;
  line.tension = 0; line.puller = null;
  if (!line.connected) { line.catcher = null; line.restLen = BUDDY_REACH; return null; }
  // A shallow practice dip has a real floor. Show the rescue only on a
  // committed descent below its lip, never while jumping or hanging.
  // One upward tug leaves the player's horizontal steering untouched.
  if (catchZone) for (const id of BODIES) {
    const targetId = other(id), target = bodies[targetId], support = bodies[id];
    const x = bodyCenter(target).x, depth = target.pos.y + BODY_H - catchZone.y;
    if (x < catchZone.x || x >= catchZone.x + catchZone.w || depth < 0 || depth >= catchZone.h) continue;
    if (line.catcher === id && target.vel.y < 0) line.catcher = null;
    if (!line.catcher && support.life === "alive" && (support.grounded || sceneryLatch(strands[id])) &&
        support.pos.y + BODY_H <= catchZone.y + 1 && target.life === "alive" && !target.grounded &&
        !sceneryLatch(strands[targetId]) && target.vel.y > 50 && depth >= TILE * .75 && inputs[targetId].axisX) {
      line.catcher = line.puller = id;
      line.tension = 1;
      line.restLen = pathLength(line.points);
      target.vel.y = -mc.jumpVel * .8;
      target.bounceTicks = 20;
      return targetId;
    }
  }
  let caught: BodyId | null = null;
  if (line.catcher) {
    const target = other(line.catcher);
    // A short straight-line distance can still span a solid bank. Keep
    // winching around the corner until the body fits through a direct
    // path. Upward velocity on its own is not evidence of safe footing.
    if (bodies[line.catcher].life !== "alive" || bodies[target].grounded || sceneryLatch(strands[target]) ||
      (line.points.length === 2 && dist(bodyCenter(bodies[target]), bodyCenter(bodies[line.catcher])) < 48 &&
       !needsBuddyCatch(bodies[target], bodies[line.catcher], strands[target], map))) line.catcher = null;
  }
  if (!line.catcher) for (const id of BODIES) {
    const target = other(id);
    if (bodies[id].life === "alive" && (bodies[id].grounded || sceneryLatch(strands[id])) &&
      needsBuddyCatch(bodies[target], bodies[id], strands[target], map)) {
      line.catcher = id; caught = target; break;
    }
  }
  // Simultaneous opposing pulls cancel, so local co-op never doubles the force.
  const requests = BODIES.filter(id => inputs[id].pullHeld && bodies[id].life === "alive");
  line.puller = requests.length === 1 ? requests[0] : line.catcher;
  if (!line.puller) { line.restLen = BUDDY_REACH; return caught; }
  const source = bodies[line.puller], targetId = other(line.puller), target = bodies[targetId];
  const length = pathLength(line.points);
  if (oldPuller !== line.puller) line.restLen = Math.max(CLOSE, length);
  // The request remains visible to the agent, which can release its own ring.
  // Local co-op retains that player's choice; two anchors never fight in physics.
  if (sceneryLatch(strands[targetId])) { line.tension = .2; return caught; }
  line.restLen = Math.max(CLOSE, line.restLen - mc.reelRate * 1.6 * DT);
  const excess = Math.max(0, length - line.restLen);
  line.tension = clamp(excess / 12 + .25, 0, 1);
  if (excess < .01) return caught;
  const at = bodyCenter(target);
  const next = targetId === "stitch" ? line.points[1] : line.points[line.points.length - 2];
  const d = dist(at, next) || 1;
  const nx = (next.x - at.x) / d, ny = (next.y - at.y) / d;
  const correction = Math.min(excess, mc.reelRate * DT + 3, d);
  target.pos.x += nx * correction; target.pos.y += ny * correction;
  // The rescuer's footing and earned swing momentum are never the cost of a catch.
  const separating = (source.vel.x - target.vel.x) * nx + (source.vel.y - target.vel.y) * ny;
  if (separating > 0) {
    target.vel.x += nx * Math.min(separating, 80);
    target.vel.y += ny * Math.min(separating, 80);
  }
  if (ny < -.2) {
    target.grounded = false;
    target.vel.y = Math.min(target.vel.y, -mc.reelRate * .8);
    target.bounceTicks = Math.max(target.bounceTicks, 3);
  }
  return caught;
}
