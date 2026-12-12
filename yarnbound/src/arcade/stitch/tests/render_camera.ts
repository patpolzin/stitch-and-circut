import { CLASSIC, DEFAULT_SLIDERS, type Sliders } from "../sim/core/config";
import { BODY_H, BODY_W, TILE } from "../sim/core/constants";
import { emptyInput, type InputState } from "../sim/input";
import { StitchSim, type SimSnapshot } from "../sim/sim";
import type { BodyId } from "../sim/types";
import { parseLevel, type LevelDef, type ParsedLevel } from "../sim/world/level";
import { ISLAND0, ISLAND1 } from "../levels";
import { packById } from "../packs";
import {
  addShake,
  letterboxBar,
  makeCamera,
  pipsFor,
  shakeOffset,
  stepCamera,
  worldToScreen,
} from "../client/render/camera";
import { Particles } from "../client/render/particles";
import { StitchRenderer } from "../client/render/renderer";
import { finish, ok } from "./harness";

/**
 * Module 07's moving half: the co-op camera (§3.4), the juice pool
 * (§7.4), and what the renderer actually paints.
 *
 * `camera.ts` and `particles.ts` are pure — numbers in, numbers out — and
 * are exercised directly. The renderer needs a 2D context, so it gets one
 * made of counters: no DOM, but every coordinate and every colour it
 * paints is inspectable. That is the difference between "it compiled" and
 * "it draws what the document asks for".
 */

const view = { w: 1280, h: 720 };

// ── a recording 2D context ────────────────────────────────────────────

interface Op {
  op: string;
  args: number[];
  fill: string;
}

class RecCtx {
  ops: Op[] = [];
  nonFinite: string[] = [];
  /** Radial gradients, by their outer circle — the loom and terminal glow. */
  gradients: { x: number; y: number; r: number }[] = [];

  fillStyle: unknown = "";
  strokeStyle: unknown = "";
  lineWidth = 1;
  lineCap = "butt";
  lineJoin = "miter";
  globalAlpha = 1;
  imageSmoothingEnabled = true;

  rec(op: string, args: unknown[]): void {
    const nums: number[] = [];
    for (const a of args) {
      if (typeof a !== "number") continue;
      nums.push(a);
      if (!Number.isFinite(a)) this.nonFinite.push(`${op}(${String(a)})`);
    }
    this.ops.push({
      op,
      args: nums,
      fill: typeof this.fillStyle === "string" ? this.fillStyle : "<gradient>",
    });
  }

  save(): void { this.rec("save", []); }
  restore(): void { this.rec("restore", []); }
  beginPath(): void { this.rec("beginPath", []); }
  closePath(): void { this.rec("closePath", []); }
  fill(): void { this.rec("fill", []); }
  stroke(): void { this.rec("stroke", []); }
  clip(): void { this.rec("clip", []); }
  moveTo(...a: number[]): void { this.rec("moveTo", a); }
  lineTo(...a: number[]): void { this.rec("lineTo", a); }
  arc(...a: number[]): void { this.rec("arc", a); }
  ellipse(...a: number[]): void { this.rec("ellipse", a); }
  rect(...a: number[]): void { this.rec("rect", a); }
  fillRect(...a: number[]): void { this.rec("fillRect", a); }
  strokeRect(...a: number[]): void { this.rec("strokeRect", a); }
  clearRect(...a: number[]): void { this.rec("clearRect", a); }
  quadraticCurveTo(...a: number[]): void { this.rec("quadraticCurveTo", a); }
  bezierCurveTo(...a: number[]): void { this.rec("bezierCurveTo", a); }
  translate(...a: number[]): void { this.rec("translate", a); }
  scale(...a: number[]): void { this.rec("scale", a); }
  rotate(...a: number[]): void { this.rec("rotate", a); }
  setTransform(...a: number[]): void { this.rec("setTransform", a); }
  setLineDash(a: number[]): void { this.rec("setLineDash", a); }
  drawImage(...a: unknown[]): void { this.rec("drawImage", a); }

  createRadialGradient(
    x0: number, y0: number, r0: number, x1: number, y1: number, r1: number,
  ): { addColorStop: (o: number, c: string) => void } {
    this.rec("createRadialGradient", [x0, y0, r0, x1, y1, r1]);
    this.gradients.push({ x: x1, y: y1, r: r1 });
    return { addColorStop: (): void => {} };
  }
}

