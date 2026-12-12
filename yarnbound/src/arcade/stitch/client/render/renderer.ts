import { BODY_H, BODY_W, TILE } from "../../sim/core/constants";
import { bodyCenter } from "../../sim/actor/knitbit";
import type { Sliders } from "../../sim/core/config";
import { dist, type Vec2 } from "../../sim/core/math";
import type { SimSnapshot } from "../../sim/sim";
import { BODIES, type BodyId } from "../../sim/types";
import type { ParsedLevel } from "../../sim/world/level";
import { Tile } from "../../sim/world/tiles";
import { anchorPos } from "../../sim/yarn/strand";
import { withAlpha } from "../../packs";
import type { PackManifest } from "../../packs/types";
import { letterboxBar, pipsFor, shakeOffset, type CameraState } from "./camera";
import { drawKnitBit } from "./knitbitDraw";
import { Particles } from "./particles";
import { buildTileAtlas, type TileAtlas } from "./tileTextures";
import { drawStrand } from "./yarnDraw";

/**
 * Everything the player sees, in the order §3.4 demands: fabric behind,
 * strand in front, nothing between a falling partner and a pip.
 *
 * The renderer reads the sim and writes pixels. It never calls back into
 * the sim, holds no gameplay state, and keeps its own copy of last
 * tick's positions purely so a 60Hz simulation can be shown at 144.
 */

interface Positions {
  tick: number;
  bodies: Record<BodyId, Vec2>;
  moths: Vec2[];
  crabs: Vec2[];
}

const clock = (): number => (typeof performance !== "undefined" ? performance.now() : 0);

