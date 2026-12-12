// Test the generated weekly event with actual multi-touch. A separate local
// simulation plans the route. The browser receives only taps, chords and time.
require("tsx/cjs");
const {play}=require("./yarnbound-rush.cjs");
const assert = require("node:assert/strict");
const { chromium, devices } = require("playwright");
const {fromSeed}=require("../src/arcade/stitch/client/yarnbound/tapestry.ts");
const {StitchSim}=require("../src/arcade/stitch/sim/sim.ts");
const {AgentBrain}=require("../src/arcade/stitch/sim/agent/brain.ts");
const {buildWorldView}=require("../src/arcade/stitch/sim/agent/worldview.ts");
const {buildPlatformGraph}=require("../src/arcade/stitch/sim/agent/navgraph.ts");
const {emptyInput}=require("../src/arcade/stitch/sim/input.ts");
const {AdventureActions}=require("../src/arcade/stitch/client/yarnbound/input.ts");
const {waitForCycle}=require("../src/arcade/stitch/tests/_timedRoute.ts");
const {Tile}=require("../src/arcade/stitch/sim/world/tiles.ts");

function plan(code){
  const p=fromSeed(code);
  assert.ok(p&&!p.boss);
  const sim=new StitchSim({seed:p.seed,movement:p.movement,sliders:p.sliders,level:p.course.level,
    aiPartner:true,startThreads:1,singleLife:true,checkpointRetries:false});
  const brain=new AgentBrain({id:"circuit",seed:p.seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
  const controls=new AdventureActions(),chords=[];
  controls.contextual=true;
  let hold=0,ai=emptyInput(1);
  while(!sim.outcome&&sim.tick<2000){
    const k=sim.bodies.stitch,x=k.pos.x+7,feet=k.pos.y+18;
    const dx=sim.level.looms.at(-1).pos.x-x;
    const a=emptyInput(sim.tick+1);
    a.axisX=Math.abs(dx)<5?(Math.abs(k.vel.x)<20?0:-Math.sign(k.vel.x)):Math.sign(dx);
    if(k.grounded&&a.axisX){
      const row=Math.floor((feet+2)/16);
      let leap=sim.snapshot().crabs.some(c=>c.alive&&!c.flipped&&Math.abs(c.pos.x-x)<43);
      for(let d=7;d<=Math.min(28,Math.abs(dx)-4);d+=7){
        const col=Math.floor((x+a.axisX*d)/16);
        leap||=sim.level.map.at(col,row)===Tile.Empty||sim.level.map.at(col,row-1)===Tile.Solid;
      }
      if(leap)hold=controls.state.is("jump")?0:30;
    }
    a.jumpHeld=hold-->0;
    waitForCycle(sim,a);
    const keys=["left","right","jump"].filter((key,i)=>{
      const down=[a.axisX<0,a.axisX>0,a.jumpHeld][i];
      controls.state.set(key,"route",down);
      return down;
    });
    const stitch=controls.sample(sim,"stitch");
    sim.step({stitch,circuit:ai});
    if(chords.at(-1)?.keys.join()===keys.join())chords.at(-1).ticks++;
    else chords.push({keys,ticks:1});
    controls.state.consume();
    brain.notePartnerInput(stitch);
    ai=brain.decide(buildWorldView(sim,"circuit"));
  }
  assert.equal(sim.outcome?.result,"complete",code);
  return {chords,hash:sim.hash(),tick:sim.tick};
}

async function target(page,selector){
  const el=page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  // The pause sheet’s title link is secondary. All play and route choices need 44 pt.
  const minimum=selector==='[data-ui="title"]'?28:44;
  const hit=await el.evaluate(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    const mid={x:x+width/2,y:y+height/2};
    return {...mid,width,height,visible:node.contains(document.elementFromPoint(mid.x,mid.y))};
  });
  assert.ok(hit.visible&&hit.width>=minimum&&hit.height>=minimum,selector+" "+JSON.stringify(hit));
  return {x:hit.x,y:hit.y};
}
const tap=async(page,ui)=>{
  const at=await target(page,`[data-ui="${ui}"]`);
  await page.touchscreen.tap(at.x,at.y);
};
const read=(page,ticks=0)=>page.evaluate(t=>{
  window.advanceTime(t*1000/60);
  return JSON.parse(window.render_game_to_text());
},ticks);

async function walk(page,cdp,profile){
  let state=await read(page);
  assert.equal(state.tick,0);
  const {chords,hash,tick}=plan(state.seed);
  const points={};
  for(const key of ["left","right","jump"])points[key]=await target(page,`[data-action="${key}"]`);
  for(const {keys,ticks} of chords){
    if(keys.length)await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",
      touchPoints:keys.map((k,id)=>({id,...points[k]}))});
    state=await read(page,ticks);
    if(keys.length)await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }
  assert.equal(state.outcome?.result,"complete",JSON.stringify([state.seed,state.tick,state.bodies.stitch.pos]));
  assert.equal(state.tick,tick);
  assert.equal(state.hash,hash);
  const replay=await page.evaluate(id=>window.verifyYarnboundReplay(id),state.matchId);
  assert.ok(replay.ok&&replay.frames===tick,JSON.stringify(replay));
  console.log("PASS",profile,state.course,state.seed,tick,"ticks",state.tapestry.score,"points + replay");
  return state;
}

