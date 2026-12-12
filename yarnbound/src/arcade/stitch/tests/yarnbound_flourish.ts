import { Flourish } from "../client/yarnbound/flourish";
import { AdventureActions, autoTarget } from "../client/yarnbound/input";
import { endlessCourse } from "../levels/endless";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, COURSES } from "../levels/yarnbound";
import type { SimEvent } from "../sim/core/events";
import { finish, ok, StitchSim } from "./harness";

const make = (level = COURSES[0].level) => new StitchSim({
  level, seed: "flourish", movement: ADVENTURE_MOVEMENT, sliders: ADVENTURE_SLIDERS,
  startThreads: 5, checkpointRetries: true,
});

// The actual contextual shot, Jump and landing, with an unscored shadow simulation.
function opening(level: typeof COURSES[number]["level"]) {
  const sim = make(level), shadow = make(level), score = new Flourish();
  const controls = new AdventureActions();
  controls.contextual = true;
  controls.state.set("right", "left thumb", true);
  let jump = 0, used = false, landed = false;
  for (let tick = 1; tick <= 130; tick++) {
    const latched = sim.strands.stitch.phase === "latched";
    if (latched && !used) { used = true; jump = 32; }
    controls.state.set("yarn", "right thumb", !used && !!autoTarget(sim, "stitch"));
    controls.state.set("jump", "right thumb", jump-- > 0);
    const stitch = controls.sample(sim, "stitch");
    const events = sim.step({ stitch });
    shadow.step({ stitch });
    score.step(sim, events);
    controls.state.consume();
    if (sim.hash() !== shadow.hash()) throw Error("Scoring changed physics");
    if (score.summary().swings > 0 && !landed) {
      if (!sim.bodies.stitch.grounded) throw Error("Sling counted before landing");
      landed = true;
    }
  }
  return score.summary();
}
const meadow = opening(COURSES[0].level);
ok("Buttonwood awards a real pin sling on landing", meadow.swings === 1 && meadow.points >= 100, JSON.stringify(meadow));
ok("same moves, same points", JSON.stringify(opening(COURSES[0].level)) === JSON.stringify(meadow));
const leg = endlessCourse("granny", 1).level;
ok("endless leg replay is deterministic", JSON.stringify(opening(leg)) === JSON.stringify(opening(leg)));

const sim = make(), score = new Flourish();
function tick(...events: SimEvent[]) {
  sim.tick++;
  score.step(sim, events);
  return score.summary();
}
const pin: SimEvent = { type: "latched", body: "stitch", to: "pin", pinId: 1 };
const release: SimEvent = { type: "released", body: "stitch" };
const hero = sim.bodies.stitch;
hero.grounded = true;
tick(pin);
ok("tapping a parked line on the ground cannot farm points", tick(release).chain === 0);
hero.grounded = false;
tick(pin);
tick(release);
tick({ type: "doomed", body: "stitch" });
hero.grounded = true;
ok("a failed sling stays unscored", tick().swings === 0);
hero.grounded = false;
tick(pin); tick(release);
hero.grounded = true;
ok("a later clean attempt still counts", tick().points === 100);
hero.grounded = false;
tick(pin); tick(release);
hero.grounded = true;
ok("reusing the same pin never stacks points", tick().swings === 1);
const crab: SimEvent = { type: "stomped", body: "circuit", enemy: 3 };
ok("one crab, one shared reward", tick(crab, crab).points === 300 && score.summary().stomps === 1);
const catchEvent: SimEvent = { type: "buddyCaught", body: "stitch", by: "circuit" };
hero.grounded = false;
tick(catchEvent, { type: "saved", body: "stitch", by: "circuit" });
ok("rescues wait for safe footing", score.summary().assists === 0);
hero.grounded = true;
tick();
ok("a catch and save share one reward until the next loom", tick(catchEvent).assists === 1);
tick({ type: "circuitClosed", circuitId: "b" });
const at = { x: 0, y: 0 };
tick({ type: "spoolTaken", body: "stitch", spool: 0, at });
const total = tick({ type: "skyThread", body: "circuit", at });
ok("the chain keeps growing after scoring caps at fivefold", total.best === 6 && total.multiplier === 5 &&
  total.points === 3000 && total.finds === 2 && total.assists === 2);
total.points = 0;
ok("summaries do not expose live state", score.summary().points === 3000);
for (let i = 0; i < 360; i++) tick(crab);
ok("exploring gets six seconds of grace", score.summary().chain === 6);
ok("repeat stomps cannot refresh the timer", tick(crab).chain === 0 && score.summary().points === 3000);
tick({ type: "buttonTaken", body: "stitch", count: 10 });
tick({ type: "unraveled", body: "stitch", threadsLeft: 3 });
ok("a retry clears the chain and keeps the bank and best", score.summary().chain === 0 &&
  score.summary().points === 3050 && score.summary().best === 6);
ok("previous rewards cannot be collected again after retry", tick(crab).chain === 0);
finish();
