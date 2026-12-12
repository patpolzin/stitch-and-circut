import { ok, finish, emptyInput, StitchSim } from "./harness";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
import { AdventureActions } from "../client/yarnbound/input";
import { bodyCenter } from "../sim/actor/knitbit";
import { dist } from "../sim/core/math";
import type { LevelDef } from "../sim/world/level";
import type { InputState } from "../sim/input";
import type { BodyId } from "../sim/types";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";

function room(build: (grid: string[][]) => void): LevelDef {
  const g = Array.from({ length: 25 }, (_, y) => Array(40).fill(y >= 20 ? "#" : "."));
  g[19][8] = "S"; g[19][2] = "Z"; g[19][37] = "L";
  build(g);
  return { id: "buddy-check", name: "Two independent threads", yarnbound: true, grid: g.map(r => r.join("")) };
}
function make(level: LevelDef) {
  return new StitchSim({ level, movement: ADVENTURE_MOVEMENT, sliders: { ...ADVENTURE_SLIDERS }, seed: "buddy", checkpointRetries: true });
}
function pit(g: string[][], start: number, width: number) {
  for (let y = 20; y < 24; y++) for (let x = start; x < start + width; x++) g[y][x] = y === 23 ? "^" : ".";
}

// Exercise real sampled controls and a live projectile: PULL cannot steal YARN.
const swingRoom = room(g => { g[13][9] = "P"; pit(g, 10, 3); });
for (const player of ["stitch", "circuit"] as BodyId[]) {
  const level = player === "stitch" ? swingRoom : {
    ...swingRoom, grid: swingRoom.grid.map(r => r.replace(/S|Z/g, c => c === "S" ? "Z" : "S")),
  };
  const sim = make(level), actions = new AdventureActions(), prefix = player === "stitch" ? "" : "p2";
  const friend = player === "stitch" ? "circuit" : "stitch";
  const startGap = dist(bodyCenter(sim.bodies[player]), bodyCenter(sim.bodies[friend]));
  actions.state.set(prefix + "yarn", "finger:yarn", true);
  actions.state.set(prefix + "tow", "finger:pull", true);
  const tape: Partial<Record<BodyId, InputState>>[] = [];
  let simultaneous = 0;
  for (let n = 0; n < 25; n++) {
    const input = { [player]: actions.sample(sim, player) };
    tape.push(input); sim.step(input); actions.state.consume();
    if (sim.strands[player].phase === "latched" && sim.strands[player].attach.kind === "pin" && sim.buddy.puller === player) simultaneous++;
  }
  ok(`${player}: a real ring shot and buddy pull coexist`, simultaneous >= 12);
  ok(`${player}: pulling actually brings the other body closer`, dist(bodyCenter(sim.bodies[player]), bodyCenter(sim.bodies[friend])) < startGap - 20);
  actions.state.set(prefix + "tow", "finger:pull", false);
  const released = { [player]: actions.sample(sim, player) }; tape.push(released); sim.step(released); actions.state.consume();
  ok(`${player}: releasing PULL keeps the ring attached`, sim.strands[player].phase === "latched" && sim.strands[player].attach.kind === "pin" && sim.buddy.puller === null);
  actions.state.set(prefix + "tow", "finger:pull", true);
  actions.state.set(prefix + "right", "finger:move", true);
  for (let n = 0; n < 155; n++) {
    if (n === 25) actions.state.set(prefix + "jump", "finger:jump", true);
    if (n === 65) actions.state.set(prefix + "jump", "finger:jump", false);
    const input = { [player]: actions.sample(sim, player) }; tape.push(input); sim.step(input); actions.state.consume();
  }
  ok(`${player}: sling plus buddy haul takes both players across the pit`,
    sim.bodies[player].pos.x > 13 * 16 && sim.bodies[friend].pos.x > 13 * 16 &&
    sim.bodies[player].life === "alive" && sim.bodies[friend].life === "alive");
  const replay = make(level); for (const input of tape) replay.step(input);
  ok(`${player}: both strands and their outcome replay exactly`,
    replay.hash() === sim.hash() && JSON.stringify(replay.snapshot()) === JSON.stringify(sim.snapshot()));
}

