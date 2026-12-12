import { Rng } from "@/arcade/engine/rng";
import { TILE } from "../../sim/core/constants";
import { Tile } from "../../sim/world/tiles";
import { withAlpha as alpha } from "../../packs";
import type { PackManifest } from "../../packs/types";

/**
 * Procedural tile textures — no image assets (§12.3 keeps the repo clean
 * of anything with a license attached to it).
 *
 * Each Tile kind is painted once into a 16×16 offscreen surface per pack
 * and then blitted thousands of times. The cost of a knitted look is
 * therefore paid at pack-swap time, never per frame.
 *
 * The jitter is seeded off the pack id, not Math.random: a pack must look
 * the same on every machine and after every live swap, or a screenshot
 * stops being evidence.
 */

export interface TileAtlas {
  get(tile: Tile): CanvasImageSource;
}

type Surface = HTMLCanvasElement | OffscreenCanvas;
type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const ATLASES = new Map<string, TileAtlas>();

/** Every Tile the level parser can emit, so `get` is never a miss. */
const KINDS: readonly Tile[] = [
  Tile.Empty,
  Tile.Solid,
  Tile.OneWay,
  Tile.Needle,
  Tile.Water,
  Tile.BeltL,
  Tile.BeltR,
  Tile.Latchable,
];

function makeSurface(w: number, h: number): Surface {
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  // Worker or a headless canvas host — same pixels, no DOM.
  return new OffscreenCanvas(w, h);
}

function context(s: Surface): Ctx2D {
  const ctx = s.getContext("2d");
  if (!ctx) throw new Error("stitch: no 2D context for the tile atlas");
  return ctx as Ctx2D;
}

/**
 * One stockinette stitch: the V that makes knitting look like knitting.
 * Drawn as a stroke rather than a fill so the 16px cell keeps a soft
 * edge instead of turning into four hard rectangles.
 */
function stitchV(ctx: Ctx2D, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w / 2, y + h * 0.86);
  ctx.lineTo(x + w, y);
  ctx.stroke();
}

/**
 * A field of stitch rows across the given box. Rows stagger by half a
 * stitch and wander by `rowJitter`, which is the whole difference
 * between hand-knit and graph paper.
 */
function knitRows(
  ctx: Ctx2D,
  pack: PackManifest,
  rng: Rng,
  box: { x: number; y: number; w: number; h: number },
  density: number,
): void {
  const { knit } = pack.palette;
  const { stitchScale, rowJitter, napAlpha } = pack.knitParams;
  const cw = 4 * stitchScale;
  const ch = 4 * stitchScale;
  const dark = knit[0];
  const nap = knit[knit.length - 1];

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const rows = Math.ceil(box.h / ch) + 1;
  for (let r = 0; r < rows; r++) {
    const y = box.y + r * ch - ch * 0.15;
    const stagger = (r % 2) * (cw / 2);
    const wander = (rng.next() - 0.5) * cw * rowJitter;
    for (let x = box.x - cw + stagger + wander; x < box.x + box.w; x += cw) {
      if (density < 1 && rng.next() > density) continue;
      // Valley first — the dark line between two loops of wool.
      ctx.strokeStyle = alpha(dark, 0.55);
      ctx.lineWidth = 1.1;
      stitchV(ctx, x, y, cw, ch);
      // Then the nap: light catching the top of the same loop.
      ctx.strokeStyle = alpha(nap, napAlpha * 2.2);
      ctx.lineWidth = 0.7;
      stitchV(ctx, x, y - 0.7, cw, ch);
    }
  }
}

function paintSolid(ctx: Ctx2D, pack: PackManifest, rng: Rng): void {
  const { knit } = pack.palette;
  ctx.fillStyle = knit[2] ?? knit[knit.length - 1];
  ctx.fillRect(0, 0, TILE, TILE);
  knitRows(ctx, pack, rng, { x: 0, y: 0, w: TILE, h: TILE }, 1);
  // A breath of shadow at the bottom so stacked tiles have depth without
  // drawing a grid line the eye can count.
  ctx.fillStyle = alpha(knit[0], 0.14);
  ctx.fillRect(0, TILE - 2, TILE, 2);
}

/** One-way stitch is a thinner band — the silhouette IS the rule. */
function paintOneWay(ctx: Ctx2D, pack: PackManifest, rng: Rng): void {
  const { knit } = pack.palette;
  const bandH = 6;
  ctx.fillStyle = knit[2] ?? knit[knit.length - 1];
  ctx.fillRect(0, 0, TILE, bandH);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, TILE, bandH);
  ctx.clip();
  knitRows(ctx, pack, rng, { x: 0, y: 0, w: TILE, h: bandH }, 1);
  ctx.restore();
  // Underside seam: you may pass through from below, and it says so.
  ctx.fillStyle = alpha(knit[0], 0.5);
  ctx.fillRect(0, bandH - 1, TILE, 1);
  ctx.fillStyle = alpha(knit[knit.length - 1], pack.knitParams.napAlpha * 3);
  ctx.fillRect(0, 0, TILE, 1);
}

