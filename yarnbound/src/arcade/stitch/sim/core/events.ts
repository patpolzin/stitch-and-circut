import type { Vec2 } from "./math";
import type { BodyId } from "../types";
import type { EncounterPhase } from "../world/encounter";

/**
 * The world speaks in events (§9.2's "signals for world events") — the
 * renderer, audio, HUD and tests all listen; none of them reach in.
 */
export type SimEvent =
  | {type:"duo";body:BodyId;move:"sling"|"toss"|"glide"|"relay"|"bounce"|"bridge";at:Vec2}
  | {type:"trick";body:BodyId;kind:"perfect"|"bank"|"rocket"|"scramble"|"carry";at:Vec2}
  | {type:"wonder";body:BodyId;action:"start"|"boost"|"mastery"|"discovery";name:string;at:Vec2}
  | {type:"skyThread";body:BodyId;at:Vec2}
  | { type: "encounterPhase"; phase: EncounterPhase; at: Vec2 }
  | { type: "encounterHit"; body: BodyId; hits: number; at: Vec2 }
  | { type: "enemyWarning"; enemy: number; at: Vec2; role: "sentry" | "moth" }
  | { type: "stompChain"; body: BodyId; count: number; at: Vec2 }
  | { type: "discovered"; body: BodyId; discovery:string; at:Vec2 }
  | { type: "buddyCaught"; body: BodyId; by: BodyId }
  | { type: "spoolTaken"; body: BodyId; spool: number; at: Vec2 }
  | { type: "springBounced"; body: BodyId; at: Vec2 }
  | { type: "jumped"; body: BodyId; sling?: boolean }
  | { type: "landed"; body: BodyId; impact: number }
  | { type: "stomped"; body: BodyId; enemy: number }
  | { type: "yarnFired"; body: BodyId }
  | { type: "latched"; body: BodyId; to: "pin" | "fabric" | "partner"; pinId?: number }
  | { type: "released"; body: BodyId }
  | { type: "popped"; body: BodyId; reason: "overstretch" | "scissors" | "moth" | "water"; at: Vec2 }
  | { type: "doomed"; body: BodyId }
  | { type: "saved"; body: BodyId; by: BodyId | "self" }
  | { type: "unraveled"; body: BodyId; threadsLeft: number }
  | { type: "respawned"; body: BodyId }
  | { type: "buttonTaken"; body: BodyId; count: number }
  | { type: "threadRefilled"; threads: number }
  | { type: "terminalLatched"; circuitId: string; body: BodyId }
  | { type: "circuitClosed"; circuitId: string }
  | { type: "loomTouched"; body: BodyId; checkpoint: number }
  | { type: "finished"; timeMs: number }
  | { type: "failed" }
  | { type: "ping"; body: BodyId; at: Vec2 }
  | { type: "modeChanged"; mode: string }
  | { type: "swapped" };
