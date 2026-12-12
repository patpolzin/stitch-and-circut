import { MENDING_ROOM } from "../levels/yarnbound";
import { makeKnitBit } from "../sim/actor/knitbit";
import { makeEncounter, stepEncounter } from "../sim/world/encounter";
import { encounterCue } from "../client/yarnbound/feedback";
import { emptyInput, finish, ok } from "./harness";

const def = MENDING_ROOM.level.encounter!;

function setup(hits: number) {
  const e = makeEncounter(def, hits);
  const bodies = { stitch: makeKnitBit("stitch", def.pads[0]), circuit: makeKnitBit("circuit", def.pads[1]) };
  bodies.stitch.grounded = bodies.circuit.grounded = true;
  const step = (pullHeld = false) => stepEncounter(e, bodies, ["stitch", "circuit"],
    { stitch: { ...emptyInput(1), pullHeld }, circuit: emptyInput(1) }, []);
  return { e, step };
}

for (const hits of [0, 1, 2]) {
  const { e, step } = setup(hits);
  let warned = "", start = -1, last = "";
  const labels: string[] = [];
  for (let tick = 1; tick < 400; tick++) {
    step();
    if (e.phase === "rest") break;
    if (e.phase === "warning" && last !== "warning") {
      warned = JSON.stringify(e.sweep);
      labels.push(encounterCue(e));
      start = tick;
    }
    if (e.phase === "sweep" && last !== "sweep") {
      ok("at least 800 ms to read the unchanged lane", tick - start >= 48 && JSON.stringify(e.sweep) === warned);
      ok("both handles remain safe", e.sweep.x > e.pads[0].x + 20 && e.sweep.x + e.sweep.w < e.pads[1].x - 20);
    }
    last = e.phase;
  }
  const expected = [["Ribbon sweep"], ["Left sweep", "Right sweep"], ["High loop", "Low loop"]][hits];
  ok("round " + (hits + 1) + " cues every attack", labels.length === expected.length &&
    expected.every((name, i) => labels[i].includes(name)));
  if (hits > 0) {
    const pair = setup(hits);
    for (let t = 0; t < 300 && pair.e.phase !== "open"; t++) pair.step(true);
    ok("paired hold opens after both beats", pair.e.phase === "open" && pair.e.beat === 1 && pair.e.hits === hits);
  }
}

const { e, step } = setup(0);
for (let miss = 0; miss < 5; miss++) {
  for (let t = 0; t < 42; t++) step(true);
  const duration = e.timer;
  ok("recovery gives another second per miss up to three", e.phase === "open" && duration === 360 + Math.min(3, miss) * 60);
  for (let t = 0; t < duration; t++) step();
  ok("timeouts never award a hit or a free pull", e.phase === "warning" && e.hits === 0 && e.charge === 0);
}
finish();
