/**
 * The one input contract (M08.6). The agent emits exactly this — a human
 * hand and the companion brain are indistinguishable to a KnitBit, which
 * is the whole §4.5 promise. Tick-stamped so online play can arrive
 * later without touching the struct.
 */
export interface InputState {
  /** Yarnbound: restart both friends at the active loom; counts as a retry. */
  retryPressed?: boolean;
  tick: number;
  axisX: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  yarnPressed: boolean;
  yarnHeld: boolean;
  /** Contextual two-player gesture. Canceled pointers never release a charge. */
  teamHeld?: boolean;
  teamReleased?: boolean;
  /** Yarnbound's independent companion winch; does not consume a grapple. */
  pullHeld?: boolean;
  reel: -1 | 0 | 1;
  crouch: boolean;
  ping: boolean;
  /** Aim direction, unit-ish; defaults to last facing when zero. */
  aimX: number;
  aimY: number;
}

export function emptyInput(tick: number): InputState {
  return {
    tick,
    axisX: 0,
    jumpPressed: false,
    jumpHeld: false,
    yarnPressed: false,
    yarnHeld: false,
    reel: 0,
    crouch: false,
    ping: false,
    aimX: 0,
    aimY: 0,
  };
}
