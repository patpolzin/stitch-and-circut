import { DEFAULT_SLIDERS, type Sliders } from "../sim/core/config";
import { DEFAULT_PACK_ID } from "../packs";
import { mergeKeymap, type KeyMapping } from "./input/mapping";

/**
 * M08.8's save, wearing localStorage instead of `user://`.
 *
 * "JSON in user:// : sliders, unlocked islands, pack id, best times,
 * assist flags. No cloud in 1.0." The web version of that sentence has
 * one extra clause: storage may simply refuse. A private window, a
 * third-party-cookie block, a browser with site data disabled, quota
 * exhaustion mid-write — every one of those throws from a property
 * access, not from a callback you can catch later. So every read and
 * every write here is wrapped, every read is merged over a default, and
 * a player whose browser saves nothing still gets to play the game; they
 * just get the defaults every time.
 */

const KEY_SLIDERS = "stitch:sliders";
const KEY_KEYMAP = "stitch:keymap";
const KEY_PACK = "stitch:pack";
const KEY_BEST = "stitch:best";

export interface BestRun {
  timeMs: number;
  deaths: number;
  buttons: number;
  saves: number;
  /** Movement preset the run was set on — a Needle time is not a Soft time. */
  preset: string;
}

export type BestTable = Record<string, BestRun>;

function store(): Storage | null {
  try {
    // Touching `localStorage` itself is what throws under a site-data
    // block, so the guard has to sit around the property access.
    if (typeof window === "undefined") return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function readJson(key: string): unknown {
  try {
    const raw = store()?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    store()?.setItem(key, JSON.stringify(value));
  } catch {
    // Full quota or a blocked origin. The game is still playable; only
    // the next session's convenience is lost.
  }
}

const num = (v: unknown, fallback: number, lo: number, hi: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : fallback;

const bool = (v: unknown, fallback: boolean): boolean =>
  typeof v === "boolean" ? v : fallback;

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

/**
 * Sliders come back clamped to Table 5.2's ranges, not merely
 * type-checked. A hand-edited save asking for 30-second coyote time is a
 * different game, and the pause menu's own inputs could never produce it.
 */
export function loadSliders(over: Partial<Sliders> = {}): Sliders {
  const raw = readJson(KEY_SLIDERS);
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Sliders, unknown>>;
  const merged: Sliders = {
    coyoteMs: num(s.coyoteMs, DEFAULT_SLIDERS.coyoteMs, 0, 200),
    bufferMs: num(s.bufferMs, DEFAULT_SLIDERS.bufferMs, 0, 200),
    yarnLenMult: num(s.yarnLenMult, DEFAULT_SLIDERS.yarnLenMult, 0.7, 1.4),
    autoLatchRadiusPx: num(s.autoLatchRadiusPx, DEFAULT_SLIDERS.autoLatchRadiusPx, 0, 32),
    saveAggression: oneOf(s.saveAggression, ["low", "medium", "high"] as const, DEFAULT_SLIDERS.saveAggression),
    cameraLeash: oneOf(s.cameraLeash, ["tight", "medium", "wide"] as const, DEFAULT_SLIDERS.cameraLeash),
    screenShake: oneOf(s.screenShake, ["off", "low", "full"] as const, DEFAULT_SLIDERS.screenShake),
    holdToLatch: bool(s.holdToLatch, DEFAULT_SLIDERS.holdToLatch),
    colorblind: bool(s.colorblind, DEFAULT_SLIDERS.colorblind),
    reduceFlashing: bool(s.reduceFlashing, DEFAULT_SLIDERS.reduceFlashing),
    agentSaveOnly: bool(s.agentSaveOnly, DEFAULT_SLIDERS.agentSaveOnly),
    wallJump: bool(s.wallJump, DEFAULT_SLIDERS.wallJump),
    agentMode: oneOf(
      s.agentMode,
      ["follow", "lead", "hold", "save", "mimic"] as const,
      DEFAULT_SLIDERS.agentMode,
    ),
  };
  return { ...merged, ...over };
}

export function saveSliders(s: Sliders): void {
  writeJson(KEY_SLIDERS, s);
}

export function loadKeymap(): KeyMapping {
  return mergeKeymap(readJson(KEY_KEYMAP));
}

export function saveKeymap(m: KeyMapping): void {
  writeJson(KEY_KEYMAP, m);
}

export function loadPack(): string {
  const raw = readJson(KEY_PACK);
  return typeof raw === "string" && raw.length > 0 ? raw : DEFAULT_PACK_ID;
}

export function savePack(id: string): void {
  writeJson(KEY_PACK, id);
}

export function loadBest(): BestTable {
  const raw = readJson(KEY_BEST);
  const out: BestTable = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [island, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const r = v as Partial<Record<keyof BestRun, unknown>>;
    if (typeof r.timeMs !== "number" || !Number.isFinite(r.timeMs)) continue;
    out[island] = {
      timeMs: Math.max(0, r.timeMs),
      deaths: num(r.deaths, 0, 0, 9999),
      buttons: num(r.buttons, 0, 0, 9999),
      saves: num(r.saves, 0, 0, 9999),
      preset: typeof r.preset === "string" ? r.preset : "classic",
    };
  }
  return out;
}

/**
 * Record a finish. Only a faster run replaces the row — and only within
 * the same preset, since Needle and Soft are not the same course.
 * Returns the table so a caller can show the new best without re-reading.
 */
export function recordBest(island: string, run: BestRun): BestTable {
  const table = loadBest();
  const prev = table[island];
  if (!prev || prev.preset !== run.preset || run.timeMs < prev.timeMs) {
    table[island] = run;
    writeJson(KEY_BEST, table);
  }
  return table;
}

/** Whether anything at all persisted. The pause menu says so quietly. */
export function storageAvailable(): boolean {
  const s = store();
  if (!s) return false;
  try {
    s.setItem("stitch:probe", "1");
    s.removeItem("stitch:probe");
    return true;
  } catch {
    return false;
  }
}
