import { Rng } from "../../engine/rng";
import { TILE } from "../sim/core/constants";
import type { Vec2 } from "../sim/core/math";
import type { CycleDef } from "../sim/world/mechanisms";
import { COURSES, type Course } from "./yarnbound";

const VERSION = "endless:v1";
const openings = ["Dewdrop", "Hazel", "Bobbin", "Firefly", "Honeycomb", "Stardust"];
const endings = ["Gardens", "Belfry", "Mill", "Terraces", "Viaduct", "Observatory"];

export function legSeed(seed: string, leg: number): string {
  if (typeof seed !== "string" || !/^[A-Za-z0-9]+$/.test(seed) || !Number.isSafeInteger(leg) || leg < 1) {
    throw new RangeError("Expected an alphanumeric run ID and positive leg number");
  }
  return `${VERSION}:${seed}:${leg}`;
}

export function parseLegSeed(simSeed: string): { seed: string; leg: number } | null {
  if (typeof simSeed !== "string") return null;
  const [version, revision, seed, ordinal, ...extra] = simSeed.split(":");
  const leg = Number(ordinal);
  if (extra.length || version + ":" + revision !== VERSION || !seed || !/^[A-Za-z0-9]+$/.test(seed) ||
      !Number.isSafeInteger(leg) || leg < 1 || String(leg) !== ordinal) return null;
  return { seed, leg };
}

// Each six-leg row uses all six entrances and exits. Rotating the pairing
// by one slot each row exhausts every combination before the deck changes.
// Seek directly to any leg without generating its predecessors.
function pair(seed: string, leg: number) {
  const slot = (leg - 1) % 36;
  const rng = new Rng(`${VERSION}:${seed}:deck:${Math.floor((leg - 1) / 36)}`);
  // Open each deck with three forgiving hollows before real needle pits.
  const starts = [...rng.shuffle([0, 1, 4]), ...rng.shuffle([2, 3, 5])];
  const finishes = rng.shuffle([0, 1, 2, 3, 4, 5]);
  // Stagger both rotations so two successive legs never start alike.
  const row = Math.floor(slot / 6);
  return { start: starts[(slot + 2 * row) % 6], end: finishes[(slot + 3 * row) % 6] };
}

function crossings(rng: Rng, leg: number, chapter: number): CycleDef[] {
  // A recovery leg every fifth stretch. The safe window tightens only on
  // later passes and always leaves room for both friends to cross on foot.
  const beat = (leg - 1) % 5;
  const safe = Math.max(90, 150 - 10 * Math.floor((leg - 1) / 5));
  const result: CycleDef[] = [];
  function add(col: number, kind: CycleDef["kind"]) {
    const wind = kind === "wind";
    const warning = 48, active = wind ? 90 : rng.range(42, 60);
    const period = safe + warning + active;
    const w = kind === "current" ? 3 : wind ? 6 : 2;
    const h = kind === "current" ? 8 : 3 * TILE;
    result.push({
      id: "crossing-" + col, kind, warning, active, period, offset: rng.int(period),
      area: { x: (chapter + col) * TILE, y: 20 * TILE - h, w: w * TILE, h },
      ...(wind ? { force: -rng.range(75, 125) } : {}),
    });
  }
  if (beat === 1) add(9, "wind");
  if (beat === 2) add(9, "current");
  if (beat === 3) {
    add(9, "press");
    add(52, "wind");
  }
  if (beat === 4) {
    add(9, "current");
    add(54, "press");
  }
  return result;
}

/**
 * Join two complete LDtk sections at the common row-20 floor. Cut after
 * the first loom and before the last chapter, so no terminal pair, moving
 * support or secret path is split. The center strip is always walkable.
 */
export function endlessCourse(seed: string, leg: number): Course {
  const rng = new Rng(legSeed(seed, leg));
  const { start, end } = pair(seed, leg);
  const opening = COURSES[start].level, ending = COURSES[end].level;
  const cut = opening.grid[19].indexOf("L") + 1;
  const source = COURSES[end].chapter!;
  const chapter = cut + rng.range(9, 13);
  const shift = (chapter - source) * TILE;
  const move = <T extends Vec2>(point: T): T => ({ ...point, x: point.x + shift });
  const inTail = (point: Vec2) => point.x >= source * TILE;

  // A six-tile running arc is worth a spool. A ring just beyond its apex
  // gives a shorter jump a second chance without blocking the low road.
  const apex = rng.range(cut + 4, chapter - 5);
  const pin = apex + rng.range(1, 3), pinRow = rng.range(10, 12);
  const arc = [18, 16, 15, 14, 15, 16, 18];
  const grid = opening.grid.map((row, y) => {
    const strip = Array<string>(chapter - cut).fill(y >= 20 ? "#" : ".");
    if (y === pinRow) strip[pin - cut] = "P";
    arc.forEach((height, i) => {
      if (i !== 3 && height === y) strip[apex - cut + i - 3] = "o";
    });
    return row.slice(0, cut) + strip.join("") + ending.grid[y].slice(source);
  });
  const discoveries = ending.discoveries!.map(d => ({ ...d, area: move(d.area), clue: move(d.clue) }));
  const pocket = discoveries.find(d => d.kind === "room")!.area;
  const spools = [
    { ...opening.spools![0] },
    { x: (apex + .5) * TILE, y: (arc[3] + .5) * TILE },
    { x: pocket.x + pocket.w - TILE / 2, y: pocket.y + pocket.h - 1.5 * TILE },
  ];
  const cycles = [
    ...(ending.cycles ?? []).filter(c => inTail(c.area)).map(c => ({ ...c, area: move(c.area) })),
    ...crossings(rng, leg, chapter),
  ];
  const crab = grid[19].indexOf("c");
  const name = openings[start] + " " + endings[end];
  return {
    number: String(leg).padStart(2, "0"), chapter, theme: COURSES[start].theme,
    subtitle: name, par: Math.ceil((chapter + 64) / 9) + 4,
    level: {
      // The second ID field identifies the machine in sim/world/duets.ts.
      id: `endless-${end + 1}-${start + 1}-${leg}`, name, yarnbound: true,
      grid, spools, cycles, discoveries,
      // A sentry stays on its own bank, away from the next timed crossing.
      sentries: crab >= 0 ? [(crab + .5) * TILE] : [],
      catchZone: opening.catchZone && { ...opening.catchZone },
      springs: [
        ...(opening.springs ?? []).filter(p => p.x < cut * TILE).map(p => ({ ...p })),
        ...(ending.springs ?? []).filter(inTail).map(move),
      ],
      bridges: ending.bridges!.map(move),
      platforms: (ending.platforms ?? []).filter(p => inTail(p.from) && inTail(p.to))
        .map(p => ({ ...p, from: move(p.from), to: move(p.to) })),
      cameraZones: (ending.cameraZones ?? []).filter(z => inTail(z.area))
        .map(z => ({ ...z, area: move(z.area), focus: move(z.focus) })),
      signs: { [chapter]: "Climb together for the hidden spool or follow the path below." },
    },
  };
}
