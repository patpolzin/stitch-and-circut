import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * The whole acceptance suite (Table 9.1 + §10.8), in one command.
 *
 * This is the only file under `stitch/` that touches Node — it is a
 * runner, not the game. Everything it runs is DOM-free by construction,
 * which is the reason the design document's acceptance tests are
 * executable at all.
 */

const SUITES: { file: string; what: string }[] = [
  { file: "yarnbound_friendship", what: "safe gestures, favorite moves and durable preferences" },
  { file: "yarnbound_flow", what: "precision releases, scrambles and retained momentum" },
  { file: "yarnbound_team", what: "solo and two-seat team moves from the practice spawn" },
  { file: "yarnbound_wonders", what: "six mastery routes and alternate hidden rooms" },
  { file: "yarnbound_album", what: "ribbon awards, crests, saves and tab reconciliation" },
  { file: "yarnbound_guardians", what: "new guardian mechanics and co-op consent" },
  { file: "yarnbound_patterns", what: "temporary pattern effects and rollback" },
  { file: "yarnbound_tapestry", what: "weekly expeditions, tailored paths and fork choices" },
  { file: "yarnbound_village", what: "restoration, friendship flags and seasonal gardens" },
  { file: "yarnbound_racing", what: "split times, share links and trial ghosts" },
  { file: "yarnbound_endless", what: "seeded pairings and course routes" },
  { file: "yarnbound_flourish", what: "linking moves without changing the simulation" },
  { file: "yarnbound_sling", what: "buffered release timing" },
  { file: "yarnbound_slide", what: "slide from Yarn onto Jump" },
  { file: "yarnbound_tryon", what: "previewing outfits without spending" },
  { file: "yarnbound_weave", what: "endless scores, bonuses and saved runs" },
  { file: "yarnbound_director", what: "musical peaks, relief and recovery" },
  { file: "yarnbound_arc", what: "tap and held jump arcs" },
  { file: "yarnbound_boost", what: "helmet jumps with a stationary partner" },
  { file: "yarnbound_circle", what: "resident quests and swatches" },
  { file: "yarnbound_companion", what: "partner climbing and navigation" },
  { file: "yarnbound_context", what: "three-control input and ring handling" },
  { file: "yarnbound_daily", what: "first-attempt reservation and interruption" },
  { file: "yarnbound_duets", what: "two-partner lifts and high routes" },
  { file: "yarnbound_gestures", what: "tap, swipe and cancellation" },
  { file: "yarnbound_knots", what: "three Tanglekeeper patterns" },
  { file: "yarnbound_log", what: "append-only match events" },
  { file: "yarnbound_memory", what: "bounded local recollections" },
  { file: "yarnbound_polish", what: "phone comfort and visual checks" },
  { file: "yarnbound_release", what: "seeded three-control clears and replay hashes" },
  { file: "yarnbound_replay_worker", what: "worker replay verification" },
  { file: "yarnbound_rescue", what: "catch and recovery" },
  { file: "yarnbound_routes", what: "seeded course runs" },
  { file: "yarnbound_safety", what: "AI loss invariants" },
  { file: "yarnbound_self_rescue", what: "self-rescue priority" },
  { file: "yarnbound_spoolworks", what: "repeated bank catch regression" },
  { file: "yarnbound_tab", what: "cross-tab progress reconciliation" },
  { file: "yarnbound_tug", what: "contextual handle pulls" },
  { file: "yarnbound_wardrobe", what: "earned cosmetics and unlocks" },
  { file: "yarnbound_touch", what: "multi-touch ownership, sliding, native interruption, cancellation and local device diagnostics" },
  { file: "yarnbound_encounters", what: "enemy intent, stomp chains, cooperative Tanglekeeper, persistence and cosmetic reactions" },
  { file: "yarnbound_intent", what: "deliberate companion following, obstacle hops, settling and immediate help" },
  { file: "yarnbound_adventure", what: "expanded chapters, secret discovery persistence, safe practice and woven paths" },
  { file: "yarnbound_world", what: "moving supports, slopes, readable cycles, badges, camera zones and authoring validation" },
  { file: "yarnbound_comfort", what: "mobile control remapping, touch bounds, checkpoint resume and accessible feedback" },
  { file: "yarnbound_buddy", what: "independent swing/pull, automatic catches, wall-safe hauling and natural pickups" },
  { file: "yarnbound", what: "Yarnbound — courses, companion completion, touch state, springs and progression" },
  { file: "d1_movement", what: "D1 — Mario dialect: apex, coyote, buffer, one-ways" },
  { file: "d2_strand", what: "D2 — fire, fly, stick, swing, release" },
  { file: "d3_pair", what: "D3 — two bodies: tow, shared pin, capped pull" },
  { file: "d4_unravel", what: "D4 — unravel, the loom, the save window" },
  { file: "circuit_close", what: "D7 — circuit close, scissors, belts" },
  { file: "levels", what: "the islands parse, teach in order, and are walkable" },
  { file: "determinism", what: "same seed, same game (§8.5)" },
  { file: "loopmath", what: "the fixed timestep holds at any frame rate" },
  { file: "d8_client", what: "D8 — input latching, the save, the ghost tape, the ping lexicon" },
  { file: "render_smoke", what: "every pack has a complete, legible palette" },
  { file: "render_camera", what: "D6 — the co-op camera, the pips, the pads, the pool" },
  { file: "agent_save_window", what: "§10.8.2 — the agent catches ≥70% of falls" },
  { file: "agent_hold", what: "§10.8.3 — the agent keeps its pin, and its footing" },
  { file: "agent_no_god_moves", what: "§10.8.4 — the agent never writes state" },
];

