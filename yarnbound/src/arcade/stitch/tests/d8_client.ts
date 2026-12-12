/**
 * D8 — the cabinet's own layer: input latching, persistence, the ghost
 * tape, and the ping lexicon.
 *
 * The sim suites prove the game; this proves the parts between the game
 * and the hardware, which is where a fixed timestep meets a device that
 * has never heard of one. None of it needs a browser — the sources take a
 * `Window` and a `Storage` rather than reaching for globals, so a few
 * dozen lines of fake DOM is the whole harness.
 */

import { DEFAULT_SLIDERS } from "../sim/core/config";
import { emptyInput } from "../sim/input";
import { GhostRecorder } from "../client/ghost";
// `persist` reads `window` inside each call rather than at module scope,
// so importing it before the fake window exists is safe.
import * as persist from "../client/persist";
import { pingWord } from "../client/hud/Hud";
import { InputHub } from "../client/input/hub";
import { KeyboardSource } from "../client/input/keyboard";
import { defaultKeymap, mergeKeymap } from "../client/input/mapping";
import { finish, ok } from "./harness";

// ── a keyboard, a mouse, and a window that never renders ─────────────

type Listener = (e: unknown) => void;

class FakeWindow {
  private readonly L = new Map<string, Listener[]>();
  readonly document = {
    addEventListener: (t: string, f: Listener) => this.on(`doc:${t}`, f),
    removeEventListener: (t: string, f: Listener) => this.off(`doc:${t}`, f),
  };
  addEventListener = (t: string, f: Listener) => this.on(t, f);
  removeEventListener = (t: string, f: Listener) => this.off(t, f);

  private on(t: string, f: Listener) {
    const a = this.L.get(t) ?? [];
    a.push(f);
    this.L.set(t, a);
  }
  private off(t: string, f: Listener) {
    this.L.set(t, (this.L.get(t) ?? []).filter((x) => x !== f));
  }
  fire(t: string, e: unknown) {
    for (const f of [...(this.L.get(t) ?? [])]) f(e);
  }
  /** How many listeners are still registered — detach has to leave none. */
  count(): number {
    let n = 0;
    for (const a of this.L.values()) n += a.length;
    return n;
  }
}

let prevented = 0;
const keyEv = (code: string, extra: Record<string, unknown> = {}) => ({
  code,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  timeStamp: 1,
  preventDefault: () => {
    prevented++;
  },
  ...extra,
});

const asWindow = (w: FakeWindow) => w as unknown as Window;

// ── 1. the edge latch, which is the whole reason this layer exists ───

{
  const w = new FakeWindow();
  const kb = new KeyboardSource(defaultKeymap());
  kb.attach(asWindow(w));

  // A tap that begins and ends inside one display frame. A reader that
  // polled current state on each sim tick would never see this at all.
  w.fire("keydown", keyEv("Space"));
  w.fire("keyup", keyEv("Space"));

  const t1 = kb.sample(0);
  const t2 = kb.sample(0);
  ok("a tap between frames still lands a press on the next tick", t1.jumpPressed);
  ok("the tap gets one tick of hold, so the shortest hop is a real hop", t1.jumpHeld);
  ok("the press does not fire twice", !t2.jumpPressed && !t2.jumpHeld);

  // A key genuinely held stays held across both ticks of a 30fps frame.
  w.fire("keydown", keyEv("Space"));
  const h1 = kb.sample(0);
  const h2 = kb.sample(0);
  ok("a held key presses once", h1.jumpPressed && !h2.jumpPressed);
  ok("a held key stays held across ticks (variable jump height)", h1.jumpHeld && h2.jumpHeld);

  // Focus left with a key down; the keyup goes to whatever took focus.
  w.fire("blur", {});
  ok("blur releases held keys", !kb.sample(0).jumpHeld);

  // P2 is a different set of latches on the same physical keyboard.
  w.fire("keydown", keyEv("ArrowUp"));
  const p1 = kb.sample(0);
  const p2 = kb.sample(1);
  ok("a P2 key does not leak into P1", !p1.jumpPressed && !p1.jumpHeld);
  ok("a P2 key reaches P2", p2.jumpPressed && p2.jumpHeld);
  w.fire("keyup", keyEv("ArrowUp"));

  // Ctrl+W is the browser's, not the game's.
  prevented = 0;
  w.fire("keydown", keyEv("KeyW", { ctrlKey: true }));
  ok("a Ctrl chord stays with the browser", !kb.sample(0).jumpPressed);
  ok("a Ctrl chord is not preventDefault-ed", prevented === 0);

  // A bare bound key is the game's, and Space must not scroll the page.
  prevented = 0;
  w.fire("keydown", keyEv("Space"));
  ok("a bare bound key is preventDefault-ed", prevented === 1);
  w.fire("keyup", keyEv("Space"));

  // An unbound key is nobody's business.
  prevented = 0;
  w.fire("keydown", keyEv("F5"));
  ok("an unbound key is left alone", prevented === 0);

  // Axis is a difference, so both directions at once is a standstill.
  w.fire("keydown", keyEv("KeyA"));
  w.fire("keydown", keyEv("KeyD"));
  ok("left and right together cancel", kb.sample(0).axisX === 0);
  w.fire("keyup", keyEv("KeyA"));
  ok("releasing left leaves right", kb.sample(0).axisX === 1);
  w.fire("keyup", keyEv("KeyD"));

  // UI edges are consumed once each, however long the key is held.
  w.fire("keydown", keyEv("Escape"));
  ok("pause fires once", kb.takeUi().pause);
  ok("pause does not repeat while held", !kb.takeUi().pause);

  kb.detach();
  ok("detach removes every listener it added", w.count() === 0);
}

