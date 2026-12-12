import { endlessCourse, legSeed, parseLegSeed } from "../levels/endless";
import { ADVENTURE_MOVEMENT, COURSES } from "../levels/yarnbound";
import { auditLevel } from "../sim/world/authoring";
import { duet } from "../sim/world/duets";
import { parseLevel } from "../sim/world/level";
import { finish, ok } from "./harness";
import { traverse } from "./_endlessRoute";

const seed = "Buttonwood";
const original = JSON.stringify(COURSES);
for (const n of [1, 36, 37, 1000000, Number.MAX_SAFE_INTEGER]) {
  const parsed = parseLegSeed(legSeed(seed, n));
  ok("seek directly to leg " + n, parsed?.seed === seed && parsed.leg === n);
}
for (const invalid of ["yarnbound-2026", "endless:v2:q:1", "endless:v1::1", "endless:v1:q:01",
  "endless:v1:q:0", "endless:v1:q:1.2", "endless:v1:q:1:extra", "endless:v1:q:9007199254740992"]) {
  ok("reject malformed or unsupported recording " + invalid, parseLegSeed(invalid) === null);
}
const names = new Set<string>(), pairs = new Set<string>();
const elapsed: number[] = [];
for (let leg = 1; leg <= 36; leg++) {
  const course = endlessCourse(seed, leg);
  const { level } = course, label = course.number + " " + level.name;
  const simSeed = legSeed(seed, leg);
  const parsed = parseLevel(level);
  names.add(level.name);
  pairs.add(level.id.split("-").slice(1, 3).join("/"));
  const findings = auditLevel(level, ADVENTURE_MOVEMENT).findings;
  ok(label + " has clear landings, legal timing and a complete paired ride",
    !findings.length && !!parsed.spawns.stitch && !!parsed.spawns.circuit && !!duet(level) &&
    parsed.terminals.length === 2 && parsed.looms.length === 3 && level.spools?.length === 3,
    findings.length ? JSON.stringify(findings) : "");
  const low = traverse(course, simSeed, false);
  elapsed.push(low.sim.tick);
  ok(label + " low road finishes with Circuit and no losses",
    low.sim.outcome?.result === "complete" && !low.sim.outcome.stats.deaths && low.sim.snapshot().threads === 1, low.sim.tick + " ticks");
  const high = traverse(course, simSeed, true);
  const snap = high.sim.snapshot();
  ok(label + " detour earns the arc and pocket spools, weaves, finds both secrets and finishes",
    high.sim.outcome?.result === "complete" && !high.sim.outcome.stats.deaths && snap.threads === 1 &&
    snap.spoolsTaken.includes(1) && snap.spoolsTaken.includes(2) &&
    snap.circuitsClosed.includes("b") && snap.discoveries.length === 2, high.sim.tick + " ticks");
  if (leg <= 6) {
    const sling = traverse(course, simSeed, false, true);
    ok(label + " can sling from the new ring and finish", sling.latched && sling.sim.outcome?.result === "complete");
  }
  if (leg % 6 === 0) {
    const again = traverse(endlessCourse(seed, leg), simSeed, false);
    ok(label + " same seed reproduces the full run with a fresh AI",
      JSON.stringify(low.hashes) === JSON.stringify(again.hashes) &&
      JSON.stringify(low.sim.snapshot()) === JSON.stringify(again.sim.snapshot()));
  }
}
ok("all 36 entrance and exit combinations are distinct", pairs.size === 36 && names.size === 36,
  "low route " + Math.min(...elapsed) + "–" + Math.max(...elapsed) + " ticks");

// Audit a second deck at the highest pressure, including the relief cadence.
const later = Array.from({ length: 36 }, (_, i) => endlessCourse("LongRun9", 3601 + i));
ok("late legs retain a safe way through", later.every(({ level }) => !auditLevel(level, ADVENTURE_MOVEMENT).findings.length));
ok("every fifth leg offers relief", later.every(({ level }, i) =>
  level.cycles!.filter(c => c.id.startsWith("crossing-")).length === [0, 1, 1, 2, 2][i % 5]));
ok("two run IDs give different decks", later.map(c => c.level.name).join() !== [...names].join());
ok("creating and playing legs never changes campaign content", JSON.stringify(COURSES) === original);
finish();