// A real walk into a pit: the idle friend catches and lifts, without a button.
const shared = make(swingRoom), sharedControls = new AdventureActions();
sharedControls.state.set("yarn", "p1", true); sharedControls.state.set("p2yarn", "p2", true);
for (let n = 0; n < 20; n++) {
  shared.step({ stitch: sharedControls.sample(shared, "stitch"), circuit: sharedControls.sample(shared, "circuit") });
  sharedControls.state.consume();
}
const brain = new AgentBrain({ id: "circuit", seed: "buddy", graph: buildPlatformGraph(shared.level, shared.movement), mc: shared.movement });
shared.step({ stitch: { ...emptyInput(shared.tick + 1), pullHeld: true } });
const reply = brain.decide(buildWorldView(shared, "circuit"));
shared.step({ stitch: { ...emptyInput(shared.tick + 1), pullHeld: true }, circuit: reply });
ok("Circuit releases its own ring when asked to join a buddy haul", reply.yarnPressed && shared.strands.circuit.phase === "retracting" && shared.strands.stitch.phase === "latched");

const rescue = make(room(g => { g[19][2] = "."; g[19][7] = "Z"; pit(g, 10, 3); }));
let caught = false, rescuerMoved = false;
const braceX = rescue.bodies.circuit.pos.x;
for (let n = 0; n < 200; n++) {
  const h = emptyInput(rescue.tick + 1); h.axisX = caught ? 0 : 1;
  const events = rescue.step({ stitch: h }); caught ||= events.some(e => e.type === "buddyCaught" && e.body === "stitch");
  rescuerMoved ||= Math.abs(rescue.bodies.circuit.pos.x - braceX) > .01;
}
ok("the buddy line catches a fall without giving up a grapple or pressing PULL", caught);
ok("automatic hauling lifts a friend over the lip and onto solid ground", rescue.bodies.stitch.life === "alive" && rescue.bodies.stitch.grounded &&
  (bodyCenter(rescue.bodies.stitch).x < 10 * 16 || bodyCenter(rescue.bodies.stitch).x > 13 * 16));
ok("a rescue does not drag the braced player off the ledge", !rescuerMoved);
ok("the safety line relaxes after its friend is safe", rescue.buddy.catcher === null && rescue.buddy.puller === null);

const wall = make(room(g => { g[19][2] = "."; g[19][13] = "Z"; for (let y = 0; y < 20; y++) g[y][10] = "#"; }));
const wallX = wall.bodies.circuit.pos.x;
for (let n = 0; n < 90; n++) wall.step({ stitch: { ...emptyInput(n + 1), pullHeld: true } });
ok("a blocked buddy line cannot haul a partner through a wall", !wall.buddy.connected && wall.bodies.circuit.pos.x === wallX);
const far = make(room(g => { g[19][2] = "."; g[19][25] = "Z"; }));
far.step({ stitch: { ...emptyInput(1), pullHeld: true } });
ok("the buddy winch respects its range", !far.buddy.connected && far.buddy.puller === null);

// Walk-level rewards and head contact work without adding a global coin magnet.
const collect = make(room(g => {
  g[19][8] = "."; g[19][4] = "S";
  for (let x = 7; x <= 10; x++) g[19][x] = "o";
  g[18][11] = "o"; g[15][9] = "o";
}));
let jumps = 0;
for (let n = 0; n < 70; n++) jumps += collect.step({ stitch: { ...emptyInput(n + 1), axisX: 1 } }).filter(e => e.type === "jumped").length;
ok("walking collects all ground buttons and buttons touched by the helmet", collect.snapshot().buttons === 5 && jumps === 0);
ok("a genuinely elevated button still requires a jump", collect.snapshot().buttonsLeft.length === 1);

// Empty-ring input does nothing, and crossing Circuit does not hijack a shot.
const noRing = make(room(() => {})), controls = new AdventureActions();
controls.state.set("yarn", "tap", true);
ok("YARN does not fire blindly when no highlighted ring is reachable", !controls.sample(noRing, "stitch").yarnPressed);
const shot = make(room(g => { g[19][8] = "P"; g[19][4] = "S"; g[19][2] = "."; g[19][6] = "Z"; }));
const shotControls = new AdventureActions(); shotControls.state.set("yarn", "tap", true);
for (let n = 0; n < 12; n++) { shot.step({ stitch: shotControls.sample(shot, "stitch") }); shotControls.state.consume(); }
ok("Circuit standing in front of a ring does not intercept the grapple", shot.strands.stitch.phase === "latched" && shot.strands.stitch.attach.kind === "pin");
controls.resetActions();
ok("pausing clears the new pull action and all pending gestures", !controls.sample(noRing, "stitch").pullHeld && !controls.sample(noRing, "stitch").yarnPressed);
finish();
