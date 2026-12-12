// From the game root, after building the game and installing the main worktree:
// CHROMIUM=/usr/bin/chromium node --import tsx scripts/yarnbound-hall-test.mjs /path/to/main
// Uses Playwright from the test environment. No production API, token or DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, join, extname } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium, devices } from "playwright";
import { verifyReplay } from "../src/arcade/stitch/client/yarnbound/replayWorker.ts";
if (!process.argv[2]) throw Error("Pass the path to a main worktree with pnpm dependencies installed");
const main = resolve(process.argv[2]);
const { buildApp } = await import(pathToFileURL(join(main, "services/arcade-api/src/app.ts")));
const { createMemoryStore } = await import(pathToFileURL(join(main, "services/arcade-api/src/store/memory.ts")));
const gameId = "stitch_circuit";
const dist = resolve(import.meta.dirname, "../dist");

async function host() {
  const store = createMemoryStore();
  const game = await store.updateGame(gameId, { enabled: true, cabinetUrl: "/game/" });
  const player = await store.createPlayer({ name: "QA" });
  const app = buildApp({ store });
  const batches = [], scores = [], closed = [];
  app.addHook("onResponse", async (req, reply) => {
    if (reply.statusCode >= 400) return;
    if (req.url.endsWith("/events")) batches.push(req.body.events.length);
    if (req.url === "/scores") scores.push(req.body);
    if (req.url.endsWith("/finish")) closed.push(req.url);
  });
  // Bundle the actual host and its batcher. The test server serves Fastify
  // routes at the root so it doesn't need the production Caddy /api proxy.
  const hall = join(main, "apps/hall");
  const bundle = await build({
    stdin: {
      resolveDir: hall, loader: "tsx",
      contents: `
        import {render, h} from "preact";
        import {Cabinet} from "./src/cabinet.tsx";
        render(h(Cabinet, {
          game: ${JSON.stringify(game)}, player: ${JSON.stringify(player)},
          onExit() { render("Returned to hall", document.body); }
        }), document.body);
      `,
    },
    absWorkingDir: hall, jsx: "automatic", jsxImportSource: "preact",
    define: { "import.meta.env": JSON.stringify({ VITE_API_BASE: "" }) },
    write: false, bundle: true, platform: "browser", format: "esm",
  });
  app.get("/", async (_, res) => res.type("text/html").send(`
    <!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style>
    <script type="module" src="/host.js"></script><body></body>`));
  app.get("/host.js", async (_, res) => res.type("text/javascript").send(bundle.outputFiles[0].text));
  app.get("/game/*", async (req, res) => {
    const file = req.params["*"] || "index.html";
    const mime = { ".woff2":"font/woff2", ".html":"text/html", ".js":"text/javascript", ".css":"text/css",
      ".webmanifest":"application/manifest+json", ".webp":"image/webp", ".png":"image/png" };
    const type = mime[extname(file)];
    if (!type || !/^(?:chunks\/|stitch-yarnbound\/)?[\w-]+\.[\w]+$/.test(file)) return res.code(404).send();
    return res.type(type).send(await readFile(join(dist, file)));
  });
  const origin = await app.listen({ port: 0, host: "127.0.0.1" });
  return { app, origin, batches, scores, closed, player };
}

