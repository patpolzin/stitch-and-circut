import type { InputState } from "../sim/input";
import type { BodyId } from "../sim/types";

/**
 * M10.7's training hook — "Dump WorldView + human InputState when a
 * player records a ghost."
 *
 * Record-only in 1.0. Table 4.1 lists "Agent vs ghost" as a practice
 * mode, and nothing plays these back yet; what exists is the tape, in a
 * shape a future `decide(view) -> InputState` policy can be trained
 * against without anyone re-deriving the format.
 *
 * The buffer is capped and circular. A ten-minute run at 60Hz is 36,000
 * frames of two structs each, and a debug toggle that quietly eats a
 * player's memory is a debug toggle nobody leaves on.
 */

export interface GhostFrame {
  tick: number;
  inputs: Partial<Record<BodyId, InputState>>;
}

/**
 * The header. Inputs alone do not reproduce a run — replay needs the same
 * level, the same seed and the same feel numbers, or the tape drifts
 * apart from the world on the first pin.
 */
export interface GhostMeta {
  island: string;
  seed: string;
  preset: string;
  mode: string;
  recordedTicks: number;
  /** Ticks dropped off the front once the buffer wrapped. */
  dropped: number;
}

export interface GhostTape {
  version: 1;
  meta: GhostMeta;
  frames: GhostFrame[];
}

/** Ten minutes at 60Hz, which is longer than any island in 1.0. */
export const GHOST_CAPACITY = 36_000;

export class GhostRecorder {
  private readonly cap: number;
  private readonly ring: GhostFrame[];
  private head = 0;
  private count = 0;
  private dropped = 0;
  /** M09.6 — the tape only rolls behind the debug flag (F4). */
  private on = false;

  constructor(
    private readonly meta: Omit<GhostMeta, "recordedTicks" | "dropped">,
    capacity = GHOST_CAPACITY,
  ) {
    this.cap = Math.max(1, Math.floor(capacity));
    this.ring = new Array<GhostFrame>(this.cap);
  }

  get enabled(): boolean {
    return this.on;
  }

  get length(): number {
    return this.count;
  }

  setEnabled(on: boolean): void {
    this.on = on;
  }

  /** Toggle, returning the new state so F4 can report it in one line. */
  toggle(): boolean {
    this.on = !this.on;
    return this.on;
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
    this.dropped = 0;
  }

  /**
   * One frame. Inputs are copied, not referenced — the cabinet reuses its
   * input objects between ticks, and a tape of the same struct 36,000
   * times is not a tape.
   */
  record(tick: number, inputs: Partial<Record<BodyId, InputState>>): void {
    if (!this.on) return;
    const copy: Partial<Record<BodyId, InputState>> = {};
    if (inputs.stitch) copy.stitch = { ...inputs.stitch };
    if (inputs.circuit) copy.circuit = { ...inputs.circuit };
    if (this.count === this.cap) this.dropped++;
    this.ring[this.head] = { tick, inputs: copy };
    this.head = (this.head + 1) % this.cap;
    if (this.count < this.cap) this.count++;
  }

  /** The tape, oldest frame first. */
  frames(): GhostFrame[] {
    const out: GhostFrame[] = [];
    const start = (this.head - this.count + this.cap) % this.cap;
    for (let i = 0; i < this.count; i++) out.push(this.ring[(start + i) % this.cap]);
    return out;
  }

  exportJson(): string {
    const tape: GhostTape = {
      version: 1,
      meta: { ...this.meta, recordedTicks: this.count, dropped: this.dropped },
      frames: this.frames(),
    };
    return JSON.stringify(tape);
  }
}
