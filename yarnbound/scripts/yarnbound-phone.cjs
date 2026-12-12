// Run after building and serving the preview, with Playwright available on NODE_PATH.
const {chromium, devices} = require("playwright");
const assert = require("node:assert/strict");
const url=process.env.GAME_URL||"http://127.0.0.1:4317";
async function check(browser,profile){
  const page=await browser.newPage({...devices[profile]});
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  const read=(ms=0)=>page.evaluate(ms=>{
    window.advanceTime(ms);
    return JSON.parse(window.render_game_to_text());
  },ms);
  await page.goto(url);
  assert.equal((await read()).state,"menu");
  await page.locator('[data-ui=play]').tap();
  assert.equal((await read()).tick,0);
  const controls=await page.locator("[data-action]").evaluateAll(nodes=>nodes.map(n=>{
    const {width,height,x,y}=n.getBoundingClientRect();
    return {action:n.dataset.action,width,height,x,y};
  }));
  assert.deepEqual(controls.map(c=>c.action).sort(),["jump","left","right","yarn"]);
  assert.ok(controls.every(c=>c.width>=44&&c.height>=44&&c.x>=0&&c.y>=0&&
    c.x+c.width<=page.viewportSize().width+1&&c.y+c.height<=page.viewportSize().height+1),JSON.stringify(controls));
  const spot=(await read()).circuitScreen;
  await page.touchscreen.tap(spot.x,spot.y);
  assert.equal((await read()).mode,"hold");
  await page.touchscreen.tap(spot.x,spot.y);
  assert.equal((await read()).mode,"follow");
  console.log("Pixi layers",await page.locator(".yb-lights").count());
  if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+profile+".png"});
  await page.keyboard.down("ArrowRight");
  const run=await read(1000);
  assert.equal(run.tick,60);
  assert.ok(run.bodies.stitch.pos.x>160);
  await page.keyboard.up("ArrowRight");
  await page.locator('[data-action=jump]').tap();
  const jump=await read(100);
  assert.ok(jump.bodies.stitch.pos.y<run.bodies.stitch.pos.y);
  await page.locator('[data-ui=pause]').tap();
  assert.equal((await read(500)).tick,66);
  await page.reload();
  await read();
  const tap=async action=>page.locator('[data-ui="'+action+'"]').first().tap();
  await tap("circle");await tap("practice");
  assert.equal((await read(200)).index,-1);
  for(const first of [true,false]){
    await page.reload();await read();await tap("map");await tap("runs");await tap("daily");
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).runKind==="daily",null,{timeout:4000});
    const daily=await read(200);
    assert.equal(daily.first,first);
    assert.equal(daily.runKind,"daily");
  }
  await page.reload();await read();await tap("map");await tap("wardrobe");
  assert.ok(await page.locator("[data-item]").count());
  assert.deepEqual(errors,[]);
  console.log(profile, page.viewportSize(), jump.hash);
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{for(const phone of ["Pixel 7","iPhone 14"])await check(browser,phone);}
  finally{await browser.close();}
})();