// Use the game's controls and clock. Never set positions or outcomes.
function play(complete) {
  const read = () => JSON.parse(window.render_game_to_text());
  const key = (code, held) => document.body.dispatchEvent(new KeyboardEvent(
    held ? "keydown" : "keyup", { code, bubbles: true, cancelable: true }));
  window.advanceTime(0);
  let s = read(), direction = 0, jumping = false, release = 0;
  if (!complete) {
    window.advanceTime(625);
    return read();
  }
  for (let i = 0; i < 300 && s.state === "playing"; ++i) {
    const body = s.bodies.stitch, x = body.pos.x + 7;
    const dx = s.goal.find(loom => loom.finish).pos.x - x;
    const move = Math.abs(dx) < 14 ? 0 : Math.sign(dx);
    if (move !== direction) {
      key("ArrowRight", move > 0);
      key("ArrowLeft", move < 0);
      direction = move;
    }
    const edge = [17, 32, 65, 97, 148].some(col => col * 16 >= x && col * 16 - x <= 36);
    const enemy = s.world.crabs.some(c => c.alive && !c.flipped && Math.abs(c.pos.x - x) < 49);
    if (body.grounded && !jumping && (edge || enemy)) release = s.tick + 30;
    if (jumping !== (s.tick < release)) {
      jumping = !jumping;
      key("Space", jumping);
    }
    window.advanceTime(100);
    s = read();
  }
  return s;
}

async function exercise(browser, service, complete) {
  const { app, origin, batches, scores, closed, player } = service;
  const context = await browser.newContext({ ...devices["Pixel 7"], serviceWorkers: "block" });
  await context.route("**/*", route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (!response.ok()) errors.push(response.url() + " " + response.status()); });
  const before = { batches: batches.length, scores: scores.length, closed: closed.length };
  await page.goto(origin);
  const frame = page.frames().find(f => f.url() === origin + "/game/?cabinet=1");
  assert(frame, "Hall must mount its own cabinet iframe");
  await frame.waitForFunction(() => window.render_game_to_text && JSON.parse(window.render_game_to_text()).state === "playing");
  const matchId = await frame.evaluate(() => JSON.parse(window.render_game_to_text()).matchId);
  const path = "/matches/" + matchId;
  const finished = page.waitForResponse(origin + path + "/finish", { timeout: 8000 });
  const state = await frame.evaluate(play, complete);
  assert.equal(state.matchId, matchId);
  if (complete) assert.equal(state.outcome?.result, "complete");
  else await frame.locator("[data-ui=pause]").tap();
  await frame.locator("[data-ui=exit]").tap();
  await page.getByText("Returned to hall").waitFor();
  assert((await finished).ok());
  const match = (await app.inject(path)).json();
  assert.equal(match.gameId, gameId);
  assert.equal(match.status, "finished");
  assert.equal(String(match.seed), state.seed);
  assert.deepEqual(closed.slice(before.closed), [path + "/finish"]);
  const exportLog = await app.inject(path + "/trajectory.jsonl");
  assert.equal(exportLog.statusCode, 200);
  const rows = exportLog.body.trim().split("\n").map(line => JSON.parse(line));
  const sizes = batches.slice(before.batches);
  assert.equal(sizes.reduce((a, b) => a + b, 0), rows.length);
  assert(sizes.every(n => n > 0 && n <= 25));
  if (complete) assert(sizes.length > 1);
  assert(rows.every(row => row.seatId === "seat-1"));
  assert.equal(rows.at(-1).data.reason, complete ? "complete" : "exit");
  const verification = verifyReplay(state.matchId, rows);
  assert(verification.ok, JSON.stringify(verification));
  assert.equal(verification.frames, state.tick);
  assert.equal(scores.length - before.scores, Number(complete));
  if (complete) {
    const report = scores.at(-1);
    assert.equal(report.matchId, state.matchId);
    assert.equal(report.playerId, player.id);
    assert.equal(report.seed, match.seed);
    const board = (await app.inject("/games/" + gameId + "/leaderboard")).json();
    assert.equal(board.entries[0].score, report.score);
    assert(report.score > 0);
  }
  assert.deepEqual(errors, []);
  console.log("PASS main hall + Fastify JSONL replay", {
    result: rows.at(-1).data.reason, ticks: state.tick, batches: sizes,
    score: complete ? scores.at(-1).score : null,
  });
  await context.close();
}

(async () => {
  const service = await host();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    await exercise(browser, service, false);
    await exercise(browser, service, true);
  } finally {
    await browser?.close();
    await service.app.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
