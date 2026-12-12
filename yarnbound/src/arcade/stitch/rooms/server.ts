import { randomInt, randomUUID } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import { AdventureActions } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, COURSES } from "../levels/yarnbound";
import { bodyBox } from "../sim/actor/knitbit";
import { Tile } from "../sim/world/tiles";
import { DT_MS } from "../sim/core/constants";
import { StitchSim } from "../sim/sim";
import { BODIES, other, type BodyId } from "../sim/types";

const keys = ["left", "right", "jump", "yarn"] as const;
const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const invite = () => Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
const mask = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 15;

interface Player {
  socket: WebSocket;
  actions: AdventureActions;
  room?: Room;
  seat?: BodyId;
  alive: boolean;
  lastActivity: number;
}
interface Room {
  code: string;
  index: number;
  host: Player;
  game?: {
    players: Record<BodyId, Player>;
    matchId: string;
    seq: number;
    sim: StitchSim;
    paused: boolean;
    nextTick: number;
  };
}

function send(player: Player, message: unknown) {
  if (player.socket.readyState === WebSocket.OPEN) player.socket.send(JSON.stringify(message));
}

// Pulses between server ticks accumulate. Only the most recent held mask
// persists, so a quick tap is visible even if the finger is already up.
function buttons(player: Player, msg: Record<string, unknown>) {
  const { held, pressed, released, toggle, drop=false } = msg;
  if(typeof drop!=="boolean")return;
  if (!mask(held) || !mask(pressed) || !mask(released) || typeof toggle !== "boolean") return;
  const { state } = player.actions;
  player.actions.toggleYarn = toggle;
  if(drop)state.pressed.add("drop");
  for (let i = 0; i < keys.length; i++) {
    const key = (player.seat === "circuit" ? "p2" : "") + keys[i];
    const bit = 1 << i;
    state.set(key, "socket", !!(held & bit));
    if (pressed & bit) state.pressed.add(key);
    if (released & bit) state.released.add(key);
  }
}

// A delayed swipe cannot become a jump on solid ground or a crouch on the
// other phone. Recheck the server's floor and synthesize exactly one edge.
function sample(player:Player,sim:StitchSim,id:BodyId) {
  const {actions}=player, {state}=actions;
  const prefix=id==="circuit"?"p2":"";
  const down=prefix+"down";
  if(state.pressed.has("drop")&&!state.is(prefix+"jump")&&!state.pressed.has(prefix+"jump")){
    const rider=sim.bodies[id],box=bodyBox(rider),map=sim.level.map;
    const feet={...box,y:box.y+box.h-1,h:3};
    if(rider.life==="alive"&&rider.grounded&&sim.strands[id].phase==="idle"&&
       !map.touches(feet,Tile.Solid)&&(map.touches(feet,Tile.OneWay)||map.platformUnder(box))){
      state.set(down,"swipe",true);
      state.pressed.add(prefix+"jump");
    }
  }
  const result=actions.sample(sim,id);
  if(state.is(down))state.set(down,"swipe",false);
  state.consume();
  return result;
}

