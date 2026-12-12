import { MatchLog } from "../client/yarnbound/log";
import { emptyInput, finish, ok } from "./harness";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, COURSES } from "../levels/yarnbound";
import { StitchSim } from "../sim/sim";
import type { SimEvent } from "../sim/core/events";
import type { InputState } from "../sim/input";

type Frame = { stitch: InputState; circuit: InputState; events: SimEvent[]; hash: number };
interface Entry { matchId: string; seq: number; type: string; data: { frames: Frame[]; reason: string } }
const entries: Entry[] = [], forwarded: string[] = [];
// Headless Node lacks IndexedDB. Only model add(), to catch accidental overwrites.
const db = {
  transaction(store: string, mode: string) {
    if (store !== "events" || mode !== "readwrite") throw Error("Wrong transaction");
    return { objectStore: () => ({ add: (e: Entry) => entries.push(structuredClone(e)) }) };
  },
};
Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: {
  open() {
    const request = { result: db, onsuccess: () => {} };
    queueMicrotask(() => request.onsuccess());
    return request;
  },
} });

async function run() {
  const log = new MatchLog((type, data) => {
    forwarded.push(JSON.stringify({ type, data }));
    if (type.endsWith(".frames")) throw Error("Host unreachable");
  });
  const seed = "loop", level = COURSES[0].level;
  const make = () => new StitchSim({ level, seed, movement: ADVENTURE_MOVEMENT, sliders: ADVENTURE_SLIDERS });
  const sim = make(), replay = make();
  log.start(seed, level.id, true, { badge: "none", sessionToken: "excluded", checkpoint: { tick: 0, token: "excluded" } }, "first");
  for (let t = 1; t <= 34; t++) {
    const stitch = { ...emptyInput(t), axisX: 1 }, circuit = emptyInput(t);
    const events = sim.step({ stitch, circuit });
    log.step(stitch, circuit, events, sim.hash());
    stitch.axisX = -1;
    events.length = 0;
  }
  ok("the bridge gets one event per thirty ticks", forwarded.length === 2);
  log.flush(); log.flush();
  ok("pause flushes the tail exactly once", forwarded.length === 3);
  log.start(seed, level.id, false, {}, "second");
  log.end("exit"); log.end("exit");
  await new Promise(resolve => setTimeout(resolve, 0));
  ok("an interrupted run is closed before the next one starts", entries.length === 6 &&
    entries[3].data.reason === "interrupted" && entries[4].matchId === "second" && entries[5].data.reason === "exit");
  ok("each session has monotonically numbered append-only rows", entries.map(e => e.seq).join() === "0,1,2,3,0,1");
  ok("a broken host cannot drop a local event", entries.every(({ type, data }, i) =>
    JSON.stringify({ type, data }) === forwarded[i]));
  ok("credentials never enter the log", !JSON.stringify(entries).includes("excluded"));
  const frames = entries.slice(1, 3).flatMap(e => e.data.frames);
  ok("reused input objects and event arrays survive the batch delay", frames.length === 34 && frames.every(frame => {
    const events = replay.step({ stitch: frame.stitch, circuit: frame.circuit });
    return replay.hash() === frame.hash && JSON.stringify(events) === JSON.stringify(frame.events);
  }));
  finish();
}
void run();
