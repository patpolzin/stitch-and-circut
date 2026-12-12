// End-to-end loopback test, ephemeral port, isolated in-memory match log.
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
import { COURSES, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../src/arcade/stitch/levels/yarnbound";
import { AdventureInput } from "../src/arcade/stitch/client/yarnbound/input";
import { roomButtons } from "../src/arcade/stitch/client/yarnbound/room";
import type { BodyId } from "../src/arcade/stitch/sim/types";
import type { InputState } from "../src/arcade/stitch/sim/input";
import { StitchSim } from "../src/arcade/stitch/sim/sim";
import { createPreview, previewHost } from "./yarnbound-rooms";

type Frame = { type: "frame"; stitch: InputState; circuit: InputState; hash: number };
type Message = Frame | { type: "start"; seat: string; index: number; seed: string; matchId:string } |
  { type: "waiting"; code: string } | { type: "end"; reason: string } |
  { type: "pause" | "resume" | "error" };
type Logged = { type: string; seq: number; matchId: string; data: Frame };

async function until(condition: () => boolean, description: string) {
  const deadline = Date.now() + 3000;
  while (!condition()) {
    assert(Date.now() < deadline, "Timeout waiting for " + description);
    await delay(10);
  }
}

// Drive actual pointer handlers and the network encoder. Neither client gets
// to supply a position, grounded flag, chosen seat or drop result.
function swipe(sim:StitchSim,seat:BodyId) {
  const win=new EventTarget();
  const root=Object.assign(new EventTarget(),{
    querySelectorAll:()=>[],classList:{add(){},remove(){}},
  });
  const button={
    closest:()=>button,dataset:{action:"jump"},
    setPointerCapture(){},hasPointerCapture(){return false;},
  };
  const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
  Object.defineProperty(globalThis,"window",{configurable:true,value:win});
  const input=new AdventureInput(root as unknown as HTMLElement,()=>{},()=>{});
  input.enabled=true;input.contextual=true;
  const touch=(type:string,y:number)=>{
    const event=new Event(type,{cancelable:true});
    Object.defineProperty(event,"target",{value:button});
    Object.assign(event,{pointerId:55,pointerType:"touch",button:0,clientX:80,clientY:y});
    (type==="pointerdown"?root:win).dispatchEvent(event);
  };
  try {
    touch("pointerdown",120);
    assert.equal(roomButtons(input,sim,seat,0),null,"defer the jump while reading the swipe");
    touch("pointermove",150);
    const packet=roomButtons(input,sim,seat,0);
    assert(packet?.drop&&!packet.held&&!packet.pressed);
    assert.equal(roomButtons(input,sim,seat,0),null,"still held after swiping must not fire a second jump");
    touch("pointerup",150);
    return packet;
  } finally {
    input.dispose();
    if(previous)Object.defineProperty(globalThis,"window",previous);
    else Reflect.deleteProperty(globalThis,"window");
  }
}

async function test() {
  assert.equal(previewHost(), "127.0.0.1");
  assert.equal(previewHost("192.168.1.2"), "192.168.1.2");
  for (const forbidden of ["0.0.0.0", "::", "example.org", "172.32.1.1", "192.168.999.1"]) {
    assert.throws(() => previewHost(forbidden));
  }
  const log: Logged[] = [];
  const { server, stop } = await createPreview(event => log.push(event as Logged));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  const url = origin.replace(/^http/, "ws") + "/yarnbound-ws";
  const sockets: WebSocket[] = [];
  async function player() {
    const socket = new WebSocket(url, { origin });
    sockets.push(socket);
    const messages: Message[] = [];
    const frames: Frame[] = [];
    socket.on("message", raw => {
      const m: Message = JSON.parse(raw.toString());
      messages.push(m);
      if (m.type === "frame") frames.push(m);
    });
    await once(socket, "open");
    return {
      socket, frames, messages,
      send: (m: unknown) => socket.send(JSON.stringify(m)),
      saw: (type: string) => messages.some(m => m.type === type),
    };
  }

  try {
    const html = await (await fetch(origin + "/?cabinet=1")).text();
    assert(html.includes('<meta name="yarnbound-rooms" content="enabled">'));
    assert.equal((await fetch(origin + "/game.js", { method: "HEAD" })).status, 200);
    assert.equal((await fetch(origin + "/game.js", { method: "POST" })).status, 405);
    for (const path of ["/..%2Fpackage.json", "/build/yarnbound-matches.jsonl", "/.env"]) {
      assert.equal((await fetch(origin + path)).status, 404);
    }
    const foreign = new WebSocket(url, { origin: "https://example.invalid" });
    sockets.push(foreign);
    await assert.rejects(once(foreign, "open"));
    console.log("PASS static preview, host policy, private logs and cross-origin rejection");

    const host = await player(), guest = await player();
    host.send({ type: "create", seat: "circuit", index: 1 });
    await until(() => host.saw("waiting"), "room code");
    const waiting = host.messages[0];
    assert(waiting.type === "waiting" && waiting.code);
    guest.send({ type: "join", code: waiting.code });
    await until(() => host.saw("start") && guest.saw("start"), "two starts");
    const start = host.messages.find(m => m.type === "start"), join = guest.messages.find(m => m.type === "start");
    assert(start?.type === "start" && join?.type === "start");
    assert.equal(start.seat, "circuit");
    assert.equal(join.seat, "stitch");
    assert.equal(start.seed, join.seed);
    assert.equal(start.index, 1);
    assert.equal(start.matchId,join.matchId);
    assert.equal(start.matchId,log[0].matchId);
    const third = await player();
    third.send({ type: "join", code: waiting.code });
    await until(() => third.saw("error"), "full room rejection");
    assert(!third.saw("start"));
    host.send({ type: "input", held: 2, pressed: 2, released: 0, toggle: false });
    guest.send({ type: "input", held: 4, pressed: 4, released: 0, toggle: false });
    await until(() => host.frames.some(f => f.circuit.axisX === 1 && f.stitch.jumpHeld), "independent seat inputs");
    guest.send({ type: "pause" });
    await until(() => host.saw("pause") && guest.saw("pause"), "shared pause");
    const count = host.frames.length;
    await delay(100);
    assert.equal(host.frames.length, count);
    assert.deepEqual(host.frames, guest.frames);
    guest.send({ type: "resume" });
    await until(() => host.saw("resume") && guest.saw("resume") && host.frames.length > count + 3, "shared resume");
    const resumed = host.frames[count];
    assert.equal(resumed.circuit.axisX, 0);
    assert.equal(resumed.stitch.jumpHeld, false);
    console.log("PASS two seats, room capacity, pause, resume and stale hold clearing");

    const mirror=new StitchSim({seed:start.seed,level:COURSES[start.index].level,movement:ADVENTURE_MOVEMENT,
      sliders:ADVENTURE_SLIDERS,checkpointRetries:true,aiPartner:false,badge:"none",startThreads:5});
    const waitFor=async (test:()=>boolean,description:string)=>until(()=>{
      while(mirror.tick<host.frames.length){
        const f=host.frames[mirror.tick];
        mirror.step(f);assert.equal(mirror.hash(),f.hash);
      }
      return test();
    },description);
    await waitFor(()=>mirror.bodies.stitch.grounded&&mirror.bodies.circuit.grounded,"both players settled");
    host.send({type:"input",held:0,pressed:0,released:0,toggle:false,drop:true});
    const from=mirror.tick;
    await waitFor(()=>mirror.tick>=from+5,"ignore a late swipe on solid ground");
    assert(host.frames.slice(from).every(f=>!f.circuit.crouch&&!f.circuit.jumpPressed));

    // Run both seats onto Brassleaf's first stitched shelf with ordinary controls.
    const drive=async (seat:BodyId,phone:typeof guest)=>{
      const buttons=(held:number,pressed:number,released:number)=>phone.send({type:"input",held,pressed,released,toggle:false});
      buttons(2,2,0);
      await waitFor(()=>mirror.bodies[seat].pos.x>=220,seat+" reaches jump point");
      buttons(6,4,0);
      await waitFor(()=>mirror.bodies[seat].pos.x>=285,seat+" reaches shelf");
      buttons(0,0,6);
      await waitFor(()=>mirror.bodies[seat].grounded&&mirror.bodies[seat].vel.x===0,seat+" stands still");
      assert(Math.abs(mirror.bodies[seat].pos.y-254)<1,"standing on the one-way shelf");
    };
    await drive("circuit",host);
    await drive("stitch",guest);
    for(const [seat,phone] of [["stitch",guest],["circuit",host]] as const){
      const startTick=mirror.tick;
      phone.send(swipe(mirror,seat));
      await waitFor(()=>mirror.bodies[seat].grounded&&mirror.bodies[seat].pos.y>290,seat+" drops through");
      const actions=host.frames.slice(startTick).map(f=>f[seat]);
      assert.equal(actions.filter(a=>a.crouch&&a.jumpPressed&&!a.jumpHeld).length,1);
      assert.equal(actions.filter(a=>a.jumpPressed).length,1);
    }
    guest.send({type:"pause"});
    await until(()=>guest.messages.filter(m=>m.type==="pause").length===2&&host.messages.filter(m=>m.type==="pause").length===2,"compare both clients");
    assert.deepEqual(host.frames,guest.frames);
    console.log("PASS both seats swipe through Brassleaf shelf, no stale swipe on solid ground");

    guest.socket.close();
    await until(() => host.saw("end") && host.socket.readyState === WebSocket.CLOSED, "disconnect");
    assert(host.messages.some(m => m.type === "end" && m.reason === "disconnect"));
    assert.equal(log[0].type, "arcade.match.started");
    assert.equal(log.at(-1)?.type, "arcade.match.ended");
    assert(log.every((m, i) => m.matchId === log[0].matchId && m.seq === log[0].seq + i));
    const frames = log.filter(m => m.type === "arcade.match.frame");
    assert.equal(frames.length, host.frames.length);
    const sim = new StitchSim({
      seed: start.seed, level: COURSES[start.index].level, movement: ADVENTURE_MOVEMENT,
      sliders: { ...ADVENTURE_SLIDERS }, checkpointRetries: true, aiPartner: false, badge: "none", startThreads: 5,
    });
    for (const [i, frame] of frames.entries()) {
      const { stitch, circuit, hash } = frame.data;
      assert.deepEqual({ type: "frame", stitch, circuit, hash }, host.frames[i]);
      sim.step({ stitch, circuit });
      assert.equal(sim.hash(), hash);
    }
    console.log("PASS disconnect and authoritative replay at every tick (" + frames.length + " frames)");
  } finally {
    for (const socket of sockets) socket.terminate();
    stop();
  }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