/** A respawn is a teleport, and a teleport must not be smeared. */
function lerpPos(a: Vec2, b: Vec2, t: number): Vec2 {
  if (Math.abs(b.x - a.x) > TILE * 3 || Math.abs(b.y - a.y) > TILE * 3) return b;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function capture(sim: SimSnapshot): Positions {
  return {
    tick: sim.tick,
    bodies: {
      stitch: { ...sim.bodies.stitch.pos },
      circuit: { ...sim.bodies.circuit.pos },
    },
    moths: sim.moths.map((m) => ({ ...m.pos })),
    crabs: sim.crabs.map((c) => ({ ...c.pos })),
  };
}

export class StitchRenderer {
  /** Public so the cabinet can emit off SimEvents — the renderer hears
   *  no events itself, it only owns the pool and the draw order. */
  readonly particles = new Particles();

  private ctx: CanvasRenderingContext2D;
  private pack: PackManifest;
  private atlas: TileAtlas;
  private present: readonly BodyId[] = BODIES;
  private requiredCircuit: string | undefined;
  private prev: Positions | null = null;
  private cur: Positions | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    pack: PackManifest,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("stitch: canvas has no 2D context");
    this.ctx = ctx;
    this.pack = pack;
    this.atlas = buildTileAtlas(pack);
  }

  /** Live swap (§5.2). Rebuilds the atlas and touches no sim state —
   *  M11.4's "pack swap does not break collisions" is a property of this
   *  method doing nothing but changing colours. */
  setPack(pack: PackManifest): void {
    this.pack = pack;
    this.atlas = buildTileAtlas(pack);
  }

  /** Which bodies are in play. SimSnapshot carries both records even in
   *  a solo room, so an unoccupied body would otherwise be drawn asleep
   *  on its spawn tile. */
  setPresent(present: readonly BodyId[]): void {
    this.present = present;
  }

  /**
   * Which circuit holds the finish loom shut (§8.5's IslandDef). It lives
   * on LevelDef, not on the ParsedLevel handed to `draw`, so the cabinet
   * passes `sim.cfg.level.requiredCircuit`. Left unset, the loom lights
   * only when every circuit in the room is closed — conservative, which
   * is the right way to be wrong about a door.
   */
  setRequiredCircuit(circuitId: string | undefined): void {
    this.requiredCircuit = circuitId;
  }

  draw(
    sim: SimSnapshot,
    level: ParsedLevel,
    cam: CameraState,
    sliders: Sliders,
    alpha: number,
  ): void {
    const { width: w, height: h } = this.canvas;
    const ctx = this.ctx;
    const t = Math.max(0, Math.min(1, alpha));

    if (!this.cur || this.cur.tick !== sim.tick) {
      const steps = this.cur ? sim.tick - this.cur.tick : 1;
      this.prev = this.cur ?? capture(sim);
      this.cur = capture(sim);
      // Catch up the pool, but cap it: a tab that was backgrounded for a
      // minute should not spend a frame simulating lint.
      for (let i = 0; i < Math.max(0, Math.min(4, steps)); i++) this.particles.step();
    }
    const prev = this.prev ?? this.cur;
    const cur = this.cur;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    this.drawSky(w, h, cam, level);

    const off = shakeOffset(cam, clock());
    ctx.save();
    ctx.translate(w / 2 + off.x, h / 2 + off.y);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    this.drawTiles(level, cam, w, h);
    this.drawProps(sim, level);
    this.drawEnemies(sim, prev, cur, t);
    this.drawBodies(sim, prev, cur, t, sliders);
    this.drawStrands(sim, prev, cur, t, sliders);
    this.particles.draw(ctx, sliders);

    ctx.restore();

    this.drawLetterbox(cam, w, h);
    this.drawPips(sim, cam, w, h, sliders);
  }

  // ── 1. four parallax fabric bands ─────────────────────────────────

  private drawSky(w: number, h: number, cam: CameraState, level: ParsedLevel): void {
    const ctx = this.ctx;
    const { sky, knit } = this.pack.palette;
    ctx.fillStyle = sky[0];
    ctx.fillRect(0, 0, w, h);

    // Vertical drift is normalized against the level so a tall island and
    // a flat one both use the whole band range.
    const depth = cam.y / Math.max(1, level.map.heightPx) - 0.5;
    const bands = [
      { r: 52, factor: 0.1, base: 0.4, color: sky[1] },
      { r: 36, factor: 0.22, base: 0.56, color: sky[2] },
      { r: 26, factor: 0.42, base: 0.73, color: sky[3] },
    ];

    for (const band of bands) {
      const y = h * band.base - depth * h * 0.35 * band.factor;
      const shift = -cam.x * band.factor;
      const start = -band.r + (((shift % (band.r * 2)) + band.r * 2) % (band.r * 2)) - band.r * 2;
      ctx.fillStyle = band.color;
      ctx.beginPath();
      ctx.moveTo(start, h);
      // Scallops: the horizon of a knitted continent is a row of loops,
      // not a mountain range.
      for (let x = start; x < w + band.r * 2; x += band.r * 2) {
        ctx.arc(x + band.r, y, band.r, Math.PI, 0);
      }
      ctx.lineTo(w + band.r * 2, h);
      ctx.closePath();
      ctx.fill();
    }

    // A whisper of weave on the nearest band, so the backdrop is fabric
    // rather than flat paper.
    ctx.strokeStyle = withAlpha(knit[0], 0.05);
    ctx.lineWidth = 1;
    for (let y = h * 0.74; y < h; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  // ── 2. tiles ──────────────────────────────────────────────────────

  private drawTiles(level: ParsedLevel, cam: CameraState, w: number, h: number): void {
    const ctx = this.ctx;
    const map = level.map;
    const halfW = w / (2 * cam.zoom);
    const halfH = h / (2 * cam.zoom);
    const x0 = Math.max(0, Math.floor((cam.x - halfW) / TILE) - 1);
    const x1 = Math.min(map.cols - 1, Math.ceil((cam.x + halfW) / TILE) + 1);
    const y0 = Math.max(0, Math.floor((cam.y - halfH) / TILE) - 1);
    const y1 = Math.min(map.rows - 1, Math.ceil((cam.y + halfH) / TILE) + 1);
    const nap = this.pack.palette.knit[this.pack.palette.knit.length - 1];

    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const tile = map.at(cx, cy);
        if (tile === Tile.Empty) continue;
        ctx.drawImage(this.atlas.get(tile), cx * TILE, cy * TILE, TILE, TILE);
        // Exposed knit edges catch the light. Drawn here rather than in
        // the atlas because a tile cannot know its neighbours.
        if (tile === Tile.Solid && map.at(cx, cy - 1) !== Tile.Solid) {
          ctx.fillStyle = withAlpha(nap, 0.28);
          ctx.fillRect(cx * TILE, cy * TILE, TILE, 1.5);
          ctx.fillStyle = withAlpha(nap, 0.16);
          ctx.fillRect(cx * TILE + 2, cy * TILE + 1.5, 3, 1);
          ctx.fillRect(cx * TILE + 10, cy * TILE + 1.5, 3, 1);
        }
      }
    }
  }

  // ── 3. pins, terminals, buttons, looms ────────────────────────────

  private drawProps(sim: SimSnapshot, level: ParsedLevel): void {
    const ctx = this.ctx;
    const pal = this.pack.palette;
    const tick = sim.tick;

    // Pins — brass eyelets. §6.3: never hide the only pin in decoration,
    // so they hum on their own without being aimed at.
    for (const pin of level.pins) {
      const pulse = 0.5 + 0.5 * Math.sin(tick * 0.06 + pin.id);
      const glow = ctx.createRadialGradient(pin.pos.x, pin.pos.y, 1, pin.pos.x, pin.pos.y, 11);
      glow.addColorStop(0, withAlpha(pal.pin, 0.22 + pulse * 0.14));
      glow.addColorStop(1, withAlpha(pal.pin, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(pin.pos.x - 12, pin.pos.y - 12, 24, 24);

      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(pin.pos.x, pin.pos.y, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = pal.pin;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pin.pos.x, pin.pos.y, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = withAlpha("#ffffff", 0.45);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(pin.pos.x, pin.pos.y, 4.2, Math.PI * 1.1, Math.PI * 1.55);
      ctx.stroke();
    }

    // Terminals — paired copper pads. Telegraphing a two-body gate is a
    // design rule (§4.4), and the telegraph has three states, not two:
    // dead, one end held and waiting for a partner, and closed.
    for (const term of level.terminals) {
      const closed = sim.circuitsClosed.includes(term.circuitId);
      const held = !closed && this.isHeld(sim, term.pos);
      const x = term.pos.x;
      const y = term.pos.y;
      ctx.fillStyle = withAlpha(pal.outline, 0.85);
      ctx.fillRect(x - 6, y - 6, 12, 12);
      ctx.fillStyle = closed
        ? pal.copper
        : withAlpha(pal.copper, held ? 0.85 : 0.45);
      ctx.fillRect(x - 5, y - 5, 10, 10);
      ctx.fillStyle = withAlpha(pal.outline, 0.7);
      ctx.fillRect(x - 2, y - 2, 4, 4);
      if (closed) {
        const glow = ctx.createRadialGradient(x, y, 1, x, y, 14);
        glow.addColorStop(0, withAlpha(pal.copper, 0.5));
        glow.addColorStop(1, withAlpha(pal.copper, 0));
        ctx.fillStyle = glow;
        ctx.fillRect(x - 15, y - 15, 30, 30);
      } else if (held) {
        // "I am in position; the door is still shut." Without this a
        // player holding one pad has no way to tell whether their partner
        // has arrived, which is exactly the read §4.4 asks the level to
        // give away for free.
        const beat = Math.sin(tick * 0.22);
        ctx.strokeStyle = withAlpha(pal.copper, 0.5 + 0.3 * beat);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, 9.5 + beat * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Buttons — coins, and ten of them buy a life-thread (§2.4).
    const left = new Set(sim.buttonsLeft);
    for (const b of level.buttons) {
      if (!left.has(b.id)) continue;
      const bob = Math.sin(tick * 0.08 + b.id) * 1.2;
      this.drawButton(b.pos.x, b.pos.y + bob);
    }

    // Looms — checkpoint and finish, and they hum when powered (§2.4).
    for (let i = 0; i < level.looms.length; i++) {
      const loom = level.looms[i];
      const powered = loom.finish ? this.finishOpen(sim, level) : i <= sim.checkpoint;
      this.drawLoom(loom.pos, powered, loom.finish, tick);
    }
  }

  /**
   * Is a body holding this pad right now? The same rule the sim closes a
   * circuit by — a latched strand anchored on the pad, or a body standing
   * on it — recomputed here because `SimSnapshot.terminalsLatched` is
   * built empty and never populated (sim.ts:642).
   */
  private isHeld(sim: SimSnapshot, pos: Vec2): boolean {
    for (const id of this.present) {
      const k = sim.bodies[id];
      if (!k || k.life !== "alive") continue;
      if (dist(bodyCenter(k), pos) < TILE * 0.9) return true;
      const s = sim.strands[id];
      if (!s || s.phase !== "latched") continue;
      const a = anchorPos(s, sim.bodies);
      if (a && dist(a, pos) < TILE) return true;
    }
    return false;
  }

  /**
   * Whether the finish loom is actually lit. A room may carry several
   * circuits (§6.1's a–d), so "some circuit closed" is not the gate —
   * either the level named the one that matters, or every circuit in the
   * room has to be closed before the loom is allowed to look ready.
   */
  private finishOpen(sim: SimSnapshot, level: ParsedLevel): boolean {
    if (level.terminals.length === 0) return true;
    const closed = new Set(sim.circuitsClosed);
    if (this.requiredCircuit !== undefined) return closed.has(this.requiredCircuit);
    const all = new Set(level.terminals.map((t) => t.circuitId));
    for (const c of all) if (!closed.has(c)) return false;
    return true;
  }

  private drawButton(x: number, y: number): void {
    const ctx = this.ctx;
    const pal = this.pack.palette;
    ctx.fillStyle = withAlpha(pal.outline, 0.8);
    ctx.beginPath();
    ctx.arc(x, y, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.loom;
    ctx.beginPath();
    ctx.arc(x, y, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withAlpha(pal.outline, 0.8);
    for (const [dx, dy] of [
      [-1.3, -1.3],
      [1.3, -1.3],
      [-1.3, 1.3],
      [1.3, 1.3],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawLoom(pos: Vec2, powered: boolean, finish: boolean, tick: number): void {
    const ctx = this.ctx;
    const pal = this.pack.palette;
    const hum = 0.5 + 0.5 * Math.sin(tick * (powered ? 0.07 : 0.03));
    const w = finish ? 20 : 15;
    const h = finish ? 26 : 20;
    const x = pos.x - w / 2;
    const y = pos.y - h + 8;

    const reach = powered ? 30 + hum * 8 : 16;
    const glow = ctx.createRadialGradient(pos.x, pos.y - 4, 2, pos.x, pos.y - 4, reach);
    glow.addColorStop(0, withAlpha(pal.loom, powered ? 0.34 + hum * 0.16 : 0.1));
    glow.addColorStop(1, withAlpha(pal.loom, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(pos.x - reach, pos.y - 4 - reach, reach * 2, reach * 2);

    // Frame and warp: a loom is a machine made of held threads, and the
    // threads are what light up when the Hum comes back.
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = withAlpha(pal.knit[1], 0.9);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = pal.copper;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x, y, w, h);

    ctx.strokeStyle = withAlpha(pal.loom, powered ? 0.6 + hum * 0.35 : 0.28);
    ctx.lineWidth = 1;
    const warps = finish ? 5 : 4;
    for (let i = 1; i < warps; i++) {
      const wx = x + (w * i) / warps;
      ctx.beginPath();
      ctx.moveTo(wx, y + 2);
      ctx.lineTo(wx, y + h - 2);
      ctx.stroke();
    }
    ctx.strokeStyle = withAlpha(pal.loom, powered ? 0.9 : 0.3);
    ctx.lineWidth = 1.6;
    const weftY = y + h * (0.3 + 0.4 * (powered ? hum : 0.5));
    ctx.beginPath();
    ctx.moveTo(x + 2, weftY);
    ctx.lineTo(x + w - 2, weftY);
    ctx.stroke();
  }

  // ── 4. enemies ────────────────────────────────────────────────────

  private drawEnemies(sim: SimSnapshot, prev: Positions, cur: Positions, t: number): void {
    const ctx = this.ctx;
    const pal = this.pack.palette;

    for (let i = 0; i < sim.moths.length; i++) {
      const m = sim.moths[i];
      if (!m.alive) continue;
      const p = lerpPos(prev.moths[i] ?? cur.moths[i], cur.moths[i], t);
      const flap = Math.sin(sim.tick * 0.5 + i) * 0.6;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = withAlpha(pal.knit[pal.knit.length - 1], 0.75);
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.ellipse(side * 4, -1, 5, 3.2, side * (0.5 + flap), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = pal.outline;
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.4, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-1, -3);
      ctx.lineTo(-3, -6);
      ctx.moveTo(1, -3);
      ctx.lineTo(3, -6);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < sim.crabs.length; i++) {
      const c = sim.crabs[i];
      if (!c.alive) continue;
      const p = lerpPos(prev.crabs[i] ?? cur.crabs[i], cur.crabs[i], t);
      const flipped = c.flipped > 0;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (flipped) ctx.rotate(Math.PI);
      ctx.scale(c.dir, 1);
      // Blades open and close as it walks — the cut is telegraphed.
      const snip = flipped ? 0.9 : 0.35 + 0.35 * Math.abs(Math.sin(sim.tick * 0.09 + i));
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 2.6;
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(-2, 0);
        ctx.lineTo(9, side * snip * 7);
        ctx.stroke();
      }
      ctx.strokeStyle = pal.knit[pal.knit.length - 1];
      ctx.lineWidth = 1.3;
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(-2, 0);
        ctx.lineTo(9, side * snip * 7);
        ctx.stroke();
      }
      ctx.fillStyle = pal.outline;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flipped ? withAlpha(pal.hazard, 0.7) : pal.hazard;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 4.8, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ── 5. the pair ───────────────────────────────────────────────────

  private bodyAt(id: BodyId, prev: Positions, cur: Positions, t: number): Vec2 {
    return lerpPos(prev.bodies[id], cur.bodies[id], t);
  }

  private drawBodies(
    sim: SimSnapshot,
    prev: Positions,
    cur: Positions,
    t: number,
    sliders: Sliders,
  ): void {
    const ctx = this.ctx;
    for (const id of this.present) {
      const k = sim.bodies[id];
      const p = this.bodyAt(id, prev, cur, t);
      ctx.save();
      // Interpolation is a render offset, never a write: the sim's own
      // position is the only position (§9.7).
      ctx.translate(p.x - k.pos.x, p.y - k.pos.y);
      drawKnitBit(ctx, k, this.pack, {
        isStitch: id === "stitch",
        tick: sim.tick,
        // A body's halo and loose end are the same identity signal the
        // strand carries, so they move onto the same axis (§5.4).
        colorblind: sliders.colorblind,
      });
      ctx.restore();
    }
  }

  // ── 6. strands, always on top ─────────────────────────────────────

  private drawStrands(
    sim: SimSnapshot,
    prev: Positions,
    cur: Positions,
    t: number,
    sliders: Sliders,
  ): void {
    const energized = sim.circuitsClosed.length > 0;
    for (const id of this.present) {
      const s = sim.strands[id];
      if (s.phase === "idle") continue;
      const p = this.bodyAt(id, prev, cur, t);
      const from = { x: p.x + BODY_W / 2, y: p.y + BODY_H / 2 };

      let to: Vec2 | null = null;
      if (s.phase === "flying" && s.fly) {
        to = s.fly.pos;
      } else if (s.attach.kind === "body") {
        // A tethered partner is interpolated too, or the strand visibly
        // lags the body it is holding.
        const q = this.bodyAt(s.attach.body, prev, cur, t);
        to = { x: q.x + BODY_W / 2, y: q.y + BODY_H / 2 };
      } else {
        to = anchorPos(s, sim.bodies) ?? s.points[s.points.length - 1] ?? from;
      }

      drawStrand(this.ctx, s, from, to, this.pack, {
        colorblind: sliders.colorblind,
        energized,
      });
    }
  }

  // ── 7. bars and pips ──────────────────────────────────────────────

  private drawLetterbox(cam: CameraState, w: number, h: number): void {
    const bar = letterboxBar(cam, { w, h });
    if (bar < 0.5) return;
    const ctx = this.ctx;
    const pal = this.pack.palette;
    ctx.fillStyle = pal.outline;
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
    // The bars have a cast-off edge — even the frame is knitted.
    ctx.strokeStyle = withAlpha(pal.knit[pal.knit.length - 1], 0.3);
    ctx.lineWidth = 1;
    for (const [y, dir] of [
      [bar, 1],
      [h - bar, -1],
    ] as const) {
      ctx.beginPath();
      for (let x = 0; x < w; x += 8) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + 4, y + dir * 3);
        ctx.lineTo(x + 8, y);
      }
      ctx.stroke();
    }
  }

  /**
   * §3.4's hard rule, drawn last so nothing can cover it: a body outside
   * the frame gets an edge marker, and a falling one gets a loud marker.
   */
  private drawPips(
    sim: SimSnapshot,
    cam: CameraState,
    w: number,
    h: number,
    sliders: Sliders,
  ): void {
    const ctx = this.ctx;
    const pal = this.pack.palette;
    // The pip is the only thing telling a player *which* body left the
    // frame, so it obeys the colorblind axis for the same reason the
    // strand does (§5.4) — an accessibility option that stops at the
    // strand leaves the highest-stakes read on the wrong axis.
    const ident = sliders.colorblind ? pal.colorblind : pal;
    const pips = pipsFor(cam, sim, { w, h }, { present: this.present });
    for (const pip of pips) {
      const color = pip.body === "stitch" ? ident.yarnStitch : ident.yarnCircuit;
      const r = pip.falling ? 8 + Math.sin(sim.tick * 0.3) * 1.6 : 6;
      ctx.fillStyle = withAlpha(pal.outline, 0.85);
      ctx.beginPath();
      ctx.arc(pip.x, pip.y, r + 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pip.x, pip.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (pip.falling) {
        // A down-chevron: the partner is not merely elsewhere, they are
        // on their way out.
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pip.x - 3.4, pip.y - 1.6);
        ctx.lineTo(pip.x, pip.y + 2.4);
        ctx.lineTo(pip.x + 3.4, pip.y - 1.6);
        ctx.stroke();
      }
    }
  }
}
