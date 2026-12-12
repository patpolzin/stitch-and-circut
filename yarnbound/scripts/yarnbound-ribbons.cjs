// Drive the public campaign from spawn, using the same thumb changes as the
// simulation checks. No stage editor, save injection or actor repositioning.
require("tsx/cjs");
const assert=require("node:assert/strict");
const {chromium,devices}=require("playwright");
const {COURSES}=require("../src/arcade/stitch/levels/yarnbound.ts");
const {wonderRoute}=require("../src/arcade/stitch/tests/_wonderRoute.ts");

function plan(secret=false,seed="yarnbound-2026"){
  const chords=[];
  const {sim,powered,claimed}=wonderRoute(COURSES[0],secret,seed,(_sim,keys)=>{
    if(chords.at(-1)?.keys.join()===keys.join())chords.at(-1).ticks++;
    else chords.push({keys,ticks:1});
  });
  assert.equal(sim.outcome?.result,"complete");
  assert.ok(powered&&claimed);
  return {chords,tick:sim.tick,hash:sim.hash(),powered,claimed};
}

async function target(page,selector){
  const el=page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  const hit=await el.evaluate(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    const cx=x+width/2,cy=y+height/2;
    return {x:cx,y:cy,width,height,visible:node.contains(document.elementFromPoint(cx,cy))};
  });
  assert.ok(hit.visible&&hit.width>=44&&hit.height>=44,selector+" "+JSON.stringify(hit));
  return {x:hit.x,y:hit.y};
}
async function tap(page,ui){
  const p=await target(page,ui.startsWith("[")?ui:'[data-ui="'+ui+'"]');
  await page.touchscreen.tap(p.x,p.y);
}
async function read(page,ticks=0){
  return page.evaluate(n=>{
    window.advanceTime(n*1000/60);
    return JSON.parse(window.render_game_to_text());
  },ticks);
}

// onFrame receives every third simulation tick for 20 fps recordings.
async function walk(page,cdp,profile,secret=false,onFrame){
  let s=await read(page);
  assert.equal(s.tick,0);
  assert.equal(s.index,0);
  const {chords,tick,hash,powered,claimed}=plan(secret,s.seed);
  const award=secret?"discovery":"mastery";
  const points={};
  for(const key of ["left","right","jump","yarn"])points[key]=await target(page,'[data-action="'+key+'"]');
  const touch=(type,keys=[])=>cdp.send("Input.dispatchTouchEvent",{
    type,touchPoints:keys.map(k=>({id:k==="left"||k==="right"?1:2,...points[k]}))
  });
  let previous=[];
  for(const {keys,ticks} of chords){
    // Sliding the direction thumb across the pad must preserve a held Jump.
    const reverse=previous.length===2&&keys.length===2&&previous[1]===keys[1];
    if(reverse)await touch("touchMove",keys);
    else{
      if(previous.length)await touch("touchEnd");
      if(keys.length)await touch("touchStart",keys);
    }
    previous=keys;
    let left=ticks;
    while(left>0){
      const n=onFrame?Math.min(left,3-s.tick%3):left;
      s=await read(page,n);left-=n;
      if(onFrame&&s.tick%3===0)await onFrame(page,s);
    }
    if(s.tick>=powered)assert.ok(s.wonders.powered,JSON.stringify([profile,s.tick,s.bodies.stitch.pos]));
    if(s.tick>=claimed)assert.ok(s.wonders[award],JSON.stringify([profile,award,s.tick,s.bodies.stitch.pos]));
  }
  if(previous.length)await touch("touchEnd");
  assert.equal(s.outcome?.result,"complete",JSON.stringify([profile,award,s.tick,s.bodies.stitch.pos]));
  assert.equal(s.outcome.stats.deaths,0);
  assert.equal(s.tick,tick);
  assert.equal(s.hash,hash);
  assert.ok(s.finds.includes(award+"-1"));
  const replay=await page.evaluate(id=>window.verifyYarnboundReplay(id),s.matchId);
  assert.ok(replay.ok&&replay.frames===tick,JSON.stringify(replay));
  console.log("PASS",profile,award,claimed,"ticks, finish",tick,"ticks + replay");
  return s;
}

async function test(browser,profile){
  const page=await browser.newPage({...devices[profile],serviceWorkers:"block"});
  const cdp=await page.context().newCDPSession(page),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.goto(process.env.GAME_URL||"http://127.0.0.1:4317");
  await read(page);
  await tap(page,"play");
  const first=await walk(page,cdp,profile);
  assert.ok(!first.finds.includes("discovery-1"));
  await page.reload();await read(page);
  await tap(page,"map");await tap(page,"album");
  const meadow='[data-course="0"]';
  assert.match(await page.locator(meadow).innerText(),/✓ Daisy Dash/);
  await tap(page,meadow);
  const second=await walk(page,cdp,profile,true);
  assert.ok(second.finds.includes("mastery-1"));
  await page.reload();
  const restored=await read(page);
  for(const id of ["mastery-1","discovery-1"])assert.equal(restored.finds.filter(f=>f===id).length,1);
  await tap(page,"map");await tap(page,"album");
  const entry=await page.locator(meadow).innerText();
  assert.match(entry,/✓ Daisy Dash/);
  assert.match(entry,/✓ The Seed Library/);
  assert.deepEqual(errors,[]);
  console.log("PASS",profile,"both ribbons persisted in the album after reload");
  await page.close();
}

module.exports={plan,walk,tap,read};
if(require.main===module)(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    for(const profile of ["Pixel 7","iPhone 14"])await test(browser,profile);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
