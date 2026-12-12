import { AdventureActions, autoTarget, onHandle } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, MENDING_ROOM } from "../levels/yarnbound";
import { TUG_TICKS } from "../sim/world/encounter";
import type { LevelDef } from "../sim/world/level";
import { StitchSim, finish, ok } from "./harness";

function room(handles = false): LevelDef {
  const grid = Array.from({ length: 25 }, (_, y) => Array(66).fill(y >= 20 ? "#" : "."));
  grid[19][40] = "S";
  grid[19][handles ? 51 : 37] = "Z";
  grid[13][40] = "P";
  grid[19][61] = "L";
  return {
    id: "context", name: "Two thumbs", yarnbound: true, grid: grid.map(row => row.join("")),
    encounter: handles ? MENDING_ROOM.level.encounter : undefined,
  };
}

function setup(toggle = false, handles = false) {
  const sim = new StitchSim({
    level: room(handles), seed: "context", movement: ADVENTURE_MOVEMENT, sliders: { ...ADVENTURE_SLIDERS },
  });
  const controls = new AdventureActions();
  controls.contextual = true;
  controls.toggleYarn = toggle;
  const yarn = (on: boolean, key = "yarn") => controls.state.set(key, "finger", on);
  const tick = () => {
    const stitch = controls.sample(sim, "stitch"), circuit = controls.sample(sim, "circuit");
    sim.step({ stitch, circuit });
    controls.state.consume();
    return { stitch, circuit };
  };
  const advance = (ticks: number) => { for (let n = 0; n < ticks; ++n) tick(); };
  advance(10);
  return { sim, controls, tick, advance, yarn };
}

{
  const { sim, yarn, tick, advance } = setup();
  yarn(true); yarn(false);
  ok("sub-frame tap fires at the highlighted ring", tick().stitch.yarnPressed);
  advance(20);
  ok("short tap parks without reeling", sim.strands.stitch.phase === "latched" && !tick().stitch.reel);
  yarn(true); yarn(false);
  ok("second tap lets go", tick().stitch.yarnPressed && sim.strands.stitch.phase === "retracting");
}
{
  const { sim, yarn, tick, advance } = setup();
  yarn(true); advance(11);
  ok("hold starts reeling on the twelfth tick", tick().stitch.reel === 1);
  const length = sim.strands.stitch.restLen;
  advance(8);
  ok("hold shortens the actual strand", sim.strands.stitch.restLen < length);
  yarn(false);
  ok("release after a hold detaches immediately", tick().stitch.yarnPressed && sim.strands.stitch.phase === "retracting");
  ok("release edge occurs once", !tick().stitch.yarnPressed);
}
{
  const { sim, controls, tick, advance, yarn } = setup(true);
  yarn(true); yarn(false);
  advance(20);
  ok("accessible tap keeps reeling without a held thumb", tick().stitch.reel === 1);
  yarn(true); yarn(false);
  ok("accessible second tap releases", tick().stitch.yarnPressed && sim.strands.stitch.phase === "retracting");
  advance(40);
  yarn(true, "p2yarn"); yarn(false, "p2yarn");
  advance(20);
  const both = tick();
  ok("toggle belongs only to the activating seat", both.circuit.reel === 1 && !both.stitch.reel);
  controls.resetActions();
  ok("backgrounding stops automatic reeling", !tick().circuit.reel);
}
{
  const { sim, tick, yarn, advance } = setup(true);
  yarn(true); yarn(false); tick();
  yarn(true); yarn(false); tick();
  advance(30);
  ok("toggle-off in flight cannot leave a parked latch", sim.strands.stitch.phase === "idle");
}
for (const toggle of [false, true]) {
  const { sim, yarn, tick, advance } = setup(toggle, true);
  const label = toggle ? "toggle" : "hold";
  ok(label + " handle takes priority over an overhead ring", onHandle(sim, "stitch") && !autoTarget(sim, "stitch"));
  yarn(true);
  if (toggle) yarn(false);
  const first = tick();
  ok(label + " requests only a paired tug", !!first.stitch.pullHeld && !first.stitch.yarnPressed && !sim.buddy.puller);
  advance(TUG_TICKS - 1);
  ok(label + " opens the shell with one Yarn control", sim.snapshot().encounter?.phase === "open");
  ok(label + " cannot haul the partner when the handle disengages", !tick().stitch.pullHeld && !sim.buddy.puller);
}
{
  const { sim, controls, tick } = setup();
  const friend = sim.bodies.circuit;
  friend.life = "doomed";
  friend.doomTicks = 30;
  ok("stable footing invites a rescue without pressing Yarn", !!controls.sample(sim, "stitch").pullHeld);
  controls.state.set("jump", "finger", true);
  ok("a deliberate jump never initiates an automatic haul", !tick().stitch.pullHeld);
}
finish();
