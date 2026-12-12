import type { SimEvent } from "../../sim/core/events";
import type { InputState } from "../../sim/input";
import { ROUTE_REVISION } from "./progress";

type Frame = { aiPartner?:boolean; stitch: InputState; circuit: InputState; events: SimEvent[]; hash: number };
type Entry = { matchId: string; seq: number; ts: number; type: string; data: unknown };
const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");

let opening: Promise<IDBDatabase | null> | undefined;
function database() {
  return opening ??= new Promise<IDBDatabase | null>(resolve => {
    try {
      const request = indexedDB.open("yarnbound-replays", 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore("events", { autoIncrement: true });
        store.createIndex("matchId", "matchId");
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); opening = undefined; };
        resolve(db);
      };
      request.onerror = request.onblocked = () => resolve(null);
    } catch {
      resolve(null); // Private browsing may reject even the indexedDB getter.
    }
  });
}

// Only replay settings cross this boundary. Never serialize the host session,
// player identities, invite or the rest of the player's save.
function replaySettings(details: unknown) {
  if (!details || typeof details !== "object") return {};
  const fields = ["badge", "challenge", "checkpoint", "checkpointRetries", "startThreads",
    "runKind", "modifiers", "modifier", "resume", "resumed", "aiPartner", "assist"];
  const settings = Object.fromEntries(Object.entries(details).filter(([key]) => fields.includes(key)));
  return JSON.parse(JSON.stringify(settings, (key, value) =>
    /token|credential|password|secret|authorization|session|invite|playerId/i.test(key) ? undefined : value));
}

/** One append per half second, plus immediate lifecycle and partial batches.
 * A reload starts a fresh log. Even a repeated host ID cannot overwrite a row. */
export class MatchLog {
  private matchId = "";
  lastId = "";
  private seq = 0;
  private tick = 0;
  private frames: Frame[] = [];
  storageFailed = false;

  constructor(private onEvent?: (type: string, data: unknown) => void) {}

  private emit(kind: string, data: unknown) {
    const type = "arcade.match." + kind;
    const entry: Entry = { matchId: this.matchId, seq: this.seq++, ts: Date.now(), type, data };
    const fallback = () => {
      if (this.storageFailed) return;
      try { localStorage.setItem("stitch:yarnbound:log:" + id(), JSON.stringify(entry)); }
      catch { this.storageFailed = true; }
    };
    void database().then(db => {
      if (!db) return fallback();
      const tx = db.transaction("events", "readwrite");
      tx.onabort = fallback;
      tx.objectStore("events").add(entry);
    }).catch(fallback);
    // Delivery to the iframe host is synchronous so the last batch is sent
    // before ENDED. Failure there must not interrupt physics or local logging.
    try { this.onEvent?.(type, data); } catch { /* Local copy is independent. */ }
  }

  start(seed: string, course: string, coop: boolean, details: unknown, matchId?: string) {
    this.end("interrupted");
    this.matchId = matchId || id();this.lastId=this.matchId;
    this.seq = 0;
    const settings = replaySettings(details);
    this.tick = settings.checkpoint?.tick ?? 0;
    this.emit("started", {
      gameId: "stitch_circuit", revision: ROUTE_REVISION, seed, course, coop, settings,
      seats: [{ id: "stitch", kind: "human" }, { id: "circuit", kind: coop ? "human" : "agent" }],
    });
  }

  step(stitch: InputState, circuit: InputState, events: SimEvent[], hash: number, aiPartner?:boolean) {
    if (!this.matchId) return;
    this.tick = stitch.tick;
    this.frames.push({
      stitch: { ...stitch }, circuit: { ...circuit }, hash, aiPartner,
      events: events.map(e => "at" in e ? { ...e, at: { ...e.at } } : { ...e }),
    });
    if (this.frames.length === 30) this.flush();
  }

  flush() {
    if (!this.frames.length) return;
    const frames = this.frames;
    this.frames = [];
    this.emit("frames", { tick: this.tick, frames });
  }

  end(reason: string) {
    if (!this.matchId) return;
    this.flush();
    this.emit("ended", { tick: this.tick, reason });
    this.matchId = "";
  }
}
