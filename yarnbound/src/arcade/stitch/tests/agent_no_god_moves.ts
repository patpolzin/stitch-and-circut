import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CLASSIC, DEFAULT_SLIDERS, type Sliders } from "../sim/core/config";
import { emptyInput, type InputState } from "../sim/input";
import { StitchSim, type SimConfig } from "../sim/sim";
import { parseLevel } from "../sim/world/level";
import { BOX } from "../levels/box";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { finish, ok } from "./harness";

/**
 * §10.8.4 — "No god moves: zero tests may set agent position."
 *
 * Two proofs, because one alone is easy to fool.
 *
 * 1. Replay equivalence. Run the sim with the brain driving Circuit and
 *    record every InputState it emits. Then run a *fresh* sim on the same
 *    seed and level, feeding it those recordings with no brain attached
 *    at all. If the brain had ever reached past the InputState contract
 *    and nudged a position, a velocity or a strand, the second run would
 *    have no way to reproduce it and the hashes would part company.
 *
 * 2. Source scan. Replay equivalence catches a back channel that changed
 *    the outcome; this catches one that has not bitten yet. Nothing under
 *    sim/agent/ may assign into sim state.
 */

const RUN_TICKS = 900;
const CHECKPOINT = 60;
const MODES: Sliders["agentMode"][] = ["follow", "lead", "hold", "save", "mimic"];

/** A fixed, fidgety human: runs right, hops, and fires yarn periodically. */
function human(tick: number): InputState {
  const i = emptyInput(tick);
  i.axisX = tick % 240 < 200 ? 1 : -1;
  i.jumpPressed = tick % 37 === 0;
  i.jumpHeld = tick % 37 < 11;
  i.yarnPressed = tick % 91 === 0;
  i.aimX = 0.72;
  i.aimY = -0.69;
  return i;
}

function config(mode: Sliders["agentMode"]): SimConfig {
  return {
    level: BOX,
    movement: CLASSIC,
    sliders: { ...DEFAULT_SLIDERS, agentMode: mode },
    seed: "no-god-moves",
    bodies: ["stitch", "circuit"],
  };
}

// ── 1. replay equivalence ─────────────────────────────────────────────

for (const mode of MODES) {
  const live = new StitchSim(config(mode));
  const brain = new AgentBrain({
    id: "circuit",
    seed: "no-god-moves",
    graph: buildPlatformGraph(parseLevel(BOX), CLASSIC),
    mc: CLASSIC,
  });

  const agentTrack: InputState[] = [];
  const humanTrack: InputState[] = [];
  const liveHashes: number[] = [];

  for (let t = 0; t < RUN_TICKS; t++) {
    const view = buildWorldView(live, "circuit");
    const a = brain.decide(view);
    const h = human(live.tick + 1);
    brain.notePartnerInput(h);
    agentTrack.push({ ...a });
    humanTrack.push({ ...h });
    live.step({ stitch: h, circuit: a });
    if (live.tick % CHECKPOINT === 0) liveHashes.push(live.hash());
  }

  const replay = new StitchSim(config(mode));
  const replayHashes: number[] = [];
  for (let t = 0; t < RUN_TICKS; t++) {
    replay.step({ stitch: humanTrack[t], circuit: agentTrack[t] });
    if (replay.tick % CHECKPOINT === 0) replayHashes.push(replay.hash());
  }

  let firstBreak = -1;
  for (let i = 0; i < liveHashes.length; i++) {
    if (liveHashes[i] !== replayHashes[i]) {
      firstBreak = (i + 1) * CHECKPOINT;
      break;
    }
  }
  ok(
    `replay equivalence, mode ${mode} (${liveHashes.length} checkpoints)`,
    firstBreak < 0 && liveHashes.length > 0,
    firstBreak < 0 ? "" : `diverged at tick ${firstBreak}`,
  );

  // A brain that returned nothing but zeroes would replay perfectly and
  // prove nothing, so demand that it actually played.
  const acted = agentTrack.filter((i) => i.axisX !== 0 || i.jumpPressed || i.yarnPressed).length;
  ok(`mode ${mode} agent actually acted`, acted > RUN_TICKS / 20, `${acted}/${RUN_TICKS} live ticks`);
}

// ── 2. source scan ────────────────────────────────────────────────────

const AGENT_FILES = ["worldview.ts", "navgraph.ts", "steering.ts", "brain.ts"];

const agentDir = ["src/arcade/stitch/sim/agent", "apps/arcade/src/arcade/stitch/sim/agent"]
  .map((p) => resolve(process.cwd(), p))
  .find((p) => existsSync(p));

ok("agent sources located for scanning", agentDir !== undefined, agentDir ?? "not found");

/** `=` but not `==`, `===` or `=>`. */
const ASSIGN = String.raw`\s*[+\-*/]?=(?![=>])`;
const BANNED: { label: string; re: RegExp }[] = [
  { label: "writes a position", re: new RegExp(String.raw`\.pos${ASSIGN}`) },
  { label: "writes a position component", re: new RegExp(String.raw`\.pos\.[xy]${ASSIGN}`) },
  { label: "writes a velocity", re: new RegExp(String.raw`\.vel${ASSIGN}`) },
  { label: "writes a velocity component", re: new RegExp(String.raw`\.vel\.[xy]${ASSIGN}`) },
  { label: "writes a life state", re: new RegExp(String.raw`\.life${ASSIGN}`) },
  { label: "writes strand state", re: new RegExp(String.raw`\.(phase|attach|restLen|tension|fly)${ASSIGN}`) },
  { label: "mutates the sim", re: new RegExp(String.raw`\bsim\.[\w$]+(?:\.[\w$]+)*${ASSIGN}`) },
  { label: "uses unseeded randomness", re: /Math\.random|Date\.now|performance\.now/ },
];

if (agentDir) {
  for (const name of AGENT_FILES) {
    const path = resolve(agentDir, name);
    if (!existsSync(path)) {
      ok(`${name} exists`, false);
      continue;
    }
    const lines = readFileSync(path, "utf8").split("\n");
    const hits: string[] = [];
    lines.forEach((line, n) => {
      const code = line.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "");
      for (const b of BANNED) {
        if (b.re.test(code)) hits.push(`line ${n + 1} ${b.label}: ${line.trim()}`);
      }
    });
    ok(`${name} never writes sim state`, hits.length === 0, hits.join(" | "));
  }
}

finish();