// ── 2. suspension: a menu is a place where keys belong to the menu ───

{
  const w = new FakeWindow();
  const kb = new KeyboardSource(defaultKeymap());
  kb.attach(asWindow(w));
  kb.setSuspended(true);

  prevented = 0;
  w.fire("keydown", keyEv("Tab"));
  w.fire("keydown", keyEv("Space"));
  w.fire("keydown", keyEv("Enter"));
  ok("a suspended keyboard does not swallow Tab/Space/Enter", prevented === 0);
  ok("a suspended keyboard latches no radial behind the menu", !kb.takeUi().radial);
  ok("a suspended keyboard latches no jump", !kb.sample(0).jumpPressed);

  // Pause still has to work, or Esc could never close the menu it opened.
  prevented = 0;
  w.fire("keydown", keyEv("Escape"));
  ok("pause still reaches a suspended keyboard", kb.takeUi().pause);
  ok("and only pause is preventDefault-ed", prevented === 1);

  kb.setSuspended(false);
  w.fire("keydown", keyEv("Space"));
  ok("resuming restores the game's keys", kb.sample(0).jumpPressed);
  kb.detach();
}

// ── 3. aim is a unit vector from the body toward the cursor ──────────

{
  const w = new FakeWindow();
  const hub = new InputHub(defaultKeymap());
  hub.attach(asWindow(w));
  hub.setAimOrigin(0, 100, 100);

  w.fire("mousemove", { clientX: 140, clientY: 100 });
  const right = hub.sample(1, 0);
  ok("aim points at the cursor", Math.abs(right.aimX - 1) < 1e-9 && Math.abs(right.aimY) < 1e-9);
  ok("aim is unit length", Math.abs(Math.hypot(right.aimX, right.aimY) - 1) < 1e-9);

  w.fire("mousemove", { clientX: 70, clientY: 60 });
  const upLeft = hub.sample(2, 0);
  ok("a diagonal aim is still unit length", Math.abs(Math.hypot(upLeft.aimX, upLeft.aimY) - 1) < 1e-9);
  ok("a diagonal aim points the right way", upLeft.aimX < 0 && upLeft.aimY < 0);

  // A cursor sitting on the body has no opinion; §3.2.2 says fall back to
  // facing, and the sim reads a zero aim as exactly that.
  w.fire("mousemove", { clientX: 102, clientY: 101 });
  const onTop = hub.sample(3, 0);
  ok("a cursor on the body leaves aim to facing", onTop.aimX === 0 && onTop.aimY === 0);

  ok("the input carries the tick it was sampled for", hub.sample(9, 0).tick === 9);
  hub.detach();
}

// ── 3b. Appendix A's "A/D or arrows", which is only true when alone ──

