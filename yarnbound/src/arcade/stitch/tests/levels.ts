import { BODY_H, BODY_W, TILE } from "../sim/core/constants";
import { dist, type Vec2 } from "../sim/core/math";
import { parseLevel, type LevelDef, type ParsedLevel } from "../sim/world/level";
import { Tile, type Tilemap } from "../sim/world/tiles";
import { HUB, ISLAND0, ISLAND1, ISLAND_ORDER, LEVELS, levelById } from "../levels";
import { CLASSIC, emptyInput, finish, makeSim, ok } from "./harness";

/**
 * M06 acceptance — the islands are playable, not merely pretty.
 *
 * A level passes when a body can stand where it spawns, when every pin it
 * asks you to latch is inside the strand from somewhere you can stand,
 * when its vocabulary is the one §6.1 licenses, and when a dumb runner
 * holding right can actually get somewhere. Everything here reads the
 * shipping grids; there is no test fixture to drift out of sync.
 */

const YARN_PX = CLASSIC.yarnMaxLenTiles * TILE;

/** A tile you could be standing on: open air with a floor beneath it. */
function standables(map: Tilemap): Vec2[] {
  const out: Vec2[] = [];
  for (let cy = 0; cy < map.rows; cy++) {
    for (let cx = 0; cx < map.cols; cx++) {
      if (map.at(cx, cy) !== Tile.Empty) continue;
      const below = map.at(cx, cy + 1);
      if (
        below === Tile.Solid ||
        below === Tile.OneWay ||
        below === Tile.BeltL ||
        below === Tile.BeltR
      ) {
        out.push({ x: cx * TILE + TILE / 2, y: cy * TILE + TILE / 2 });
      }
    }
  }
  return out;
}

function chars(def: LevelDef): Set<string> {
  const s = new Set<string>();
  for (const row of def.grid) for (const ch of row) s.add(ch);
  return s;
}

/** The highest tile-top in a column — the lip a player launches from. */
function lip(map: Tilemap, cx: number): Vec2 | null {
  for (let cy = 0; cy < map.rows; cy++) {
    if (map.at(cx, cy) !== Tile.Empty) continue;
    const below = map.at(cx, cy + 1);
    if (below === Tile.Solid || below === Tile.OneWay || below === Tile.BeltL || below === Tile.BeltR) {
      return { x: cx * TILE + TILE / 2, y: cy * TILE + TILE / 2 };
    }
  }
  return null;
}

/** Contiguous needle runs, as [x0, x1] per row. */
function needleRuns(map: Tilemap): { cy: number; x0: number; x1: number }[] {
  const runs: { cy: number; x0: number; x1: number }[] = [];
  for (let cy = 0; cy < map.rows; cy++) {
    let x0 = -1;
    for (let cx = 0; cx <= map.cols; cx++) {
      const needle = cx < map.cols && map.at(cx, cy) === Tile.Needle;
      if (needle && x0 < 0) x0 = cx;
      else if (!needle && x0 >= 0) {
        runs.push({ cy, x0, x1: cx - 1 });
        x0 = -1;
      }
    }
  }
  return runs;
}

/**
 * Every pit too wide for legs must be crossable on a pin, and the two
 * facts that decide whether it is are geometric, not a matter of feel.
 *
 * The strand constraint conserves energy: a pendulum comes back to
 * exactly its launch height, and arrives there with nothing left. So the
 * far side must be lower than the near side, or the swing dead-ends in
 * mid-air. And the arc is a mirror about the pin, so the body's furthest
 * reach is 2*pin - launch; a pin over the middle of the pit puts that
 * dead end precisely on the far lip, which plays as a bug.
 */
function checkSwingGaps(def: LevelDef, parsed: ParsedLevel): void {
  const { map } = parsed;
  // d1_movement pins the leg budget from both sides: 4 tiles clear, 6 do
  // not. 5 is the untested middle, so anything wider than 5 must have a
  // pin. (No shipping level uses a 5-wide run, so the ambiguity is
  // currently free — enumerate the runs before you author one.)
  const LEGS = 5;
  for (const run of needleRuns(map)) {
    const width = run.x1 - run.x0 + 1;
    if (width <= LEGS) continue;
    const launch = lip(map, run.x0 - 1);
    const land = lip(map, run.x1 + 1);
    const tag = `${def.id}: ${width}-tile pit at ${run.x0}`;
    if (!launch || !land) {
      ok(`${tag} has lips`, false);
      continue;
    }
    ok(`${tag} launches above its landing`, launch.y <= land.y,
       `launch y=${launch.y} land y=${land.y}`);
    let best: { reach: number; pin: number } | null = null;
    for (const pin of parsed.pins) {
      if (dist(launch, pin.pos) > YARN_PX) continue;
      const reach = 2 * pin.pos.x - launch.x;
      if (!best || reach > best.reach) best = { reach, pin: pin.id };
    }
    ok(`${tag} has a pin in strand range`, best !== null);
    if (best) {
      ok(
        `${tag} swings a tile past the far lip`,
        best.reach - land.x >= TILE,
        `overshoot ${((best.reach - land.x) / TILE).toFixed(1)}t on pin ${best.pin}`,
      );
    }
  }
}