class FakeCanvas {
  width = view.w;
  height = view.h;
  private readonly ctx = new RecCtx();
  getContext(kind: string): RecCtx {
    if (kind !== "2d") throw new Error(`stitch: test canvas only serves 2d, not ${kind}`);
    return this.ctx;
  }
}
// tileTextures paints its atlas into an OffscreenCanvas when there is no
// document — which is exactly the case in here.
(globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = FakeCanvas;

function renderer(packId = "stockinette"): { r: StitchRenderer; ctx: RecCtx } {
  const canvas = new FakeCanvas();
  const r = new StitchRenderer(canvas as unknown as HTMLCanvasElement, packById(packId));
  return { r, ctx: canvas.getContext("2d") };
}

/** An arc of roughly this radius, centred here, that is then stroked. */
function strokedRingAt(ops: Op[], at: { x: number; y: number }, lo: number, hi: number): boolean {
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i];
    if (o.op !== "arc") continue;
    const [ax, ay, ar] = o.args;
    if (Math.abs(ax - at.x) > 0.01 || Math.abs(ay - at.y) > 0.01) continue;
    if (ar < lo || ar > hi) continue;
    for (let j = i + 1; j < Math.min(ops.length, i + 4); j++) {
      if (ops[j].op === "stroke") return true;
    }
  }
  return false;
}

/** The widest radial gradient centred exactly here, or 0. */
function glowAt(grads: { x: number; y: number; r: number }[], at: { x: number; y: number }): number {
  const hits = grads.filter((g) => Math.abs(g.x - at.x) < 0.01 && Math.abs(g.y - at.y) < 0.01);
  return hits.length > 0 ? Math.max(...hits.map((g) => g.r)) : 0;
}

// ── synthetic snapshots, for camera geometry we choose exactly ─────────

type Body = SimSnapshot["bodies"][BodyId];

function body(x: number, y: number, over: Partial<Body> = {}): Body {
  return {
    id: "stitch", pos: { x, y }, vel: { x: 0, y: 0 }, facing: 1,
    grounded: true, crouching: false, dropTicks: 0, wallDir: 0,
    coyoteTicks: 0, bufferTicks: 0, jumpHeldTicks: 0, latchCooldown: 0,
    life: "alive", doomTicks: 0, unravelTicks: 0, stompGrace: 0, bounceTicks: 0, ...over,
  };
}

const idleStrand = (owner: BodyId): SimSnapshot["strands"][BodyId] => ({
  owner, phase: "idle", fly: null, points: [], prev: [], restLen: 0,
  attach: { kind: "none" }, tension: 0, overstretchTicks: 0, retractTicks: 0,
});

function snap(over: Partial<SimSnapshot> = {}): SimSnapshot {
  return {
    tick: 1,
    encounter: null, chains: { stitch: 0, circuit: 0 },
    bodies: { stitch: body(600, 300), circuit: body(600, 300) },
    strands: { stitch: idleStrand("stitch"), circuit: idleStrand("circuit") },
    moths: [], crabs: [], buttonsLeft: [], terminalsLatched: {},
    circuitsClosed: [], checkpoint: -1, threads: 3, buttons: 0, outcome: null,
    discoveries: [], spoolsTaken: [], platforms: [], cycles: [],
    buddy: { connected: false, points: [], puller: null, catcher: null, restLen: 192, tension: 0 },
    ...over,
  };
}

/** Two bodies this many tiles apart on flat ground. */
const split = (tiles: number, circuitOver: Partial<Body> = {}): SimSnapshot =>
  snap({
    bodies: {
      stitch: body(600, 300),
      circuit: body(600 + tiles * TILE, 300, circuitOver),
    },
  });

const withLeash = (cameraLeash: Sliders["cameraLeash"]): Sliders => ({ ...DEFAULT_SLIDERS, cameraLeash });
const withShake = (screenShake: Sliders["screenShake"]): Sliders => ({ ...DEFAULT_SLIDERS, screenShake });
const zoomAt = (tiles: number, leash: Sliders["cameraLeash"]): number =>
  makeCamera(split(tiles), view, withLeash(leash)).zoom;