const here = new URL(".", import.meta.url).pathname;

/** Not suites: the runner itself, and the harness they all import. */
const NOT_A_SUITE = new Set(["runAll", "harness"]);

/**
 * The declared build order first, then anything else in the folder.
 *
 * A hand-written list is the readable order, but a hand-written list is
 * also how a suite goes missing: someone adds a file, forgets the entry,
 * and the runner reports green over a test nobody ran. So the folder is
 * the authority on *what* runs; SUITES is only the authority on the
 * order it runs in and the sentence printed above it.
 */
function discover(): { file: string; what: string }[] {
  const declared = new Set(SUITES.map((s) => s.file));
  const extra = readdirSync(here)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => f.slice(0, -3))
    .filter((f) => !declared.has(f) && !NOT_A_SUITE.has(f) && !f.startsWith("_"))
    .sort()
    .map((file) => ({ file, what: "undeclared — add it to SUITES" }));
  return [...SUITES, ...extra];
}

const results: { file: string; ok: boolean; checks: number }[] = [];

for (const suite of discover()) {
  const path = join(here, `${suite.file}.ts`);
  if (!existsSync(path)) {
    console.log(`SKIP  ${suite.file} (missing)`);
    results.push({ file: suite.file, ok: false, checks: 0 });
    continue;
  }
  process.stdout.write(`\n── ${suite.file} — ${suite.what}\n`);
  let out = "";
  let ok = true;
  try {
    out = execFileSync(process.execPath, ["--import", "tsx", path], {
      encoding: "utf8",
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (e) {
    ok = false;
    out = String((e as { stdout?: string }).stdout ?? e);
  }
  const checks = (out.match(/^PASS/gm) ?? []).length;
  const failed = out.match(/^FAIL.*/gm) ?? [];
  if (failed.length > 0) ok = false;
  // A suite that exits clean having asserted nothing is not a pass — it
  // is a suite that did not run.
  if (checks === 0) {
    ok = false;
    console.log(`  no checks — the suite asserted nothing`);
  }
  for (const line of failed) console.log(`  ${line}`);
  console.log(`  ${ok ? "ok" : "FAILED"} — ${checks} checks`);
  results.push({ file: suite.file, ok, checks });
}

const total = results.reduce((n, r) => n + r.checks, 0);
const bad = results.filter((r) => !r.ok);
console.log(`\n${"─".repeat(52)}`);
for (const r of results) {
  console.log(`${r.ok ? "  ok  " : " FAIL "} ${r.file.padEnd(20)} ${String(r.checks).padStart(4)} checks`);
}
console.log(
  `\n${results.length - bad.length}/${results.length} suites, ${total} checks${bad.length ? ` — failing: ${bad.map((b) => b.file).join(", ")}` : ""}`,
);
process.exit(bad.length === 0 ? 0 : 1);