/** Every structural check that applies to any level, island or hub. */
function checkShape(def: LevelDef, parsed: ParsedLevel): void {
  const len = def.grid[0].length;
  ok(
    `${def.id}: every row is ${len} wide`,
    def.grid.every((r) => r.length === len),
    `rows=${def.grid.length}`,
  );
  ok(`${def.id}: 23-row safe frame`, def.grid.length === 23);

  // Spawn: open air, with solid within a body-height of the feet. A spawn
  // buried in a wall or hung over a pit is the one bug a designer cannot
  // see in the ASCII.
  const spawn = parsed.spawns.stitch;
  ok(`${def.id}: has a stitch spawn`, spawn !== undefined);
  if (spawn) {
    const cx = Math.floor(spawn.x / TILE);
    const cy = Math.floor(spawn.y / TILE);
    const clear = parsed.map.at(cx, cy) === Tile.Empty;
    let ground = false;
    for (let d = 1; d <= 3 && !ground; d++) {
      const t = parsed.map.at(cx, cy + d);
      if (t === Tile.Solid) ground = true;
      else if (t !== Tile.Empty) break;
    }
    ok(`${def.id}: spawn stands on solid knit`, clear && ground, `clear=${clear} ground=${ground}`);
  }

  // §6.3: never hide the only pin. Every pin must be latchable from a
  // tile a KnitBit can stand on, inside the Classic strand.
  const stand = standables(parsed.map);
  for (const pin of parsed.pins) {
    let best = Infinity;
    for (const s of stand) best = Math.min(best, dist(pin.pos, s));
    ok(
      `${def.id}: pin ${pin.id} reachable (${(best / TILE).toFixed(1)}t)`,
      best <= YARN_PX,
      `max ${CLASSIC.yarnMaxLenTiles}t`,
    );
  }

  // parseLevel flags the rightmost loom; assert the grid agrees, so a
  // stray decorative loom east of the finish cannot silently steal it.
  const looms = parsed.looms;
  ok(`${def.id}: has looms`, looms.length > 0);
  if (looms.length > 0) {
    const finishes = looms.filter((l) => l.finish);
    const east = looms.reduce((a, b) => (b.pos.x > a.pos.x ? b : a));
    ok(
      `${def.id}: the finish loom is the eastmost loom`,
      finishes.length === 1 && finishes[0] === east,
    );
  }
}

// ── the three shipping levels ─────────────────────────────────────────
for (const def of [ISLAND0, ISLAND1, HUB]) {
  let parsed: ParsedLevel | null = null;
  try {
    parsed = parseLevel(def);
  } catch {
    parsed = null;
  }
  ok(`${def.id}: parseLevel succeeds`, parsed !== null);
  if (parsed) {
    checkShape(def, parsed);
    checkSwingGaps(def, parsed);
  }
}

// ── Island 0 speaks only the words it has taught (§6.1) ───────────────
{
  const forbidden = [..."cabdABCD<>~"];
  const used = chars(ISLAND0);
  const trespass = forbidden.filter((c) => used.has(c));
  ok("island0: no Bias nouns", trespass.length === 0, trespass.join(""));

  const p = parseLevel(ISLAND0);
  ok("island0: teaches pins", p.pins.length >= 2, `${p.pins.length}`);
  ok("island0: teaches buttons", p.buttons.length >= 10, `${p.buttons.length}`);
  ok("island0: moths, and only at the end", p.moths.length > 0 &&
    p.moths.every((m) => m.pos.x > ISLAND0.grid[0].length * TILE * 0.8));
  ok("island0: checkpoints before the finish", p.looms.length >= 3, `${p.looms.length}`);
  ok("island0: no crabs, no terminals", p.crabs.length === 0 && p.terminals.length === 0);
}

// ── Island 1 is the co-op campus it claims to be ──────────────────────
{
  const p = parseLevel(ISLAND1);
  const a = p.terminals.filter((t) => t.circuitId === "a");
  ok("island1: a terminal pair on circuit a", a.length >= 2, `${a.length}`);
  ok("island1: the finish is gated on it", ISLAND1.requiredCircuit === "a");
  ok("island1: scissor crabs patrol", p.crabs.length >= 1, `${p.crabs.length}`);
  const used = chars(ISLAND1);
  ok("island1: a loom-belt runs", used.has(">") || used.has("<"));
  ok("island1: the optional branch is wet", used.has("~"));
  ok(
    "island1: two spawns",
    p.spawns.stitch !== undefined && p.spawns.circuit !== undefined,
  );
  ok("island1: checkpoints before the finish", p.looms.length >= 3, `${p.looms.length}`);
  // The terminals sit apart: one body cannot cover both at once.
  if (a.length >= 2) {
    const gap = Math.abs(a[0].pos.x - a[1].pos.x);
    ok("island1: terminals need two bodies", gap > TILE * 2, `${(gap / TILE).toFixed(1)}t`);
  }
}

