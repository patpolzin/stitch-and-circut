import { TILE } from "../core/constants";
import type { MovementConfig } from "../core/config";
import { clamp, dist, type AABB, type Vec2 } from "../core/math";
import { Tile, type Tilemap } from "../world/tiles";
import type { ParsedLevel } from "../world/level";

/**
 * The platform graph (§10.4).
 *
 * Nodes are walkable spans and pins; edges are walk, jump and latch. The
 * jump edges are derived from MovementConfig — apex = jumpVel²/(2·gravity)
 * and horizontal range at runMax across the airtime — because the moment
 * you hardcode "four tiles" the graph lies to every preset but Classic.
 *
 * A* pays extra to pass close to anything sharp, which is why the agent
 * walks the long way round a needle strip instead of hugging it.
 *
 * The graph is built once at room enter. §10.4 also licenses a local
 * steering fallback if the graph is missing or the plan comes back null;
 * that fallback lives in steering.ts and the brain leans on it freely.
 */

export interface NavNode {
  id: number;
  kind: "span" | "pin";
  pos: Vec2;
  /** Surface extent in pixels; `y` is the top of the standable tiles. */
  span?: { x0: number; x1: number; y: number };
}

export interface NavEdge {
  from: number;
  to: number;
  kind: "walk" | "jump" | "latch";
  cost: number;
}

export interface PlatformGraph {
  nodes: NavNode[];
  edges: NavEdge[];
}

/** Anything a KnitBit can stand on top of. */
function standable(t: Tile): boolean {
  return t === Tile.Solid || t === Tile.OneWay || t === Tile.BeltL || t === Tile.BeltR || t===Tile.SlopeUp || t===Tile.SlopeDown;
}

/** A body is 18px tall, so a surface needs two tiles of air over it. */
function headroom(map: Tilemap, cx: number, cy: number): boolean {
  return map.at(cx, cy - 1) !== Tile.Solid && map.at(cx, cy - 2) !== Tile.Solid;
}

/** apex = jumpVel² / (2·gravity) — the ceiling of every jump edge. */
export function jumpApex(mc: MovementConfig): number {
  return (mc.jumpVel * mc.jumpVel) / (2 * mc.gravity);
}

/**
 * Horizontal reach of a full jump that ends `rise` px above the takeoff
 * (negative `rise` for a drop). Returns -1 when the target is over the
 * apex and no amount of run speed will help.
 */
export function jumpRange(mc: MovementConfig, rise: number): number {
  return jumpRangeAt(mc, rise, mc.runMax);
}

/**
 * The same envelope for a body that leaves the ground at `v0` rather than
 * at full run. The graph plans for a runner; a companion standing on a
 * lip has to know what a standing jump actually clears.
 */
export function jumpRangeAt(mc: MovementConfig, rise: number, v0: number): number {
  const apex = jumpApex(mc);
  // A tile of margin: the envelope is a point mass, the KnitBit is not.
  if (rise > apex - TILE) return -1;
  const tUp = mc.jumpVel / mc.gravity;
  const drop = apex - rise;
  const tDown = Math.sqrt((2 * drop) / (mc.gravity * mc.fallGravityMult));
  const t = tUp + tDown;
  const speed = Math.min(Math.abs(v0), mc.runMax);
  // Air accel closes the rest of the gap to runMax, but not instantly.
  const reach = Math.min(speed * t + 0.5 * mc.runAccelAir * t * t, mc.runMax * t);
  // Long drops go on forever in a vacuum; cap the edge so the graph does
  // not sprout links across the whole island.
  return Math.min(reach, TILE * 14);
}

const JUMP_PENALTY = TILE * 1.5;
const LATCH_PENALTY = TILE * 2;
/** §10.4: "extra cost on hazard proximity". */
const HAZARD_MARGIN = TILE * 2;
const HAZARD_PENALTY = TILE * 24;