async function test(browser,profile,fork){
  const page=await browser.newPage({...devices[profile],serviceWorkers:"block"});
  const cdp=await page.context().newCDPSession(page),errors=[];
  page.setDefaultTimeout(5000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.GAME_URL||"http://127.0.0.1:4317");
  await read(page);
  await tap(page,"tapestry");
  await tap(page,"tp-weekly");
  const starting=await read(page);
  assert.ok(starting.tapestry.event);
  const first=await walk(page,cdp,profile);
  const listed=await page.locator(".tp-path b").allTextContents();
  assert.equal(new Set(listed).size,2);
  const pick=await page.locator('[data-ui=tp-pattern-0] b').innerText();
  await tap(page,"tp-pattern-0");
  await tap(page,"tp-home");
  await page.reload();await read(page);
  await tap(page,"tapestry");await tap(page,"tp-pending");
  await tap(page,"tp-fork-"+fork);
  const second=await read(page);
  assert.equal(second.course,listed[fork]);
  assert.equal(second.tapestry.score,first.tapestry.score);
  assert.ok(second.tapestry.patterns.includes(pick));
  await read(page,37);
  await tap(page,"pause");await tap(page,"title");
  await page.reload();await read(page);await tap(page,"tapestry");await tap(page,"tp-continue");
  const resumed=await read(page);
  assert.equal(resumed.seed,second.seed);
  assert.deepEqual(resumed.tapestry.patterns,second.tapestry.patterns);
  await walk(page,cdp,profile);
  await tap(page,"tp-fork-"+(1-fork));
  const third=await walk(page,cdp,profile);
  await tap(page,"tp-boss");
  const boss=await read(page);
  assert.ok(boss.tapestry.boss&&boss.world.encounter);
  assert.equal(boss.tapestry.leg,4);
  assert.equal(boss.tapestry.score,third.tapestry.score);
  // Reuse the independent arena controller. A Tapestry guardian has one
  // life and must preserve the seed, worn pattern and score across the loom.
  const mended=await page.evaluate(play,"tanglekeeper");
  assert.equal(mended.stats.deaths,0);
  assert.ok(mended.bosses.includes("yarnbound-mending-room"));
  const replay=await page.evaluate(id=>window.verifyYarnboundReplay(id),mended.matchId);
  assert.ok(replay.ok&&replay.frames===mended.tick,JSON.stringify(replay));
  await tap(page,"tp-fork-"+fork);
  const fifth=await read(page,30);
  assert.equal(fifth.tapestry.leg,5);
  assert.equal(fifth.tapestry.seed,starting.tapestry.seed);
  assert.ok(fifth.tapestry.score>=third.tapestry.score+1500);
  assert.ok(fifth.tapestry.patterns.includes(pick));
  assert.deepEqual(errors,[]);
  console.log("PASS",profile,starting.tapestry.event,pick,"both forks, saved loom, guardian",boss.course);
  await page.close();
  return second.course;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    const a=await test(browser,"Pixel 7",0);
    const b=await test(browser,"iPhone 14",1);
    assert.notEqual(a,b);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