// ── the hub is warm and empty of teeth ────────────────────────────────
{
  const used = chars(HUB);
  const teeth = [..."^~mc"].filter((c) => used.has(c));
  ok("hub: no hazards, no enemies", teeth.length === 0, teeth.join(""));
  const p = parseLevel(HUB);
  ok("hub: three loom doors", p.looms.length === 3, `${p.looms.length}`);
  ok("hub: both bodies start here", p.spawns.stitch !== undefined && p.spawns.circuit !== undefined);
}

// ── the catalog resolves ──────────────────────────────────────────────
{
  for (const [key, def] of Object.entries(LEVELS)) {
    ok(`levels: "${key}" is keyed by its own id`, def.id === key, def.id);
    ok(`levels: levelById("${key}") returns it`, levelById(key) === def);
  }
  ok("levels: an unknown id falls back to the hub", levelById("no-such-island") === HUB);
  ok(
    "levels: every id in ISLAND_ORDER exists",
    ISLAND_ORDER.every((id) => LEVELS[id] !== undefined),
    ISLAND_ORDER.join(","),
  );
}

// ── traversability: legs, no yarn ─────────────────────────────────────
/**
 * The dumbest policy that is not self-harming: hold right, hop a wall
 * you can hop, hop at the lip of a needle pit, and otherwise let a step
 * down be a step down.
 *
 * An earlier version of this check held right and jumped on every frame
 * it was grounded, which launches off the top of Hem's first block and
 * straight into the first needle pit. It "passed" a 12-tile threshold by
 * measuring how far a body flies before it dies — a check that would
 * have gone on passing if rooms B through E were solid rock. This one
 * walks the rooms and counts unravels, so a wall or a trap anywhere
 * before the target column fails it.
 */
function legsOnly(def: LevelDef, targetCol: number, maxTicks = 1500) {
  const sim = makeSim(def);
  const map = sim.level.map;
  const k = sim.bodies.stitch;
  const support = (cx: number, cy: number) => {
    const t = map.at(cx, cy);
    return t === Tile.Solid || t === Tile.OneWay || t === Tile.BeltL || t === Tile.BeltR;
  };
  // A column ahead is a *pit* — worth a jump — only if it drops onto
  // needles. A plain ledge is walked off, the way a player would.
  const pit = (cx: number, feet: number) => {
    for (let cy = feet; cy < map.rows; cy++) {
      const t = map.at(cx, cy);
      if (t === Tile.Needle) return true;
      if (t === Tile.Solid || t === Tile.OneWay) return false;
    }
    return false;
  };
  let deaths = 0;
  let hold = 0;
  let col = k.pos.x / TILE;
  for (let t = 0; t < maxTicks && col < targetCol; t++) {
    const cx = Math.floor((k.pos.x + BODY_W / 2) / TILE);
    const feet = Math.floor((k.pos.y + BODY_H + 1) / TILE);
    const press =
      k.grounded &&
      ((!support(cx + 1, feet) && pit(cx + 1, feet)) || map.at(cx + 1, feet - 1) === Tile.Solid);
    if (press) hold = 14;
    const events = sim.step({
      stitch: { ...emptyInput(sim.tick + 1), axisX: 1, jumpPressed: press, jumpHeld: hold-- > 0 },
    });
    for (const e of events) if (e.type === "unraveled") deaths++;
    col = Math.max(col, k.pos.x / TILE);
  }
  return { col, deaths };
}

{
  // Hem's first four rooms are legs-only; the strand lesson is the
  // 8-tile pit at column 76, so column 74 is its launch lip.
  const hem = legsOnly(ISLAND0, 74);
  ok("island0: legs alone reach the strand lesson", hem.col >= 74, `col ${hem.col.toFixed(1)}`);
  ok("island0: and nothing kills them on the way", hem.deaths === 0, `${hem.deaths} unravels`);

  // Bias asks for yarn immediately: R1's 7-tile pit starts at column 18.
  const bias = legsOnly(ISLAND1, 16);
  ok("island1: legs alone reach the first pin lesson", bias.col >= 16, `col ${bias.col.toFixed(1)}`);
  ok("island1: and nothing kills them on the way", bias.deaths === 0, `${bias.deaths} unravels`);

  // The hub has no teeth at all: walking east must reach the doors.
  const sew = legsOnly(HUB, 40);
  ok("hub: you can walk from the spawn to the island doors", sew.col >= 40, `col ${sew.col.toFixed(1)}`);
  ok("hub: without dying, because there is nothing to die on", sew.deaths === 0);
}

finish();
