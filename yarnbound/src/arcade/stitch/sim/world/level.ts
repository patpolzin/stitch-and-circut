import { TILE } from "../core/constants";
import type { Vec2 } from "../core/math";
import { Tile, Tilemap } from "./tiles";
import type { MovingPlatformDef, CycleDef, CameraZone } from "./mechanisms";
import type { AABB } from "../core/math";
import type { EncounterDef } from "./encounter";

/** A pocket is entered by walking through a loose seam, never by teleporting. */
export interface Discovery {
  id:string; name:string; kind:"room"|"exit"; area:AABB; clue:Vec2;
  /** Exit stamps require entering their room first. */
  requires?:string;
}
export interface WovenBridge { id:string; circuit:string; x:number; y:number; width:number }

/**
 * Levels are ASCII strips — diffable, comment-able, zero tooling. One
 * grid per island; the doc's "rooms" are sections of the strip and the
 * looms between them are the checkpoints (§6.2).
 *
 * Legend — exactly the Table 6.1 nouns:
 *   '#' solid knit      '-' one-way stitch    'P' pin
 *   'o' button          '^' needle pit        'm' moth
 *   'c' scissor crab    'a'/'A' … 'd'/'D' terminal pairs (letter = circuit)
 *   '<' '>' loom-belt   '~' water short       '=' latchable fabric
 *   'L' loom            'S' Stitch spawn      'Z' Circuit spawn
 *   '/' rising slope   '\\' falling slope
 *   '.' or ' ' empty
 */
export interface LevelDef {
  encounter?: EncounterDef;
  /** Existing grid enemies with an authored role; x is in world pixels. */
  sentries?: number[];
  practice?:boolean;
  discoveries?:Discovery[];
  bridges?:WovenBridge[];
  platforms?:MovingPlatformDef[];
  cycles?:CycleDef[];
  cameraZones?:CameraZone[];
  /** Optional Yarnbound course features, in world pixels. */
  spools?: Vec2[];
  springs?: Vec2[];
  /** Shallow practice dip where partners can demonstrate a catch above a safe floor. */
  catchZone?: AABB;
  yarnbound?: boolean;
  id: string;
  name: string;
  grid: string[];
  /** Which circuit must be closed before the finish loom accepts. */
  requiredCircuit?: string;
  /** The doc's IslandDef "recommended agent mode". */
  agentModeHint?: "follow" | "lead" | "hold" | "save" | "mimic";
  /** Signs and loom inscriptions: col index → short line (§2.2). */
  signs?: Record<number, string>;
}

export interface ParsedLevel {
  encounter?: EncounterDef;
  discoveries:Discovery[];
  map: Tilemap;
  spawns: Partial<Record<"stitch" | "circuit", Vec2>>;
  pins: { id: number; pos: Vec2 }[];
  buttons: { id: number; pos: Vec2 }[];
  moths: { id: number; pos: Vec2 }[];
  crabs: { id: number; pos: Vec2 }[];
  terminals: { id: number; pos: Vec2; circuitId: string }[];
  looms: { id: number; pos: Vec2; finish: boolean }[];
}

const center = (cx: number, cy: number): Vec2 => ({
  x: cx * TILE + TILE / 2,
  y: cy * TILE + TILE / 2,
});

export function parseLevel(def: LevelDef): ParsedLevel {
  const rows = def.grid;
  const width = Math.max(...rows.map((r) => r.length));
  const grid: Tile[][] = [];
  const out: ParsedLevel = {
    encounter: def.encounter,
    discoveries:def.discoveries??[],
    map: new Tilemap([]),
    spawns: {},
    pins: [],
    buttons: [],
    moths: [],
    crabs: [],
    terminals: [],
    looms: [],
  };
  let id = 0;

  for (let cy = 0; cy < rows.length; cy++) {
    const line = rows[cy].padEnd(width, ".");
    const row: Tile[] = [];
    for (let cx = 0; cx < width; cx++) {
      const ch = line[cx];
      let tile = Tile.Empty;
      switch (ch) {
        case "#": tile = Tile.Solid; break;
        case "-": tile = Tile.OneWay; break;
        case "^": tile = Tile.Needle; break;
        case "~": tile = Tile.Water; break;
        case "<": tile = Tile.BeltL; break;
        case ">": tile = Tile.BeltR; break;
        case "=": tile = Tile.Latchable; break;
        case "/": tile = Tile.SlopeUp; break;
        case "\\": tile = Tile.SlopeDown; break;
        case "P": out.pins.push({ id: id++, pos: center(cx, cy) }); break;
        case "o": out.buttons.push({ id: id++, pos: center(cx, cy) }); break;
        case "m": out.moths.push({ id: id++, pos: center(cx, cy) }); break;
        case "c": out.crabs.push({ id: id++, pos: center(cx, cy) }); break;
        case "L": out.looms.push({ id: id++, pos: center(cx, cy), finish: false }); break;
        case "S": out.spawns.stitch = center(cx, cy); break;
        case "Z": out.spawns.circuit = center(cx, cy); break;
        default:
          if (/[a-d]/.test(ch) || /[A-D]/.test(ch)) {
            out.terminals.push({ id: id++, pos: center(cx, cy), circuitId: ch.toLowerCase() });
          }
      }
      row.push(tile);
    }
    grid.push(row);
  }

  // The rightmost loom is the finish flag.
  if (out.looms.length > 0) {
    out.looms.sort((a, b) => a.pos.x - b.pos.x);
    out.looms[out.looms.length - 1].finish = true;
  }
  out.map = new Tilemap(grid,!!def.yarnbound);
  return out;
}
