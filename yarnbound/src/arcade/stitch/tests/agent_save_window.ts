import { Rng } from "@/arcade/engine/rng";
import { CLASSIC, DEFAULT_SLIDERS, type Sliders } from "../sim/core/config";
import { ticksFromMs } from "../sim/core/constants";
import { emptyInput, type InputState } from "../sim/input";
import { StitchSim } from "../sim/sim";
import { parseLevel, type LevelDef } from "../sim/world/level";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { finish, ok } from "./harness";

/**
 * §10.8.2 — the headline agent test.
 *
 * "Save window: human walks off a 6-tile needle pit; agent latches human
 * or pin in grace time ≥70% of 20 trials."
 *
 * The human is scripted to walk straight off the edge; the agent starts on
 * solid ground within latch range and is given nothing but a WorldView.
 * Twenty seeds change the agent's own nerve and standoff, where it starts,
 * and how long the human dawdles before setting off — so the twenty runs
 * are twenty different falls, not one fall counted twenty times.
 */

/** Pit is columns 8–13: six tiles of needles, exactly as the doc asks. */
const PIT_L = 8;
const PIT_R = 13;

function saveRoom(humanCol: number, agentCol: number): LevelDef {
  const spawnRow = row((c) => (c === humanCol ? "S" : c === agentCol ? "Z" : "."));
  const ledge = row((c) => (c >= PIT_L && c <= PIT_R ? "." : "#"));
  const needles = row((c) => (c >= PIT_L && c <= PIT_R ? "^" : "#"));
  return {
    id: "save-window",
    name: "needle pit",
    agentModeHint: "save",
    // Both bodies spawn a short drop above the ledge rather than flush on
    // it: a box that starts one pixel inside the floor gets ejected
    // sideways by the first horizontal sweep, which is a level-authoring
    // rule, not something the agent should have to survive.
    grid: [row(() => "."), spawnRow, row(() => "."), ledge, needles, row(() => "#")],
  };
}

function row(f: (c: number) => string): string {
  let s = "";
  for (let c = 0; c < 40; c++) s += f(c);
  return s;
}

const sliders: Sliders = { ...DEFAULT_SLIDERS, agentMode: "save" };

interface Trial {
  saved: boolean;
  doomed: boolean;
  /** Ticks between the human being doomed and the agent's line landing. */
  graceTicks: number;
  setup: string;
}

function runTrial(seed: string): Trial {
  const r = new Rng(seed);
  // Both lips are fair game: the agent may be behind the human or across
  // the pit from it, and either way it has to get itself into range.
  const agentCol = r.pick([5, 6, 7, 15, 16, 17]);
  const delay = r.range(0, 20);
  // A stroll and a run leave the ledge at different speeds and therefore
  // cross the lip at different points over the needles.
  const pace = r.pick([0.55, 0.8, 1]);
  const level = saveRoom(2, agentCol);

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

  const out: Trial = {
    saved: false,
    doomed: false,
    graceTicks: -1,
    setup: `agent@col${agentCol} delay=${delay} pace=${pace}`,
  };
  let doomTick = -1;
  for (let t = 0; t < 400; t++) {
    const view = buildWorldView(sim, "circuit");
    const agent = brain.decide(view);
    const human: InputState = { ...emptyInput(sim.tick + 1), axisX: t >= delay ? pace : 0 };
    brain.notePartnerInput(human);

    for (const e of sim.step({ stitch: human, circuit: agent })) {
      if (e.type === "doomed" && e.body === "stitch") {
        out.doomed = true;
        doomTick = sim.tick;
      }
      if (e.type === "saved" && e.body === "stitch") {
        out.saved = true;
        out.graceTicks = doomTick < 0 ? 0 : sim.tick - doomTick;
      }
      if (e.type === "unraveled" && e.body === "stitch") return out;
    }
    if (out.saved) return out;
  }
  return out;
}

const trials: Trial[] = [];
for (let i = 0; i < 20; i++) trials.push(runTrial(`save-trial-${i}`));

const saves = trials.filter((t) => t.saved).length;
const dooms = trials.filter((t) => t.doomed).length;
const caught = trials.filter((t) => t.saved).map((t) => t.graceTicks);
const window = ticksFromMs(CLASSIC.saveWindowMs);

console.log(`save window: ${saves}/20 trials rescued (${dooms}/20 reached the grace window)`);
if (caught.length > 0) {
  console.log(
    `  caught between ${Math.min(...caught)} and ${Math.max(...caught)} ticks into a ${window}-tick window`,
  );
}
trials.forEach((t, i) => {
  if (!t.saved) console.log(`  miss  trial ${i}: doomed=${t.doomed}  ${t.setup}`);
});

ok("the human actually falls in every trial", dooms === 20, `${dooms}/20`);
ok(
  "every catch lands inside the grace window",
  caught.every((c) => c >= 0 && c <= window),
  `max ${caught.length > 0 ? Math.max(...caught) : 0} of ${window}`,
);
ok("agent saves ≥70% of falls (§10.8.2)", saves >= 14, `${saves}/20`);

finish();