{
  const w = new FakeWindow();
  const hub = new InputHub(defaultKeymap());
  hub.attach(asWindow(w));

  // Local co-op: the arrow cluster is the second player's seat.
  w.fire("keydown", keyEv("ArrowRight"));
  ok("in local co-op the arrows stay with P2", hub.sample(1, 0).axisX === 0);
  ok("and P2 gets them", hub.sample(1, 1).axisX === 1);
  w.fire("keyup", keyEv("ArrowRight"));

  // Solo + agent: nobody is sitting there, so Table A.1 reads literally.
  hub.setSolo(true);
  w.fire("keydown", keyEv("ArrowRight"));
  ok("solo, the arrows are P1's alternate", hub.sample(2, 0).axisX === 1);
  w.fire("keyup", keyEv("ArrowRight"));
  w.fire("keydown", keyEv("ArrowUp"));
  ok("solo, arrow-up jumps", hub.sample(3, 0).jumpPressed);
  w.fire("keyup", keyEv("ArrowUp"));
  w.fire("keydown", keyEv("KeyD"));
  ok("solo, A/D still works", hub.sample(4, 0).axisX === 1);
  w.fire("keyup", keyEv("KeyD"));

  hub.detach();
}

// ── 4. the keymap merge cannot produce an unplayable player ──────────

{
  const unbindLeft = mergeKeymap({ p1: { left: [] } });
  ok("an unbound 'left' falls back to the default", unbindLeft.p1.left.length > 0);

  const unbindRadial = mergeKeymap({ p1: { radial: [] } });
  ok("an unbound 'radial' is honoured — it is optional", unbindRadial.p1.radial.length === 0);

  const remap = mergeKeymap({ p1: { jump: ["KeyZ"] } });
  ok("a real rebind is kept", remap.p1.jump.join() === "KeyZ");
  ok("a rebind of one action leaves the others alone", remap.p1.left.join() === "KeyA");

  ok("junk merges to the defaults", mergeKeymap("not a map").p1.jump.join() === "Space,KeyW");
  ok("null merges to the defaults", mergeKeymap(null).p1.jump.join() === "Space,KeyW");
  const dirty = mergeKeymap({ p1: { jump: [1, null, "KeyZ"] } });
  ok("non-string codes are dropped", dirty.p1.jump.join() === "KeyZ");
  ok("the default map is a copy, not the shared constant", defaultKeymap().p1 !== defaultKeymap().p1);
}

// ── 5. the save: clamped to Table 5.2, never merely type-checked ─────

interface Slot {
  [k: string]: string;
}
function withStorage(data: Slot, body: () => void, throwing = false): void {
  const store = {
    getItem: (k: string) => (throwing ? (() => { throw new Error("blocked"); })() : data[k] ?? null),
    setItem: (k: string, v: string) => {
      if (throwing) throw new Error("blocked");
      data[k] = v;
    },
    removeItem: (k: string) => {
      delete data[k];
    },
  };
  const g = globalThis as { window?: unknown };
  const prev = g.window;
  g.window = throwing
    ? Object.defineProperty({}, "localStorage", {
        get() {
          throw new Error("site data blocked");
        },
      })
    : { localStorage: store };
  try {
    body();
  } finally {
    g.window = prev;
  }
}

