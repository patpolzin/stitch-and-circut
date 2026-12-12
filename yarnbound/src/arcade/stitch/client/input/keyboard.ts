import { ACTIONS, actionFor, type Action, type KeyMapping } from "./mapping";

/**
 * The keyboard, read as edges rather than as a state you poll.
 *
 * A `keydown` sets a latch. The next sim tick consumes it and clears it.
 * That indirection is the whole file: at 30fps a display frame owes two
 * sim ticks, and a player who taps jump between two frames has pressed a
 * key that a poll-the-current-state reader would never see. §11.4 asks
 * for the save window to behave the same at 30 and 60 fps, and a dropped
 * jump tap is the loudest way to fail that.
 *
 * Releases need no latch — the sim reads them as `held` going false, and
 * a held flag that survived one tick is exactly what variable jump
 * height wants.
 */

export interface RawInput {
  axisX: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  yarnPressed: boolean;
  yarnHeld: boolean;
  reel: -1 | 0 | 1;
  crouch: boolean;
  ping: boolean;
  /** Client-space point to aim at, or null to fall back to facing. */
  aimPoint: { x: number; y: number } | null;
}

/** The three edges the cabinet owns rather than the sim. */
export interface UiEdges {
  pause: boolean;
  radial: boolean;
  swap: boolean;
}

export function emptyRaw(): RawInput {
  return {
    axisX: 0,
    jumpPressed: false,
    jumpHeld: false,
    yarnPressed: false,
    yarnHeld: false,
    reel: 0,
    crouch: false,
    ping: false,
    aimPoint: null,
  };
}

/** Actions the cabinet consumes; they never reach an InputState. */
const UI_ACTIONS: readonly Action[] = ["pause", "radial", "swap"];

export class KeyboardSource {
  private map: KeyMapping;
  private target: Window | null = null;
  private readonly held = new Set<string>();
  /** Per player, actions whose press edge is still owed to a sim tick. */
  private readonly latch: [Set<Action>, Set<Action>] = [new Set(), new Set()];
  private readonly ui: Set<Action> = new Set();
  private mouse: { x: number; y: number } | null = null;
  private mouseHeld = false;
  private touchedAt = 0;
  /** While a menu is up the keyboard belongs to the menu, not the game. */
  private suspended = false;

  constructor(map: KeyMapping) {
    this.map = map;
  }

  /**
   * Hand the keyboard to the DOM while an overlay owns the screen.
   *
   * The game binds Tab, Space and Enter, and it cancels their defaults so
   * that swinging on a strand does not also scroll the page or move
   * focus. Every one of those is exactly the key a pause menu needs: Tab
   * to reach a control, Space or Enter to press it. Left capturing, the
   * menu that §5.4 asks to be remappable and reachable is mouse-only, and
   * the radial quietly toggles behind it. Pause is the one action that
   * still belongs to the game, or Esc could not close what it opened.
   */
  setSuspended(on: boolean): void {
    if (this.suspended === on) return;
    this.suspended = on;
    // A key held when the menu opened will send its keyup to the menu, so
    // the game must not still believe it is down when play resumes.
    this.held.clear();
    this.latch[0].clear();
    this.latch[1].clear();
    this.mouseHeld = false;
  }

  setMapping(m: KeyMapping): void {
    this.map = m;
    // Bindings changed under a held finger: the old code would never
    // arrive at a keyup for its new action.
    this.held.clear();
  }

  /** Ticks since anything was typed, so the hub can pick a device. */
  get lastTouched(): number {
    return this.touchedAt;
  }

  attach(target: Window): void {
    if (this.target) this.detach();
    this.target = target;
    target.addEventListener("keydown", this.onKeyDown);
    target.addEventListener("keyup", this.onKeyUp);
    target.addEventListener("blur", this.onBlur);
    target.addEventListener("mousemove", this.onMouseMove);
    target.addEventListener("mousedown", this.onMouseDown);
    target.addEventListener("mouseup", this.onMouseUp);
    target.document.addEventListener("mouseleave", this.onMouseLeave);
  }

