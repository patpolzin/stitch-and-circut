import { TILE } from "../core/constants";
import type { MovementConfig } from "../core/config";
import type { Vec2 } from "../core/math";
import { emptyInput, type InputState } from "../input";
import { jumpApex } from "./navgraph";
import type { WorldView } from "./worldview";

/**
 * Local steering — the documented §10.4 fallback.
 *
 * "v1 may use local steering plus jump heuristics if the graph slips
 * schedule — document the fallback." This is that fallback, and the brain
 * also uses it as the last leg of every graph plan: A* picks the
 * waypoints, this walks between them. It knows nothing about tiles, only
 * about where it is and where it wants to be, which is why it degrades
 * gracefully when the plan turns out to be wrong.
 *
 * Inputs only. No sim state is read here and none could be — a WorldView
 * is a copy.
 */

/** Below this the agent stops shuffling and lets friction settle it. */
const ARRIVE_PX = 4;

export function steerToward(
  view: WorldView, target: Vec2, mc: MovementConfig, blockedForJump?: boolean,
): InputState {
  const inp = emptyInput(view.tick + 1);
  const self = view.self;
  const dx = target.x - self.pos.x;
  const dy = target.y - self.pos.y;

  inp.axisX = Math.abs(dx) > ARRIVE_PX ? Math.sign(dx) : 0;

  // Yarnbound supplies observed obstruction over several ticks. A single
  // stationary sample also describes starting a walk, not just hitting a wall.
  // Keep the original heuristic for callers using the legacy movement rules.
  const blocked = blockedForJump ??
    (self.grounded && inp.axisX !== 0 && Math.abs(self.vel.x) < mc.runMax * 0.08);
  // Only hop for something a jump could actually reach. Chasing a partner
  // two screens up by bouncing on the spot is how a companion looks broken.
  const aboveAndNear =
    dy < -TILE * 0.75 && -dy < jumpApex(mc) && Math.abs(dx) < TILE * 4;
  inp.jumpPressed = self.grounded && (blocked || aboveAndNear);
  // Variable height (Table 3.1): keep holding through the rise, or the
  // jump cut turns every hop into a stub.
  inp.jumpHeld = inp.jumpPressed || (!self.grounded && self.vel.y < 0);

  aimAt(inp, self.pos, target);
  return inp;
}

/**
 * Aim only, for the ticks where the brain wants the yarn pointed
 * somewhere other than where the feet are going.
 */
export function aimAt(inp: InputState, from: Vec2, target: Vec2): void {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  inp.aimX = dx / len;
  inp.aimY = dy / len;
}
