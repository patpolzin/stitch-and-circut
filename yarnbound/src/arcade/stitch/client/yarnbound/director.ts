import type { SimEvent } from "../../sim/core/events";

export type Phrase = "build" | "peak" | "relief";

/** The score breathes with the run. Recovery wins a tie with a hazard.
 * The director sees positions and events only, never inputs or game objects. */
export class Director {
  private quietUntil = 0;
  private peakUntil = 0;
  private lastLoss = -Infinity;
  private lastLoom = -1;
  private farthest = 0;
  private lastProgress = 0;
  private phrase: Phrase = "build";

  listen(tick: number, x: number, events: readonly SimEvent[]): Phrase {
    if (x >= this.farthest + 16) {
      this.farthest = x;
      this.lastProgress = tick;
    }
    for (const e of events) {
      if ("body" in e && e.body !== "stitch" && e.type !== "encounterHit") continue;
      if (e.type === "unraveled") {
        this.rest(tick, tick - this.lastLoss < 720 ? 300 : 165);
        this.lastLoss = tick;
        this.farthest = 0;
      } else if (e.type === "loomTouched" && e.checkpoint !== this.lastLoom) {
        this.lastLoom = e.checkpoint;
        this.rest(tick, 96);
      } else if (e.type === "saved" || e.type === "buddyCaught" ||
        e.type === "discovered" || e.type === "encounterHit" || e.type === "circuitClosed") {
        this.rest(tick, 144);
      } else if (e.type === "encounterPhase" && e.phase === "warning" ||
        e.type === "enemyWarning" && Math.abs(e.at.x-x) <= 160 ||
        e.type === "stompChain" && e.count >= 2 || e.type === "terminalLatched") {
        if (tick >= this.quietUntil) this.peakUntil = Math.max(this.peakUntil, tick + 120);
      }
    }
    this.phrase = tick < this.quietUntil ? "relief" : tick < this.peakUntil ? "peak" :
      tick - this.lastProgress > 300 ? "relief" : "build";
    return this.phrase;
  }

  private rest(tick: number, duration: number) {
    this.quietUntil = Math.max(this.quietUntil, tick + duration);
    this.peakUntil = 0;
  }
}