// ── 1. §6.4 — inside the leash, the frame holds its design zoom ────────
{
  const base = zoomAt(2, "medium");
  ok("the design zoom fits the 40×23 safe frame", Math.abs(base - Math.min(view.w / (40 * TILE), view.h / (23 * TILE))) < 1e-9, base.toFixed(3));
  ok("still at design zoom at 10 tiles", zoomAt(10, "medium") === base);
  ok("the doc's ~18-tile leash has not pulled back yet", zoomAt(18, "medium") === base, zoomAt(18, "medium").toFixed(3));
}

// ── 2. Table 5.2 — the leash slider actually moves the camera ─────────
// Regression net for a real defect: gate the pull-back on pure geometry
// and it only bites near 50 tiles, so all three settings return the same
// zoom at every split a co-op room actually produces.
{
  const t = zoomAt(20, "tight");
  const m = zoomAt(20, "medium");
  const w = zoomAt(20, "wide");
  ok("past the leash, tight pulls back further than medium", t < m, `${t.toFixed(3)} < ${m.toFixed(3)}`);
  ok("past the leash, medium pulls back further than wide", m < w, `${m.toFixed(3)} < ${w.toFixed(3)}`);
  ok("a tight leash visibly changes the frame", t < zoomAt(2, "tight") * 0.9);
  ok(
    "pull-back is monotonic in the split",
    zoomAt(40, "medium") < zoomAt(30, "medium") && zoomAt(30, "medium") < zoomAt(20, "medium"),
  );
  ok("zoom never inverts or vanishes", [8, 20, 60, 200].every((n) => zoomAt(n, "medium") > 0));
  ok("and never exceeds the design zoom", [2, 20, 200].every((n) => zoomAt(n, "wide") <= zoomAt(2, "medium") + 1e-9));
}

// ── 3. §3.4 — never lose a falling partner without a pip ──────────────
{
  const far = split(120);
  const cam = makeCamera(far, view, DEFAULT_SLIDERS);
  ok("past the cap the frame letterboxes", cam.letterbox > 0, cam.letterbox.toFixed(3));
  ok("the bars have real height", letterboxBar(cam, view) > 1, letterboxBar(cam, view).toFixed(1));

  const pips = pipsFor(cam, far, view);
  const bar = letterboxBar(cam, view);
  ok("an off-frame body gets a pip", pips.length > 0, `${pips.length}`);
  ok(
    "every pip sits inside the frame, clear of the bars",
    pips.every((p) => p.x >= 0 && p.x <= view.w && p.y >= bar && p.y <= view.h - bar),
  );

  const near = split(2);
  ok("a framed pair gets no pips", pipsFor(makeCamera(near, view, DEFAULT_SLIDERS), near, view).length === 0);

  const dropping = split(120, { grounded: false, vel: { x: 0, y: 400 } });
  const fall = pipsFor(makeCamera(dropping, view, DEFAULT_SLIDERS), dropping, view);
  ok("a plummeting partner's pip is flagged falling", fall.some((p) => p.falling && p.body === "circuit"));

  const doomed = split(120, { life: "doomed" });
  ok(
    "so is a body inside its save window (§3.2.4)",
    pipsFor(makeCamera(doomed, view, DEFAULT_SLIDERS), doomed, view).some((p) => p.falling),
  );
}

// ── 4. solo rooms: SimSnapshot always carries both bodies ─────────────
{
  const s = split(120);
  const solo = makeCamera(s, view, DEFAULT_SLIDERS, { present: ["stitch"] });
  ok("a solo frame ignores the unoccupied body", solo.letterbox === 0, solo.letterbox.toFixed(3));
  ok("and raises no pip for it", pipsFor(solo, s, view, { present: ["stitch"] }).length === 0);
  const c = worldToScreen(solo, view, { x: solo.x, y: solo.y });
  ok(
    "the camera centre maps to the middle of the view",
    Math.abs(c.x - view.w / 2) < 1e-9 && Math.abs(c.y - view.h / 2) < 1e-9,
  );
  const ghosted = snap({ bodies: { stitch: body(600, 300, { life: "ghost" }), circuit: body(9000, 300) } });
  ok("a room of ghosts still produces a frame", Number.isFinite(makeCamera(ghosted, view, DEFAULT_SLIDERS, { present: ["stitch"] }).x));
}

