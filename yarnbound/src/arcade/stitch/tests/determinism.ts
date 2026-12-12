import { DEFAULT_SLIDERS, type Sliders } from "../sim/core/config";
import { emptyInput, type InputState } from "../sim/input";
import type { StitchSim } from "../sim/sim";
import type { BodyId } from "../sim/types";
import type { LevelDef } from "../sim/world/level";
import { finish, makeSim, ok } from "./harness";

/**
 * Determinism (§8.6, §9.5).
 *
 * The sim is the authority and it must be reproducible: same seed, same
 * inputs, same bytes — every checkpoint, for the length of an island.
 * Two more things fall out of that. A different seed must produce a
 * different world, or the seed is decoration. And cosmetic sliders must
 * not touch sim state, or "screen shake off" is a gameplay change.
 */

// Enough moving parts that a divergence anywhere would show: two bodies
// under strand physics, four moths hunting the yarn, two crabs on
// patrol, buttons, and a pin to swing from.
const traffic: LevelDef = {
  id: "traffic",
  name: "determinism traffic",
  grid: [
    "........................................",
    "..........P............P................",
    "....m...........m.......................",
    "..............m.........m...............",
    "........................................",
    "..S.Z...oo....oo.....oo.....oo..........",
    "#####.###########.######################",
    "#####.###########.######################",
    "#####c###########c######################",
    "########################################",
  ],
};

/**
 * A scripted, tick-pure input track. Nothing here reads the sim, so two
 * runs get byte-identical inputs by construction and any difference in
 * the hash is the sim's own.
 */
function track(tick: number, id: BodyId): InputState {
  const skew = id === "circuit" ? 53 : 0;
  const phase = (tick + skew) % 240;
  const base = emptyInput(tick);
  return {
    ...base,
    axisX: phase < 90 ? 1 : phase < 150 ? -1 : phase < 190 ? 0 : 1,
    jumpHeld: phase % 47 < 12,
    jumpPressed: phase % 47 === 0,
    yarnPressed: phase % 61 === 7,
    reel: phase % 31 < 10 ? 1 : phase % 31 < 20 ? -1 : 0,
    crouch: phase % 83 < 6,
    aimX: id === "stitch" ? 0.6 : -0.6,
    aimY: -0.8,
  };
}

const CHECKPOINT = 60;
const RUN = 1800;

interface Trace {
  /** `sim.hash()` after every tick. */
  hash: number[];
  /** The whole serialized snapshot, every CHECKPOINT ticks. */
  state: string[];
}

/**
 * Run a sim on the shared track, hashing every tick. Every tick rather
 * than every checkpoint because two runs can diverge and then fall back
 * together — both bodies pinned against the same wall hash the same —
 * and a sampled comparison would call that agreement.
 *
 * The hash is deliberately partial (positions, velocities, life, strand
 * phase and length, enemies, threads, buttons), so agreement on it is
 * necessary and not sufficient. Every checkpoint therefore also keeps
 * the serialized snapshot, which carries what the hash drops: doom and
 * unravel countdowns, grounded/facing/cooldown flags, what each strand
 * is attached *to*, the yarn-fly in mid-air, rope points, which looms
 * and circuits and buttons the run has consumed, and the outcome.
 */
function run(sim: StitchSim, mutate?: (sim: StitchSim, tick: number) => void): Trace {
  const hash: number[] = [];
  const state: string[] = [];
  for (let t = 1; t <= RUN; t++) {
    mutate?.(sim, t);
    sim.step({ stitch: track(t, "stitch"), circuit: track(t, "circuit") });
    hash.push(sim.hash());
    if (t % CHECKPOINT === 0) state.push(JSON.stringify(sim.snapshot()));
  }
  return { hash, state };
}

/** The 60-tick checkpoints Table 9.1 asks about. */
const checkpoints = (h: number[]): number[] => h.filter((_, i) => (i + 1) % CHECKPOINT === 0);

const pair = { bodies: ["stitch", "circuit"] as BodyId[], startThreads: 99 };