/** Same-origin attachment for the host HTTP service. No separate listener. */
export function attachRooms(server: Server, append: (event: unknown) => void): () => void {
  const ws = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
  const rooms = new Map<string, Room>();
  const clients = new Set<Player>();

  function log(game: NonNullable<Room["game"]>, kind: string, data: unknown) {
    append({ matchId: game.matchId, seq: game.seq++, ts: Date.now(), type: "arcade.match." + kind, data });
  }

  function end(room: Room, reason: string) {
    if (rooms.get(room.code) !== room) return;
    rooms.delete(room.code);
    const { game } = room;
    if (game && reason !== "log-error") {
      try { log(game, "ended", { tick: game.sim.tick, reason, outcome: game.sim.outcome }); }
      catch { reason = "log-error"; }
    }
    for (const p of game ? Object.values(game.players) : [room.host]) {
      p.room = undefined;
      send(p, { type: "end", reason });
      p.socket.close(1000, reason);
    }
  }

  function join(room: Room, guest: Player) {
    const seat = room.host.seat!;
    guest.room = room;
    guest.seat = other(seat);
    const players = seat === "stitch" ? { stitch: room.host, circuit: guest } : { stitch: guest, circuit: room.host };
    const seed = randomUUID(), index = room.index;
    const sim = new StitchSim({ level: COURSES[index].level, seed, movement: ADVENTURE_MOVEMENT,
      sliders: { ...ADVENTURE_SLIDERS }, badge: "none", aiPartner: false, startThreads: 5, checkpointRetries: true });
    room.game = { players, sim, paused: false, matchId: randomUUID(), seq: 0, nextTick: performance.now() + DT_MS };
    log(room.game, "started", { gameId: "stitch_circuit", index, seed, seats: BODIES.map(id => ({ id, kind: "human" })) });
    for (const id of BODIES) send(players[id], { type: "start", seat: id, seed, index, matchId: room.game.matchId });
  }

  function receive(player: Player, msg: Record<string, unknown>) {
    const fail = (message: string) => send(player, { type: "error", message });
    const room = player.room;
    if (!room) {
      if (msg.type === "create") {
        const { seat, index } = msg;
        if ((seat !== "stitch" && seat !== "circuit") || typeof index !== "number" ||
            !Number.isInteger(index) || !COURSES[index]) return fail("Choose a seat and course.");
        let code = invite();
        while (rooms.has(code)) code = invite();
        player.seat = seat;
        player.room = { code, index, host: player };
        rooms.set(code, player.room);
        send(player, { type: "waiting", code });
      } else if (msg.type === "join") {
        const waiting = typeof msg.code === "string" && rooms.get(msg.code.trim().toUpperCase());
        if (!waiting || waiting.game || waiting.host.socket.readyState !== WebSocket.OPEN)
          return fail("This room is no longer available.");
        join(waiting, player);
      } else fail("Create or join a room first.");
      return;
    }
    const game = room.game;
    if (!game) return;
    if (msg.type === "input") {
      if (!game.paused) buttons(player, msg);
    } else if (msg.type === "pause" || msg.type === "resume") {
      const paused = msg.type === "pause";
      if (paused === game.paused) return;
      game.paused = paused;
      game.nextTick = performance.now() + DT_MS;
      log(game, paused ? "paused" : "resumed", { tick: game.sim.tick, seat: player.seat });
      for (const p of Object.values(game.players)) {
        p.actions.resetActions();
        send(p, { type: msg.type });
      }
    }
  }

  function connect(socket: WebSocket) {
    const actions = new AdventureActions();
    actions.contextual = true;
    const player: Player = { socket, actions, alive: true, lastActivity: Date.now() };
    clients.add(player);
    socket.on("pong", () => { player.alive = true; });
    socket.on("error", () => socket.terminate());
    socket.on("close", () => {
      clients.delete(player);
      if (player.room) end(player.room, "disconnect");
    });
    let windowStart = Date.now(), count = 0;
    socket.on("message", (raw, binary) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      if (now - windowStart >= 1000) { windowStart = now; count = 0; }
      if (binary || ++count > 240) return socket.close(1008, "Invalid message stream");
      let msg: unknown;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg !== "object" || Array.isArray(msg)) return;
      player.lastActivity = now;
      try { receive(player, msg as Record<string, unknown>); }
      catch { if (player.room) end(player.room, "log-error"); else socket.terminate(); }
    });
  }

  function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    if (socket.destroyed || req.url !== "/yarnbound-ws") return;
    const { origin, host } = req.headers;
    if (!host || (origin !== "http://" + host && origin !== "https://" + host) || clients.size >= 128) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    ws.handleUpgrade(req, socket, head, connect);
  }
  server.on("upgrade", upgrade);

  // Advance only whole simulation ticks. Catch up briefly after a busy host
  // frame without skipping an input or replay tick, then shed excess wall time.
  const clock = setInterval(() => {
    const now = performance.now();
    for (const room of rooms.values()) {
      const game = room.game;
      if (!game || game.paused || game.nextTick > now) continue;
      const { sim, players } = game;
      if (BODIES.some(id => players[id].socket.bufferedAmount > 256 * 1024)) {
        end(room, "slow-connection");
        continue;
      }
      game.nextTick = Math.max(game.nextTick, now - 3 * DT_MS);
      while (game.nextTick <= now) {
        game.nextTick += DT_MS;
        const stitch = sample(players.stitch,sim,"stitch");
        const circuit = sample(players.circuit,sim,"circuit");
        const events = sim.step({ stitch, circuit }), hash = sim.hash();
        try { log(game, "frame", { tick: sim.tick, stitch, circuit, hash, events }); }
        catch { end(room, "log-error"); break; }
        const frame = { type: "frame", stitch, circuit, hash };
        for (const id of BODIES) send(players[id], frame);
        if (sim.outcome) { end(room, sim.outcome.result); break; }
      }
    }
  }, 8);
  const heartbeat = setInterval(() => {
    for (const player of clients) {
      if (!player.alive || Date.now() - player.lastActivity > 15 * 60_000) player.socket.terminate();
      else if (player.socket.readyState === WebSocket.OPEN) {
        player.alive = false;
        player.socket.ping();
      }
    }
  }, 20_000);
  clock.unref();
  heartbeat.unref();
  return () => {
    clearInterval(clock);
    clearInterval(heartbeat);
    server.off("upgrade", upgrade);
    for (const room of rooms.values()) end(room, "shutdown");
    for (const p of clients) p.socket.terminate();
    ws.close();
  };
}
