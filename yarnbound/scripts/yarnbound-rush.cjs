// Fresh phone profile. Drive the four encounters with the on-screen controls,
// then reload to verify both the village record and every stored input tape.
const assert = require("node:assert/strict");
const {chromium, devices} = require("playwright");
const url = process.env.GAME_URL || "http://127.0.0.1:4317/";
const order = ["tanglekeeper","bobbin-baron","lantern-moth","unraveller"];

function play(id) {
  const read = () => JSON.parse(window.render_game_to_text());
  const held = new Set();
  const press = (key,down) => {
    if (held.has(key) === down) return;
    const target = document.querySelector('[data-action="'+key+'"]');
    const {x,y,width,height} = target.getBoundingClientRect();
    if(!width || !height) throw Error("Hidden control "+key);
    target.dispatchEvent(new PointerEvent(down?"pointerdown":"pointerup",{
      pointerId:{left:41,right:42,jump:43,yarn:44}[key],pointerType:"touch",button:0,
      clientX:x+width/2,clientY:y+height/2,buttons:down?1:0,bubbles:true,cancelable:true
    }));
    if(down)held.add(key);else held.delete(key);
  };
  let state = read(), releaseAt = 0;
  while(state.tick < 3000 && state.state === "playing"){
    const e = state.world.encounter, actor = state.bodies.stitch, x = actor.pos.x+7;
    if(e?.id!==id)throw Error("Wrong guardian "+e?.id);
    const tether = state.strands.stitch.phase;
    let goal = e.hits===3 ? state.goal.find(mark=>mark.finish).pos.x : e.pads[0].x;
    let jump = false, yarn = false;
    if(id==="tanglekeeper"){
      if(e.phase==="open")goal=e.pos.x;
      const crab=state.world.crabs.some(b=>b.alive&&!b.flipped&&Math.abs(b.pos.x-x)<46);
      // A one-thread expedition takes the two safe shelves above the
      // three patrolling bugs. Their initial spacing depends on the seed.
      if(state.tapestry&&x<432){
        if(actor.grounded&&actor.pos.y>230)releaseAt=state.tick+18;
      }else if(actor.grounded&&(crab||(e.phase==="open"&&Math.abs(goal-x)<105)))releaseAt=state.tick+32;
      jump=state.tick<releaseAt;
      yarn=actor.grounded&&e.phase!=="open"&&e.hits<3&&Math.abs(goal-x)<12;
    }else if(e.phase==="open"){
      if(id==="bobbin-baron"){
        yarn=e.charge<[11,31,21][e.hits];
      }else if(id==="lantern-moth"){
        const period=[168,144,120][e.hits];
        goal=e.pos.x+(1-4*Math.abs(.5-e.timer%period/period))*(23+5*e.hits);
        jump=Math.abs(goal-x)<68||!actor.grounded;
      }else{
        if(tether==="latched")goal=e.pos.x+[[0],[30,-30],[-38,38,0]][e.hits][e.beat];
        yarn=tether==="idle"&&!actor.latchCooldown&&!held.has("yarn");
      }
    }else if(tether==="latched") yarn=!held.has("yarn");
    else yarn=e.phase!=="mending"&&e.hits<3&&Math.abs(goal-x)<5;
    const d=goal-x;
    const axis=Math.abs(d)>4?Math.sign(d):Math.abs(actor.vel.x)>18?-Math.sign(actor.vel.x):0;
    press("left",axis<0);press("right",axis>0);press("jump",jump);press("yarn",yarn);
    const ticks=Math.abs(d)>52&&e.phase!=="open"?6:Math.abs(d)>18?3:1;
    window.advanceTime(ticks*1000/60);
    state=read();
  }
  if(state.outcome?.result!=="complete")throw Error(JSON.stringify({id,tick:state.tick,state:state.state,
    encounter:state.world.encounter,body:state.bodies.stitch,circuit:state.bodies.circuit.pos,strand:state.strands.stitch}));
  return {id,tick:state.tick,bosses:state.bosses,stats:state.outcome.stats,matchId:state.matchId,hits:state.world.encounter.hits};
}

async function check(browser,profile){
  const page=await browser.newPage({...devices[profile],serviceWorkers:"block"});
  const errors=[], runs=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  const tap=key=>page.locator('[data-ui="'+key+'"]').first().tap();
  await page.goto(url);
  await page.evaluate(()=>window.advanceTime(0));
  await tap("map");await tap("bosses");
  let elapsed=0;
  for(const id of order){
    await tap(runs.length?"rush-next":"rush");
    const run=await page.evaluate(play,id);
    runs.push(run);
    elapsed+=run.stats.timeMs+5000*run.stats.deaths;
    assert.equal(run.bosses.length,runs.length);
    assert.equal(run.hits,3);
    assert.equal(run.stats.deaths,0);
    assert.equal(run.bosses.at(-1),id==="tanglekeeper"?"yarnbound-mending-room":"yarnbound-"+id);
    assert.ok(run.matchId);
    console.log(profile,id,run.tick,"ticks",run.stats.deaths,"deaths");
  }
  await tap("village");
  await page.locator(".sc-village").waitFor({state:"visible"});
  // One evaluate() advances an entire encounter. Confirm IndexedDB has
  // committed the final frame batches before destroying this document.
  const committed=await page.evaluate(id=>window.verifyYarnboundReplay(id),runs.at(-1).matchId);
  assert.ok(committed.ok,JSON.stringify(committed));
  await page.reload();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("stitch:yarnbound:v2")));
  assert.deepEqual(saved.bosses,runs.at(-1).bosses);
  assert.equal(saved.rushBest,elapsed);
  assert.equal(new Set(runs.map(r=>r.matchId)).size,4);
  for(const run of runs){
    const replay=await page.evaluate(id=>window.verifyYarnboundReplay(id),run.matchId);
    assert.ok(replay.ok,JSON.stringify(replay));
    assert.equal(replay.tick,run.tick);
    assert.equal(replay.frames,run.tick);
  }
  assert.deepEqual(errors,[]);
  console.log(profile,elapsed,"ms, four saved replays verified");
  await page.close();
}

module.exports={play};
if(require.main===module)(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{for(const profile of ["Pixel 7","iPhone 14"])await check(browser,profile);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