/** Needles: sharp, bright, vertical. Instant unravel deserves a spike. */
function paintNeedle(ctx: Ctx2D, pack: PackManifest): void {
  const { knit, hazard, outline } = pack.palette;
  const steel = knit[knit.length - 1];
  const at = [3, 8, 13];
  for (const cx of at) {
    ctx.fillStyle = alpha(outline, 0.55);
    ctx.beginPath();
    ctx.moveTo(cx - 2.3, TILE);
    ctx.lineTo(cx, 1.4);
    ctx.lineTo(cx + 2.3, TILE);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.moveTo(cx - 1.5, TILE);
    ctx.lineTo(cx, 2.2);
    ctx.lineTo(cx + 1.5, TILE);
    ctx.closePath();
    ctx.fill();

    // Highlight down the shaft, then the point that does the damage.
    ctx.fillStyle = alpha("#ffffff", 0.5);
    ctx.fillRect(cx - 0.4, 3, 0.8, TILE - 4);
    ctx.fillStyle = hazard;
    ctx.beginPath();
    ctx.moveTo(cx - 1.1, 5);
    ctx.lineTo(cx, 1.6);
    ctx.lineTo(cx + 1.1, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = alpha(knit[0], 0.85);
  ctx.fillRect(0, TILE - 3, TILE, 3);
}

/** Water shorts strands (Table 6.1) — so it is drawn as current, not sea. */
function paintWater(ctx: Ctx2D, pack: PackManifest): void {
  const { sky, yarnCircuit } = pack.palette;
  ctx.fillStyle = alpha(sky[1], 0.5);
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.fillStyle = alpha(yarnCircuit, 0.28);
  ctx.fillRect(0, 0, TILE, 2);
  ctx.strokeStyle = alpha(yarnCircuit, 0.35);
  ctx.lineWidth = 1;
  for (const y of [4.5, 9.5, 13.5]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(4, y - 1.4, 8, y);
    ctx.quadraticCurveTo(12, y + 1.4, TILE, y);
    ctx.stroke();
  }
}

/** Loom-belts: chevrons say which way the fabric is travelling. */
function paintBelt(ctx: Ctx2D, pack: PackManifest, rng: Rng, dir: -1 | 1): void {
  const { knit, copper } = pack.palette;
  ctx.fillStyle = knit[1];
  ctx.fillRect(0, 0, TILE, TILE);
  knitRows(ctx, pack, rng, { x: 0, y: 0, w: TILE, h: TILE }, 0.4);
  ctx.fillStyle = alpha(knit[knit.length - 1], 0.35);
  ctx.fillRect(0, 0, TILE, 1.5);

  ctx.strokeStyle = copper;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const cx of [4, 11]) {
    ctx.beginPath();
    ctx.moveTo(cx - dir * 2.5, 4.5);
    ctx.lineTo(cx + dir * 2.5, 8);
    ctx.lineTo(cx - dir * 2.5, 11.5);
    ctx.stroke();
  }
}

/** Latchable fabric: an open weave with copper basting — hook it here. */
function paintLatchable(ctx: Ctx2D, pack: PackManifest, rng: Rng): void {
  const { knit, copper, loom } = pack.palette;
  ctx.fillStyle = alpha(knit[1], 0.85);
  ctx.fillRect(0, 0, TILE, TILE);
  knitRows(ctx, pack, rng, { x: 0, y: 0, w: TILE, h: TILE }, 0.55);
  // Loose loops, drawn open so the weave reads as something a hook slips
  // into rather than a wall it bounces off.
  ctx.strokeStyle = alpha(loom, 0.4);
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(4 + (i % 2) * 8, 4 + Math.floor(i / 2) * 8, 2.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = alpha(copper, 0.6);
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 2]);
  ctx.strokeRect(0.5, 0.5, TILE - 1, TILE - 1);
  ctx.setLineDash([]);
}

function paint(tile: Tile, pack: PackManifest): Surface {
  const surface = makeSurface(TILE, TILE);
  const ctx = context(surface);
  // Per-tile seed: two packs never share a wander, and neither do two
  // tile kinds within one pack.
  const rng = new Rng(`pack:${pack.id}:tile:${tile}`);
  switch (tile) {
    case Tile.Solid:
      paintSolid(ctx, pack, rng);
      break;
    case Tile.OneWay:
      paintOneWay(ctx, pack, rng);
      break;
    case Tile.Needle:
      paintNeedle(ctx, pack);
      break;
    case Tile.Water:
      paintWater(ctx, pack);
      break;
    case Tile.BeltL:
      paintBelt(ctx, pack, rng, -1);
      break;
    case Tile.BeltR:
      paintBelt(ctx, pack, rng, 1);
      break;
    case Tile.Latchable:
      paintLatchable(ctx, pack, rng);
      break;
    default:
      break; // Empty stays transparent.
  }
  return surface;
}

/**
 * Build (or fetch) the atlas for a pack. Cached by pack id so a live swap
 * back to a previous pack costs nothing.
 */
export function buildTileAtlas(pack: PackManifest): TileAtlas {
  const hit = ATLASES.get(pack.id);
  if (hit) return hit;

  const surfaces = new Map<Tile, Surface>();
  for (const kind of KINDS) surfaces.set(kind, paint(kind, pack));
  const empty = surfaces.get(Tile.Empty) as Surface;

  const atlas: TileAtlas = {
    get: (tile: Tile): CanvasImageSource => surfaces.get(tile) ?? empty,
  };
  ATLASES.set(pack.id, atlas);
  return atlas;
}

/** Drop cached surfaces — for a pack author reloading a manifest. */
export function clearTileAtlasCache(): void {
  ATLASES.clear();
}
