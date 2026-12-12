const {chromium,devices}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  const get=async page=>page.evaluate(()=>JSON.parse(window.render_game_to_text()));
  const wait=async (page,state)=>page.waitForFunction(s=>JSON.parse(window.render_game_to_text()).state===s,state,{timeout:8000});
  try{
    const a=await browser.newPage(devices["Pixel 7"]),b=await browser.newPage(devices["iPhone 14"]);
    for(const p of [a,b])p.on("pageerror",console.error);
    await a.goto("http://127.0.0.1:4318/");
    await a.locator("[data-ui=rooms]").tap();
    await a.locator("[data-ui=host-circuit]").tap();
    await b.goto(await a.locator("[data-invite]").inputValue({timeout:6000}));
    await Promise.all([wait(a,"playing"),wait(b,"playing")]);
    assert.equal((await get(a)).seat,"circuit");
    assert.equal((await get(b)).seat,"stitch");
    await a.keyboard.down("ArrowRight");await b.keyboard.down("ArrowRight");
    await a.waitForFunction(()=>JSON.parse(window.render_game_to_text()).bodies.circuit.pos.x>100,null,{timeout:4000});
    await b.locator("[data-ui=pause]").tap();
    await Promise.all([wait(a,"pause"),wait(b,"pause")]);
    const first=await get(a),second=await get(b);
    assert.equal(first.hash,second.hash);
    assert.equal(first.tick,second.tick);
    assert.match(first.matchId,/-circuit$/);
    assert.equal(first.matchId.replace(/-circuit$/,"-stitch"),second.matchId);
    console.log("Both paused",first.tick,first.hash);
    await a.locator("[data-ui=resume]").tap();
    await wait(b,"playing");
    await b.close();await wait(a,"menu");
    const replay = await a.evaluate(async id => {
      for(let n=0;n<10;n++) {
        const result = await window.verifyYarnboundReplay(id);
        if(result.ok || result.error === "State hash mismatch")return result;
        await new Promise(resolve=>setTimeout(resolve,100));
      }
    },first.matchId);
    assert(replay?.ok && replay.frames>=first.tick,JSON.stringify(replay));
    console.log("Disconnect returned home, room replay verified",replay.frames);
  }finally{await browser.close();}
})();