// ── 1. same seed, same script, same bytes ──
{
  const runA = run(makeSim(traffic, { ...pair, seed: "hem-0007" }));
  const runB = run(makeSim(traffic, { ...pair, seed: "hem-0007" }));
  const a = runA.hash;
  const b = runB.hash;
  const ca = checkpoints(a);
  const cb = checkpoints(b);
  const badCheckpoint = ca.findIndex((h, i) => h !== cb[i]);
  const badTick = a.findIndex((h, i) => h !== b[i]);
  ok("1800 ticks produced 30 checkpoints", ca.length === RUN / CHECKPOINT, String(ca.length));
  ok(
    "same seed + same inputs agree at every checkpoint",
    badCheckpoint === -1,
    badCheckpoint === -1 ? `${ca.length} checkpoints` : `diverged at tick ${(badCheckpoint + 1) * CHECKPOINT}`,
  );
  ok(
    "…and at every tick in between",
    badTick === -1,
    badTick === -1 ? `${a.length} ticks` : `diverged at tick ${badTick + 1}`,
  );
  // A hash that never moves would agree trivially.
  ok("the hash actually moves", new Set(ca).size > RUN / CHECKPOINT / 2, `${new Set(ca).size} distinct`);

  // …and the parts of the state the hash does not fold in.
  const badState = runA.state.findIndex((s, i) => s !== runB.state[i]);
  ok(
    "the whole snapshot matches at every checkpoint, not only the hash",
    badState === -1,
    badState === -1 ? `${runA.state.length} snapshots` : `diverged at tick ${(badState + 1) * CHECKPOINT}`,
  );
  // The snapshot has to be carrying more than the hash, or it is a
  // second copy of the same claim.
  const widest = Math.max(...runA.state.map((s) => s.length));
  ok("the snapshot is the wide one", widest > 2000, `${widest} bytes at its widest`);
  ok("the snapshot moves too", new Set(runA.state).size > RUN / CHECKPOINT / 2, `${new Set(runA.state).size} distinct`);
}

// ── 2. a different seed must be a different world ──
//
// The seed exists so moths and crabs are not the same on every run
// (§8.6, and the Rng the sim constructs). If these hashes match, the
// seed is not wired to anything the sim steps.
{
  const one = run(makeSim(traffic, { ...pair, seed: "hem-0007" }));
  const two = run(makeSim(traffic, { ...pair, seed: "bias-4242" }));
  const a = checkpoints(one.hash);
  const b = checkpoints(two.hash);
  const differing = a.filter((h, i) => h !== b[i]).length;
  ok(
    "a different seed diverges from the first",
    differing > 0,
    `${differing}/${a.length} checkpoints differ`,
  );
  const differingState = one.state.filter((s, i) => s !== two.state[i]).length;
  ok(
    "…in the whole snapshot, not just the hash",
    differingState > 0,
    `${differingState}/${one.state.length} snapshots differ`,
  );
}

// ── 3. cosmetic sliders never touch sim state (§5.3, §5.4) ──
{
  const cosmetic: Sliders = {
    ...DEFAULT_SLIDERS,
    screenShake: "off",
    reduceFlashing: true,
    colorblind: true,
    cameraLeash: "wide",
  };
  const plain = run(makeSim(traffic, { ...pair, seed: "hem-0007" }));
  const shaken = run(makeSim(traffic, { ...pair, seed: "hem-0007" }), (sim, t) => {
    // Flip the look of the game mid-run, twice, on tick boundaries a
    // player could plausibly hit from the pause menu.
    if (t === 600) sim.setSliders(cosmetic);
    if (t === 1200) sim.setSliders(DEFAULT_SLIDERS);
  });
  const firstMismatch = plain.hash.findIndex((h, i) => h !== shaken.hash[i]);
  ok(
    "changing only cosmetic sliders leaves the hash alone",
    firstMismatch === -1,
    firstMismatch === -1 ? "identical for 1800 ticks" : `diverged at tick ${firstMismatch + 1}`,
  );
  const stateMismatch = plain.state.findIndex((s, i) => s !== shaken.state[i]);
  ok(
    "…and leaves the rest of the sim state alone too",
    stateMismatch === -1,
    stateMismatch === -1 ? `${plain.state.length} identical snapshots` : `diverged at tick ${(stateMismatch + 1) * CHECKPOINT}`,
  );

  // The control: a slider that *is* feel must change the run, or the
  // test above proves nothing about which sliders are cosmetic.
  const feel = run(makeSim(traffic, { ...pair, seed: "hem-0007" }), (sim, t) => {
    if (t === 600) sim.setSliders({ ...DEFAULT_SLIDERS, yarnLenMult: 1.4, coyoteMs: 200 });
  });
  const feelDiff = feel.hash.findIndex((h, i) => h !== plain.hash[i]);
  ok("a feel slider does change the run", feelDiff >= 0, `diverged at tick ${feelDiff + 1}`);
  ok("…and only after it was applied", feelDiff + 1 > 600, `tick ${feelDiff + 1}`);
}

finish();
