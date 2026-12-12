import { CLASSIC, DEFAULT_SLIDERS, type Sliders } from "../sim/core/config";
import { TILE } from "../sim/core/constants";
import { emptyInput, type InputState } from "../sim/input";
import { StitchSim } from "../sim/sim";
import { parseLevel, type LevelDef } from "../sim/world/level";
import { bodyCenter } from "../sim/actor/knitbit";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { finish, ok } from "./harness";

/**
 * §10.8.3 — "Hold: agent stays on pin 10s while human crosses living
 * bridge" — plus the two ways the grip and the footing used to fail.
 *
 * The sim has no strand-as-platform yet, so what is actually measured is
 * the half of that sentence the brain owns: the agent takes a pin and
 * does not let go for ten seconds of game time while the human walks the
 * room. The other half belongs to whoever adds standable strands.
 *
 * The rest of the file is regression cover:
 *   · §5.4 hold-to-latch makes the yarn button a dead-man's switch. Any
 *     tick the brain leaves yarnHeld low pops its own strand, so Hold was
 *     the only mode that could stay on a ring at all.
 *   · §10.4's jump heuristic. The footing rule alone parks a companion on
 *     the lip of every needle pit for ever; without the reachability
 *     check it hops into the ones it cannot clear instead.
 */

const HOLD_TICKS = 600; // ten seconds at 60Hz

function row(n: number, f: (c: number) => string): string {
  let s = "";
  for (let c = 0; c < n; c++) s += f(c);
  return s;
}

/** Flat deck, one pin over the agent's head, human free to walk east. */
const PIN_ROOM: LevelDef = {
  id: "hold-room",
  name: "a ring and a long deck",
  agentModeHint: "hold",
  grid: [
    row(30, () => "."),
    row(30, (c) => (c === 10 ? "P" : ".")),
    row(30, () => "."),
    // The human stands under the ring so it can take it; the agent has to
    // share that same ring (§3.2.3, §10.5) rather than find a free one.
    row(30, (c) => (c === 10 ? "S" : c === 6 ? "Z" : ".")),
    row(30, () => "#"),
  ],
};

/** Deck with a needle pit of `width` tiles starting at column 12. */
function pitRoom(width: number): LevelDef {
  const l = 12;
  const r = l + width - 1;
  return {
    id: `pit-${width}`,
    name: `${width}-tile pit`,
    agentModeHint: "follow",
    grid: [
      row(40, () => "."),
      row(40, (c) => (c === 3 ? "Z" : c === 30 ? "S" : ".")),
      row(40, () => "."),
      row(40, (c) => (c >= l && c <= r ? "." : "#")),
      row(40, (c) => (c >= l && c <= r ? "^" : "#")),
      row(40, () => "#"),
    ],
  };
}

interface Run {
  latchedTicks: number;
  longestGrip: number;
  agentX: number;
  agentDeaths: number;
  hashes: number[];
}

function run(
  level: LevelDef,
  over: Partial<Sliders>,
  ticks: number,
  human: (sim: StitchSim, t: number) => InputState,
  seed = "hold",
): Run {
  const sliders: Sliders = { ...DEFAULT_SLIDERS, ...over };
  const sim = new StitchSim({
    level,
    movement: CLASSIC,
    sliders,
    seed,
    bodies: ["stitch", "circuit"],
  });
  const brain = new AgentBrain({
    id: "circuit",
    seed,
    graph: buildPlatformGraph(parseLevel(level), CLASSIC),
    mc: CLASSIC,
  });
  const out: Run = { latchedTicks: 0, longestGrip: 0, agentX: 0, agentDeaths: 0, hashes: [] };
  let grip = 0;
  for (let t = 0; t < ticks; t++) {
    const agent = brain.decide(buildWorldView(sim, "circuit"));
    const h = human(sim, t);
    brain.notePartnerInput(h);
    for (const e of sim.step({ stitch: h, circuit: agent })) {
      if (e.type === "unraveled" && e.body === "circuit") out.agentDeaths++;
    }
    if (sim.strands.circuit.phase === "latched") {
      out.latchedTicks++;
      grip++;
      out.longestGrip = Math.max(out.longestGrip, grip);
    } else {
      grip = 0;
    }
    if (sim.tick % 60 === 0) out.hashes.push(sim.hash());
  }
  out.agentX = bodyCenter(sim.bodies.circuit).x;
  return out;
}

