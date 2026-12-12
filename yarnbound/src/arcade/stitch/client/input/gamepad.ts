import { PAD, REEL_DEADZONE, STICK_DEADZONE } from "./mapping";
import { emptyRaw, type RawInput, type UiEdges } from "./keyboard";

/**
 * Pads, polled once per display frame and latched exactly like the
 * keyboard.
 *
 * `navigator.getGamepads()` is a snapshot, not a stream: a button that
 * went down and back up between two polls left no trace at all. Nothing
 * can be done about that — the browser genuinely did not see it — but a
 * button that went down between two *sim ticks* inside one frame is a
 * case we can and do keep, by holding the press edge until a tick asks
 * for it.
 *
 * A pad claims a player slot on its first real input rather than on
 * connect, so a controller sitting charging on a desk never steals P1
 * from the keyboard.
 */

interface PadState {
  /** Buttons that were down at the previous poll, for edge detection. */
  prev: boolean[];
  latch: { jump: boolean; yarn: boolean; ping: boolean };
  ui: { pause: boolean; radial: boolean; swap: boolean };
  raw: RawInput;
}

const freshState = (): PadState => ({
  prev: [],
  latch: { jump: false, yarn: false, ping: false },
  ui: { pause: false, radial: false, swap: false },
  raw: emptyRaw(),
});

export class GamepadSource {
  /** Pad index seated in each player slot, or null while the slot is open. */
  private readonly seats: [number | null, number | null] = [null, null];
  private readonly states: [PadState, PadState] = [freshState(), freshState()];
  private touchedAt = 0;

  get lastTouched(): number {
    return this.touchedAt;
  }

  /** True once any pad has claimed a slot — the HUD prompt reads this. */
  get seated(): boolean {
    return this.seats[0] !== null || this.seats[1] !== null;
  }

  clear(): void {
    this.seats[0] = null;
    this.seats[1] = null;
    this.states[0] = freshState();
    this.states[1] = freshState();
  }

  /**
   * Drop pending edges but keep the seats. Pausing has to throw away the
   * jump a player pressed on their way into the menu, or it fires the
   * moment they come back out.
   */
  flush(): void {
    for (const st of this.states) {
      st.latch = { jump: false, yarn: false, ping: false };
      st.ui = { pause: false, radial: false, swap: false };
      st.raw = emptyRaw();
    }
  }

  /**
   * Read every connected pad once. Call this exactly once per display
   * frame, before any `sample`, so both sim ticks of a 30fps frame see
   * the same hardware snapshot.
   */
  poll(nowMs: number): void {
    const pads = readPads();
    if (!pads) return;

    // Drop seats whose pad went away, so unplugging and replugging works.
    for (const slot of [0, 1] as const) {
      const idx = this.seats[slot];
      if (idx !== null && !pads[idx]) {
        this.seats[slot] = null;
        this.states[slot] = freshState();
      }
    }

    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const slot = this.slotFor(pad);
      if (slot === null) continue;
      this.readInto(this.states[slot], pad, nowMs);
    }
  }

  /** This pad's seat, claiming an open one the first time it speaks. */
  private slotFor(pad: Gamepad): 0 | 1 | null {
    if (this.seats[0] === pad.index) return 0;
    if (this.seats[1] === pad.index) return 1;
    if (!isTalking(pad)) return null;
    const slot: 0 | 1 | null = this.seats[0] === null ? 0 : this.seats[1] === null ? 1 : null;
    if (slot === null) return null;
    this.seats[slot] = pad.index;
    this.states[slot] = freshState();
    return slot;
  }

  private readInto(st: PadState, pad: Gamepad, nowMs: number): void {
    const btn = (i: number): boolean => pad.buttons[i]?.pressed === true;
    const edge = (i: number): boolean => btn(i) && !st.prev[i];

    if (edge(PAD.jump)) st.latch.jump = true;
    if (edge(PAD.yarn)) st.latch.yarn = true;
    if (edge(PAD.ping)) st.latch.ping = true;
    if (edge(PAD.pause)) st.ui.pause = true;
    if (PAD.radial.some((i) => edge(i))) st.ui.radial = true;
    if (edge(PAD.swap)) st.ui.swap = true;

    const stickX = pad.axes[PAD.axisLeftX] ?? 0;
    const dpadX = (btn(PAD.dpadRight) ? 1 : 0) - (btn(PAD.dpadLeft) ? 1 : 0);
    const axisX = dpadX !== 0 ? dpadX : Math.abs(stickX) > STICK_DEADZONE ? Math.sign(stickX) : 0;
    const rightY = pad.axes[PAD.axisRightY] ?? 0;

    st.raw = {
      axisX,
      // Latches are folded in by `sample`; `raw` carries only the holds.
      jumpPressed: false,
      jumpHeld: btn(PAD.jump),
      yarnPressed: false,
      yarnHeld: btn(PAD.yarn),
      // Stick up is negative, and up shortens the strand.
      reel: rightY < -REEL_DEADZONE ? 1 : rightY > REEL_DEADZONE ? -1 : 0,
      crouch: btn(PAD.dpadDown),
      ping: false,
      // No analog aim: the right stick is the reel (Appendix A), so a pad
      // player gets §3.2.2's facing fallback, which is the same aim a
      // keyboard player without a mouse gets.
      aimPoint: null,
    };

    st.prev = pad.buttons.map((b) => b.pressed);
    if (axisX !== 0 || st.raw.jumpHeld || st.raw.yarnHeld || st.raw.reel !== 0) {
      this.touchedAt = nowMs;
    }
  }

  /** Whether a pad is seated in this slot at all. */
  has(player: 0 | 1): boolean {
    return this.seats[player] !== null;
  }

  /** Consume this slot's edges. Null when no pad has claimed the slot. */
  sample(player: 0 | 1): RawInput | null {
    if (this.seats[player] === null) return null;
    const st = this.states[player];
    const out: RawInput = { ...st.raw };
    if (st.latch.jump) {
      out.jumpPressed = true;
      out.jumpHeld = true;
      st.latch.jump = false;
    }
    if (st.latch.yarn) {
      out.yarnPressed = true;
      out.yarnHeld = true;
      st.latch.yarn = false;
    }
    if (st.latch.ping) {
      out.ping = true;
      st.latch.ping = false;
    }
    return out;
  }

  takeUi(): UiEdges {
    const out: UiEdges = { pause: false, radial: false, swap: false };
    for (const st of this.states) {
      if (st.ui.pause) out.pause = true;
      if (st.ui.radial) out.radial = true;
      if (st.ui.swap) out.swap = true;
      st.ui = { pause: false, radial: false, swap: false };
    }
    return out;
  }
}

/** Anything past a deadzone counts as "this pad is in the player's hands". */
function isTalking(pad: Gamepad): boolean {
  if (pad.buttons.some((b) => b.pressed)) return true;
  return pad.axes.some((a) => Math.abs(a) > STICK_DEADZONE);
}

/**
 * Older Safari spells it `webkitGetGamepads`, and a locked-down embed
 * may not expose the API at all. Neither is worth an exception into the
 * game loop.
 */
function readPads(): readonly (Gamepad | null)[] | null {
  try {
    const nav = navigator as Navigator & {
      webkitGetGamepads?: () => (Gamepad | null)[];
    };
    if (typeof nav.getGamepads === "function") return nav.getGamepads();
    if (typeof nav.webkitGetGamepads === "function") return nav.webkitGetGamepads();
  } catch {
    return null;
  }
  return null;
}
