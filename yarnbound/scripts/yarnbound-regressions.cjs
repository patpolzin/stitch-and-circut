// Run with a fresh, isolated context. Never read or clear the owner's browser data.
const assert = require("node:assert/strict");
const { chromium, devices } = require("playwright");
const url = process.env.GAME_URL || "http://127.0.0.1:4317";
const tap = (page, ui) => page.locator('[data-ui="' + ui + '"]').first().tap();
const read = (page, ticks = 0) => page.evaluate(t => {
  window.advanceTime(t * 1000 / 60);
  return JSON.parse(window.render_game_to_text());
}, ticks);

async function check(browser, profile) {
  const context = await browser.newContext(devices[profile]);
  const errors = [];
  context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
  try {
    const a = await context.newPage();
    await a.goto(url);
    await a.evaluate(() => {
      const clear = {time:20000,medals:1,spools:0};
      localStorage.setItem("stitch:yarnbound:v2",JSON.stringify({
        courses:{"yarnbound-1":clear,"yarnbound-2":clear}
      }));
    });
    await a.reload();
    await read(a);
    await tap(a,"map");
    await a.locator('[data-course="2"]').tap();
    assert.equal((await read(a)).tick,0);
    await read(a,6);
    await a.keyboard.down("ArrowRight");
    await read(a,129);
    await a.keyboard.down("KeyX");
    await read(a,1);
    await a.keyboard.up("KeyX");
    assert.equal((await read(a,11)).strands.stitch.phase,"latched");
    await a.keyboard.down("Space");
    await read(a,3);
    await a.keyboard.up("Space");
    const result = await read(a,250);
    assert.equal(result.tick,400);
    assert.equal(result.journey.catches.length,1);
    assert.equal(result.journey.losses.length,0);
    assert.ok(result.bodies.stitch.pos.x>704);
    await a.keyboard.up("ArrowRight");
    await tap(a,"pause");
    const saved = () => a.evaluate(()=>localStorage.getItem("stitch:yarnbound:v2:suspend"));
    const adventure = await saved();
    assert.ok(adventure);
    const b = await context.newPage();
    const tabs = [a,b];
    await Promise.all(tabs.map(async page => {
      await page.goto(url);
      await read(page);
      await tap(page,"map");
      await tap(page,"runs");
    }));
    const first = await Promise.all(tabs.map(async page => {
      await tap(page,"daily");
      await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).runKind==="daily");
      return (await read(page,12)).first;
    }));
    assert.deepEqual(first.sort(),[false,true]);
    assert.equal(await saved(),adventure);
    assert.deepEqual(errors,[]);
    console.log("PASS",profile,"Spoolworks recovery, concurrent daily reservation and preserved checkpoint");
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  try { for(const profile of ["Pixel 7","iPhone 14"])await check(browser,profile); }
  finally { await browser.close(); }
})();
