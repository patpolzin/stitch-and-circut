// Serve the standalone preview first. Each profile uses a fresh browser context.
// No fixtures or save writes. Only UI input, time stepping and public readback.
const assert = require("node:assert/strict");
const {chromium, devices} = require("playwright");
const url = process.env.GAME_URL || "http://127.0.0.1:4317";
const read = (page, ticks = 0) => page.evaluate(ticks => {
  window.advanceTime(ticks * 1000 / 60);
  return JSON.parse(window.render_game_to_text());
}, ticks);
const saved = page => page.evaluate(() => localStorage.getItem("stitch:yarnbound:v2:suspend"));
const tap = (page, ui) => page.locator('[data-ui="' + ui + '"]').first().tap();

async function target(page, selector) {
  const el = page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  const box = await el.evaluate(node => {
    const {x, y, width, height} = node.getBoundingClientRect();
    const cx = x + width / 2, cy = y + height / 2;
    return {width, height, x:cx, y:cy,
      visible:x >= -1 && y >= -1 && x + width <= innerWidth + 1 && y + height <= innerHeight + 1 &&
        node.contains(document.elementFromPoint(cx, cy))};
  });
  assert.ok(box.visible && box.width >= 44 && box.height >= 44, selector + " " + JSON.stringify(box));
  return {x:box.x, y:box.y};
}

function expectLeg(state, leg) {
  assert.equal(state.state, "playing");
  assert.equal(state.tick, 0);
  assert.equal(state.runKind, "endless");
  assert.equal(state.weave.seed, "PEARL");
  assert.equal(state.weave.leg, leg);
  assert.equal(state.seed, "endless:v1:PEARL:" + leg);
}

