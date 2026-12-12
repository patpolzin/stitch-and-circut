import { emptyInput, type InputState } from "../../sim/input";
import { GamepadSource } from "./gamepad";
import { KeyboardSource, emptyRaw, type RawInput, type UiEdges } from "./keyboard";
import type { KeyMapping } from "./mapping";

/**
 * One place the cabinet asks "what did player N do on tick T".
 *
 * Two devices, two player slots, one struct out — the same InputState the
 * agent emits (§4.5). Everything device-shaped stops here: below this
 * line is keycodes and axis indices, above it is only the contract a
 * KnitBit consumes.
 *
 * `sample` consumes edges, so it must be called exactly once per player
 * per sim tick. Calling it twice for one tick eats the second caller's
 * jump.
 */

export type Device = "keyboard" | "gamepad";

export class InputHub {
  private readonly keys: KeyboardSource;
  private readonly pads = new GamepadSource();
  private device: Device = "keyboard";
  /** One human at the keyboard, so both key seats are theirs. */
  private solo = false;
  /** Client-space body centres, so a mouse aim knows what it is aiming from. */
  private readonly origins: [{ x: number; y: number }, { x: number; y: number }] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];

  constructor(mapping: KeyMapping) {
    this.keys = new KeyboardSource(mapping);
  }

  attach(target: Window): void {
    this.keys.attach(target);
  }

  detach(): void {
    this.keys.detach();
    this.pads.clear();
  }

  setMapping(m: KeyMapping): void {
    this.keys.setMapping(m);
  }

  /**
   * Hand the keyboard back to the DOM while a menu is up, so the overlay
   * is reachable by Tab and pressable by Space. Pause still gets through.
   */
  setSuspended(on: boolean): void {
    this.keys.setSuspended(on);
    if (on) this.pads.flush();
  }

  get lastDevice(): Device {
    return this.device;
  }

  /** Whether a pad has claimed this slot — the local-co-op HUD says so. */
  padSeated(player: 0 | 1): boolean {
    return this.pads.has(player);
  }

  /** Once per display frame, before any sample. */
  poll(nowMs: number): void {
    this.pads.poll(nowMs);
    if (this.pads.lastTouched > this.keys.lastTouched) this.device = "gamepad";
    else if (this.keys.lastTouched > 0) this.device = "keyboard";
  }

  /**
   * Where this player's body currently sits on screen, in client pixels.
   * Aim is a vector from the body to the cursor, so the cabinet has to
   * hand back the projection it just drew with.
   */
  setAimOrigin(player: 0 | 1, x: number, y: number): void {
    this.origins[player] = { x, y };
  }

  /**
   * Forget every held key and every pending edge. Pause and blur both
   * want this: an edge latched on the way into a menu would otherwise be
   * waiting for the first tick after the player comes back out.
   */
  reset(): void {
    this.keys.reset();
    this.pads.flush();
  }

  /**
   * Pause / agent radial / swap-at-loom, merged across both devices and
   * both players — any hand on any device may pause.
   */
  takeUi(): UiEdges {
    const k = this.keys.takeUi();
    const p = this.pads.takeUi();
    return { pause: k.pause || p.pause, radial: k.radial || p.radial, swap: k.swap || p.swap };
  }

  /**
   * Whether the second key seat is occupied by a person.
   *
   * Appendix A gives P1 "A/D or arrows", but the arrow cluster is also
   * the only place a second player can sit on one keyboard, so the two
   * cannot both be true at once. They can be true one at a time: with an
   * agent on the second body nobody is using the arrows, and the solo
   * player gets the whole of Table A.1 exactly as it is written.
   */
  setSolo(on: boolean): void {
    this.solo = on;
  }

  sample(tick: number, player: 0 | 1): InputState {
    const pad = this.pads.sample(player);
    let key = this.keys.sample(player);
    if (this.solo && player === 0) key = merge(key, this.keys.sample(1));
    const raw = pad ? merge(key, pad) : key;
    const inp = emptyInput(tick);
    inp.axisX = raw.axisX;
    inp.jumpPressed = raw.jumpPressed;
    inp.jumpHeld = raw.jumpHeld;
    inp.yarnPressed = raw.yarnPressed;
    inp.yarnHeld = raw.yarnHeld;
    inp.reel = raw.reel;
    inp.crouch = raw.crouch;
    inp.ping = raw.ping;
    if (raw.aimPoint) {
      // §3.2.2 — "last facing + optional mouse on desktop". A zero aim is
      // not a missing feature: the sim reads it as facing-biased-upward,
      // which is exactly the fallback the doc asks for, so there is no
      // need to invent a direction here.
      const o = this.origins[player];
      const dx = raw.aimPoint.x - o.x;
      const dy = raw.aimPoint.y - o.y;
      const len = Math.hypot(dx, dy);
      // A cursor sitting on top of the body has no opinion about aim.
      if (len > 8) {
        inp.aimX = dx / len;
        inp.aimY = dy / len;
      }
    }
    return inp;
  }
}

/**
 * A pad and a keyboard on one slot both count. Two people sharing one
 * seat is not a supported mode, but a player who keeps a hand on each is
 * common enough that dropping one of them would read as a dead key.
 */
function merge(a: RawInput, b: RawInput): RawInput {
  const out = emptyRaw();
  out.axisX = a.axisX !== 0 ? a.axisX : b.axisX;
  out.jumpPressed = a.jumpPressed || b.jumpPressed;
  out.jumpHeld = a.jumpHeld || b.jumpHeld;
  out.yarnPressed = a.yarnPressed || b.yarnPressed;
  out.yarnHeld = a.yarnHeld || b.yarnHeld;
  out.reel = a.reel !== 0 ? a.reel : b.reel;
  out.crouch = a.crouch || b.crouch;
  out.ping = a.ping || b.ping;
  out.aimPoint = a.aimPoint ?? b.aimPoint;
  return out;
}

export type { RawInput, UiEdges };
