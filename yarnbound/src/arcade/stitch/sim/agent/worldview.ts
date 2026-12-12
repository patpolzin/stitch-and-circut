import { BODY_H, TILE } from "../core/constants";
import type { Sliders } from "../core/config";
import { dist, segmentIntersectsAABB, type AABB, type Vec2 } from "../core/math";
import { other, type BodyId } from "../types";
import { bodyBox, bodyCenter } from "../actor/knitbit";
import { anchorPos } from "../yarn/strand";
import { needsBuddyCatch } from "../yarn/buddy";
import type { StitchSim } from "../sim";
import { clearYarnShot } from "../world/aim";
import { Tile } from "../world/tiles";
import type { MovingPlatform,CycleState } from "../world/mechanisms";
import type { EncounterState } from "../world/encounter";

/**
 * WorldView — Table 10.1, the agent's only window on the world.
 *
 * "Each tick the agent receives a plain data object, not node pointers it
 * can mutate" (§10.2). That sentence is the whole contract: everything
 * here is copied out of the sim, so a brain that scribbles on its input
 * scribbles on a corpse. The replay-equivalence test in
 * tests/agent_no_god_moves.ts is what keeps us honest about it.
 *
 * All positions are body *centres*, not collision-box corners — the brain
 * spends its life aiming yarn and measuring gaps, and both of those want
 * a centre.
 */

export type AgentMode = "follow" | "lead" | "hold" | "save" | "mimic";

export interface WorldView {
  encounter?: EncounterState | null;
  platforms?:MovingPlatform[];
  cycles?:CycleState[];
  yarnbound?: boolean;
  buddy?: { connected: boolean; beingPulled: boolean };
  tick: number;
  self: { pos: Vec2; vel: Vec2; grounded: boolean; latched: boolean; canDrop?: boolean; canBrace?: boolean; supportId?:string };
  partner: { pos: Vec2; vel: Vec2; grounded: boolean; latched: boolean; falling: boolean;supportId?:string };
  pins: { id: number; pos: Vec2; occupied: boolean; reachable?: boolean }[];
  terminals: { id: number; pos: Vec2; circuitId: string; covered: boolean; closed?:boolean }[];
  hazards: AABB[];
  loom: { pos: Vec2; ready: boolean };
  mode: AgentMode;
  sliders: Sliders;
}

/** How far down we look for something sharp before calling a fall a fall. */
const FALL_LOOKAHEAD = TILE * 12;

export function buildWorldView(sim: StitchSim, self: BodyId): WorldView {
  const partnerId = other(self);
  const me = sim.bodies[self];
  const them = sim.bodies[partnerId];
  const myStrand = sim.strands[self];
  const theirStrand = sim.strands[partnerId];
  const hazards = sim.hazardBoxes();
  const myPos = bodyCenter(me);
  const theirPos = bodyCenter(them);
  const feet = {...bodyBox(me), y:me.pos.y+BODY_H, h:2};

  const pinTaken = new Set<number>();
  for (const id of sim.present) {
    const st = sim.strands[id];
    if (st.phase === "latched" && st.attach.kind === "pin") pinTaken.add(st.attach.pinId);
  }

  // The save window is open the moment a body is doomed (§3.2.4); before
  // that, airborne-over-something-sharp is enough to start worrying.
  const falling =
    them.life === "doomed" ||
    (sim.cfg.level.yarnbound ? needsBuddyCatch(them, me, theirStrand, sim.level.map) :
      (them.life === "alive" && !them.grounded && overHazard(theirPos, hazards)));

  const finishLoom =
    sim.level.looms.find((l) => l.finish) ?? sim.level.looms[sim.level.looms.length - 1];
  const gate = sim.cfg.level.requiredCircuit;
  const snapshot=sim.snapshot();
  const loomReady = !gate || snapshot.circuitsClosed.includes(gate);

  return {
    encounter: snapshot.encounter ? { ...snapshot.encounter, pos: { ...snapshot.encounter.pos },
      pads: snapshot.encounter.pads.map(p => ({ ...p })) as [Vec2, Vec2],
      occupants: [...snapshot.encounter.occupants], sweep: { ...snapshot.encounter.sweep } } : null,
    platforms:snapshot.platforms.map(p=>({...p,from:{...p.from},to:{...p.to}})),
    cycles:snapshot.cycles.map(c=>({...c,area:{...c.area}})),
    yarnbound: !!sim.cfg.level.yarnbound,
    buddy: { connected: sim.buddy.connected, beingPulled: sim.buddy.puller === partnerId },
    tick: sim.tick,
    self: {
      pos: myPos,
      vel: { x: me.vel.x, y: me.vel.y },
      grounded: me.grounded,
      latched: myStrand.phase === "latched",
      canBrace: me.grounded && !me.supportId && !sim.level.map.touches({...bodyBox(me),y:me.pos.y-BODY_H},Tile.Solid) &&
        !sim.level.map.touches(feet,Tile.BeltL) && !sim.level.map.touches(feet,Tile.BeltR),
      canDrop: me.grounded && (!!me.supportId||sim.level.map.at(Math.floor(myPos.x/TILE),Math.floor((myPos.y+HALF_BODY_H+1)/TILE))===Tile.OneWay),
      supportId:me.supportId,
    },
    partner: {
      pos: theirPos,
      vel: { x: them.vel.x, y: them.vel.y },
      grounded: them.grounded,
      latched: theirStrand.phase === "latched",
      falling,
      supportId:them.supportId,
    },
    pins: sim.level.pins.map((p) => ({
      id: p.id,
      pos: { x: p.pos.x, y: p.pos.y },
      occupied: pinTaken.has(p.id),
      reachable: dist(myPos,p.pos)<=sim.movement.yarnMaxLenTiles*TILE && clearYarnShot(sim.level.map,myPos,p.pos),
    })),
    terminals: sim.level.terminals.map((t) => ({
      id: t.id,
      pos: { x: t.pos.x, y: t.pos.y },
      circuitId: t.circuitId,
      closed:snapshot.circuitsClosed.includes(t.circuitId),
      covered: terminalCovered(sim, t.pos),
    })),
    hazards: hazards.map((h) => ({ x: h.x, y: h.y, w: h.w, h: h.h })),
    // A room with no loom hands back the agent's own feet, which reads as
    // "you are already there" and leaves Lead with nothing to chase.
    loom: finishLoom
      ? { pos: { x: finishLoom.pos.x, y: finishLoom.pos.y }, ready: loomReady }
      : { pos: { x: myPos.x, y: myPos.y }, ready: false },
    mode: sim.getSliders().agentMode,
    sliders: { ...sim.getSliders() },
  };
}

function overHazard(from: Vec2, hazards: AABB[]): boolean {
  const down: Vec2 = { x: from.x, y: from.y + FALL_LOOKAHEAD };
  return hazards.some((h) => segmentIntersectsAABB(from, down, h));
}

/**
 * Mirrors the sim's own terminal rule (a body standing on it, or a strand
 * anchored within a tile) so the brain and the world agree on what
 * "covered" means.
 */
function terminalCovered(sim: StitchSim, at: Vec2): boolean {
  for (const id of sim.present) {
    const k = sim.bodies[id];
    if (k.life !== "alive") continue;
    if (dist(bodyCenter(k), at) < TILE * 0.9) return true;
    const st = sim.strands[id];
    if (st.phase !== "latched") continue;
    const a = anchorPos(st, sim.bodies);
    if (a && dist(a, at) < TILE) return true;
  }
  return false;
}

/** Half-height of a KnitBit, in the brain's centre-relative coordinates. */
export const HALF_BODY_H = BODY_H / 2;
