import {teamMoves} from "../../sim/actor/team";
import { TICK_HZ } from "../../sim/core/constants";
import type { SimEvent } from "../../sim/core/events";
import type { StitchSim } from "../../sim/sim";
import type { BodyId } from "../../sim/types";

export type FlourishSummary = {
  points: number;
  chain: number;
  best: number;
  multiplier: number;
  swings: number;
  assists: number;
  stomps: number;
  finds: number;
};

const GRACE = 6 * TICK_HZ;
type Category = "swings" | "assists" | "stomps" | "finds";
type Flight = { key: string; label: string; category: Category };

/** One instance per course or endless leg. A side score derived only from
 * simulation ticks and events. Never changes simulation state or hall scores. */
export class Flourish {
  private readonly stats: FlourishSummary = {
    points: 0, chain: 0, best: 0, multiplier: 0, swings: 0, assists: 0, stomps: 0, finds: 0,
  };
  private readonly earned = new Set<string>();
  private pins: Partial<Record<BodyId, number>> = {};
  private flights: Partial<Record<BodyId, Flight>> = {};
  private checkpoint = -1;
  private onHelmet = false;
  private tick = -1;
  private expires = 0;
  private label = "";

  summary(): FlourishSummary {
    return { ...this.stats };
  }

  private award(key: string, label: string, base: number, category?: Category) {
    // Repeating an action doesn't refresh the clock either.
    if (this.earned.has(key)) return;
    this.earned.add(key);
    const s = this.stats;
    if (category) s[category]++;
    s.chain++;
    s.best = Math.max(s.best, s.chain);
    s.multiplier = Math.min(5, s.chain);
    s.points += base * s.multiplier;
    this.expires = this.tick + GRACE;
    this.label = label;
  }

  step(sim: StitchSim, events: SimEvent[]): void {
    if (sim.tick <= this.tick) return;
    this.tick = sim.tick;
    if (this.tick > this.expires) this.stats.chain = this.stats.multiplier = 0;

    for (const e of events) {
      switch (e.type) {
        case "latched":
          if (e.to === "pin" && e.pinId !== undefined) this.pins[e.body] = e.pinId;
          break;
        case "released": {
          const pin = this.pins[e.body];
          delete this.pins[e.body];
          // A grounded tap-off earns nothing. A sling or a midair release
          // earns the pin only after a clean landing on the far side.
          if (pin !== undefined && !sim.bodies[e.body].grounded)
            this.flights[e.body] = { key: "pin:" + pin, label: "Sling", category: "swings" };
          break;
        }
        case "doomed":
        case "popped":
        case "respawned":
          delete this.pins[e.body];
          delete this.flights[e.body];
          break;
        case "unraveled":
          this.stats.chain = this.stats.multiplier = 0;
          this.pins = {};
          this.flights = {};
          break;
        case "loomTouched":
          this.checkpoint = e.checkpoint;
          break;
        case "buddyCaught":
        case "saved":
          // One safe return per stretch, even if the fall emits both events.
          if (e.by !== "self") this.flights[e.body] = {
            key: "catch:" + this.checkpoint, label: "Safe catch", category: "assists",
          };
          break;
        case "duo":
          // The same team move counts once per stretch between looms.
          this.award("team:"+this.checkpoint+":"+e.move,teamMoves[e.move],75,"assists");
          break;
        case "wonder":
          if(e.action==="mastery"||e.action==="discovery")
            this.award("route:"+e.action,e.name,250,"finds");
          break;
        case "springBounced":
          if (this.onHelmet && e.body === "stitch")
            this.award("boost:" + this.checkpoint, "Team boost", 100, "assists");
          break;
        case "circuitClosed":
          this.award("pair:" + e.circuitId, "Twin pads", 100, "assists");
          break;
        case "encounterHit":
          this.award("knot:" + e.hits, "Knot", 100, "assists");
          break;
        case "stomped":
          this.award("stomp:" + e.enemy, "Stomp", 100, "stomps");
          break;
        case "buttonTaken":
          if (e.count > 0 && e.count % 10 === 0) this.award("ten:" + e.count, "Ten buttons", 50);
          break;
        case "spoolTaken":
          this.award("spool:" + e.spool, "Gold spool", 150, "finds");
          break;
        case "discovered":
          this.award("secret:" + e.discovery, "Secret", 150, "finds");
          break;
        case "skyThread":
          this.award("sky", "Sky thread", 250, "finds");
          break;
      }
    }

    this.onHelmet = sim.bodies.stitch.supportId === "circuit-helmet";
    for (const id of sim.present) {
      const pending = this.flights[id], actor = sim.bodies[id];
      if (pending && actor.grounded && actor.life === "alive") {
        this.award(pending.key, pending.label, 100, pending.category);
        delete this.flights[id];
      }
    }
  }

  paint(root: HTMLElement, reduced: boolean): void {
    const { chain, points, multiplier } = this.stats;
    if (!chain) {
      if (!root.hidden) root.hidden = true;
      return;
    }
    if (root.hidden || root.dataset.points !== String(points)) {
      root.hidden = false;
      root.dataset.points = String(points);
      // All text comes from fixed labels and numeric counters. Replacing this
      // small patch on awards only restarts the pop without forcing layout.
      root.innerHTML = `<span class="yb-flourish-patch"><b>×${multiplier}</b><span>${this.label}</span><strong>${points}</strong></span>`;
      root.setAttribute("aria-label", `${this.label}. Chain of ${chain}, multiplier ${multiplier}. ${points} points.`);
    }
    if (root.classList.contains("still") !== reduced) root.classList.toggle("still", reduced);
    // Five discrete stitches instead of a constantly updated countdown.
    const remaining = String(Math.max(1, Math.ceil(5 * (this.expires - this.tick) / GRACE)));
    if (root.dataset.remaining !== remaining) root.dataset.remaining = remaining;
  }
}