// ── 5. Table 5.2 — the screen-shake slider ────────────────────────────
{
  const off = addShake(makeCamera(split(2), view, withShake("off")), 1, withShake("off"));
  const low = addShake(makeCamera(split(2), view, withShake("low")), 1, withShake("low"));
  const full = addShake(makeCamera(split(2), view, withShake("full")), 1, withShake("full"));
  ok("shake off means off", off.shake === 0);
  ok("low shakes less than full", low.shake < full.shake, `${low.shake} < ${full.shake}`);
  ok("shake never leaves 0–1", full.shake > 0 && full.shake <= 1);
  ok("off produces no screen offset", shakeOffset(off, 1234).x === 0 && shakeOffset(off, 1234).y === 0);
  ok("full produces a finite offset", Number.isFinite(shakeOffset(full, 1234).x));

  let cam = full;
  for (let i = 0; i < 120; i++) cam = stepCamera(cam, split(2), view, DEFAULT_SLIDERS);
  ok("shake decays back to rest", cam.shake === 0, `${cam.shake}`);
}

// ── 6. §7.4 — the juice pool is bounded and drains ────────────────────
{
  const pack = packById("stockinette");
  const p = new Particles();
  for (let i = 0; i < 4000; i++) p.emit("fiber", { x: 0, y: 0 }, pack, DEFAULT_SLIDERS);
  ok("a burst actually spawns", p.live > 0);
  ok("the pool cannot be flooded", p.live <= p.max, `${p.live} <= ${p.max}`);
  for (let i = 0; i < 400; i++) p.step();
  ok("and every particle eventually dies", p.live === 0, `${p.live}`);

  const calm = new Particles();
  const loud = new Particles();
  calm.emit("fiber", { x: 0, y: 0 }, pack, { ...DEFAULT_SLIDERS, reduceFlashing: true });
  loud.emit("fiber", { x: 0, y: 0 }, pack, DEFAULT_SLIDERS);
  ok("§5.4's reduce-flashing thins a burst", calm.live < loud.live, `${calm.live} < ${loud.live}`);

  loud.clear();
  ok("clear empties the pool", loud.live === 0);
}

// ── 7. the renderer draws a real island without producing garbage ─────
{
  const sliders = DEFAULT_SLIDERS;
  const sim = new StitchSim({
    level: ISLAND1, movement: CLASSIC, sliders, seed: "render", bodies: ["stitch", "circuit"],
  });
  const { r, ctx } = renderer();
  r.setPresent(sim.present);
  r.setRequiredCircuit(ISLAND1.requiredCircuit);
  let cam = makeCamera(sim.snapshot(), view, sliders, { present: sim.present });
  const bounds = { w: sim.level.map.widthPx, h: sim.level.map.heightPx };

  for (let t = 0; t < 600; t++) {
    const inputs: Partial<Record<BodyId, InputState>> = {};
    for (const b of sim.present) {
      inputs[b] = {
        ...emptyInput(sim.tick + 1),
        axisX: t % 120 < 80 ? 1 : -1,
        jumpPressed: t % 37 === 0,
        jumpHeld: t % 37 < 8,
        yarnPressed: t % 53 === 0,
        yarnHeld: t % 53 < 12,
      };
    }
    sim.step(inputs);
    const s = sim.snapshot();
    cam = stepCamera(cam, s, view, sliders, { present: sim.present, bounds });
    if (t % 17 === 0) {
      cam = addShake(cam, 0.6, sliders);
      r.particles.emit("fiber", s.bodies.stitch.pos, packById("stockinette"), sliders);
    }
    // Two draws per tick: the interpolation path has to survive being
    // asked for the same tick twice at different alphas.
    r.draw(s, sim.level, cam, sliders, 0.5);
    r.draw(s, sim.level, cam, sliders, 1);
  }

  ok("600 ticks of Island 1 draw without a crash", ctx.ops.length > 1000, `${ctx.ops.length} ops`);
  ok("not one non-finite coordinate reaches the canvas", ctx.nonFinite.length === 0, ctx.nonFinite.slice(0, 3).join(", "));
  ok("the camera stayed finite", Number.isFinite(cam.x) && Number.isFinite(cam.y) && cam.zoom > 0);
  ok("the pool stayed bounded across the run", r.particles.live <= r.particles.max);

  const before = ctx.nonFinite.length;
  for (const id of ["tracework", "nightmarket", "stockinette"]) {
    r.setPack(packById(id));
    r.draw(sim.snapshot(), sim.level, cam, sliders, 1);
  }
  ok("packs swap live without a crash (§5.2)", ctx.nonFinite.length === before);

  const solo = new StitchSim({
    level: ISLAND0, movement: CLASSIC, sliders, seed: "solo", bodies: ["stitch"],
  });
  const { r: r2, ctx: ctx2 } = renderer("nightmarket");
  r2.setPresent(solo.present);
  const acc: Sliders = { ...DEFAULT_SLIDERS, colorblind: true, reduceFlashing: true, screenShake: "off" };
  let cam2 = makeCamera(solo.snapshot(), view, acc, { present: solo.present });
  for (let t = 0; t < 200; t++) {
    solo.step({ stitch: { ...emptyInput(solo.tick + 1), axisX: 1 } });
    cam2 = stepCamera(cam2, solo.snapshot(), view, acc, { present: solo.present });
    r2.draw(solo.snapshot(), solo.level, cam2, acc, 1);
  }
  ok("the accessibility corner draws clean", ctx2.nonFinite.length === 0, ctx2.nonFinite.slice(0, 3).join(", "));
}

