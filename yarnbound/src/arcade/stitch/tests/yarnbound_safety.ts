import { ok, finish, emptyInput, StitchSim } from "./harness";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";

function room(aiPartner: boolean, far = false) {
  const grid = Array.from({ length: 23 }, (_, y) => Array(40).fill(y >= 17 ? "#" : "."));
  grid[16][far ? 29 : 12] = "S";
  grid[16][6] = "Z";
  grid[16][36] = "L";
  for (let x = 7; x < 10; x++) for (let y = 17; y < 21; y++) grid[y][x] = y === 20 ? "^" : ".";
  return new StitchSim({
    level: { id: "last-thread", name: "Last thread", yarnbound: true, grid: grid.map(r => r.join("")) },
    movement: ADVENTURE_MOVEMENT, sliders: ADVENTURE_SLIDERS, seed: "last-thread",
    startThreads: 1, aiPartner,
  });
}

// Miss the pit on the last thread without a reachable partner. Exercise
// the physical fall, save window and respawn via normal movement.
for (const ai of [true, false]) {
  const sim = room(ai, true);
  const events = [];
  for (let n = 0; n < 200; n++) {
    const circuit = { ...emptyInput(n + 1), axisX: n < 22 ? 1 : 0 };
    events.push(...sim.step({ circuit }));
  }
  ok("Circuit actually fell", events.some(e => e.type === "doomed" && e.body === "circuit"));
  if (ai) {
    ok("an AI fall respawns without charging a retry", !sim.outcome && sim.snapshot().threads === 1 &&
      sim.checkpointSave()?.stats.deaths === 0 && events.some(e => e.type === "respawned" && e.body === "circuit") &&
      !events.some(e => e.type === "unraveled"));
  } else {
    ok("human co-op keeps shared challenge accounting", sim.outcome?.result === "failed" && sim.outcome.stats.deaths === 1);
  }
}

const solo = room(true);
const start = solo.bodies.stitch.pos.x;
for (let n = 0; n < 75; n++) solo.step({ circuit: { ...emptyInput(n + 1), pullHeld: true } });
ok("AI cannot pull an idle player across a pit", solo.buddy.connected && solo.bodies.stitch.pos.x === start &&
  solo.bodies.stitch.grounded && !solo.buddy.puller);
solo.step({ circuit: { ...emptyInput(76), retryPressed: true } });
ok("AI cannot reset a run", !solo.outcome && solo.snapshot().threads === 1);
solo.step({ stitch: { ...emptyInput(77), retryPressed: true } });
ok("Stitch still owns challenge retries", solo.outcome?.result === "failed");

const catchSim = room(true);
let caught = false;
for (let n = 0; n < 180; n++) {
  const events = catchSim.step({
    stitch: { ...emptyInput(n + 1), axisX: caught ? 0 : -1 },
    circuit: { ...emptyInput(n + 1), pullHeld: true },
  });
  caught ||= events.some(e => e.type === "buddyCaught" && e.body === "stitch");
}
ok("the shared catch still rescues Stitch", caught && catchSim.bodies.stitch.grounded && !catchSim.outcome);
finish();
