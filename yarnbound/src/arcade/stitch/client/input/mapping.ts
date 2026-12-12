/**
 * Appendix A's default map, plus the shape a remap saves into.
 *
 * Everything here is `KeyboardEvent.code`, never `.key`. A French player
 * on AZERTY presses the key where W lives and gets a jump, because the
 * game is asking about a physical position, not about a letter. That is
 * also why the remap UI has to print labels from a table instead of from
 * the code string: "KeyW" is not what is written on their keycap either.
 */

export type Action =
  | "left"
  | "right"
  | "jump"
  | "crouch"
  | "yarn"
  | "reelIn"
  | "reelOut"
  | "ping"
  | "radial"
  | "swap"
  | "pause";

/** Remap order. Pause sits last because it is the one nobody rebinds. */
export const ACTIONS: readonly Action[] = [
  "left",
  "right",
  "jump",
  "crouch",
  "yarn",
  "reelIn",
  "reelOut",
  "ping",
  "radial",
  "swap",
  "pause",
];

export const ACTION_LABELS: Record<Action, string> = {
  left: "Move left",
  right: "Move right",
  jump: "Jump",
  crouch: "Crouch",
  yarn: "Yarn fire / release",
  reelIn: "Reel in",
  reelOut: "Reel out",
  ping: "Ping",
  radial: "Agent mode",
  swap: "Swap body at loom",
  pause: "Pause",
};

/** Codes bound to one action, in press priority. */
export type Binding = readonly string[];
export type PlayerMap = Record<Action, Binding>;

export interface KeyMapping {
  p1: PlayerMap;
  p2: PlayerMap;
}

/**
 * Player 1 sits on the left hand (Appendix A). Player 2 sits on the arrow
 * cluster and the punctuation beside it, which is the only region of a
 * keyboard two people can share without touching wrists.
 */
export const DEFAULT_KEYMAP: KeyMapping = {
  p1: {
    left: ["KeyA"],
    right: ["KeyD"],
    jump: ["Space", "KeyW"],
    crouch: ["KeyS"],
    yarn: ["KeyJ"],
    reelIn: ["KeyI"],
    reelOut: ["KeyK"],
    ping: ["KeyQ"],
    radial: ["Tab"],
    swap: ["KeyE"],
    pause: ["Escape"],
  },
  p2: {
    left: ["ArrowLeft"],
    right: ["ArrowRight"],
    jump: ["ArrowUp", "Enter"],
    crouch: ["ArrowDown"],
    yarn: ["Slash"],
    reelIn: ["Period"],
    reelOut: ["Comma"],
    ping: ["Quote"],
    radial: [],
    swap: ["ShiftRight"],
    pause: ["Escape"],
  },
};

/**
 * Gamepad indices, standard mapping. Named so the polling code reads as
 * Appendix A rather than as a list of magic numbers.
 */
export const PAD = {
  jump: 0,
  swap: 2,
  ping: 4,
  yarn: 7,
  pause: 9,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
  /**
   * Appendix A puts the agent radial on the d-pad, but left, right and
   * down are already move and crouch, so up is the only direction free to
   * mean it. Select/Back is kept as a second binding for pads whose d-pad
   * reports as an axis pair rather than as buttons 12–15.
   */
  radial: [12, 8] as readonly number[],
  axisLeftX: 0,
  axisRightY: 3,
} as const;

/** Sticks rest slightly off-centre; below this a pad is not talking. */
export const STICK_DEADZONE = 0.32;
/** Reel wants a firmer push than walking does — it is a held modifier. */
export const REEL_DEADZONE = 0.45;

const clone = (m: PlayerMap): PlayerMap => {
  const out = {} as PlayerMap;
  for (const a of ACTIONS) out[a] = [...(m[a] ?? [])];
  return out;
};

export function defaultKeymap(): KeyMapping {
  return { p1: clone(DEFAULT_KEYMAP.p1), p2: clone(DEFAULT_KEYMAP.p2) };
}

/**
 * Merge a saved map over the defaults, action by action.
 *
 * A save written by an older build is missing whatever actions we added
 * since; a save written by a hand-edited localStorage is missing whatever
 * the hand felt like. Neither should be able to produce a player who
 * cannot jump, so an absent or empty binding falls back rather than
 * overriding with nothing.
 */
export function mergeKeymap(saved: unknown): KeyMapping {
  const base = defaultKeymap();
  if (!saved || typeof saved !== "object") return base;
  const rec = saved as Partial<Record<"p1" | "p2", unknown>>;
  for (const slot of ["p1", "p2"] as const) {
    const side = rec[slot];
    if (!side || typeof side !== "object") continue;
    const sideRec = side as Partial<Record<Action, unknown>>;
    for (const a of ACTIONS) {
      const codes = sideRec[a];
      if (!Array.isArray(codes)) continue;
      const clean = codes.filter((c): c is string => typeof c === "string" && c.length > 0);
      // An empty list is a legitimate unbind for radial/swap, but never
      // for a verb the player needs to finish the island.
      if (clean.length === 0 && a !== "radial" && a !== "swap" && a !== "ping") continue;
      base[slot][a] = clean;
    }
  }
  return base;
}

/** Which action, if any, a code fires for one player. */
export function actionFor(map: PlayerMap, code: string): Action | null {
  for (const a of ACTIONS) {
    if (map[a].includes(code)) return a;
  }
  return null;
}

/**
 * What to print on a remap row. `code` is a hardware position, so the
 * best we can do for an unlisted key is strip the prefix and hope the
 * legend matches — which it does for every letter and digit on a QWERTY
 * board and for nothing at all on an AZERTY one. Bind-to-press is the
 * real answer; this is the label until they press.
 */
export function keyLabel(code: string): string {
  const named: Record<string, string> = {
    Space: "Space",
    Escape: "Esc",
    Enter: "Enter",
    Tab: "Tab",
    Quote: "'",
    Slash: "/",
    Period: ".",
    Comma: ",",
    Semicolon: ";",
    Backslash: "\\",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backquote: "`",
    ShiftLeft: "L Shift",
    ShiftRight: "R Shift",
    ControlLeft: "L Ctrl",
    ControlRight: "R Ctrl",
    AltLeft: "L Alt",
    AltRight: "R Alt",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
  };
  if (named[code]) return named[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  return code;
}