// ── 8. §4.4 — the two-body gate telegraphs before it opens ────────────
// SimSnapshot.terminalsLatched is returned empty by the frozen sim, so
// the renderer recomputes the hold. Without it the pads have only two
// states and a player holding one end cannot tell whether their partner
// has arrived.
{
  const sim = new StitchSim({
    level: ISLAND1, movement: CLASSIC, sliders: DEFAULT_SLIDERS, seed: "term", bodies: ["stitch", "circuit"],
  });
  const term = sim.level.terminals[0];
  ok("Island 1 has a terminal pair to telegraph", sim.level.terminals.length >= 2);

  const paint = (over: Partial<SimSnapshot>): { ops: Op[]; grads: RecCtx["gradients"] } => {
    const { r, ctx } = renderer();
    r.setPresent(sim.present);
    r.setRequiredCircuit(ISLAND1.requiredCircuit);
    const s: SimSnapshot = { ...sim.snapshot(), ...over };
    r.draw(s, sim.level, makeCamera(s, view, DEFAULT_SLIDERS, { present: sim.present }), DEFAULT_SLIDERS, 1);
    return { ops: ctx.ops, grads: ctx.gradients };
  };

  const away = { stitch: body(TILE, TILE), circuit: body(TILE * 2, TILE) };
  const onPad = {
    stitch: body(term.pos.x - BODY_W / 2, term.pos.y - BODY_H / 2),
    circuit: body(TILE * 2, TILE),
  };

  ok("an untouched terminal draws no waiting ring", !strokedRingAt(paint({ bodies: away }).ops, term.pos, 7.5, 11.5));

  const held = paint({ bodies: onPad, circuitsClosed: [] });
  ok("one end held raises the waiting ring (§4.4)", strokedRingAt(held.ops, term.pos, 7.5, 11.5));
  ok("and the pad is not yet lit", glowAt(held.grads, term.pos) === 0);

  const closed = paint({ bodies: onPad, circuitsClosed: [term.circuitId] });
  ok("a closed circuit lights the pad", glowAt(closed.grads, term.pos) > 10, glowAt(closed.grads, term.pos).toFixed(1));
  ok("a closed pad stops asking for a partner", !strokedRingAt(closed.ops, term.pos, 7.5, 11.5));

  // A dead body is not holding anything.
  const ghost = paint({
    bodies: { stitch: body(term.pos.x - BODY_W / 2, term.pos.y - BODY_H / 2, { life: "ghost" }), circuit: body(TILE * 2, TILE) },
  });
  ok("a ghost on the pad does not telegraph a hold", !strokedRingAt(ghost.ops, term.pos, 7.5, 11.5));
}

