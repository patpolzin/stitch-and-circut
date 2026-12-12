// Run after building the standalone preview and serving dist on port 4317.
const { chromium, devices } = require("playwright");
const assert = require("node:assert/strict");
const origin = new URL(process.env.GAME_URL || "http://127.0.0.1:4317").origin;
const session = {
  sessionToken: "qa-local", gameId: "stitch_circuit", matchId: "qa-meadow",
  playerId: "qa-player", seed: 777,
  seats: [{ id: "stitch", kind: "human", playerId: "qa-player" }, { id: "circuit", kind: "agent" }],
};

async function mount(browser, version = "1.0.0") {
  const page = await browser.newPage({ ...devices["Pixel 7"], serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route(origin + "/qa-host", route => route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
      <style>iframe{position:fixed;inset:0;border:0;width:100%;height:100%}</style>
      <script>
        window.messages=[];
        addEventListener("message", e => {
          if (e.source !== document.querySelector("iframe")?.contentWindow ||
              e.origin !== location.origin || e.data?.["cutstone-cabinet-bridge"] !== true) return;
          messages.push(e.data);
        });
      </script>
      <iframe src="/?cabinet=1"></iframe>`,
  }));
  await page.goto(origin + "/qa-host");
  const frame = page.frames().find(f => f.url().endsWith("/?cabinet=1"));
  assert(frame);
  const wait = type => page.waitForFunction(t => messages.some(m => m.type === t), type, { timeout: 5000 });
  await wait("BOOT");
  const hello = { type: "HELLO", "cutstone-cabinet-bridge": true, version, session };
  // A message from this frame itself must not count as the host's HELLO.
  await frame.evaluate(m => window.postMessage(m, location.origin),
    { ...hello, session: { ...session, seed: 999 } });
  await page.evaluate(m => {
    window.messages.push(m);
    document.querySelector("iframe").contentWindow.postMessage(m, location.origin);
  }, hello);
  const read = () => page.evaluate(() => window.messages);
  return { page, frame, wait, read, errors };
}

function runMeadow() {
  const key = (code, on) => document.body.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code, cancelable: true, bubbles: true }));
  const read = () => JSON.parse(window.render_game_to_text());
  window.advanceTime(0);
  let state = read(), jump = false, move = 0, releaseAt = 0;
  const seed = state.seed;
  for (let i = 0; i < 300 && state.state === "playing"; ++i) {
    const body = state.bodies.stitch, x = body.pos.x + 7;
    const distance = state.goal.find(l => l.finish).pos.x - x;
    const direction = Math.abs(distance) < 14 ? 0 : Math.sign(distance);
    if (direction !== move) {
      key("ArrowRight", direction > 0);
      key("ArrowLeft", direction < 0);
      move = direction;
    }
    // Anticipate hills and dips, then wait at the last loom for Circuit.
    const edge = [17, 32, 65, 97, 148].some(col => col * 16 - x <= 36 && col * 16 >= x);
    const crab = state.world.crabs.some(c => c.alive && !c.flipped && Math.abs(c.pos.x - x) < 49);
    if (body.grounded && !jump && (edge || crab)) releaseAt = state.tick + 30;
    if (jump !== (state.tick < releaseAt)) {
      jump = !jump;
      key("Space", jump);
    }
    window.advanceTime(100);
    state = read();
  }
  key("ArrowRight", false); key("ArrowLeft", false); key("Space", false);
  return { seed, tick: state.tick, outcome: state.outcome, state: state.state, x: state.bodies.stitch.pos.x };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const { page, frame, wait, read, errors } = await mount(browser);
    await wait("STARTED");
    const run = await frame.evaluate(runMeadow);
    assert.equal(run.seed, String(session.seed));
    assert.equal(run.outcome?.result, "complete", JSON.stringify(run));
    await wait("ENDED");
    const events = (await read()).filter(m => m.type === "MATCH_EVENT");
    assert.equal(events.at(0).event.type, "arcade.match.started");
    assert.equal(events.at(-1).event.type, "arcade.match.ended");
    assert.equal(events.flatMap(m => m.event.data.frames || []).length, run.tick);
    await frame.waitForFunction(async ({ id, count }) => {
      const db = await new Promise(resolve => {
        const req = indexedDB.open("yarnbound-replays");
        req.onsuccess = () => resolve(req.result);
      });
      const persisted = await new Promise(resolve => {
        const req = db.transaction("events").objectStore("events").index("matchId").count(id);
        req.onsuccess = () => resolve(req.result);
      });
      db.close();
      return persisted === count;
    }, { id: session.matchId, count: events.length }, { timeout: 5000 });
    const verification=await frame.evaluate(id=>window.verifyYarnboundReplay(id),session.matchId);
    assert(verification.ok,JSON.stringify(verification));
    assert.equal(verification.frames,run.tick);
    await frame.locator("[data-ui=exit]").tap({ timeout: 5000 });
    await wait("EXIT");
    const log = await read();
    const order = log.filter(m => m.type !== "MATCH_EVENT" && m.type !== "BOOT").map(m => m.type);
    assert.deepEqual(order, ["HELLO", "READY", "STARTED", "SCORE_REPORT", "ENDED", "EXIT"]);
    assert.equal(log[0].type, "BOOT");
    assert(log.every(m => m.version === "1.0.0"));
    assert.equal(log.find(m => m.type === "READY").gameId, session.gameId);
    assert(events.length && events.every(m => typeof m.event.type === "string"));
    const { score } = log.find(m => m.type === "SCORE_REPORT").report;
    assert(Number.isFinite(score) && score > 0);
    assert.deepEqual(errors, []);
    console.log("PASS iframe handshake, run and exit", { ticks: run.tick, score, events: events.length });
    await page.close();

    const mismatch = await mount(browser, "2.0.0");
    await mismatch.wait("ERROR");
    const rejected = await mismatch.read();
    assert.equal(rejected.find(m => m.type === "ERROR").code, "VERSION_MISMATCH");
    assert(!rejected.some(m => m.type === "READY" || m.type === "STARTED"));
    console.log("PASS incompatible host version rejected");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