/** A human who walks east and never touches the yarn. */
const walker = (sim: StitchSim): InputState => ({ ...emptyInput(sim.tick + 1), axisX: 1 });

/** A human who takes the ring overhead and hangs there, for Follow to copy. */
const swinger = (sim: StitchSim, t: number): InputState => ({
  ...emptyInput(sim.tick + 1),
  yarnPressed: t === 5,
  yarnHeld: t >= 5,
  aimX: 0,
  aimY: -1,
});

// ── §10.8.3 — Hold keeps the ring for ten seconds ─────────────────────

for (const holdToLatch of [false, true]) {
  const r = run(PIN_ROOM, { agentMode: "hold", holdToLatch }, HOLD_TICKS + 60, walker);
  ok(
    `Hold keeps the pin for 10s (holdToLatch=${holdToLatch})`,
    r.longestGrip >= HOLD_TICKS,
    `longest grip ${r.longestGrip} of ${HOLD_TICKS} ticks`,
  );
}

// ── §5.4 — the other modes must survive hold-to-latch too ─────────────
// Table 4.2's Follow copies P1's latch. Under hold-to-latch the brain
// used to pop it again on the very next tick, because every non-Hold
// branch emitted yarnHeld=false.

// The ring the human is on is the *only* ring in the room, so passing
// this also means the agent shared it (§3.2.3) instead of hunting for a
// free one — §10.5 puts the shared pin ahead of any other pin.

for (const holdToLatch of [false, true]) {
  const r = run(PIN_ROOM, { agentMode: "follow", holdToLatch }, 400, swinger);
  ok(
    `Follow shares P1's ring and keeps it (holdToLatch=${holdToLatch})`,
    r.longestGrip >= 60,
    `longest grip ${r.longestGrip} ticks, ${r.latchedTicks}/400 latched`,
  );
}

// ── §10.4 — the jump heuristic, both halves ───────────────────────────
// The partner stands at column 30 with a needle pit in between, so a
// companion that will not leave the lip never gets near its leash.

{
  const near = run(pitRoom(3), { agentMode: "follow" }, 900, () => emptyInput(0), "pit3");
  ok(
    "Follow hops a 3-tile needle pit instead of parking on the lip",
    near.agentX > TILE * 20 && near.agentDeaths === 0,
    `ended ${(near.agentX / TILE).toFixed(1)}t, deaths ${near.agentDeaths}`,
  );

  const far = run(pitRoom(6), { agentMode: "follow" }, 900, () => emptyInput(0), "pit6");
  ok(
    "Follow refuses a 6-tile pit rather than jumping into it",
    far.agentX < TILE * 13 && far.agentDeaths === 0,
    `ended ${(far.agentX / TILE).toFixed(1)}t, deaths ${far.agentDeaths}`,
  );
}

// ── §8.5 — same seed, same companion ──────────────────────────────────

{
  const a = run(pitRoom(3), { agentMode: "follow" }, 600, walker, "twice");
  const b = run(pitRoom(3), { agentMode: "follow" }, 600, walker, "twice");
  const same = a.hashes.length > 0 && a.hashes.every((h, i) => h === b.hashes[i]);
  ok("two live runs on one seed agree tick for tick", same, `${a.hashes.length} checkpoints`);

  const c = run(pitRoom(3), { agentMode: "follow" }, 600, walker, "different");
  const differs = c.hashes.findIndex((h, i) => h !== a.hashes[i]);
  ok(
    "and a different seed is a different companion",
    differs >= 0,
    differs >= 0 ? `parted at checkpoint ${differs}` : "the two seeds played identically",
  );
}

finish();