// ── 9. §6.1 allows circuits a–d: "some circuit closed" is not the gate ─
{
  const TWO: LevelDef = {
    id: "twocircuit",
    name: "Two circuits",
    requiredCircuit: "b",
    grid: [
      "########################################",
      "#......................................#",
      "#..S.Z..a...A...b...B.........L........#",
      "########################################",
    ],
  };
  const level: ParsedLevel = parseLevel(TWO);
  const circuits = new Set(level.terminals.map((t) => t.circuitId));
  ok("the fixture really holds two circuits", circuits.size === 2, [...circuits].join(","));
  const loom = level.looms.find((l) => l.finish);
  ok("the fixture has a finish loom", !!loom);
  const at = { x: loom!.pos.x, y: loom!.pos.y - 4 };

  const sim = new StitchSim({
    level: TWO, movement: CLASSIC, sliders: DEFAULT_SLIDERS, seed: "gate", bodies: ["stitch", "circuit"],
  });
  const reach = (closedIds: string[], required: string | undefined): number => {
    const { r, ctx } = renderer();
    r.setPresent(sim.present);
    r.setRequiredCircuit(required);
    const s: SimSnapshot = { ...sim.snapshot(), circuitsClosed: closedIds };
    r.draw(s, level, makeCamera(s, view, DEFAULT_SLIDERS, { present: sim.present }), DEFAULT_SLIDERS, 1);
    return glowAt(ctx.gradients, at);
  };

  const dark = reach([], "b");
  ok("an unpowered finish loom glows faintly", dark > 0 && dark <= 16, dark.toFixed(1));
  ok("closing the required circuit lights it", reach(["b"], "b") > dark, `${reach(["b"], "b").toFixed(1)} > ${dark.toFixed(1)}`);
  ok("closing the WRONG circuit does not open the gate", reach(["a"], "b") === dark, `${reach(["a"], "b").toFixed(1)}`);
  ok("nor does closing every circuit but the gate", reach(["a", "c", "d"], "b") === dark);
  ok("with no named gate, one of two circuits is not enough", reach(["a"], undefined) === dark);
  ok("with no named gate, closing them all opens it", reach(["a", "b"], undefined) > dark);

  // A room that has no terminals has no gate to wait on: Island 0's loom
  // is lit from the first frame, or a tutorial ends at a dead machine.
  {
    const plain = parseLevel(ISLAND0);
    ok("the tutorial island has no terminals", plain.terminals.length === 0);
    const loom0 = plain.looms.find((l) => l.finish);
    const solo = new StitchSim({
      level: ISLAND0, movement: CLASSIC, sliders: DEFAULT_SLIDERS, seed: "open", bodies: ["stitch"],
    });
    const { r, ctx } = renderer();
    r.setPresent(solo.present);
    r.setRequiredCircuit(ISLAND0.requiredCircuit);
    const s = solo.snapshot();
    r.draw(s, plain, makeCamera(s, view, DEFAULT_SLIDERS, { present: solo.present }), DEFAULT_SLIDERS, 1);
    const lit = glowAt(ctx.gradients, { x: loom0!.pos.x, y: loom0!.pos.y - 4 });
    ok("a gate-free finish loom is powered from the start", lit > 16, lit.toFixed(1));
  }
}

// ── 10. §5.4 — colourblind reaches the pip, not just the strand ───────
// The pip is the only thing telling a player *which* body left the frame.
// An accessibility option that stops at the strand leaves the highest-
// stakes read on the axis it was meant to move off.
{
  const pack = packById("stockinette");
  const level = parseLevel(ISLAND0);
  const s = split(120);
  const present: readonly BodyId[] = ["stitch", "circuit"];

  const pipFills = (colorblind: boolean): string[] => {
    const { r, ctx } = renderer();
    r.setPresent(present);
    const sl: Sliders = { ...DEFAULT_SLIDERS, colorblind };
    const cam = makeCamera(s, view, sl, { present });
    r.draw(s, level, cam, sl, 1);
    const out: string[] = [];
    for (const p of pipsFor(cam, s, view, { present })) {
      for (const o of ctx.ops) {
        if (o.op !== "arc") continue;
        if (Math.abs(o.args[0] - p.x) > 0.01 || Math.abs(o.args[1] - p.y) > 0.01) continue;
        out.push(o.fill);
      }
    }
    return out;
  };

  const plain = pipFills(false);
  const cb = pipFills(true);
  ok("an off-frame body is pipped at all", plain.length > 0, `${plain.length} fills`);
  ok(
    "the default pip uses the pack's yarn colours",
    plain.includes(pack.palette.yarnStitch) || plain.includes(pack.palette.yarnCircuit),
  );
  ok(
    "the colourblind pip moves to the blue–yellow axis",
    cb.includes(pack.palette.colorblind.yarnStitch) || cb.includes(pack.palette.colorblind.yarnCircuit),
  );
  ok(
    "and stops using the red–green pair it replaced",
    !cb.includes(pack.palette.yarnStitch) && !cb.includes(pack.palette.yarnCircuit),
  );
}

finish();