  detach(): void {
    const t = this.target;
    if (!t) return;
    t.removeEventListener("keydown", this.onKeyDown);
    t.removeEventListener("keyup", this.onKeyUp);
    t.removeEventListener("blur", this.onBlur);
    t.removeEventListener("mousemove", this.onMouseMove);
    t.removeEventListener("mousedown", this.onMouseDown);
    t.removeEventListener("mouseup", this.onMouseUp);
    t.document.removeEventListener("mouseleave", this.onMouseLeave);
    this.target = null;
    this.reset();
  }

  /** Drop every held key. Used on blur, on pause, and on detach. */
  reset(): void {
    this.held.clear();
    this.latch[0].clear();
    this.latch[1].clear();
    this.ui.clear();
    this.mouseHeld = false;
  }

  private slot(player: 0 | 1) {
    return player === 0 ? this.map.p1 : this.map.p2;
  }

  private down(player: 0 | 1, action: Action): boolean {
    return this.slot(player)[action].some((c) => this.held.has(c));
  }

  /** Consume the frame's edges and current holds for one player. */
  sample(player: 0 | 1): RawInput {
    if (this.suspended) return emptyRaw();
    const latch = this.latch[player];
    const jumpPressed = latch.delete("jump");
    const yarnPressed = latch.delete("yarn");
    const ping = latch.delete("ping");
    const left = this.down(player, "left");
    const right = this.down(player, "right");
    const mouseYarn = player === 0 && this.mouseHeld;
    return {
      axisX: (right ? 1 : 0) - (left ? 1 : 0),
      jumpPressed,
      // A tap shorter than one tick still gets one tick of hold, so the
      // shortest possible hop is a real hop rather than a rounding error.
      jumpHeld: this.down(player, "jump") || jumpPressed,
      yarnPressed,
      yarnHeld: this.down(player, "yarn") || mouseYarn || yarnPressed,
      reel: this.down(player, "reelIn") ? 1 : this.down(player, "reelOut") ? -1 : 0,
      crouch: this.down(player, "crouch"),
      ping,
      aimPoint: player === 0 && this.mouse ? { ...this.mouse } : null,
    };
  }

  /** Pause / radial / swap, consumed once each however long the key is held. */
  takeUi(): UiEdges {
    const out = {
      pause: this.ui.delete("pause"),
      radial: this.ui.delete("radial"),
      swap: this.ui.delete("swap"),
    };
    return out;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    // Browser chords keep working; only bare keys belong to the game.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    let bound = false;
    for (const player of [0, 1] as const) {
      const action = actionFor(this.slot(player), e.code);
      if (!action) continue;
      // Suspended, only pause is still the game's key; the rest fall
      // through to the menu that is currently on top of the canvas.
      if (this.suspended && action !== "pause") continue;
      bound = true;
      if (UI_ACTIONS.includes(action)) {
        if (!e.repeat) this.ui.add(action);
      } else if (!e.repeat) {
        this.latch[player].add(action);
      }
    }
    if (!bound) return;
    if (!this.suspended) this.held.add(e.code);
    this.touchedAt = e.timeStamp;
    // Space scrolls, Tab moves focus, Slash opens quick-find. None of
    // those are things a player asked for mid-swing.
    e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private onBlur = (): void => {
    // A key held when focus left never sends its keyup. Without this the
    // KnitBit walks into a needle pit while the player reads their email.
    this.reset();
  };

  private onMouseMove = (e: MouseEvent): void => {
    this.mouse = { x: e.clientX, y: e.clientY };
  };

  private onMouseLeave = (): void => {
    // Off the window, aim goes back to facing (§3.2.2's fallback).
    this.mouse = null;
  };

  private onMouseDown = (e: MouseEvent): void => {
    // Appendix A binds yarn to LMB as well as J, but only over the game
    // surface — a click on a HUD button is a click on a HUD button.
    if (e.button !== 0 || this.suspended) return;
    const el = e.target as Element | null;
    if (!el || !el.closest?.("[data-stitch-canvas]")) return;
    this.mouse = { x: e.clientX, y: e.clientY };
    this.latch[0].add("yarn");
    this.mouseHeld = true;
    this.touchedAt = e.timeStamp;
  };

  private onMouseUp = (): void => {
    this.mouseHeld = false;
  };
}

/** Every action, for the remap screen's row order. */
export { ACTIONS };
