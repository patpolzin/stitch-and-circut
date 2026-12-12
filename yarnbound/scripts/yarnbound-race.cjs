// Run against the static review build on 4317. Each personal and friend race
// starts in a fresh browser profile. No injected saves or scripted teleports.
const assert = require("node:assert/strict");
const {chromium,devices} = require("playwright");
const url = process.env.GAME_URL || "http://127.0.0.1:4317/";
const read = page => page.evaluate(()=>{
  window.advanceTime(0);
  return JSON.parse(window.render_game_to_text());
});
const tap = (page,key) => page.locator('[data-ui="'+key+'"]').first().tap();
const capture = async (page,name) => {
  if(process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+name+".png"});
};

function playMeadow() {
  const read = ()=>JSON.parse(window.render_game_to_text());
  const pressed = new Set();
  const apply = keys=>{
    for(const id of ["left","right","jump"]){
      if(keys.includes(id)===pressed.has(id))continue;
      const target=document.querySelector('[data-action="'+id+'"]');
      const {x,y,width,height}=target.getBoundingClientRect();
      target.dispatchEvent(new PointerEvent(pressed.has(id)?"pointerup":"pointerdown",{
        clientX:x+width/2,clientY:y+height/2,pointerType:"touch",pointerId:id==="jump"?2:1,
        buttons:pressed.has(id)?0:1,button:0,bubbles:true,cancelable:true,
      }));
      if(pressed.has(id))pressed.delete(id);else pressed.add(id);
    }
  };
  let state=read(),releaseAt=0;
  while(state.tick<2400 && state.state==="playing"){
    const actor=state.bodies.stitch,x=actor.pos.x+7;
    const dx=state.goal.find(mark=>mark.finish).pos.x-x;
    const keys=Math.abs(dx)<14?[]:[dx>0?"right":"left"];
    const lip=[17,32,65,97,148].some(col=>col*16-x<=36&&col*16>=x);
    const crab=state.world.crabs.some(c=>c.alive&&!c.flipped&&Math.abs(c.pos.x-x)<49);
    if(actor.grounded && !pressed.has("jump") && (lip||crab))releaseAt=state.tick+30;
    if(state.tick<releaseAt)keys.push("jump");
    apply(keys);
    window.advanceTime(100);
    state=read();
  }
  apply([]);
  return {tick:state.tick,hash:state.hash,matchId:state.matchId,stats:state.outcome?.stats,
    result:state.outcome?.result,race:state.race};
}

async function check(browser, profile){
  const errors=[];
  const visit=async (link,offline=false)=>{
    const page=await browser.newPage({...devices[profile],serviceWorkers:offline?"allow":"block"});
    // Exercise the select-to-copy fallback. Keep the system clipboard private.
    await page.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:undefined}));
    page.setDefaultTimeout(5000);
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(link);
    if(offline){
      await page.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:12000});
      await page.context().setOffline(true);
      assert.ok((await page.reload()).fromServiceWorker());
    }
    await read(page);
    return page;
  };
  const page=await visit(url);
  await tap(page,"map");await tap(page,"runs");await tap(page,"trial");
  assert.equal((await read(page)).race.target,"none");
  const first=await page.evaluate(playMeadow);
  assert.equal(first.result,"complete",JSON.stringify(first));
  assert.equal(first.stats.deaths,0);
  assert.equal(first.race.splits.length,4);
  await capture(page,profile+"-personal");
  await tap(page,"race-copy");
  const link=new URL(await page.locator(".race-link").inputValue());
  assert.equal(link.origin,new URL(url).origin);
  assert.ok(link.hash.startsWith("#race=")&&link.hash.length<1520);
  assert.equal(link.search,"");
  await tap(page,"runs");
  await page.locator(".race-library summary").tap();
  assert.equal(await page.locator("[data-ui=race-copy]").first().getAttribute("data-race"),link.hash);
  await tap(page,"trial");
  const personal=await read(page);
  assert.equal(personal.race.target,"best");
  assert.equal(personal.race.timeMs,first.stats.timeMs);
  await page.close();

  const guest=await visit(link.href,true);
  await capture(guest,profile+"-invite");
  await tap(guest,"race-accept");
  const challenge=await read(guest);
  assert.equal(challenge.race.target,"friend");
  assert.equal(challenge.race.personalMs,undefined);
  assert.equal(challenge.race.timeMs,first.stats.timeMs);
  assert.deepEqual(challenge.race.targetSplits,first.race.splits);
  const reply=await guest.evaluate(playMeadow);
  assert.equal(reply.result,"complete");
  assert.equal(reply.tick,first.tick);
  assert.equal(reply.hash,first.hash);
  assert.deepEqual(reply.race.splits,first.race.splits);
  await capture(guest,profile+"-finish");
  assert.ok((await guest.locator(".race-stamp").innerText()).includes("tie"));
  await tap(guest,"retry");
  assert.equal((await read(guest)).race.target,"friend");
  await guest.close();
  assert.deepEqual(errors,[]);
  console.log("PASS",profile,first.tick,"ticks, 4 splits, ghost replay, retry and",link.hash.length,"character fragment");
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    for(const profile of ["Pixel 7","iPhone 14"])await check(browser,profile);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