export function buildPlatformGraph(level: ParsedLevel, mc: MovementConfig): PlatformGraph {
  const map = level.map;
  const nodes: NavNode[] = [];
  const edges: NavEdge[] = [];

  // ── span nodes: contiguous runs of standable tile-tops ──
  for (let cy = 0; cy < map.rows; cy++) {
    let runStart = -1;
    for (let cx = 0; cx <= map.cols; cx++) {
      const walkable =
        cx < map.cols && standable(map.at(cx, cy)) && headroom(map, cx, cy);
      if (walkable && runStart < 0) runStart = cx;
      if (!walkable && runStart >= 0) {
        const x0 = runStart * TILE;
        const x1 = cx * TILE;
        nodes.push({
          id: nodes.length,
          kind: "span",
          pos: { x: (x0 + x1) / 2, y: cy * TILE },
          span: { x0, x1, y: cy * TILE },
        });
        runStart = -1;
      }
    }
  }
  const spanCount = nodes.length;

  for (const pin of level.pins) {
    nodes.push({ id: nodes.length, kind: "pin", pos: { x: pin.pos.x, y: pin.pos.y } });
  }

  // ── walk and jump edges between spans ──
  for (let a = 0; a < spanCount; a++) {
    for (let b = 0; b < spanCount; b++) {
      if (a === b) continue;
      const sa = nodes[a].span;
      const sb = nodes[b].span;
      if (!sa || !sb) continue;
      const gap = Math.max(0, Math.max(sb.x0 - sa.x1, sa.x0 - sb.x1));
      const rise = sa.y - sb.y; // positive when b is higher

      if (gap <= TILE && Math.abs(rise) <= TILE) {
        edges.push({ from: a, to: b, kind: "walk", cost: gap + TILE });
        continue;
      }
      const range = jumpRange(mc, rise);
      if (range >= 0 && gap <= range) {
        edges.push({ from: a, to: b, kind: "jump", cost: gap + Math.abs(rise) + JUMP_PENALTY });
      }
    }
  }

  // ── latch edges: a pin reaches every span inside the yarn ──
  const reach = mc.yarnMaxLenTiles * TILE;
  for (let p = spanCount; p < nodes.length; p++) {
    for (let s = 0; s < spanCount; s++) {
      const d = dist(nodes[p].pos, nearestPointOn(nodes[s], nodes[p].pos));
      if (d > reach) continue;
      const cost = d + LATCH_PENALTY;
      // A rope cannot hoist a body above its anchor. A release jump can reach
      // a shelf a little higher, but not a whole additional storey.
      if(!map.modern || nodes[s].pos.y>=nodes[p].pos.y-jumpApex(mc)+TILE)
        edges.push({ from: p, to: s, kind: "latch", cost });
      edges.push({ from: s, to: p, kind: "latch", cost });
    }
  }

  return { nodes, edges };
}

/** The point on a node the body would actually occupy, given an approach. */
function nearestPointOn(n: NavNode, from: Vec2): Vec2 {
  if (!n.span) return n.pos;
  return { x: clamp(from.x, n.span.x0, n.span.x1), y: n.span.y };
}

export function nearestNode(g: PlatformGraph, p: Vec2): NavNode | null {
  let best: NavNode | null = null;
  let bestD = Infinity;
  for (const n of g.nodes) {
    const d = dist(p, nearestPointOn(n, p));
    // Ties go to the lower id so two identical rooms plan identically.
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

function distToBox(p: Vec2, b: AABB): number {
  const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w));
  const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.h));
  return Math.hypot(dx, dy);
}

/** Sampled along the edge — hazards are AABBs, not points, and crabs walk. */
function hazardCost(g: PlatformGraph, e: NavEdge, hazards: AABB[]): number {
  if (hazards.length === 0) return 0;
  const a = g.nodes[e.from].pos;
  const b = g.nodes[e.to].pos;
  let worst = 0;
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const p: Vec2 = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    for (const h of hazards) {
      if (distToBox(p, h) < HAZARD_MARGIN) worst = HAZARD_PENALTY;
    }
  }
  return worst;
}

export function planPath(
  g: PlatformGraph,
  from: Vec2,
  to: Vec2,
  hazards: AABB[],
): NavEdge[] | null {
  const start = nearestNode(g, from);
  const goal = nearestNode(g, to);
  if (!start || !goal) return null;
  if (start.id === goal.id) return [];

  const adj: NavEdge[][] = g.nodes.map(() => []);
  for (const e of g.edges) adj[e.from].push(e);

  const n = g.nodes.length;
  const gScore = new Array<number>(n).fill(Infinity);
  const fScore = new Array<number>(n).fill(Infinity);
  const cameFrom = new Array<NavEdge | null>(n).fill(null);
  const closed = new Array<boolean>(n).fill(false);
  const open = new Set<number>([start.id]);
  gScore[start.id] = 0;
  fScore[start.id] = dist(start.pos, goal.pos);

  while (open.size > 0) {
    let current = -1;
    let bestF = Infinity;
    for (const id of open) {
      // Strict <: a tie goes to whichever node entered the open set
      // first. Set iteration is insertion-ordered, and insertion order is
      // a pure function of the graph, so two identical rooms still plan
      // identically — which is all §8.5 asks of it.
      if (fScore[id] < bestF) {
        bestF = fScore[id];
        current = id;
      }
    }
    if (current < 0) break;
    if (current === goal.id) {
      const path: NavEdge[] = [];
      let cur = current;
      while (cameFrom[cur]) {
        const e = cameFrom[cur] as NavEdge;
        path.unshift(e);
        cur = e.from;
      }
      return path;
    }
    open.delete(current);
    closed[current] = true;

    for (const e of adj[current]) {
      if (closed[e.to]) continue;
      const tentative = gScore[current] + e.cost + hazardCost(g, e, hazards);
      if (tentative < gScore[e.to]) {
        gScore[e.to] = tentative;
        fScore[e.to] = tentative + dist(g.nodes[e.to].pos, goal.pos);
        cameFrom[e.to] = e;
        open.add(e.to);
      }
    }
  }
  return null;
}