async function runFirst(page, cdp, bonus) {
  expectLeg(await read(page), 1);
  const points = {};
  for (const action of ["left", "right", "jump", "yarn"]) {
    points[action] = await target(page, '[data-action="' + action + '"]');
  }
  // PEARL v1, low route from tests/_endlessRoute.ts. One extra jump catches
  // a gold spool for the three-link bonus. Lift both thumbs between chords
  // without advancing the clock, so movement stays held on every tick.
  const chords = [[163,"right"], [193,"right","jump"], [218,"right"], [248,"right","jump"],
    ...(bonus ? [[285,"right"], [315,"right","jump"]] : []),
    [437,"right"], [467,"right","jump"], [671,"right"], [678,"left"]];
  let tick = 0;
  for (const [until, ...keys] of chords) {
    await cdp.send("Input.dispatchTouchEvent", {type:"touchStart",
      touchPoints:keys.map((key,id) => ({id,...points[key]}))});
    const snapshot = await read(page, until - tick);
    await cdp.send("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]});
    assert.equal(snapshot.tick, until);
    if(until===671)assert.equal(snapshot.weave.bonusReady,bonus);
    tick = until;
  }
  const result = await read(page, 120);
  assert.equal(result.outcome?.result, "complete", JSON.stringify({tick:result.tick, pos:result.bodies.stitch.pos}));
  assert.equal(result.outcome.stats.deaths, 0);
  assert.equal(result.outcome.stats.spools, bonus ? 1 : 0);
  assert.equal(result.flourish.best, bonus ? 3 : 1);
  assert.equal(result.weave.bestChain, result.flourish.best);
  assert.equal(result.weave.stars, Number(bonus));
  const expected = 500 + result.outcome.stats.buttons * 5 + result.flourish.points +
    (bonus ? result.weave.task.bonus : 0);
  assert.equal(result.weave.score, expected);
  // Re-clearing the same patch must not mint the wardrobe grant twice.
  const grant = await page.evaluate(() => {
    const {weave, wardrobe} = JSON.parse(localStorage.getItem("stitch:yarnbound:v2"));
    return [weave.patches.length, wardrobe.rewards["quilt-" + weave.patches[0]], wardrobe.buttons];
  });
  assert.deepEqual(grant, [1, 2, 2]);
  await target(page, "[data-ui=weave-next]");
  const replay = await page.evaluate(id => window.verifyYarnboundReplay(id), result.matchId);
  assert.ok(replay.ok, JSON.stringify(replay));
  assert.equal(replay.frames, result.tick);
  assert.equal(replay.tick, result.tick);
  return result;
}

async function check(browser, profile) {
  const context = await browser.newContext(devices[profile]);
  try {
    const errors = [];
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    const cdp = await context.newCDPSession(page);
    await page.goto(url);
    await read(page);
    await tap(page, "play");
    const adventure = await read(page, 66);
    await tap(page, "pause");
    await tap(page, "title");
    const checkpoint = await saved(page);
    assert.ok(checkpoint);
    await target(page, "[data-ui=endless]");
    await tap(page, "endless");
    await target(page, "[data-ui=weave-start]");

    const link = new URL(url);
    link.searchParams.set("weave", "PEARL");
    await page.goto(link.href);
    await read(page);
    await target(page, "[data-ui=weave-start]");
    await tap(page, "weave-start");
    const first = await runFirst(page, cdp, true);
    assert.equal(await saved(page), checkpoint);
    await tap(page, "weave-next");
    const next = await read(page);
    expectLeg(next, 2);
    assert.equal(next.weave.score, first.weave.score);
    assert.equal(next.weave.path, "blue");
    assert.equal(next.weave.stars, 1);
    assert.equal(next.weave.bestChain, 3);
    await read(page, 45);
    await tap(page, "pause");
    assert.equal((await read(page, 20)).tick, 45);
    const {width,height} = page.viewportSize();
    await page.setViewportSize({width:height, height:width});
    await tap(page, "retry");
    assert.equal((await read(page)).weave.score, 0);
    const again = await runFirst(page, cdp, true);
    assert.notEqual(again.matchId, first.matchId);
    assert.equal(again.hash, first.hash);
    assert.equal(again.weave.score, first.weave.score);
    assert.equal(await saved(page), checkpoint);
    await target(page, "[data-ui=weave-scenic]");
    await tap(page, "weave-scenic");
    const scenic = await read(page);
    expectLeg(scenic, 2);
    assert.equal(scenic.weave.path, "red");
    assert.notEqual(scenic.weave.task.id, next.weave.task.id);
    assert.equal(scenic.hash, next.hash);

    await page.goto(url);
    await read(page);
    await tap(page, "endless");
    await target(page, "[data-ui=weave-continue]");
    await tap(page, "weave-continue");
    const continued = await read(page);
    expectLeg(continued, 2);
    assert.equal(continued.weave.score, again.weave.score);
    assert.equal(continued.weave.path, scenic.weave.path);
    assert.deepEqual(continued.weave.task, scenic.weave.task);
    assert.equal(continued.hash, scenic.hash);
    await tap(page, "pause");
    await tap(page, "title");
    // Queue the same route from the record list. The current run's score
    // must stay distinct from the personal best even after a lower clear.
    await tap(page, "endless");
    await tap(page, "weave-record");
    const plain = await runFirst(page, cdp, false);
    assert.ok(plain.weave.score < first.weave.score);
    await tap(page, "title");
    await tap(page, "endless");
    const record = await page.locator("[data-ui=weave-record]").first().innerText();
    assert.ok(record.includes(first.weave.score.toLocaleString("en-US")), record);
    await tap(page, "title");
    assert.equal(await saved(page), checkpoint);
    await tap(page, "resume-saved");
    const resumed = await read(page);
    assert.equal(resumed.state, "playing");
    assert.equal(resumed.runKind, null);
    assert.equal(resumed.seed, adventure.seed);
    assert.equal(resumed.tick, JSON.parse(checkpoint).checkpoint.tick);
    assert.deepEqual(errors, []);
    console.log("PASS", profile, first.seed, first.tick, "ticks", first.weave.score, "vs",
      plain.weave.score, "points, both orientations, replays and adventure resume");
    return first.hash;
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const pixel = await check(browser, "Pixel 7");
    assert.equal(await check(browser, "iPhone 14"), pixel);
  } finally { await browser.close(); }
})();