{
  withStorage(
    { "stitch:sliders": JSON.stringify({ coyoteMs: 30_000, yarnLenMult: 99, autoLatchRadiusPx: -5 }) },
    () => {
      const s = persist.loadSliders();
      ok("a hand-edited coyote time clamps to Table 5.2", s.coyoteMs === 200, `${s.coyoteMs}`);
      ok("yarn length clamps to 1.4x", s.yarnLenMult === 1.4, `${s.yarnLenMult}`);
      ok("a negative latch radius clamps to 0", s.autoLatchRadiusPx === 0, `${s.autoLatchRadiusPx}`);
      ok("untouched dials keep their defaults", s.bufferMs === DEFAULT_SLIDERS.bufferMs);
    },
  );

  withStorage({ "stitch:sliders": "{not json" }, () => {
    const s = persist.loadSliders();
    ok("corrupt JSON falls back to the defaults", s.coyoteMs === DEFAULT_SLIDERS.coyoteMs);
  });

  withStorage({ "stitch:sliders": JSON.stringify({ agentMode: "godmode", screenShake: 7 }) }, () => {
    const s = persist.loadSliders();
    ok("an unknown agent mode falls back", s.agentMode === "follow", s.agentMode);
    ok("a non-enum screen shake falls back", s.screenShake === "low", String(s.screenShake));
  });

  withStorage({}, () => {
    const s = persist.loadSliders({ coyoteMs: 120 });
    ok("an explicit override beats the saved value", s.coyoteMs === 120);
  });

  // A best row is per preset: a Needle time is not a Soft time.
  withStorage({}, () => {
    persist.recordBest("island0", { timeMs: 5000, deaths: 0, buttons: 3, saves: 1, preset: "classic" });
    persist.recordBest("island0", { timeMs: 9000, deaths: 0, buttons: 0, saves: 0, preset: "classic" });
    ok("a slower run on the same preset does not replace the best", persist.loadBest().island0.timeMs === 5000);
    persist.recordBest("island0", { timeMs: 4000, deaths: 0, buttons: 0, saves: 0, preset: "classic" });
    ok("a faster run does", persist.loadBest().island0.timeMs === 4000);
  });

  withStorage({ "stitch:best": JSON.stringify({ island0: { timeMs: "fast" } }) }, () => {
    ok("a best row with a junk time is dropped", persist.loadBest().island0 === undefined);
  });

  // The one that matters: a browser that refuses storage at all.
  withStorage({}, () => {
    ok("a throwing localStorage still yields playable sliders", persist.loadSliders().coyoteMs === 80);
    ok("a throwing localStorage still yields a keymap", persist.loadKeymap().p1.jump.length > 0);
    ok("a throwing localStorage still yields a pack", persist.loadPack().length > 0);
    ok("saving into a throwing localStorage does not raise", (() => {
      try {
        persist.saveSliders(DEFAULT_SLIDERS);
        return true;
      } catch {
        return false;
      }
    })());
    ok("and the menu is told so", persist.storageAvailable() === false);
  }, true);
}

// ── 6. the ghost tape (M10.7) ────────────────────────────────────────

{
  const g = new GhostRecorder({ island: "island0", seed: "s", preset: "classic", mode: "coop" }, 4);
  const inp = { ...emptyInput(1) };

  g.record(1, { stitch: inp });
  ok("a disabled recorder records nothing", g.length === 0);

  g.setEnabled(true);
  for (let t = 1; t <= 6; t++) g.record(t, { stitch: { ...inp, tick: t, axisX: t } });
  ok("the ring never grows past its cap", g.length === 4, `${g.length}`);
  const frames = g.frames();
  ok("the tape reads oldest first", frames[0].tick === 3 && frames[3].tick === 6);
  ok("the tape keeps the newest frames", frames[3].inputs.stitch?.axisX === 6);

  const tape = JSON.parse(g.exportJson());
  ok("the export counts what it dropped", tape.meta.dropped === 2, String(tape.meta.dropped));
  ok("the export carries the header a replay would need",
    tape.meta.island === "island0" && tape.meta.seed === "s" && tape.meta.preset === "classic");
  ok("the export is versioned", tape.version === 1);

  // The cabinet reuses its input objects between ticks; a tape of the
  // same mutated struct 36,000 times is not a tape.
  const live = { ...inp, axisX: 1 };
  const g2 = new GhostRecorder({ island: "i", seed: "s", preset: "p", mode: "m" }, 8);
  g2.setEnabled(true);
  g2.record(1, { stitch: live });
  live.axisX = -1;
  ok("recorded inputs are copied, not referenced", g2.frames()[0].inputs.stitch?.axisX === 1);

  ok("toggle reports its new state", g2.toggle() === false && g2.toggle() === true);
}

// ── 7. the ping lexicon (§4.6 — exactly four words) ──────────────────

{
  ok("a falling partner outranks everything", pingWord({
    partnerFalling: true, partnerLatched: true, selfLatched: true, selfGrounded: false,
  }) === "PULL");
  ok("swinging on a strand reads SWING", pingWord({
    partnerFalling: false, partnerLatched: false, selfLatched: true, selfGrounded: false,
  }) === "SWING");
  ok("a latched partner reads HOLD", pingWord({
    partnerFalling: false, partnerLatched: true, selfLatched: false, selfGrounded: true,
  }) === "HOLD");
  ok("standing on nothing in particular reads DROP", pingWord({
    partnerFalling: false, partnerLatched: false, selfLatched: false, selfGrounded: true,
  }) === "DROP");
  ok("latched but grounded is not a swing", pingWord({
    partnerFalling: false, partnerLatched: false, selfLatched: true, selfGrounded: true,
  }) === "DROP");
}

finish();
